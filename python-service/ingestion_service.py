"""
PyMuPDF Ingestion & Stamping Service (Phase 1 Production Standard)
Bangkok Hospital Siriroj - iPad Document e-Sign System

Extracts digital vector text directly from iMed Print-to-PDF files with Validation,
parses demographics, procedures, costs, deposits, stamps real signatures,
and enforces Security/Validation checks (OWASP, PDPA, Path Traversal prevention).
"""

import os
import sys
import re
import json
import time
import datetime
import hashlib
import threading
from pathlib import Path
from typing import Dict, Any, List, Optional
import pymupdf  # PyMuPDF

if sys.platform == "win32":
    try:
        sys.stdout.reconfigure(encoding="utf-8")
        sys.stderr.reconfigure(encoding="utf-8")
    except Exception:
        pass

CURRENT_DIR = Path(__file__).resolve().parent
SHARED_DIR = CURRENT_DIR / "shared"
INBOX_DIR = SHARED_DIR / "inbox"
OUTBOX_DIR = SHARED_DIR / "outbox"
ARCHIVED_DIR = SHARED_DIR / "archived"
PROCESSED_DIR = SHARED_DIR / "processed"
DB_FILE = SHARED_DIR / "documents.json"

MAX_UPLOAD_BYTES = 20 * 1024 * 1024
_upload_lock = threading.Lock()

for d in [INBOX_DIR, OUTBOX_DIR, ARCHIVED_DIR, PROCESSED_DIR]:
    d.mkdir(parents=True, exist_ok=True)

from sign_pdf_stamper import stamp_signed_pdf, sanitize_filename


def calculate_file_hash(filepath: Path) -> str:
    """Calculates SHA-256 hash of entire file for integrity verification."""
    hasher = hashlib.sha256()
    with open(filepath, "rb") as f:
        while chunk := f.read(65536):
            hasher.update(chunk)
    return hasher.hexdigest().upper()


