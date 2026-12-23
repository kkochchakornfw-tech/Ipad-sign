/**
 * iMed Integration Service (Hospital Information System Integration Layer)
 * 
 * Clean Architecture Data Layer:
 * Supports Dual Mode:
 * 1. Real Backend API (FastAPI with PyMuPDF Pure Vector PDF Pipeline)
 * 2. LocalStorage Fallback (when backend is offline)
 */

import { generateInitialMockDocuments } from '../mock/mockDocuments';

const STORAGE_KEY = 'bsi_imed_mock_documents_phase1';
const API_BASE_URL = '/api';

// Helper to check if backend is reachable
async function checkBackendAlive() {
  try {
    const res = await fetch(`${API_BASE_URL}/health`, { signal: AbortSignal.timeout(1000) });
    return res.ok;
  } catch {
    return false;
  }
}

// LocalStorage helpers
export function getStoredDocuments() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const initial = generateInitialMockDocuments();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(initial));
      return initial;
    }
    const parsed = JSON.parse(raw);
    return parsed.filter(item => item.documentCategory !== 'IMAGE_DRAWING');
  } catch (e) {
    console.error('Error reading stored documents:', e);
    return generateInitialMockDocuments();
  }
}

export function saveStoredDocuments(docs) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(docs));
  } catch (e) {
    console.error('Error saving documents to storage:', e);
  }
}

/**
 * ดึงรายการเอกสารทั้งหมด
 */
export async function fetchDocumentList(options = {}) {
  const isBackendUp = await checkBackendAlive();

  if (isBackendUp) {
    try {
      const res = await fetch(`${API_BASE_URL}/documents`);
      if (res.ok) {
        const backendDocs = await res.json();
        if (Array.isArray(backendDocs) && backendDocs.length > 0) {
          // Merge with local state if needed
          return filterDocuments(backendDocs, options);
        }
      }
    } catch (err) {
      console.warn('Backend fetch failed, falling back to local storage:', err);
    }
  }

  // Fallback to LocalStorage
  let list = getStoredDocuments();
  return filterDocuments(list, options);
}

/**
 * อัปโหลดไฟล์ PDF จาก iMed เข้าระบบ (ต้องเปิด Python service อยู่ ไม่มี fallback แบบ local)
 */
export async function uploadPdfDocument(file) {
  if (file.size > 20 * 1024 * 1024) {
    throw new Error('ไฟล์ใหญ่เกิน 20 MB');
  }
  if (!(await checkBackendAlive())) {
    throw new Error('เชื่อมต่อระบบอ่าน PDF ไม่ได้ กรุณาเปิด Python service แล้วลองใหม่');
  }

  let res;
  try {
    res = await fetch(`${API_BASE_URL}/documents/upload`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/pdf' },
      body: file
    });
  } catch {
    throw new Error('ส่งไฟล์ไม่สำเร็จ กรุณาตรวจสอบเครือข่ายแล้วลองใหม่');
  }

  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.document) {
    throw new Error(typeof data?.detail === 'string' ? data.detail : 'อัปโหลดไม่สำเร็จ กรุณาลองใหม่');
  }
  return data;
}

function filterDocuments(list, options = {}) {
  const { search, status, category, dateFilter = 'TODAY', customStartDate, customEndDate } = options;

  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0);
  const todayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
  const yesterdayStart = new Date(todayStart.getTime() - 24 * 60 * 60 * 1000);
  const yesterdayEnd = new Date(todayStart.getTime() - 1);
  const last7DaysStart = new Date(todayStart.getTime() - 7 * 24 * 60 * 60 * 1000);

  let filtered = [...list];

  // 1. Date Filter
  if (dateFilter && dateFilter !== 'ALL') {
    filtered = filtered.filter(item => {
      const itemDate = item.isoCreatedAt ? new Date(item.isoCreatedAt) : new Date(item.createdDate);
      if (isNaN(itemDate.getTime())) return true;

      if (dateFilter === 'TODAY') {
        return itemDate >= todayStart && itemDate <= todayEnd;
      }
      if (dateFilter === 'YESTERDAY') {
        return itemDate >= yesterdayStart && itemDate <= yesterdayEnd;
      }
      if (dateFilter === 'LAST_7_DAYS') {
        return itemDate >= last7DaysStart && itemDate <= todayEnd;
      }
      if (dateFilter === 'CUSTOM') {
        let match = true;
        if (customStartDate) {
          const start = new Date(customStartDate);
          start.setHours(0, 0, 0, 0);
          match = match && itemDate >= start;
        }
        if (customEndDate) {
          const end = new Date(customEndDate);
          end.setHours(23, 59, 59, 999);
          match = match && itemDate <= end;
        }
        return match;
      }
      return true;
    });
  }

  // 2. Status match
  if (status && status !== 'ALL') {
    filtered = filtered.filter(item => item.status === status);
  }

  // 3. Category match
  if (category && category !== 'ALL') {
    filtered = filtered.filter(item => item.documentCategory === category);
  }

  // 4. Search term match
  if (search && search.trim()) {
    const term = search.trim().toLowerCase();
    filtered = filtered.filter(item =>
      (item.hn && item.hn.toLowerCase().includes(term)) ||
      (item.patientName && item.patientName.toLowerCase().includes(term)) ||
      (item.documentType && item.documentType.toLowerCase().includes(term)) ||
      (item.department && item.department.toLowerCase().includes(term)) ||
      (item.procedure && item.procedure.toLowerCase().includes(term))
    );
  }

  return filtered;
}

