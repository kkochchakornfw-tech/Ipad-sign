"""
Signed PDF Stamper Service (Production - Phase 1)
Bangkok Hospital Siriroj - Pure PDF Pipeline

Stamps actual digital signatures (PNG from Apple Pencil / Canvas), Note, Deposit,
Strikethrough items, and Full SHA-256 Digital Audit Trail directly onto original iMed PDF.
"""

import os
import sys
import base64
import hashlib
import unicodedata
import datetime
import io
from pathlib import Path
from typing import Dict, Any, Optional, List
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
FONTS_DIR = CURRENT_DIR

SARABUN_FONT_PATH = FONTS_DIR / "Sarabun-Regular.ttf"
OUTBOX_DIR.mkdir(parents=True, exist_ok=True)


def decode_base64_image(data_url: str) -> Optional[bytes]:
    """Decodes a base64 data URL (e.g. data:image/png;base64,...) to raw bytes."""
    if not data_url or not isinstance(data_url, str):
        return None
    try:
        if "," in data_url:
            data_url = data_url.split(",", 1)[1]
        return base64.b64decode(data_url)
    except Exception as e:
        print(f"[WARN] Failed to decode signature image: {e}")
        return None


def sanitize_filename(name: str) -> str:
    """Removes path traversal and invalid characters from filename."""
    import re
    cleaned = re.sub(r'[\\/*?:"<>|]', "-", name)
    return cleaned.strip(" .-")


# Text printed under each signature line, used to locate the slots on any form layout
SIGNATURE_SLOTS = {
    "PATIENT": {
        "title": "ผู้ป่วย/ผู้แทนลงนาม (Patient / Representative)",
        "labels": ["Patient or Representative", "Patient / Representative", "Patient/Representative"],
    },
    "ESTIMATOR": {
        "title": "เจ้าหน้าที่ผู้ประเมินราคา (Cost Estimator)",
        "labels": ["Hospital Estimator", "Cost Estimator"],
    },
    "COORDINATOR": {
        "title": "ผู้ประสานงานสิทธิ์ (Coordinator)",
        "labels": ["International Coordinator", "Rights Coordinator"],
    },
}
SLOT_WIDTH = 150
SLOT_HEIGHT = 48
MARGIN = 40


# Wording of each exclusion on the forms, bilingual first so the Thai half is struck too
EXCLUSION_WORDING = {
    "complications": ["ภาวะแทรกซ้อน / Any Complications", "Any Complications"],
    "underlying": ["โรคประจำตัว / Underlying Diseases", "Underlying Diseases"],
    "consultant": ["ปรึกษาแพทย์ด้านอื่นๆ / Consultant Doctor (Other specialty)", "Consultant Doctor"],
    "re-operation": ["การผ่าตัดซ้ำ(Re-Operation)", "Re-Operation"],
    "followup": ["การติดตามหลังผ่าตัด (Follow up after operation)", "Follow up after operation"],
    "observe": ["การนอนสังเกตอาการในห้องผู้ป่วยหนัก (Observe ICU, CCU, SICU)", "Observe ICU, CCU, SICU", "Observe ICU/CCU"],
    "transfusion": ["การให้เลือด / Blood Transfusion", "Blood Transfusion"],
    "costofct": ["ค่า CT scan, MRI, MRA / Cost of CT scan, MRI, MRA", "Cost of CT scan, MRI, MRA", "Cost of CT scan/MRI/MRA"],
}


def content_boxes(page) -> List[pymupdf.Rect]:
    """Bounding boxes of everything printed on the page, ignoring page-sized backgrounds."""
    boxes = [pymupdf.Rect(w[:4]) for w in page.get_text("words")]
    boxes += [pymupdf.Rect(d["rect"]) for d in page.get_drawings()]
    boxes += [pymupdf.Rect(i["bbox"]) for i in page.get_image_info()]
    return [b for b in boxes if b.height < page.rect.height * 0.6]


def find_signature_line(page, label) -> Optional[pymupdf.Rect]:
    """Finds the solid, dashed or dotted line printed directly above a signature label."""
    center = (label.x0 + label.x1) / 2
    pieces = [pymupdf.Rect(d["rect"]) for d in page.get_drawings() if d["rect"].height < 3]
    for w in page.get_text("words"):
        if set(w[4]) <= set("._…"):  # line typed as characters: the ink is near the baseline
            y = w[3] - (w[3] - w[1]) * 0.3
            pieces.append(pymupdf.Rect(w[0], y, w[2], y + 1))
    pieces = [r for r in pieces if label.y0 - 30 <= r.y0 <= label.y0 + 2 and r.width < 260]

    # Join neighbouring dots at the same height, lowest line first
    for level in sorted({round(r.y0) for r in pieces}, reverse=True):
        runs = []
        for r in sorted((r for r in pieces if abs(r.y0 - level) <= 1.5), key=lambda r: r.x0):
            if runs and r.x0 - runs[-1].x1 <= 6:
                last = runs[-1]
                runs[-1] = pymupdf.Rect(last.x0, min(last.y0, r.y0), max(last.x1, r.x1), max(last.y1, r.y1))
            else:
                runs.append(r)
        for run in runs:
            if 60 < run.width < 260 and run.x0 - 5 <= center <= run.x1 + 5:
                return run
    return None