def parse_imed_pdf(pdf_path: Path) -> Optional[Dict[str, Any]]:
    """
    Uses PyMuPDF to extract digital vector text blocks and structured tables from iMed PDF.
    Validates mandatory medical fields. Marks as NEEDS_REVIEW if fields are missing.
    """
    try:
        doc = pymupdf.open(pdf_path)
    except Exception as e:
        print(f"[ERROR] Failed to open PDF {pdf_path}: {e}")
        return None

    full_text = ""
    for page in doc:
        full_text += page.get_text() + "\n"

    # Regex patterns tailored to iMed hospital form layout
    hn_match = re.search(r"HN:\s*([0-9\-\/A-Za-z]+)", full_text)
    vn_match = re.search(r"VN:\s*([0-9\-\/A-Za-z]+)", full_text)
    name_match = re.search(r"Name:\s*([^\n\r\|]+)", full_text)
    age_match = re.search(r"Age:\s*(\d+)", full_text)
    gender_match = re.search(r"Gender:\s*(\w+)", full_text)
    dept_match = re.search(r"Department:\s*([^\n\r]+)", full_text)
    physician_match = re.search(r"Physician:\s*([^\n\r]+)", full_text)
    proc_match = re.search(r"Procedure:\s*([^\n\r]+)", full_text)
    anesthesia_match = re.search(r"Anesthesia:\s*([^\n\r]+)", full_text)
    
    # Total Amount Regex
    total_match = re.search(r"Total Estimated Cost:[\s\S]*?THB\s*([\d,]+(?:\.\d{2})?)", full_text, re.IGNORECASE)
    if not total_match:
        total_match = re.search(r"Total Estimated Cost:[\s\S]*?([\d,]+(?:\.\d{2})?)", full_text, re.IGNORECASE)
    if not total_match:
        total_match = re.search(r"รวมค่าใช้จ่ายทั้งสิ้น[\s\S]*?([\d,]+(?:\.\d{2})?)", full_text)

    # Deposit Regex
    deposit_match = re.search(r"Deposit Required[\s\S]*?THB\s*([\d,]+(?:\.\d{2})?)", full_text, re.IGNORECASE)

    # Data Validation & Security Check
    is_valid = bool(hn_match and vn_match and name_match and total_match)
    status = "PENDING" if is_valid else "NEEDS_REVIEW"
    missing_fields = [
        label for label, match in [
            ("HN", hn_match), ("VN", vn_match), ("ชื่อผู้ป่วย", name_match), ("ยอดรวม", total_match)
        ] if not match
    ]

    hn = sanitize_filename(hn_match.group(1).strip()) if hn_match else f"TEMP-{pdf_path.stem}"
    vn = sanitize_filename(vn_match.group(1).strip()) if vn_match else "067-26-UNKNOWN"
    patient_name = name_match.group(1).strip() if name_match else "ผู้ป่วย (รอตรวจสอบชื่อ)"
    patient_age = int(age_match.group(1)) if age_match else None
    gender = gender_match.group(1).strip() if gender_match else "-"
    department = dept_match.group(1).strip() if dept_match else "แผนกผู้ป่วยนอก/ใน"
    physician = physician_match.group(1).strip() if physician_match else "แพทย์ประจำเวชระเบียน"
    procedure = proc_match.group(1).strip() if proc_match else "การรักษาทางการแพทย์"
    anesthesia = anesthesia_match.group(1).strip() if anesthesia_match else "Local Anesthesia"

    raw_total = total_match.group(1).replace(",", "") if total_match else "0"
    try:
        total_amount = float(raw_total)
    except ValueError:
        total_amount = 0.0

    if deposit_match:
        deposit_amount = deposit_match.group(1)
    else:
        deposit_amount = f"{round(total_amount * 0.8, 2):,.2f}"

    # Extract Cost Items
    cost_items = []
    lines = [l.strip() for l in full_text.splitlines() if l.strip()]
    i = 0
    while i < len(lines):
        line = lines[i]
        if re.match(r"^[0-9]+(?:\.[0-9]+)+(?:\([0-9]+\))?$", line):
            code = line
            desc = lines[i+1] if i+1 < len(lines) else ""
            amt_str = lines[i+2] if i+2 < len(lines) else "0"
            try:
                amt_val = float(amt_str.replace(",", ""))
                cost_items.append({
                    "simCode": code,
                    "description": desc,
                    "amount": amt_val
                })
                i += 3
                continue
            except ValueError:
                pass
        i += 1

    # Catch any line the parser missed: the items must add up to the printed total
    items_sum = sum(item["amount"] for item in cost_items)
    cost_items_warning = None
    if not cost_items:
        cost_items_warning = "อ่านรายการค่าใช้จ่ายจาก PDF ไม่ได้ แสดงเฉพาะยอดรวม กรุณาตรวจสอบกับเอกสารต้นฉบับก่อนเซ็น"
    elif abs(items_sum - total_amount) >= 0.01:
        cost_items_warning = (
            f"รายการค่าใช้จ่ายรวมได้ {items_sum:,.2f} บาท แต่ยอดรวมในเอกสารคือ {total_amount:,.2f} บาท "
            "กรุณาตรวจสอบกับเอกสารต้นฉบับก่อนเซ็น"
        )

    now = datetime.datetime.now()
    file_hash = calculate_file_hash(pdf_path)
    # Unique doc ID using VN + hash prefix (Zero duplicate collision)
    doc_id = f"DOC-{vn}-{file_hash[:6]}"

    doc_record = {
        "id": doc_id,
        "hn": hn,
        "vn": vn,
        "fileHash": file_hash,
        "patientName": patient_name,
        "patientAge": patient_age,
        "patientGender": gender,
        "department": department,
        "room": "OPD / IPD Ward",
        "attendingPhysician": physician,
        "procedure": procedure,
        "anesthesia": anesthesia,
        "documentType": "แบบฟอร์มประเมินค่ารักษาพยาบาล (Medical Treatment Cost Estimate)",
        "documentCategory": "COST_ESTIMATE",
        "createdDate": now.strftime("%Y-%m-%d %H:%M"),
        "isoCreatedAt": now.isoformat(),
        "status": status,
        "missingFields": missing_fields,
        "urgency": "NORMAL",
        "formCode": "M/R-ADM-001.1 Rev.0 (26/02/2026)",
        "summary": f"ใบประเมินค่าใช้จ่าย {procedure} (นำเข้าผ่าน PyMuPDF Service)",
        "sourcePdf": str(pdf_path.name),
        "costItems": cost_items if cost_items else [
            {"simCode": "1.1", "description": "ค่ารักษาและหัตถการทางการแพทย์", "amount": total_amount}
        ],
        "costItemsWarning": cost_items_warning,
        "totalAmount": total_amount,
        "depositPercent": 80,
        "depositAmount": deposit_amount,
        "note": "",
        "struckExclusions": [],
        "agreementText1": "ข้าพเจ้าทราบดีว่าค่ารักษาพยาบาลนี้เป็นราคาประมาณเท่านั้น ซึ่งค่ารักษาพยาบาลที่เกิดขึ้นจริงอาจมีการเปลี่ยนแปลงได้...",
        "agreementText2": "ข้าพเจ้ายินยอมชำระเงินเต็มจำนวนในกรณีที่บริษัทประกันปฏิเสธความคุ้มครอง...",
        "exclusions": "Any Complications, Underlying Diseases, Consultant Doctor, Re-Operation, Follow up after operation, Observe ICU/CCU, Blood Transfusion, Cost of CT scan/MRI/MRA",
        "signature": None,
        "signatures": {},
        "validDays": 30
    }

    doc.close()
    return doc_record


