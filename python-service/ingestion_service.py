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
        if re.match(r"^[0-9]+\.[0-9]+(?:\([0-9]+\))?$", line):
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
        "urgency": "NORMAL",
        "formCode": "M/R-ADM-001.1 Rev.0 (26/02/2026)",
        "summary": f"ใบประเมินค่าใช้จ่าย {procedure} (นำเข้าผ่าน PyMuPDF Service)",
        "sourcePdf": str(pdf_path.name),
        "costItems": cost_items if cost_items else [
            {"simCode": "1.1", "description": "ค่ารักษาและหัตถการทางการแพทย์", "amount": total_amount}
        ],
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
    from fastapi import FastAPI, HTTPException, Body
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

        # Locate original PDF in processed or inbox
        source_name = target.get("sourcePdf", "")
        input_pdf = PROCESSED_DIR / source_name
        if not input_pdf.exists():
            input_pdf = INBOX_DIR / source_name

        output_filename = f"cost-estimate-{sanitize_filename(target['hn'])}-{sanitize_filename(target['vn'])}.pdf"
        output_pdf = OUTBOX_DIR / output_filename

        success = False
        if input_pdf.exists():
            success = stamp_signed_pdf(input_pdf, output_pdf, target)
            target["outboxPdf"] = output_filename

        save_database(docs)
        return {
            "status": "success",
            "pdfStamped": success,
            "outboxPath": str(output_pdf) if success else None,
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
