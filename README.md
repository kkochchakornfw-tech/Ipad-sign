# ระบบเซ็นเอกสารดิจิทัลบน iPad (iPad Document e-Sign Pipeline)
### โรงพยาบาลกรุงเทพสิริโรจน์ (Bangkok Hospital Siriroj)

ระบบจัดการและลงลายมือชื่อดิจิทัลทางการแพทย์ผ่าน iPad เชื่อมโยงระบบโรงพยาบาล **iMed (HIS)** และ **EDSCare (EHR Archive)** ด้วยมาตรฐาน **Pure PDF Pipeline (Phase 1)**

---

## 🚀 สรุปงานเฟส 1 (Phase 1 Implemented Features)

1. **Pure PDF Pipeline (ตัด JPEG ออก 100%):**
   - ข้อความและตารางคมชัดระดับ Vector สำหรับมาตรฐานเวชระเบียน
   - ขนาดไฟล์เล็กมาก (~14–300 KB) ประหยัดพื้นที่จัดเก็บเวชระเบียนของโรงพยาบาล
   - ส่งออกเอกสาร Signed PDF สู่โฟลเดอร์ `\Outbox` พร้อมฝัง **Audit Trail** ลายเซ็นตามกฎหมาย

2. **Python Ingestion Service (PyMuPDF):**
   - โฟลเดอร์ `python-service/` พร้อมระบบสแกน `shared/inbox/` สำหรับไฟล์ Print-to-PDF จาก iMed
   - สกัดข้อความดิจิทัล 100% ด้วย PyMuPDF (HN, VN, ชื่อผู้ป่วย, ตารางค่ารักษา, ยอดรวมประเมิน) ไร้ความเพี้ยนจาก OCR
   - คำนวณยอดเงินมัดจำ 80% ให้อัตโนมัติ และบันทึกลงฐานข้อมูลสถานะ `PENDING`
   - มีสคริปต์ `generate_sample_imed_pdf.py` และ `sign_pdf_stamper.py` สำหรับทดสอบครบวงจร

3. **หน้ารายการเอกสารบน iPad (Document List & History):**
   - **ตัวกรองวันที่:** ค่าเริ่มต้นแสดงเฉพาะ **"วันนี้ (Today)"** และเลือกดูย้อนหลัง (เมื่อวาน, 7 วัน, กำหนดช่วงวันที่เอง, ทั้งหมด)
   - **สถานะ 3 ระดับ:**
     - 🟡 `PENDING` (รอลงนามบน iPad)
     - 🔵 `SIGNED` (เซ็นแล้ว - รอเข้า EDSCare)
     - 🟢 `EDSCARE_ARCHIVED` (นำเข้า EDSCare แล้ว)
   - **แถบแจ้งเตือนอัจฉริยะ (Alert Banners):**
     - แถบเหลืองเตือนเอกสารเซ็นเสร็จค้างเกิน 2 ชั่วโมง
     - แถบแดงเตือนเอกสารตกค้างข้ามวัน (Overdue)
   - **ปุ่มยืนยันเข้า EDSCare:** กดบันทึกชื่อเจ้าหน้าที่และเวลาที่นำเข้าไฟล์เสร็จสิ้น

4. **การทำงานบน iPad (iPad Touch & Apple Pencil Optimized):**
   - ช่องพิมพ์ / เขียนลายมือ Note (หมายเหตุ)
   - ช่องยอดเงินมัดจำ คำนวณ 80% ให้อัตโนมัติ พร้อมปุ่มคำนวณใหม่
   - ข้อความขีดฆ่า (This Estimate not Include) แตะเพื่อเปิด/ปิดขีดฆ่าแบบเรียลไทม์
   - ช่องเซ็น 3 ช่อง (ผู้ป่วย, เจ้าหน้าที่ประเมินราคา, ผู้ประสานงานสิทธิ์)
   - ปุ่ม `[ 💾 บันทึกเอกสาร (Save PDF) ]` ชัดเจน ไม่ Auto-save เพื่อให้ตรวจทานก่อน
   - ระบบเตือน Exit Confirmation ป้องกันการออกจากหน้าโดยไม่บันทึกข้อมูล

---

## 🔌 คู่มือสำหรับ "พี่เล็ก" และทีมไอที (Integration Guide)

### ข้อมูลจะเข้ามาในระบบอย่างไร? (2 ช่องทาง):
1. **ช่องทางที่ 1: Shared Folder Ingestion (วิธีหลัก - ไม่ต้องแก้โค้ดระบบ iMed เลย):**
   - จนท. หน้างานสั่ง **Print to PDF** จาก iMed บันทึกลง Network Shared Folder (เช่น `\\shared\inbox\`)
   - Python Ingestion Service (`PyMuPDF`) ตรวจพบไฟล์ใหม่ สกัดข้อความดิจิทัล 100% บันทึกลง Database สถานะ `PENDING`
   - หน้าจอ iPad จะแสดงรายการขึ้นมาให้เซ็นทันที
2. **ช่องทางที่ 2: Direct REST API (กรณี iMed สะดวกยิง API เข้ามาตรงๆ):**
   - ยิง `POST /api/documents` พร้อม JSON ข้อมูลคนไข้และค่ารักษา
   - ใน `src/services/imedService.js` สามารถเปิด `USE_REAL_IMED_API = true` เพื่อเชื่อมต่อไปยัง API Endpoint ของ รพ. ได้ทันที

*(อ่านรายละเอียดฉบับเต็มและ Mermaid Diagram ได้ที่ [INTEGRATION_PLAN.md](file:///d:/ipad-document-sign/INTEGRATION_PLAN.md#11-วิธีการและช่องทางนำข้อมูลเข้าสู่ระบบ-data-ingestion-mechanisms))*

### โครงสร้างโฟลเดอร์ Python Service:
- `python-service/shared/inbox/`: จุดรับไฟล์ Print to PDF จาก iMed
- `python-service/shared/outbox/`: จุดรอไฟล์ Signed PDF สำหรับโปรแกรม EDSCare
- `python-service/shared/archived/`: จุดเก็บไฟล์ที่เข้า EDSCare แล้ว

### คำสั่งรัน Python Ingestion Service:
```bash
# 1. สร้างไฟล์ตัวอย่างจำลองจาก iMed
python python-service/generate_sample_imed_pdf.py

# 2. สแกนและดึงข้อมูลเข้าสู่ระบบ
python python-service/ingestion_service.py --scan

# 3. รันเป็น Background Service ตรวจจับโฟลเดอร์อัตโนมัติ
python python-service/ingestion_service.py --watch --interval 5
```

---

## 💻 วิธีการรัน Frontend บน iPad & คอมพิวเตอร์

1. รันบนเครื่องคอมพิวเตอร์: `npm run dev`
2. เชื่อมต่อ iPad เข้ากับ Wi-Fi เดียวกัน
3. เปิดเบราว์เซอร์ **Safari บน iPad** แล้วพิมพ์ URL ที่แสดงใน Terminal (เช่น `http://192.168.1.XX:5173`)