def load_database() -> List[Dict[str, Any]]:
    if not DB_FILE.exists():
        return []
    try:
        with open(DB_FILE, "r", encoding="utf-8") as f:
            return json.load(f)
    except Exception as e:
        print(f"[WARN] Error reading database: {e}")
        return []


def save_database(docs: List[Dict[str, Any]]):
    with open(DB_FILE, "w", encoding="utf-8") as f:
        json.dump(docs, f, ensure_ascii=False, indent=2)


def stamp_to_outbox(target: Dict[str, Any]) -> bool:
    """
    Stamps the document's signatures onto its original PDF and writes it to the outbox.
    On success records outboxPdf and isoSignedAt on the document.
    """
    source_name = target.get("sourcePdf") or ""
    input_pdf = next(
        (d / source_name for d in (PROCESSED_DIR, INBOX_DIR) if source_name and (d / source_name).is_file()),
        None
    )
    if input_pdf is None:
        print(f"[ERROR] Source PDF not found for {target.get('id')}")
        return False

    # Hash prefix keeps two estimates of the same visit from overwriting each other
    parts = [target["hn"], target["vn"], (target.get("fileHash") or "")[:12] or target["id"]]
    output_filename = f"cost-estimate-{'-'.join(sanitize_filename(str(p)) for p in parts)}.pdf"
    try:
        if not stamp_signed_pdf(input_pdf, OUTBOX_DIR / output_filename, target):
            return False
    except Exception as e:
        print(f"[ERROR] Stamping failed for {target.get('id')}: {e}")
        return False

    target["outboxPdf"] = output_filename
    target["isoSignedAt"] = datetime.datetime.now().isoformat()
    return True


class UploadRejected(Exception):
    """Uploaded file cannot be accepted. The message is shown to the user."""