/**
 * ดึงข้อมูลเอกสารรายใบ
 */
export async function fetchDocumentById(documentId) {
  const isBackendUp = await checkBackendAlive();

  if (isBackendUp) {
    try {
      const res = await fetch(`${API_BASE_URL}/documents/${encodeURIComponent(documentId)}`);
      if (res.ok) {
        return await res.json();
      }
    } catch (err) {
      console.warn('Backend fetch by id failed:', err);
    }
  }

  const list = getStoredDocuments();
  const doc = list.find(item => item.id === documentId || item.hn === documentId);
  if (!doc) {
    throw new Error(`ไม่พบเอกสารรหัส ${documentId} ในระบบ`);
  }
  return doc;
}

/**
 * ส่งข้อมูลลายเซ็นเพื่อบันทึกลงระบบ และสั่ง Stamp Vector Signed PDF สู่ Outbox
 */
export async function submitDocumentSignature(payload) {
  const now = new Date();
  const thaiFormattedDate = now.toLocaleDateString('th-TH', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  const signatureRecord = {
    signerName: payload.signerName || 'ผู้ป่วย / ผู้มีอำนาจลงนาม',
    relationship: payload.relationship || 'ผู้ป่วย',
    signatureDataUrl: payload.signatureDataUrl,
    signedAt: thaiFormattedDate,
    isoTimestamp: now.toISOString(),
    witnessName: payload.witnessName || 'พยาบาลวิชาชีพผู้ประสานงาน',
    deviceInfo: navigator.userAgent.includes('iPad') || navigator.maxTouchPoints > 1 
      ? 'iPad Tablet (iOS / iPadOS)' 
      : 'Web Desktop Workstation',
    verifiedStatus: 'DIGITALLY_SIGNED'
  };

  // Always update LocalStorage for instant reactivity
  const list = getStoredDocuments();
  const targetIndex = list.findIndex(item => item.id === payload.documentId);
  let updatedDoc = null;

  if (targetIndex !== -1) {
    const prevSignatures = list[targetIndex].signatures || {};
    if (list[targetIndex].signature && !prevSignatures.PATIENT) {
      prevSignatures.PATIENT = list[targetIndex].signature;
    }

    updatedDoc = {
      ...list[targetIndex],
      ...(payload.note !== undefined && { note: payload.note }),
      ...(payload.depositAmount !== undefined && { depositAmount: payload.depositAmount }),
      ...(payload.struckExclusions !== undefined && { struckExclusions: payload.struckExclusions }),
      ...(payload.agree1 !== undefined && { agree1: payload.agree1 }),
      ...(payload.agree2 !== undefined && { agree2: payload.agree2 }),
      status: 'SIGNED',
      signature: payload.role === 'PATIENT' ? signatureRecord : list[targetIndex].signature,
      signatures: {
        ...prevSignatures,
        [payload.role || 'PATIENT']: signatureRecord
      },
      signedAt: thaiFormattedDate,
      isoSignedAt: now.toISOString(),
      updatedDate: thaiFormattedDate
    };

    list[targetIndex] = updatedDoc;
    saveStoredDocuments(list);
  }

  // If Backend is alive, execute Pure Vector PDF Stamping
  const isBackendUp = await checkBackendAlive();
  if (isBackendUp) {
    try {
      const res = await fetch(`${API_BASE_URL}/documents/${encodeURIComponent(payload.documentId)}/sign-and-stamp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updatedDoc || payload)
      });
      if (res.ok) {
        const data = await res.json();
        return {
          success: true,
          message: 'บันทึกลายเซ็นและสร้างไฟล์ Vector Signed PDF ลงใน Outbox เรียบร้อยแล้ว',
          document: data.document || updatedDoc,
          pdfStamped: data.pdfStamped
        };
      }
    } catch (backendErr) {
      console.warn('Backend sign-and-stamp failed, local state preserved:', backendErr);
    }
  }

  return {
    success: true,
    message: 'บันทึกลายเซ็นและอัปเดตสถานะเป็น "เซ็นแล้ว (รอเข้า EDSCare)" เรียบร้อยแล้ว',
    document: updatedDoc
  };
}

/**
 * ยืนยันการนำเข้า EDSCare แล้ว (Confirm EDSCare Archived)
 */
export async function confirmEDSCareArchived(documentId, staffName = 'พว. สุภาพร ชัยเจริญ (เวชระเบียน)') {
  const isBackendUp = await checkBackendAlive();

  if (isBackendUp) {
    try {
      const res = await fetch(`${API_BASE_URL}/documents/${encodeURIComponent(documentId)}/confirm-edscare`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ staffName })
      });
      if (res.ok) {
        const data = await res.json();
        // sync to local
        const list = getStoredDocuments();
        const idx = list.findIndex(i => i.id === documentId);
        if (idx !== -1) {
          list[idx] = data.document;
          saveStoredDocuments(list);
        }
        return {
          success: true,
          message: 'ยืนยันนำเข้า EDSCare เรียบร้อยแล้ว สถานะเปลี่ยนเป็น EDSCARE_ARCHIVED (สีเขียว)',
          document: data.document
        };
      }
    } catch (err) {
      console.warn('Backend confirm-edscare failed, updating locally:', err);
    }
  }

  // Fallback locally
  const list = getStoredDocuments();
  const targetIndex = list.findIndex(item => item.id === documentId);
  if (targetIndex === -1) {
    throw new Error(`ไม่พบเอกสารรหัส ${documentId}`);
  }

  const now = new Date();
  const thaiFormattedDate = now.toLocaleDateString('th-TH', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const updatedDoc = {
    ...list[targetIndex],
    status: 'EDSCARE_ARCHIVED',
    archivedAt: thaiFormattedDate,
    archivedTimestamp: now.toISOString(),
    archivedBy: staffName.trim() || 'เจ้าหน้าที่เวชระเบียน',
    updatedDate: thaiFormattedDate
  };

  list[targetIndex] = updatedDoc;
  saveStoredDocuments(list);

  return {
    success: true,
    message: 'ยืนยันนำเข้า EDSCare เรียบร้อยแล้ว สถานะเปลี่ยนเป็น EDSCARE_ARCHIVED (สีเขียว)',
    document: updatedDoc
  };
}

/**
 * บันทึกอัปเดตข้อมูลเอกสาร (Note, เงินมัดจำ, ข้อความขีดฆ่า)
 */
export async function updateDocumentData(documentId, updates) {
  const isBackendUp = await checkBackendAlive();
  let backendError = null;

  if (isBackendUp) {
    try {
      const res = await fetch(`${API_BASE_URL}/documents/${encodeURIComponent(documentId)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updates)
      });
      if (res.ok) {
        const data = await res.json();
        const list = getStoredDocuments();
        const idx = list.findIndex(i => i.id === documentId);
        if (idx !== -1) {
          list[idx] = data.document;
          saveStoredDocuments(list);
        }
        return {
          success: true,
          message: 'บันทึกข้อมูลเอกสารเรียบร้อยแล้ว',
          document: data.document
        };
      }
      // 404 = เอกสารนี้มีเฉพาะในเครื่อง ให้บันทึกแบบ local ต่อ ส่วน error อื่นต้องแจ้งผู้ใช้
      if (res.status !== 404) {
        const data = await res.json().catch(() => null);
        backendError = typeof data?.detail === 'string' ? data.detail : 'บันทึกข้อมูลลงระบบไม่สำเร็จ กรุณาลองใหม่';
      }
    } catch (err) {
      console.warn('Backend update failed:', err);
    }
    if (backendError) throw new Error(backendError);
  }

  // Local update
  const list = getStoredDocuments();
  const targetIndex = list.findIndex(item => item.id === documentId);
  if (targetIndex === -1) {
    throw new Error(`ไม่พบเอกสารรหัส ${documentId}`);
  }

  const thaiFormattedDate = new Date().toLocaleDateString('th-TH', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const updatedDoc = {
    ...list[targetIndex],
    ...updates,
    updatedDate: thaiFormattedDate
  };

  list[targetIndex] = updatedDoc;
  saveStoredDocuments(list);

  return {
    success: true,
    message: 'บันทึกข้อมูลเอกสารเรียบร้อยแล้ว',
    document: updatedDoc
  };
}

/**
 * รีเซ็ตข้อมูลกลับสู่ค่าเริ่มต้น
 */
export function resetMockData() {
  const freshDocs = generateInitialMockDocuments();
  localStorage.setItem(STORAGE_KEY, JSON.stringify(freshDocs));
  return freshDocs;
}