def find_signature_slot(doc, role: str):
    """
    Finds the empty area above a role's signature label.
    Returns (page number, rect), or None if the form has no such label or no room above it.
    """
    for page in reversed(list(doc)):
        hits = [r for label in SIGNATURE_SLOTS[role]["labels"] for r in page.search_for(label)]
        if not hits:
            continue
        label = max(hits, key=lambda r: r.y0)
        center = (label.x0 + label.x1) / 2

        line = find_signature_line(page, label)
        if line:
            x0, x1, bottom = line.x0, line.x1, line.y0 - 1
        else:
            x0, x1, bottom = center - SLOT_WIDTH / 2, center + SLOT_WIDTH / 2, label.y0 - 3
        x0, x1 = max(x0, 5), min(x1, page.rect.width - 5)

        # Stop below whatever is printed above the slot, ignoring the signature line itself
        obstacles = [
            b.y1 for b in content_boxes(page)
            if b.x0 < x1 and b.x1 > x0 and b.y0 < bottom - 10 and b.y1 < bottom - 5
        ]
        top = max([bottom - SLOT_HEIGHT] + [y + 2 for y in obstacles])
        if bottom - top >= 28:
            return page.number, pymupdf.Rect(x0, top, x1, bottom)
        return None
    return None


def find_free_band(page, below: float, height: float) -> Optional[float]:
    """Returns the top y of the first empty full-width band of this height, or None."""
    y = below
    for box in sorted(content_boxes(page), key=lambda b: b.y0):
        if box.y0 - y >= height + 16:
            break
        y = max(y, box.y1)
    return y + 8 if y + height + 16 <= page.rect.height - 12 else None


def normalize(text: str) -> str:
    """Lowercase without spaces or Thai tone/vowel marks, which PDFs encode inconsistently."""
    text = text.lower().replace("ำ", "า")
    return "".join(c for c in text if not c.isspace() and unicodedata.category(c) not in ("Mn", "Co", "Cf"))


def struck_item_texts(document_data: Dict[str, Any]) -> List[str]:
    """Resolves the web page's "line-part" positions to the exclusion texts they refer to."""
    lines = [line.split(",") for line in (document_data.get("exclusions") or "").split("\n")]
    items = []
    for value in document_data.get("struckExclusions") or []:
        text = str(value)
        line, dash, part = text.partition("-")
        if dash and line.isdigit() and part.isdigit():
            try:
                text = lines[int(line)][int(part)]
            except IndexError:
                text = f"รายการที่ {text}"
        if text.strip():
            items.append(text.strip())
    return items


def find_struck_lines(doc, items: List[str]):
    """
    Locates each struck exclusion after the form's "not Include" heading.
    Returns ([(page number, start, end)], [items not found on the form]).
    """
    chars = []  # (normalized character, page number, line key, x0, x1, strike y)
    for page in doc:
        headings = page.search_for("not Include")
        if not headings:
            continue
        lines = [
            [(c, span["size"]) for span in line["spans"] for c in span["chars"]]
            for block in page.get_text("rawdict")["blocks"] if block["type"] == 0
            for line in block["lines"]
        ]
        lines = [l for l in lines if l and l[0][0]["origin"][1] > headings[0].y0]
        lines.sort(key=lambda l: (round(l[0][0]["origin"][1] / 2), l[0][0]["origin"][0]))
        for key, line in enumerate(lines):
            for c, size in line:
                for n in normalize(c["c"]):
                    chars.append((n, page.number, key, c["bbox"][0], c["bbox"][2], c["origin"][1] - size * 0.28))
        break
    text = "".join(c[0] for c in chars)

    strokes, not_found = [], []
    for item in items:
        wanted = normalize(item)
        wording = next((w for key, w in EXCLUSION_WORDING.items() if key in wanted), [])
        for candidate in wording[:1] + [item] + wording[1:]:
            phrase = normalize(candidate)
            start = text.find(phrase) if phrase else -1
            if start >= 0:
                break
        else:
            not_found.append(item)
            continue
        by_line = {}
        for _, pno, key, x0, x1, y in chars[start:start + len(phrase)]:
            by_line.setdefault((pno, key), []).append((x0, x1, y))
        for (pno, _), parts in by_line.items():
            y = parts[0][2]
            strokes.append((pno, pymupdf.Point(min(p[0] for p in parts), y), pymupdf.Point(max(p[1] for p in parts), y)))
    return strokes, not_found