def ingest_uploaded_pdf(data: bytes) -> Dict[str, Any]:
    """
    Validates and ingests one PDF uploaded from the web page.
    Unlike the inbox flow, a PDF missing mandatory fields is rejected so the user
    can pick the right file immediately instead of signing an incomplete record.
    """
    if not data.startswith(b"%PDF-"):
        raise UploadRejected("ไฟล์นี้ไม่ใช่ PDF")

    try:
        with pymupdf.open(stream=data, filetype="pdf") as doc:
            if doc.needs_pass:
                raise UploadRejected("ไฟล์ PDF นี้ติดรหัสผ่าน กรุณา Print to PDF จาก iMed ใหม่")
            if not any(page.get_text().strip() for page in doc):
                raise UploadRejected("ไฟล์นี้เป็นภาพสแกน ไม่มีข้อความให้อ่าน กรุณาใช้ไฟล์ Print to PDF จาก iMed")
    except UploadRejected:
        raise
    except Exception as e:
        print(f"[WARN] Unreadable upload: {e}")
        raise UploadRejected("เปิดไฟล์ PDF ไม่ได้ ไฟล์อาจเสียหาย")

    file_hash = hashlib.sha256(data).hexdigest().upper()

    with _upload_lock:
        docs = load_database()
        for d in docs:
            if d.get("fileHash") == file_hash:
                # Unsigned records are re-read, so parser fixes reach documents ingested earlier
                source = PROCESSED_DIR / (d.get("sourcePdf") or "")
                if d.get("status") == "PENDING" and not d.get("signatures") and source.is_file():
                    fresh = parse_imed_pdf(source)
                    if fresh:
                        d["costItems"] = fresh["costItems"]
                        d["costItemsWarning"] = fresh["costItemsWarning"]
                        save_database(docs)
                return {"duplicate": True, "document": d}

        # Server-generated name: the client filename is never used as a path
        pdf_path = PROCESSED_DIR / f"upload-{file_hash[:16]}.pdf"
        pdf_path.write_bytes(data)
        saved = False
        try:
            parsed = parse_imed_pdf(pdf_path)
            if not parsed:
                raise UploadRejected("อ่านข้อมูลจากไฟล์ PDF ไม่ได้")
            if parsed["missingFields"]:
                raise UploadRejected(
                    f"ไม่พบ {', '.join(parsed['missingFields'])} ในไฟล์ กรุณาตรวจสอบว่าเป็นใบประเมินค่ารักษาจาก iMed"
                )
            docs.insert(0, parsed)
            save_database(docs)
            saved = True
        finally:
            if not saved:
                pdf_path.unlink(missing_ok=True)

    return {"duplicate": False, "document": parsed}


def scan_and_ingest_inbox() -> int:
    """
    Scans shared/inbox for PDF files, validates that the file has completed writing,
    extracts digital vector data with PyMuPDF, upserts into database,
    and moves source PDF to shared/processed to avoid reprocessing.
    """
    pdf_files = list(INBOX_DIR.glob("*.pdf"))
    if not pdf_files:
        return 0

    existing_docs = load_database()
    existing_hashes = {d.get("fileHash") for d in existing_docs if d.get("fileHash")}

    ingested_count = 0
    for pdf_path in pdf_files:
        # Atomic file write check: Wait if file is still being written by Windows
        try:
            initial_size = pdf_path.stat().st_size
            time.sleep(0.3)
            if pdf_path.stat().st_size != initial_size:
                print(f"[WAIT] File {pdf_path.name} is still being written...")
                continue
        except Exception:
            continue

        file_hash = calculate_file_hash(pdf_path)
        if file_hash in existing_hashes:
            print(f"[SKIP] File {pdf_path.name} (Hash: {file_hash[:8]}) already processed.")
            # Move to processed
            try:
                dest = PROCESSED_DIR / pdf_path.name
                if dest.exists():
                    dest.unlink()
                pdf_path.rename(dest)
            except Exception:
                pass
            continue

        parsed = parse_imed_pdf(pdf_path)
        if not parsed:
            continue

        existing_docs.insert(0, parsed)
        existing_hashes.add(file_hash)
        ingested_count += 1
        print(f"[INGESTED] HN: {parsed['hn']} | VN: {parsed['vn']} | Status: {parsed['status']} | Total: THB {parsed['totalAmount']:,.2f}")

        # Move to processed
        try:
            dest = PROCESSED_DIR / pdf_path.name
            if dest.exists():
                dest.unlink()
            pdf_path.rename(dest)
        except Exception as mv_err:
            print(f"[WARN] Could not move processed file: {mv_err}")

    if ingested_count > 0:
        save_database(existing_docs)
        print(f"[SUCCESS] Ingested {ingested_count} new documents into database.")

    return ingested_count


