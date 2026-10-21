/**
 * Mock Data for Hospital Documents in iMed
 * Representing documents waiting for digital signature on iPad
 * Hospital: โรงพยาบาลกรุงเทพสิริโรจน์ (Bangkok Hospital Siriroj)
 * Pure PDF Pipeline & EDSCare Integration Flow (Phase 1)
 */

// Helper to format date strings
function formatDateString(date) {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const min = String(date.getMinutes()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd} ${hh}:${min}`;
}

function formatThaiDate(date) {
  return date.toLocaleDateString('th-TH', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

// Sample SVG signature for mock signed state
const SAMPLE_PATIENT_SIG = "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='240' height='90' viewBox='0 0 240 90'><path d='M20 50 Q 50 15, 80 55 T 140 40 T 190 60 Q 210 20, 220 45' stroke='%231e3a8a' stroke-width='3' fill='none' stroke-linecap='round'/></svg>";
const SAMPLE_STAFF_SIG = "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='240' height='90' viewBox='0 0 240 90'><path d='M30 60 Q 60 20, 100 50 T 170 35 Q 200 55, 215 30' stroke='%23047857' stroke-width='2.5' fill='none' stroke-linecap='round'/></svg>";

export function generateInitialMockDocuments() {
  const now = new Date();

  // Document 1: Today, 45 minutes ago - PENDING (รอลงนาม)
  const d1Created = new Date(now.getTime() - 45 * 60 * 1000);

  // Document 2: Today, 1 hour ago - SIGNED (เซ็นแล้ว 25 นาทีที่แล้ว, รอเข้า EDSCare < 2 ชม.)
  const d2Created = new Date(now.getTime() - 70 * 60 * 1000);
  const d2Signed = new Date(now.getTime() - 25 * 60 * 1000);

  // Document 3: Today, 3.5 hours ago - SIGNED (เซ็นแล้ว 2.5 ชม. ที่แล้ว -> เตือนเกิน 2 ชม.!)
  const d3Created = new Date(now.getTime() - 210 * 60 * 1000);
  const d3Signed = new Date(now.getTime() - 150 * 60 * 1000);

  // Document 4: Yesterday, 16:30 - PENDING (เอกสารค้างข้ามวัน Overdue!)
  const d4Created = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 16, 30);

  // Document 5: Yesterday, 14:00 - EDSCARE_ARCHIVED (นำเข้า EDSCare สมบูรณ์)
  const d5Created = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 14, 0);
  const d5Signed = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 14, 40);
  const d5Archived = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 15, 10);

  return [
    {
      id: "DOC-2026-001",
      hn: "67-26-025897",
      vn: "067-26-169871",
      patientName: "MR. JOE MOZES WATSON BROOKS",
      patientAge: 34,
      patientGender: "Male",
      idCard: "Passport: UK987654",
      rights: "Self Pay (International)",
      department: "แผนกศัลยกรรม (Surgery Clinic)",
      room: "OPD ห้องตรวจ 3",
      attendingPhysician: "นพ. สมชาย รักษาดี",
      
      patientDOB: "05 ธ.ค. 2534",
      patientAgeDetail: "34 Y 10 M 8 D",
      allergies: "ไม่พบประวัติแพ้ยา (NKDA)",
      patientPhoto: null, 
      
      preAuthorizeRef: "R26-002190",
      diagnosis: "Infected sebaceous cyst",
      procedure: "I&D (Incision and Drainage)",
      admitType: "OPD Procedure",
      los: "0 วัน",
      anesthesia: "Local Anesthesia",
      orDate: formatDateString(now).split(' ')[0],
      
      documentType: "แบบฟอร์มประเมินค่ารักษาพยาบาล (Medical Treatment Cost Estimate)",
      documentCategory: "COST_ESTIMATE",
      createdDate: formatDateString(d1Created),
      isoCreatedAt: d1Created.toISOString(),
      status: "PENDING",
      urgency: "NORMAL",
      formCode: "M/R-ADM-001.1 Rev.0 (26/02/2026)",
      summary: "ใบประเมินค่าใช้จ่ายหัตถการ I&D สำหรับผู้ป่วยต่างชาติ",
      
      costItems: [
        { simCode: "1.1(1)", description: "ค่ายาและสารอาหารทางหลอดเลือด(1)", amount: 1200 },
        { simCode: "1.2.1(1)", description: "บัญชีเวชภัณฑ์ 1 (1)", amount: 2500 },
        { simCode: "1.14", description: "ค่าบริการทางการพยาบาล-ผดุงครรภ์", amount: 100 },
        { simCode: "1.29(3)", description: "ค่าผู้ประกอบวิชาชีพเวชกรรม ทำศัลยกรรมและหัตถการ(3)", amount: 2500 },
        { simCode: "2.8", description: "ค่าบริการอื่นๆ ของสถานพยาบาล", amount: 200 },
      ],
      totalAmount: 6500,
      depositPercent: 80,
      depositAmount: "5,200.00",
      note: "ผู้ป่วยแจ้งสะดวกชำระเป็นเงินสด หรือสแกน QR Code",
      struckExclusions: ["การให้เลือด / Blood Transfusion", "ค่า CT scan, MRI, MRA / Cost of CT scan, MRI, MRA"],
      
      agreementText1: "ข้าพเจ้าทราบดีว่าค่ารักษาพยาบาลนี้เป็นราคาประมาณเท่านั้น ซึ่งค่ารักษาพยาบาลที่เกิดขึ้นจริงอาจมีการเปลี่ยนแปลงได้ขึ้นอยู่กับระยะเวลา\nที่พักรักษาตัวในโรงพยาบาล และการตรวจเพิ่มเติมอื่นๆ / I understand that this estimated cost is provided as a guide and that\nthe final cost is likely to vary depending on the length of stay in hospital\nwhilst receiving treatments and other special investigations\nnot originally estimated.",
      agreementText2: "ข้าพเจ้ายินยอมชำระเงินเต็มจำนวนในกรณีที่บริษัทประกันปฏิเสธความคุ้มครองค่ารักษาพยาบาลในครั้งนี้ /\nI also accept that in the case where my/his/her insurance company refuses coverage, I promise to pay the full expenses upon\ndischarge.",
      
      exclusions: "ภาวะแทรกซ้อน / Any Complications, โรคประจำตัว / Underlying Diseases, ปรึกษาแพทย์ด้านอื่นๆ / Consultant Doctor (Other specialty), \nการผ่าตัดซ้ำ(Re-Operation), การติดตามหลังผ่าตัด (Follow up after operation), การนอนสังเกตอาการในห้องผู้ป่วยหนัก (Observe ICU, CCU, SICU), \nการให้เลือด / Blood Transfusion, ค่า CT scan, MRI, MRA / Cost of CT scan, MRI, MRA การตรวจวินิจฉัยเพิ่มเติม (Other special investigation)",
      
      signature: null,
      signatures: {},
      validDays: 30
    },
    {
      id: "DOC-2026-002",
      hn: "67-26-031120",
      vn: "067-26-174092",
      patientName: "นางสมศรี รักษ์ดี",
      patientAge: 52,
      patientGender: "Female",
      idCard: "1-8499-00123-45-1",
      rights: "บริษัทประกันชีวิต (AIA Health Happy)",
      department: "ศูนย์ศัลยกรรมผ่าตัดผ่านกล้อง (MIS Clinic)",
      room: "IPD ชั้น 5 Ward A",
      attendingPhysician: "นพ. กิตติพงษ์ วิริยะสกุล",
      
      patientDOB: "14 พ.ค. 2517",
      patientAgeDetail: "52 Y 4 M 18 D",
      allergies: "แพ้ยา Penicillin (ผื่นคัน)",
      patientPhoto: null, 
      
      preAuthorizeRef: "AIA-2026-90412",
      diagnosis: "Symptomatic Gallstones (K80.2)",
      procedure: "Laparoscopic Cholecystectomy (ผ่าตัดนิ่วในถุงน้ำดีผ่านกล้อง)",
      admitType: "IPD Elective",
      los: "2 คืน 3 วัน",
      anesthesia: "General Anesthesia (ดมยาสลบ)",
      orDate: formatDateString(now).split(' ')[0],
      
      documentType: "แบบฟอร์มประเมินค่ารักษาพยาบาล (Medical Treatment Cost Estimate)",
      documentCategory: "COST_ESTIMATE",
      createdDate: formatDateString(d2Created),
      isoCreatedAt: d2Created.toISOString(),
      status: "SIGNED",
      urgency: "HIGH",
      formCode: "M/R-ADM-001.1 Rev.0 (26/02/2026)",
      summary: "ผ่าตัดนิ่วในถุงน้ำดีผ่านกล้อง รอส่งเข้า EDSCare",
      
      costItems: [
        { simCode: "1.1(1)", description: "ค่ายาและสารอาหารทางหลอดเลือด", amount: 18000 },
        { simCode: "1.2.1(1)", description: "ค่าห้องผ่าตัดและอุปกรณ์ผ่าตัดผ่านกล้อง", amount: 45000 },
        { simCode: "1.14", description: "ค่าห้องพักผู้ป่วยเดี่ยวพิเศษ (2 คืน)", amount: 14000 },
        { simCode: "1.29(3)", description: "ค่าธรรมเนียมแพทย์ผ่าตัดและวิสัญญีแพทย์", amount: 38000 },
        { simCode: "2.8", description: "ค่าตรวจทางห้องปฏิบัติการและพยาธิ", amount: 5000 },
      ],
      totalAmount: 120000,
      depositPercent: 80,
      depositAmount: "96,000.00",
      note: "ผู้ป่วยมีสิทธิ์ประกันวงเงินเบิกได้ 100,000 บาท ส่วนเกินวางมัดจำเงินสด",
      struckExclusions: ["โรคประจำตัว / Underlying Diseases"],
      
      agreementText1: "ข้าพเจ้าทราบดีว่าค่ารักษาพยาบาลนี้เป็นราคาประมาณเท่านั้น ซึ่งค่ารักษาพยาบาลที่เกิดขึ้นจริงอาจมีการเปลี่ยนแปลงได้ขึ้นอยู่กับระยะเวลา...",
      agreementText2: "ข้าพเจ้ายินยอมชำระเงินเต็มจำนวนในกรณีที่บริษัทประกันปฏิเสธความคุ้มครอง...",
      exclusions: "ภาวะแทรกซ้อน / Any Complications, โรคประจำตัว / Underlying Diseases, ปรึกษาแพทย์ด้านอื่นๆ / Consultant Doctor (Other specialty), การผ่าตัดซ้ำ(Re-Operation), การติดตามหลังผ่าตัด (Follow up after operation), การนอนสังเกตอาการในห้องผู้ป่วยหนัก (Observe ICU, CCU, SICU), การให้เลือด / Blood Transfusion, ค่า CT scan, MRI, MRA / Cost of CT scan, MRI, MRA",
      
      signature: {
        signerName: "นางสมศรี รักษ์ดี",
        relationship: "ผู้ป่วย",
        signatureDataUrl: SAMPLE_PATIENT_SIG,
        signedAt: formatThaiDate(d2Signed),
        isoTimestamp: d2Signed.toISOString(),
        witnessName: "พว. ศิริพร พิทักษ์พงศ์ (RN)",
        deviceInfo: "iPad Pro 11-inch (iPadOS)",
        verifiedStatus: "DIGITALLY_SIGNED"
      },
      signatures: {
        PATIENT: {
          signerName: "นางสมศรี รักษ์ดี",
          relationship: "ผู้ป่วย",
          signatureDataUrl: SAMPLE_PATIENT_SIG,
          signedAt: formatThaiDate(d2Signed),
          isoTimestamp: d2Signed.toISOString(),
          witnessName: "พว. ศิริพร พิทักษ์พงศ์ (RN)",
          deviceInfo: "iPad Pro 11-inch (iPadOS)",
          verifiedStatus: "DIGITALLY_SIGNED"
        },
        ESTIMATOR: {
          signerName: "คุณกิตติศักดิ์ เจริญดี",
          relationship: "เจ้าหน้าที่ประเมินราคา",
          signatureDataUrl: SAMPLE_STAFF_SIG,
          signedAt: formatThaiDate(d2Signed),
          isoTimestamp: d2Signed.toISOString(),
          deviceInfo: "iPad Pro 11-inch (iPadOS)"
        }
      },
      validDays: 30
    },
    {
      id: "DOC-2026-003",
      hn: "67-26-018944",
      vn: "067-26-160321",
      patientName: "MR. ALEXANDER SMITH",
      patientAge: 45,
      patientGender: "Male",
      idCard: "Passport: US55418290",
      rights: "Allianz Global Assistance",
      department: "แผนกศัลยกรรม (Surgery Clinic)",
      room: "IPD ชั้น 4",
      attendingPhysician: "นพ. ธีรเดช วงศ์วัฒนา",
      
      patientDOB: "22 ส.ค. 2524",
      patientAgeDetail: "45 Y 2 M 10 D",
      allergies: "ไม่พบประวัติแพ้ยา",
      patientPhoto: null, 
      
      preAuthorizeRef: "AG-TH-26-118",
      diagnosis: "Inguinal Hernia (K40.9)",
      procedure: "Herniorrhaphy with Mesh Repair (ผ่าตัดไส้เลื่อนขาหนีบ)",
      admitType: "IPD Day Surgery",
      los: "1 คืน",
      anesthesia: "Spinal Block (บล็อกหลัง)",
      orDate: formatDateString(now).split(' ')[0],
      
      documentType: "แบบฟอร์มประเมินค่ารักษาพยาบาล (Medical Treatment Cost Estimate)",
      documentCategory: "COST_ESTIMATE",
      createdDate: formatDateString(d3Created),
      isoCreatedAt: d3Created.toISOString(),
      status: "SIGNED", // SIGNED > 2 hours ago -> TRIGGERS 2-HOUR WARNING!
      urgency: "MEDIUM",
      formCode: "M/R-ADM-001.1 Rev.0 (26/02/2026)",
      summary: "เซ็นเสร็จแล้วค้างเกิน 2 ชม. รอเจ้าหน้าที่กดนำเข้า EDSCare",
      
      costItems: [
        { simCode: "1.1(1)", description: "ค่ายาและสารน้ำ", amount: 6000 },
        { simCode: "1.2.1(1)", description: "ตาข่ายสังเคราะห์ Prolene Mesh และเวชภัณฑ์", amount: 15000 },
        { simCode: "1.14", description: "ค่าห้องพักผู้ป่วยและพยาบาล", amount: 7000 },
        { simCode: "1.29(3)", description: "ค่าแพทย์ผ่าตัดและวิสัญญีแพทย์", amount: 18000 },
        { simCode: "2.8", description: "ค่าบริการโรงพยาบาล", amount: 2000 },
      ],
      totalAmount: 48000,
      depositPercent: 80,
      depositAmount: "38,400.00",
      note: "ผู้ป่วยชำระเงินมัดจำผ่านบัตรเครดิต Visa เสร็จสิ้น",
      struckExclusions: ["การให้เลือด / Blood Transfusion"],
      
      agreementText1: "ข้าพเจ้าทราบดีว่าค่ารักษาพยาบาลนี้เป็นราคาประมาณเท่านั้น...",
      agreementText2: "ข้าพเจ้ายินยอมชำระเงินเต็มจำนวนในกรณีที่บริษัทประกันปฏิเสธความคุ้มครอง...",
      exclusions: "ภาวะแทรกซ้อน / Any Complications, โรคประจำตัว / Underlying Diseases, ปรึกษาแพทย์ด้านอื่นๆ / Consultant Doctor (Other specialty), การผ่าตัดซ้ำ(Re-Operation), การติดตามหลังผ่าตัด (Follow up after operation), การนอนสังเกตอาการในห้องผู้ป่วยหนัก (Observe ICU, CCU, SICU), การให้เลือด / Blood Transfusion, ค่า CT scan, MRI, MRA / Cost of CT scan, MRI, MRA",
      
      signature: {
        signerName: "MR. ALEXANDER SMITH",
        relationship: "ผู้ป่วย",
        signatureDataUrl: SAMPLE_PATIENT_SIG,
        signedAt: formatThaiDate(d3Signed),
        isoTimestamp: d3Signed.toISOString(),
        witnessName: "พว. สุภาพร (RN)",
        deviceInfo: "iPad Mini Workstation",
        verifiedStatus: "DIGITALLY_SIGNED"
      },
      signatures: {
        PATIENT: {
          signerName: "MR. ALEXANDER SMITH",
          relationship: "ผู้ป่วย",
          signatureDataUrl: SAMPLE_PATIENT_SIG,
          signedAt: formatThaiDate(d3Signed),
          isoTimestamp: d3Signed.toISOString(),
          witnessName: "พว. สุภาพร (RN)",
          deviceInfo: "iPad Mini Workstation"
        }
      },
      validDays: 30
    },
    {
      id: "DOC-2026-004",
      hn: "67-26-015233",
      vn: "067-26-154980",
      patientName: "นายประเสริฐ วงศ์สวัสดิ์",
      patientAge: 61,
      patientGender: "Male",
      idCard: "3-8499-00045-88-2",
      rights: "ข้าราชการเบิกตรง / จ่ายตรง",
      department: "แผนกศัลยกรรมทั่วไป (General Surgery)",
      room: "IPD ชั้น 3",
      attendingPhysician: "นพ. เอกชัย มณีเนตร",
      
      patientDOB: "08 ก.ย. 2508",
      patientAgeDetail: "61 Y 1 M 14 D",
      allergies: "แพ้อาหารทะเลรุนแรง",
      patientPhoto: null, 
      
      preAuthorizeRef: "GOV-26-4491",
      diagnosis: "Acute Appendicitis (K35.8)",
      procedure: "Emergency Appendectomy (ผ่าตัดไส้ติ่งอักเสบเฉียบพลัน)",
      admitType: "Emergency Admission",
      los: "2 คืน",
      anesthesia: "General Anesthesia",
      orDate: formatDateString(d4Created).split(' ')[0],
      
      documentType: "แบบฟอร์มประเมินค่ารักษาพยาบาล (Medical Treatment Cost Estimate)",
      documentCategory: "COST_ESTIMATE",
      createdDate: formatDateString(d4Created),
      isoCreatedAt: d4Created.toISOString(),
      status: "PENDING", // PENDING from yesterday -> TRIGGERS RED OVERDUE BANNER!
      urgency: "HIGH",
      formCode: "M/R-ADM-001.1 Rev.0 (26/02/2026)",
      summary: "เอกสารค้างข้ามวัน (Overdue) ต้องรีบดำเนินการลงนาม",
      
      costItems: [
        { simCode: "1.1(1)", description: "ค่ายาปฏิชีวนะและสารน้ำ", amount: 15000 },
        { simCode: "1.2.1(1)", description: "ค่าห้องผ่าตัดฉุกเฉินและเวชภัณฑ์", amount: 30000 },
        { simCode: "1.14", description: "ค่าห้องพักผู้ป่วยและบริการพยาบาล", amount: 8000 },
        { simCode: "1.29(3)", description: "ค่าแพทย์ผ่าตัดไส้ติ่งและวิสัญญีแพทย์", amount: 20000 },
        { simCode: "2.8", description: "ค่าบริการฉุกเฉิน", amount: 2000 },
      ],
      totalAmount: 75000,
      depositPercent: 80,
      depositAmount: "60,000.00",
      note: "ญาติผู้ป่วยอยู่ระหว่างเดินทางมาเซ็นเอกสาร",
      struckExclusions: [],
      
      agreementText1: "ข้าพเจ้าทราบดีว่าค่ารักษาพยาบาลนี้เป็นราคาประมาณเท่านั้น...",
      agreementText2: "ข้าพเจ้ายินยอมชำระเงินเต็มจำนวนในกรณีที่ปฏิเสธความคุ้มครอง...",
      exclusions: "ภาวะแทรกซ้อน / Any Complications, โรคประจำตัว / Underlying Diseases, ปรึกษาแพทย์ด้านอื่นๆ / Consultant Doctor (Other specialty), การผ่าตัดซ้ำ(Re-Operation), การติดตามหลังผ่าตัด (Follow up after operation), การนอนสังเกตอาการในห้องผู้ป่วยหนัก (Observe ICU, CCU, SICU), การให้เลือด / Blood Transfusion, ค่า CT scan, MRI, MRA / Cost of CT scan, MRI, MRA",
      
      signature: null,
      signatures: {},
      validDays: 30
    },
    {
      id: "DOC-2026-005",
      hn: "67-26-014902",
      vn: "067-26-152201",
      patientName: "น.ส. อาริยา สุขสำราญ",
      patientAge: 29,
      patientGender: "Female",
      idCard: "1-1002-00891-23-9",
      rights: "เมืองไทยประกันชีวิต (Muang Thai Life)",
      department: "ศูนย์โรคระบบทางเดินอาหารและตับ (GI Center)",
      room: "Endoscopy Unit",
      attendingPhysician: "พญ. ปิยพร พิทยานนท์",
      
      patientDOB: "19 พ.ย. 2540",
      patientAgeDetail: "28 Y 11 M 3 D",
      allergies: "ไม่พบประวัติแพ้ยา",
      patientPhoto: null, 
      
      preAuthorizeRef: "MTL-GI-9801",
      diagnosis: "Chronic Diarrhea / Screening Colonoscopy",
      procedure: "Diagnostic Colonoscopy (ส่องกล้องตรวจลำไส้ใหญ่)",
      admitType: "OPD Day Case",
      los: "0 วัน (สังเกตอาการ 3 ชม.)",
      anesthesia: "Monitored Anesthesia Care (MAC)",
      orDate: formatDateString(d5Created).split(' ')[0],
      
      documentType: "แบบฟอร์มประเมินค่ารักษาพยาบาล (Medical Treatment Cost Estimate)",
      documentCategory: "COST_ESTIMATE",
      createdDate: formatDateString(d5Created),
      isoCreatedAt: d5Created.toISOString(),
      status: "EDSCARE_ARCHIVED", // ARCHIVED 🟢
      urgency: "NORMAL",
      formCode: "M/R-ADM-001.1 Rev.0 (26/02/2026)",
      summary: "นำเข้า EDSCare เรียบร้อยแล้ว (เวชระเบียนสมบูรณ์)",
      
      costItems: [
        { simCode: "1.1(1)", description: "ค่ายาระงับความรู้สึกและยานอนหลับ MAC", amount: 4500 },
        { simCode: "1.2.1(1)", description: "ค่าเครื่องมือและกล้องส่องลำไส้ใหญ่", amount: 12000 },
        { simCode: "1.14", description: "ค่าห้องพักฟื้นและพยาบาลส่องกล้อง", amount: 2500 },
        { simCode: "1.29(3)", description: "ค่าแพทย์เฉพาะทางส่องกล้อง GI", amount: 5000 },
        { simCode: "2.8", description: "ค่าบริการสถานพยาบาล", amount: 1000 },
      ],
      totalAmount: 25000,
      depositPercent: 80,
      depositAmount: "20,000.00",
      note: "ส่องกล้องราบรื่น ไม่พบติ่งเนื้อผิดปกติ",
      struckExclusions: ["การผ่าตัดซ้ำ(Re-Operation)", "การนอนสังเกตอาการในห้องผู้ป่วยหนัก (Observe ICU, CCU, SICU)"],
      
      agreementText1: "ข้าพเจ้าทราบดีว่าค่ารักษาพยาบาลนี้เป็นราคาประมาณเท่านั้น...",
      agreementText2: "ข้าพเจ้ายินยอมชำระเงินเต็มจำนวนในกรณีที่บริษัทประกันปฏิเสธความคุ้มครอง...",
      exclusions: "ภาวะแทรกซ้อน / Any Complications, โรคประจำตัว / Underlying Diseases, ปรึกษาแพทย์ด้านอื่นๆ / Consultant Doctor (Other specialty), การผ่าตัดซ้ำ(Re-Operation), การติดตามหลังผ่าตัด (Follow up after operation), การนอนสังเกตอาการในห้องผู้ป่วยหนัก (Observe ICU, CCU, SICU), การให้เลือด / Blood Transfusion, ค่า CT scan, MRI, MRA / Cost of CT scan, MRI, MRA",
      
      signature: {
        signerName: "น.ส. อาริยา สุขสำราญ",
        relationship: "ผู้ป่วย",
        signatureDataUrl: SAMPLE_PATIENT_SIG,
        signedAt: formatThaiDate(d5Signed),
        isoTimestamp: d5Signed.toISOString(),
        witnessName: "พว. กัลยา (RN)",
        deviceInfo: "iPad Medical Cart #2",
        verifiedStatus: "DIGITALLY_SIGNED"
      },
      signatures: {
        PATIENT: {
          signerName: "น.ส. อาริยา สุขสำราญ",
          relationship: "ผู้ป่วย",
          signatureDataUrl: SAMPLE_PATIENT_SIG,
          signedAt: formatThaiDate(d5Signed),
          isoTimestamp: d5Signed.toISOString()
        }
      },
      archivedAt: formatThaiDate(d5Archived),
      archivedTimestamp: d5Archived.toISOString(),
      archivedBy: "พว. สุภาพร ชัยเจริญ (เวชระเบียนกลาง)",
      validDays: 30
    }
  ];
}

export const INITIAL_MOCK_DOCUMENTS = generateInitialMockDocuments();