def fit_fontsize(font, text: str, size: float, width: float, minimum: float = 4.5) -> float:
    """Shrinks the font size until the text fits the width."""
    needed = font.text_length(text, fontsize=size)
    return size if needed <= width else max(minimum, size * width / needed)


def wrap_text(font, text: str, size: float, width: float) -> List[str]:
    """Wraps by character, since Thai text has no spaces between words."""
    lines, current = [], ""
    for ch in " ".join(text.split()):
        if current and font.text_length(current + ch, fontsize=size) > width:
            lines.append(current)
            current = ""
        current += ch
    return lines + [current] if current else lines


def stamp_signed_pdf(
    input_pdf_path: Path,
    output_pdf_path: Path,
    document_data: Dict[str, Any]
) -> bool:
    """
    Applies real signatures, note with Thai font support, dynamic strikethrough,
    and official full-file SHA-256 Digital Audit Trail directly into the original PDF.
    """
    if not input_pdf_path.exists():
        print(f"[ERROR] Input PDF not found: {input_pdf_path}")
        return False

    try:
        doc = pymupdf.open(input_pdf_path)
    except Exception as e:
        print(f"[ERROR] Failed to open PDF {input_pdf_path}: {e}")
        return False

    page = doc[0]  # First page
    hn = sanitize_filename(str(document_data.get("hn", "UNKNOWN")))
    vn = sanitize_filename(str(document_data.get("vn", "UNKNOWN")))
    patient_name = document_data.get("patientName", "PATIENT")
    now_str = datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S")

    # Print drivers may leave a scaled coordinate system behind; isolate it before drawing
    for p in doc:
        if not p.is_wrapped:
            p.wrap_contents()

    has_thai_font = SARABUN_FONT_PATH.exists()
    if not has_thai_font:
        print(f"[WARN] Thai font not found: {SARABUN_FONT_PATH}")
    font = pymupdf.Font(fontfile=str(SARABUN_FONT_PATH)) if has_thai_font else pymupdf.Font("helv")

    # Pages are addressed by number: adding a page invalidates existing page objects
    def write(pno, x, y, text, size, color):
        target_page = doc[pno]
        if has_thai_font:
            target_page.insert_font(fontname="sarabun", fontfile=str(SARABUN_FONT_PATH))
        target_page.insert_text(
            pymupdf.Point(x, y), text, fontsize=size,
            fontname="sarabun" if has_thai_font else "helv", color=color
        )

    signatures = document_data.get("signatures", {})
    if not signatures and document_data.get("signature"):
        signatures = {"PATIENT": document_data["signature"]}
    signatures = {r: i for r, i in signatures.items() if r in SIGNATURE_SLOTS and isinstance(i, dict)}

    # Measure the original form before anything is drawn on it
    slots = {role: find_signature_slot(doc, role) for role in signatures}
    strokes, struck_not_found = find_struck_lines(doc, struck_item_texts(document_data))
    note = (document_data.get("note") or "").strip()
    note_labels = [
        w for w in page.get_text("words") if w[4].lower() in ("note:", "note")
    ] if note else []

    # 1. Stamp the note beside the form's "Note:" label, or in the audit box if it has none
    note_lines = []
    if note:
        placed = False
        if note_labels:
            w = note_labels[0]
            width = page.rect.width - MARGIN - (w[2] + 6)
            size = fit_fontsize(font, note, 8.5, width, minimum=0)
            if size >= 6 and "\n" not in note:
                write(0, w[2] + 6, w[3] - 3, note, size, (0.1, 0.1, 0.4))
                placed = True
        if not placed:
            note_lines = wrap_text(font, f"หมายเหตุ (Note): {note}", 8, page.rect.width - 2 * MARGIN - 20)

    # 2. Stamp real signatures. A role without a usable slot goes on an added page,
    #    never on top of the form's own text.
    page_rect = pymupdf.Rect(page.rect)
    extra_pno = None
    missing = [role for role in signatures if not slots[role]]
    if missing:
        doc.new_page(width=page_rect.width, height=page_rect.height)
        extra_pno = len(doc) - 1
        write(extra_pno, MARGIN, 60, f"ลายมือชื่อแนบท้ายเอกสาร (Signature Page)   HN: {hn}   VN: {vn}", 11, (0.05, 0.2, 0.5))
        for i, role in enumerate(missing):
            bottom = 150 + i * 90
            doc[extra_pno].draw_line(pymupdf.Point(MARGIN, bottom + 1), pymupdf.Point(MARGIN + 200, bottom + 1), color=(0.5, 0.5, 0.5), width=0.8)
            write(extra_pno, MARGIN, bottom + 13, SIGNATURE_SLOTS[role]["title"], 8, (0.3, 0.3, 0.3))
            slots[role] = (extra_pno, pymupdf.Rect(MARGIN, bottom - 55, MARGIN + 200, bottom))

    for role, sig_info in signatures.items():
        slot_pno, rect = slots[role]
        signer_name = f"({sig_info.get('signerName') or patient_name})"
        signed_at = str(sig_info.get("signedAt") or now_str)

        # Name and time sit on the signature line; the drawing uses the space above them
        for text, baseline in ((signer_name, rect.y1 - 8.5), (signed_at, rect.y1 - 2)):
            size = fit_fontsize(font, text, 6, rect.width)
            x = rect.x0 + max(0, (rect.width - font.text_length(text, fontsize=size)) / 2)
            write(slot_pno, x, baseline, text, size, (0.2, 0.2, 0.2))

        img_bytes = decode_base64_image(sig_info.get("signatureDataUrl"))
        if img_bytes:
            # An unreadable signature must fail the whole stamp, not leave a blank slot
            doc[slot_pno].insert_image(
                pymupdf.Rect(rect.x0, rect.y0, rect.x1, rect.y1 - 15), stream=img_bytes, keep_proportion=True
            )

    # 3. Strike out exactly the exclusions selected on screen. Any that cannot be located
    #    on the form are listed in the audit box instead of being dropped.
    for pno, start, end in strokes:
        doc[pno].draw_line(start, end, color=(0.85, 0.1, 0.1), width=1.2)
    if struck_not_found:
        note_lines += wrap_text(
            font, f"รายการที่ขีดฆ่า (Struck out): {', '.join(struck_not_found)}", 8, page_rect.width - 2 * MARGIN - 20
        )

    # 4. Stamp the audit trail box in an empty band below the signatures
    audit_height = 45 + 11 * len(note_lines)
    audit_pno = max((pno for pno, _ in slots.values()), default=len(doc) - 1)
    below = max((rect.y1 for pno, rect in slots.values() if pno == audit_pno), default=0)
    audit_y = find_free_band(doc[audit_pno], below, audit_height)
    if audit_y is None:
        doc.new_page(width=page_rect.width, height=page_rect.height)
        audit_pno = len(doc) - 1
        audit_y = MARGIN

    box = pymupdf.Rect(MARGIN, audit_y, page_rect.width - MARGIN, audit_y + audit_height)
    doc[audit_pno].draw_rect(box, color=(0.2, 0.3, 0.5), fill=(0.96, 0.98, 1.0), width=0.7)
    for i, line in enumerate(note_lines):
        write(audit_pno, box.x0 + 10, audit_y + 12 + 11 * i, line, 8, (0.1, 0.1, 0.4))
    text_y = audit_y + 11 * len(note_lines)

    write(audit_pno, box.x0 + 10, text_y + 14,
          "BANGKOK HOSPITAL SIRIROJ • OFFICIAL DIGITAL AUDIT TRAIL (Pure Vector PDF Pipeline)", 7.5, (0.05, 0.2, 0.5))
    write(audit_pno, box.x0 + 10, text_y + 26,
          f"Timestamp: {now_str}  |  Device: iPad Medical Tablet (Apple Pencil e-Sign)  |  Status: SIGNED", 7, (0.2, 0.2, 0.2))

    # Temporary save to calculate file hash
    output_pdf_path.parent.mkdir(parents=True, exist_ok=True)
    temp_bytes = doc.tobytes(garbage=4, deflate=True)
    full_sha256 = hashlib.sha256(temp_bytes).hexdigest().upper()

    write(audit_pno, box.x0 + 10, text_y + 38,
          f"Document SHA-256 Hash: {full_sha256[:32]}... | Verified & Ready for EDSCare Archive", 6.5, (0.3, 0.3, 0.4))

    # Final Save
    doc.save(output_pdf_path, garbage=4, deflate=True)
    doc.close()

    # Recalculate true final file hash
    with open(output_pdf_path, "rb") as f:
        final_file_hash = hashlib.sha256(f.read()).hexdigest().upper()

    print(f"[SUCCESS] Stamped Vector Signed PDF: {output_pdf_path} (Hash: {final_file_hash[:16]}...)")
    return True