# FastAPI application for iPad Station & Web Console
try:
    from fastapi import FastAPI, HTTPException, Body, Request
    from fastapi.concurrency import run_in_threadpool
    from fastapi.middleware.cors import CORSMiddleware
    from fastapi.responses import FileResponse
    from pydantic import BaseModel

    app = FastAPI(
        title="iMed PyMuPDF Ingestion & Stamping Service",
        description="Extracts data from iMed Print-to-PDF files and stamps Apple Pencil signatures (Phase 1)",
        version="1.1.0"
    )

    # Secure CORS configuration
    app.add_middleware(
        CORSMiddleware,
        allow_origins=["*"],  # Internal LAN only
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT"],
        allow_headers=["*"],
    )

    @app.get("/api/health")
    def health():
        return {
            "status": "online",
            "service": "PyMuPDF Ingestion & Stamping Service",
            "hospital": "Bangkok Hospital Siriroj",
            "time": datetime.datetime.now().isoformat()
        }

    @app.get("/api/documents")
    def get_documents():
        return load_database()

    @app.post("/api/documents/upload")
    async def upload_document(request: Request):
        """Receives one PDF as the raw request body (Content-Type: application/pdf)."""
        data = bytearray()
        async for chunk in request.stream():
            data.extend(chunk)
            if len(data) > MAX_UPLOAD_BYTES:
                raise HTTPException(status_code=413, detail="ไฟล์ใหญ่เกิน 20 MB")
        try:
            return await run_in_threadpool(ingest_uploaded_pdf, bytes(data))
        except UploadRejected as e:
            raise HTTPException(status_code=422, detail=str(e))

    @app.get("/api/documents/{doc_id}")
    def get_document(doc_id: str):
        docs = load_database()
        for d in docs:
            if d["id"] == doc_id or d["hn"] == doc_id:
                return d
        raise HTTPException(status_code=404, detail="Document not found")

    @app.put("/api/documents/{doc_id}")
    def update_document(doc_id: str, updates: Dict[str, Any] = Body(...)):
        docs = load_database()
        target = None
        for d in docs:
            if d["id"] == doc_id:
                target = d
                break

        if not target:
            raise HTTPException(status_code=404, detail="Document not found")

        # Update allowed fields
        for field in ["note", "depositAmount", "struckExclusions", "signatures", "signature", "status", "agree1", "agree2"]:
            if field in updates:
                target[field] = updates[field]

        # Saving signatures also produces the signed PDF. If that fails nothing is saved,
        # so a document can never show as SIGNED without a PDF waiting for EDSCare.
        if target.get("status") == "SIGNED" and updates.get("signatures"):
            if not stamp_to_outbox(target):
                raise HTTPException(
                    status_code=500,
                    detail="สร้าง PDF ที่เซ็นแล้วไม่สำเร็จ จึงยังไม่ได้บันทึก หากเปิดไฟล์ PDF นี้อยู่ให้ปิดก่อนแล้วลองใหม่"
                )

        save_database(docs)
        return {"status": "success", "document": target}

    @app.post("/api/documents/{doc_id}/sign-and-stamp")
    def sign_and_stamp(doc_id: str, payload: Dict[str, Any] = Body(...)):
        """
        Receives real signatures and notes from iPad, stamps them onto original PDF,
        saves to \\Outbox, updates status to SIGNED.
        """
        docs = load_database()
        target = None
        for d in docs:
            if d["id"] == doc_id:
                target = d
                break

        if not target:
            raise HTTPException(status_code=404, detail="Document not found")

        # Update document data
        target["note"] = payload.get("note", target.get("note", ""))
        target["depositAmount"] = payload.get("depositAmount", target.get("depositAmount", ""))
        target["struckExclusions"] = payload.get("struckExclusions", target.get("struckExclusions", []))
        target["signatures"] = payload.get("signatures", target.get("signatures", {}))
        target["status"] = "SIGNED"
        target["isoSignedAt"] = datetime.datetime.now().isoformat()

        success = stamp_to_outbox(target)

        save_database(docs)
        return {
            "status": "success",
            "pdfStamped": success,
            "outboxPath": str(OUTBOX_DIR / target["outboxPdf"]) if success else None,
            "document": target
        }

    @app.post("/api/documents/{doc_id}/confirm-edscare")
    def confirm_edscare(doc_id: str, payload: Dict[str, Any] = Body(...)):
        docs = load_database()
        target = None
        for d in docs:
            if d["id"] == doc_id:
                target = d
                break

        if not target:
            raise HTTPException(status_code=404, detail="Document not found")

        now = datetime.datetime.now()
        target["status"] = "EDSCARE_ARCHIVED"
        target["archivedAt"] = now.strftime("%Y-%m-%d %H:%M:%S")
        target["archivedBy"] = payload.get("staffName", "เวชระเบียน รพ.กรุงเทพสิริโรจน์")

        save_database(docs)
        return {"status": "success", "document": target}

    @app.get("/api/documents/{doc_id}/download-pdf")
    def download_pdf(doc_id: str):
        docs = load_database()
        for d in docs:
            if d["id"] == doc_id:
                outbox_name = d.get("outboxPdf")
                if outbox_name:
                    p = OUTBOX_DIR / outbox_name
                    if p.exists():
                        return FileResponse(p, media_type="application/pdf", filename=outbox_name)
        raise HTTPException(status_code=404, detail="Signed PDF not found in Outbox")

