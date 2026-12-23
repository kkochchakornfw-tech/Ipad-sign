import React, { useState, useEffect } from 'react';
import Navbar from './components/Navbar';
import DocumentList from './components/DocumentList';
import DocumentDetail from './components/DocumentDetail';
import CostEstimateDetail from './components/CostEstimateDetail';
import ErrorBoundary from './components/ErrorBoundary';
import { 
  fetchDocumentList, 
  fetchDocumentById, 
  submitDocumentSignature, 
  updateDocumentData,
  uploadPdfDocument,
  confirmEDSCareArchived,
  resetMockData 
} from './services/imedService';
import { Tablet, CheckCircle, Info, FileText, ShieldCheck } from 'lucide-react';

export default function App() {
  const [documents, setDocuments] = useState([]);
  const [selectedDocId, setSelectedDocId] = useState(null);
  const [selectedDoc, setSelectedDoc] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [toastMessage, setToastMessage] = useState(null);

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  // Load document list
  const loadDocuments = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchDocumentList({ dateFilter: 'ALL' });
      setDocuments(data);
    } catch (err) {
      console.error(err);
      setError('ไม่สามารถเชื่อมต่อข้อมูล iMed Mock ได้');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDocuments();
  }, []);

  // When a document is selected to view/sign
  const handleSelectDocument = async (id) => {
    setSelectedDocId(id);
    try {
      const doc = await fetchDocumentById(id);
      setSelectedDoc(doc);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      alert(err.message);
    }
  };

  // Back to list
  const handleBackToList = () => {
    setSelectedDocId(null);
    setSelectedDoc(null);
    loadDocuments(); // Refresh latest status
  };

  // Handle signature submission
  const handleSaveSignature = async (payload) => {
    const res = await submitDocumentSignature(payload);
    setSelectedDoc(res.document);
    setDocuments((prev) =>
      prev.map((item) => (item.id === payload.documentId ? res.document : item))
    );
    showToast('บันทึกลายเซ็นและเปลี่ยนสถานะเป็น "เซ็นแล้ว (รอเข้า EDSCare)"');
    return res.document;
  };

  // Handle document data updates (Note, Deposit, Exclusions, etc.)
  const handleUpdateDocument = async (documentId, updates) => {
    const res = await updateDocumentData(documentId, updates);
    setSelectedDoc(res.document);
    setDocuments((prev) =>
      prev.map((item) => (item.id === documentId ? res.document : item))
    );
    return res.document;
  };

  // Handle EDSCare Archive confirmation (Phase 1)
  const handleConfirmEDSCare = async (documentId, staffName) => {
    const res = await confirmEDSCareArchived(documentId, staffName);
    setSelectedDoc(res.document);
    setDocuments((prev) =>
      prev.map((item) => (item.id === documentId ? res.document : item))
    );
    showToast('ยืนยันนำเข้า EDSCare สำเร็จ! เปลี่ยนสถานะเป็นสีเขียว (EDSCARE_ARCHIVED)');
    return res.document;
  };

  // Upload iMed PDFs one at a time; one bad file does not stop the rest
  const handleUploadPdfs = async (files) => {
    const results = [];
    for (const file of files) {
      try {
        const { duplicate, document } = await uploadPdfDocument(file);
        results.push({ name: file.name, ok: true, duplicate, document });
      } catch (err) {
        results.push({ name: file.name, ok: false, message: err.message });
      }
    }
    if (results.some((r) => r.ok)) await loadDocuments();
    return results;
  };

  // Reset Mock Data handler
  const handleResetData = () => {
    const freshDocs = resetMockData();
    setDocuments(freshDocs);
    if (selectedDocId) {
      const found = freshDocs.find((d) => d.id === selectedDocId);
      setSelectedDoc(found || null);
    }
    showToast('รีเซ็ตข้อมูล Mock เอกสารกลับสู่ค่าเริ่มต้นเรียบร้อยแล้ว');
  };

  return (
    <div className="min-h-screen bg-slate-100 print:bg-white print:min-h-0 print:block flex flex-col font-sans">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="print:hidden fixed top-20 right-6 z-50 bg-emerald-600 text-white px-5 py-3 rounded-2xl shadow-xl flex items-center space-x-2 animate-bounce text-sm font-semibold">
          <CheckCircle className="w-5 h-5 text-emerald-200" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Top Navigation */}
      <Navbar onResetData={handleResetData} />

      {/* Phase 1 Pure PDF Pipeline Notice Banner */}
      <div className="print:hidden bg-gradient-to-r from-blue-900 via-indigo-900 to-slate-900 text-white px-4 py-2 text-xs shadow-xs">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center space-x-2">
            <span className="bg-rose-500 text-white font-extrabold text-[10px] px-2 py-0.5 rounded-full uppercase tracking-wider">
              Phase 1
            </span>
            <span className="font-semibold text-blue-100">
              Pure PDF Pipeline & EDSCare 3-State Tracking:
            </span>
            <span className="text-slate-300 hidden md:inline">
              iMed Print-to-PDF → Ingestion Service → iPad Apple Pencil e-Sign → Signed PDF → EDSCare Archived
            </span>
          </div>
          <div className="flex items-center space-x-3 text-[11px] text-blue-200">
            <span className="flex items-center">
              <span className="w-2 h-2 rounded-full bg-amber-400 mr-1.5"></span>
              PENDING
            </span>
            <span className="flex items-center">
              <span className="w-2 h-2 rounded-full bg-blue-400 mr-1.5"></span>
              SIGNED
            </span>
            <span className="flex items-center">
              <span className="w-2 h-2 rounded-full bg-emerald-400 mr-1.5"></span>
              EDSCARE_ARCHIVED
            </span>
          </div>
        </div>
      </div>

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 print:p-0 print:m-0">
        {error && (
          <div className="mb-6 p-4 bg-red-50 border border-red-200 text-red-700 rounded-2xl text-sm">
            {error}
          </div>
        )}

        <ErrorBoundary onReset={handleBackToList}>
          {selectedDocId && selectedDoc ? (
            selectedDoc.documentCategory === 'COST_ESTIMATE' ? (
              <CostEstimateDetail
                document={selectedDoc}
                onBack={handleBackToList}
                onSaveSignature={handleSaveSignature}
                onUpdateDocument={handleUpdateDocument}
                onConfirmEDSCare={handleConfirmEDSCare}
              />
            ) : (
              <DocumentDetail
                document={selectedDoc}
                onBack={handleBackToList}
                onSaveSignature={handleSaveSignature}
                onUpdateDocument={handleUpdateDocument}
                onConfirmEDSCare={handleConfirmEDSCare}
              />
            )
          ) : (
            <DocumentList
              documents={documents}
              onSelectDocument={handleSelectDocument}
              onConfirmEDSCare={handleConfirmEDSCare}
              onUploadPdfs={handleUploadPdfs}
              loading={loading}
            />
          )}
        </ErrorBoundary>
      </main>

      {/* Footer */}
      <footer className="print:hidden bg-white border-t border-slate-200 py-4 text-center text-xs text-slate-500">
        <div className="max-w-7xl mx-auto px-4">
          <p>© 2026 โรงพยาบาลกรุงเทพสิริโรจน์ (Bangkok Hospital Siriroj)</p>
          <p className="text-[11px] text-slate-400 mt-0.5">
            iMed e-Signature Tablet Station • Pure PDF Pipeline & EDSCare Ready (Phase 1)
          </p>
        </div>
      </footer>
    </div>
  );
}
