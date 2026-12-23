# Python Ingestion Service (Pure PDF Pipeline)
### โรงพยาบาลกรุงเทพศิริโรจน์ (Bangkok Hospital Siriroj)

บริการดึงข้อมูลเอกสารเวชระเบียนดิจิทัลจากไฟล์ PDF ที่สั่งพิมพ์จากระบบ iMed (Print to PDF) ด้วย **PyMuPDF (100% Digital Vector Text Extraction - No OCR Loss)** พร้อมระบบประทับลายมือชื่อดิจิทัลและ Audit Trail สำหรับส่งต่อไปยัง **EDSCare**

---

## 📂 โครงสร้างโฟลเดอร์แชร์ (Shared Folders)

```
python-service/
├── shared/
│   ├── inbox/       # 📥 จุดรับไฟล์: เจ้าหน้าที่สั่ง "Print to PDF" จาก iMed มาลงที่นี่
│   ├── outbox/      # 📤 จุดส่งออก: ไฟล์ Signed PDF พร้อมลายเซ็นและ Audit Trail รอเข้า EDSCare
│   ├── archived/    # 🗄️ ปลายทาง: เอกสารที่เจ้าหน้าที่นำเข้า EDSCare เรียบร้อยแล้ว
│   └── documents.json # 🗄️ ฐานข้อมูลจำลอง (e-Sign Database)
├── generate_sample_imed_pdf.py # สคริปต์สร้างไฟล์ PDF ตัวอย่างจำลองจาก iMed
├── ingestion_service.py       # ระบบตรวจจับและดึงข้อมูลดิจิทัล (PyMuPDF Engine + REST API)
└── sign_pdf_stamper.py        # ระบบประทับลายเซ็นเวกเตอร์และ Audit Trail ลง PDF
```

---

## 🚀 วิธีการทดสอบและรันระบบ

### 0. ติดตั้งแพ็กเกจ (ครั้งแรกครั้งเดียว)
```bash
python -m pip install -r python-service/requirements.txt
```

### 1. สร้างไฟล์ PDF ตัวอย่างจาก iMed เข้าสู่โฟลเดอร์ `inbox/`
```bash
python python-service/generate_sample_imed_pdf.py
```
สคริปต์จะสร้างไฟล์ PDF เวกเตอร์ความละเอียดสูงจำลองแบบฟอร์มประเมินค่ารักษาของโรงพยาบาลกรุงเทพศิริโรจน์ลงใน `python-service/shared/inbox/`

### 2. สแกนและดึงข้อมูลด้วย PyMuPDF (Single Scan)
```bash
python python-service/ingestion_service.py --scan
```
PyMuPDF จะอ่าน Text Vector โดยตรง สกัด HN, VN, ชื่อผู้ป่วย, ตารางรายการค่ารักษา, ยอดรวมประเมิน, และคำนวณยอดเงินมัดจำ 80% บันทึกลง `documents.json` สถานะ `PENDING`

### 3. รันเป็น Background Daemon ตรวจจับไฟล์อัตโนมัติ (Watch Mode)
```bash
python python-service/ingestion_service.py --watch --interval 5
```
ระบบจะสแกนโฟลเดอร์ `shared/inbox/` ทุกๆ 5 วินาที เมื่อมีไฟล์ PDF ใหม่ถูกสั่ง Print มาจาก iMed ระบบจะดึงข้อมูลขึ้นหน้าจอ iPad ทันทีโดยไม่ต้องคีย์ข้อมูลซ้ำ

### 4. รันเป็น REST API Service (FastAPI)
```bash
python python-service/ingestion_service.py --serve
```
เปิดใช้งาน REST API บนพอร์ต `8000`:
- `GET /api/documents`: ดึงรายการเอกสารทั้งหมด
- `POST /api/documents/upload`: อัปโหลด PDF จาก iMed (ส่งไฟล์เป็น raw body, สูงสุด 20 MB) ใช้โดยปุ่ม "อัปโหลด PDF จาก iMed" บนหน้าเว็บ
- `GET /api/documents/{id}`: ดึงรายละเอียดเอกสาร
- `POST /api/scan`: สั่งสแกน inbox ทันที
- `GET /api/health`: ตรวจสอบสถานะการทำงาน

### 5. ทดสอบสร้าง Signed PDF ลง `outbox/`
```bash
python python-service/sign_pdf_stamper.py
```
ทำการฝังลายมือชื่อดิจิทัล, หมายเหตุ, ขีดฆ่ารายการไม่คุ้มครอง, และกล่อง **Official Digital Audit Trail (SHA-256 Checksum)** ขนาดไฟล์ประมาณ 14 KB สำหรับนำเข้าสู่ระบบ EDSCare ต่อไป