except ImportError:
    app = None


if __name__ == "__main__":
    import argparse
    parser = argparse.ArgumentParser(description="PyMuPDF Ingestion & Stamping Service")
    parser.add_argument("--scan", action="store_true", help="Perform a single scan of the inbox folder")
    parser.add_argument("--watch", action="store_true", help="Continuously watch the inbox folder for new PDFs")
    parser.add_argument("--interval", type=int, default=5, help="Polling interval in seconds for --watch")
    parser.add_argument("--serve", action="store_true", help="Start the FastAPI REST server on port 8000")
    args = parser.parse_args()

    print("==========================================================")
    print("  PyMuPDF Ingestion & Stamping Service (Phase 1)")
    print("  Bangkok Hospital Siriroj - Pure Vector PDF Standard")
    print(f"  Inbox Folder    : {INBOX_DIR}")
    print(f"  Processed Folder: {PROCESSED_DIR}")
    print(f"  Outbox Folder   : {OUTBOX_DIR}")
    print(f"  Database File   : {DB_FILE}")
    print("==========================================================")

    if args.serve and app:
        import uvicorn
        print("Starting FastAPI server at http://127.0.0.1:8000 ...")
        scan_and_ingest_inbox()
        uvicorn.run(app, host="0.0.0.0", port=8000)
    elif args.watch:
        print(f"Watching inbox every {args.interval} seconds... (Press Ctrl+C to stop)")
        try:
            while True:
                scan_and_ingest_inbox()
                time.sleep(args.interval)
        except KeyboardInterrupt:
            print("\nIngestion watcher stopped.")
    else:
        count = scan_and_ingest_inbox()
        print(f"Scan complete. Ingested {count} new document(s).")
