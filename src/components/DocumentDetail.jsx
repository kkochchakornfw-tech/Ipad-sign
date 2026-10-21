import React, { useState, useRef, useEffect } from 'react';
import { 
  ArrowLeft, 
  PenTool, 
  CheckCircle2, 
  Clock, 
  User, 
  Calendar, 
  Building2, 
  FileText, 
  Printer, 
  Share2, 
  ShieldCheck, 
  Info,
  Check,
  Save,
  Image,
  AlertCircle,
  Loader2
} from 'lucide-react';
import { toJpeg } from 'html-to-image';
import { jsPDF } from 'jspdf';
import { saveAs } from 'file-saver';
import SignatureModal from './SignatureModal';
import SaveExportModal from './SaveExportModal';

export default function DocumentDetail({ document, onBack, onSaveSignature }) {
  const [isSignModalOpen, setIsSignModalOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState(null);
  const [errorToast, setErrorToast] = useState(null);
  const [isSaveModalOpen, setIsSaveModalOpen] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [isSubmittingSave, setIsSubmittingSave] = useState(false);
  const [showExitConfirm, setShowExitConfirm] = useState(false);
  const documentRef = useRef(null);

  // Local signature state (ไม่เซฟลงระบบอัตโนมัติ จนกว่าจะกด Save)
  const [signature, setSignature] = useState(document?.signature || null);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);

  useEffect(() => {
    if (document && !hasUnsavedChanges) {
      setSignature(document.signature || null);
    }
  }, [document]);

  if (!document) return null;

  const isPending = !signature;

  // แนบลายมือชื่อชั่วคราวลงในเอกสาร
  const handleConfirmSignature = (payload) => {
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
      signerName: payload.signerName || 'ผู้มีอำนาจลงนาม',
      relationship: payload.relationship || 'ผู้ลงนาม',
      signatureDataUrl: payload.signatureDataUrl,
      signedAt: thaiFormattedDate,
      isoTimestamp: now.toISOString(),
      witnessName: payload.witnessName || 'พยาบาลวิชาชีพผู้ประสานงาน',
      deviceInfo: navigator.userAgent.includes('iPad') || navigator.maxTouchPoints > 1 
        ? 'iPad Tablet (iOS / iPadOS)' 
        : 'Web Desktop Workstation',
      verifiedStatus: 'PENDING_SAVE'
    };

    setSignature(signatureRecord);
    setHasUnsavedChanges(true);
    setIsSignModalOpen(false);
    setToastMessage('แนบลายเซ็นลงบนเอกสารเรียบร้อย (กรุณากดปุ่ม "บันทึก" เพื่อบันทึกข้อมูลเข้าสู่ระบบ)');
    setTimeout(() => setToastMessage(null), 4000);
  };

  // ฟังก์ชันบันทึกข้อมูลลายเซ็นลงระบบ iMed เมื่อผู้ใช้กดปุ่ม Save
  const commitSaveToSystem = async () => {
    if (!signature) return true;
    setIsSubmittingSave(true);
    try {
      if (onSaveSignature) {
        await onSaveSignature({
          documentId: document.id,
          ...signature,
          role: 'PATIENT'
        });
      }
      setHasUnsavedChanges(false);
      setToastMessage('บันทึกข้อมูลและอัปเดตสถานะสำเร็จ!');
      setTimeout(() => setToastMessage(null), 4000);
      return true;
    } catch (err) {
      console.error(err);
      setErrorToast('เกิดข้อผิดพลาดในการบันทึกข้อมูล');
      setTimeout(() => setErrorToast(null), 4000);
      return false;
    } finally {
      setIsSubmittingSave(false);
    }
  };

  const handleBack = () => {
    if (hasUnsavedChanges) {
      setShowExitConfirm(true);
    } else {
      onBack();
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const handleExportDocument = async (format = 'PDF') => {
    if (!documentRef.current) return;
    setIsExporting(true);
    try {
      const node = documentRef.current;
      node.classList.add('export-mode');

      const exportOptions = {
        quality: 0.98,
        backgroundColor: '#ffffff',
        pixelRatio: 2,
        width: node.offsetWidth,
        height: node.offsetHeight,
        style: {
          margin: '0',
          borderRadius: '0',
          boxShadow: 'none',
          border: 'none',
          transform: 'none'
        }
      };

      await new Promise(resolve => setTimeout(resolve, 60));
      const dataUrl = await toJpeg(node, exportOptions);

      if (format === 'PDF') {
        const pdf = new jsPDF({
          orientation: 'portrait',
          unit: 'mm',
          format: 'a4',
          compress: true
        });

        const pdfWidth = 210;
        const pdfHeight = 297;
        const nodeWidth = node.offsetWidth;
        const nodeHeight = node.offsetHeight;
        const renderedHeight = (nodeHeight * pdfWidth) / nodeWidth;

        if (renderedHeight <= pdfHeight * 1.1) {
          pdf.addImage(dataUrl, 'JPEG', 0, 0, pdfWidth, Math.min(renderedHeight, pdfHeight), undefined, 'FAST');
        } else {
          pdf.addImage(dataUrl, 'JPEG', 0, 0, pdfWidth, renderedHeight, undefined, 'FAST');
        }

        const pdfBlob = pdf.output('blob');
        const filename = `consent-${document.hn}.pdf`;

        if (window.showSaveFilePicker) {
          try {
            const handle = await window.showSaveFilePicker({
              suggestedName: filename,
              types: [{
                description: 'PDF Document',
                accept: { 'application/pdf': ['.pdf'] }
              }]
            });
            const writable = await handle.createWritable();
            await writable.write(pdfBlob);
            await writable.close();
          } catch (pickerErr) {
            if (pickerErr.name === 'AbortError') {
              setIsExporting(false);
              return;
            }
            saveAs(pdfBlob, filename);
          }
        } else {
          saveAs(pdfBlob, filename);
        }

        setToastMessage('บันทึกเอกสารเป็นไฟล์ PDF สำเร็จ!');
      } else {
        const response = await fetch(dataUrl);
        const blob = await response.blob();
        const filename = `consent-${document.hn}.jpg`;

        if (window.showSaveFilePicker) {
          try {
            const handle = await window.showSaveFilePicker({
              suggestedName: filename,
              types: [{
                description: 'JPEG Image',
                accept: { 'image/jpeg': ['.jpg', '.jpeg'] }
              }]
            });
            const writable = await handle.createWritable();
            await writable.write(blob);
            await writable.close();
          } catch (pickerErr) {
            if (pickerErr.name === 'AbortError') {
              setIsExporting(false);
              return;
            }
            saveAs(blob, filename);
          }
        } else {
          saveAs(blob, filename);
        }

        setToastMessage('บันทึกเอกสารเป็นไฟล์ JPEG สำเร็จ!');
      }

      setIsSaveModalOpen(false);
      setTimeout(() => setToastMessage(null), 4000);
    } catch (err) {
      console.error(err);
      if (err.name !== 'AbortError') {
        setErrorToast('เกิดข้อผิดพลาดในการบันทึกเอกสาร');
        setTimeout(() => setErrorToast(null), 4000);
      }
    } finally {
      setIsExporting(false);
      if (documentRef.current) {
        documentRef.current.classList.remove('export-mode');
      }
    }
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-16">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-6 right-6 z-50 bg-emerald-600 text-white px-5 py-3.5 rounded-2xl shadow-xl flex items-center space-x-2 animate-bounce">
          <CheckCircle2 className="w-5 h-5" />
          <span className="text-sm font-semibold">{toastMessage}</span>
        </div>
      )}

      {/* Error Toast */}
      {errorToast && (
        <div className="fixed top-6 right-6 z-50 bg-rose-600 text-white px-5 py-3.5 rounded-2xl shadow-xl flex items-center space-x-2 animate-bounce">
          <AlertCircle className="w-5 h-5" />
          <span className="text-sm font-semibold">{errorToast}</span>
        </div>
      )}

      {/* Top Action Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleBack}
            className="inline-flex items-center px-3.5 py-2.5 rounded-xl border border-slate-200 text-slate-700 bg-white hover:bg-slate-50 font-medium text-sm transition cursor-pointer shadow-2xs"
          >
            <ArrowLeft className="w-4 h-4 mr-2 text-slate-500" />
            กลับไปหน้ารายการเอกสาร
          </button>

          {/* Primary Save Button */}
          <button
            onClick={() => setIsSaveModalOpen(true)}
            disabled={isExporting || isSubmittingSave}
            className={`inline-flex items-center px-4 py-2.5 rounded-xl font-bold text-sm transition cursor-pointer shadow-md active:scale-95 disabled:opacity-50 ${
              hasUnsavedChanges
                ? 'bg-emerald-600 hover:bg-emerald-700 text-white ring-2 ring-emerald-400/50 shadow-emerald-500/30 animate-pulse'
                : 'bg-blue-600 hover:bg-blue-700 text-white shadow-blue-500/20'
            }`}
            title="บันทึกเอกสารและสร้างไฟล์ PDF ส่งโฟลเดอร์ Outbox"
          >
            <Save className="w-4 h-4 mr-2" />
            {hasUnsavedChanges ? '💾 บันทึกเอกสาร (Save PDF) *' : '💾 บันทึกเอกสาร (Save PDF)'}
          </button>

          <div className="h-6 w-px bg-slate-200 mx-1 hidden sm:block" />

          {/* ปุ่มด่วน: บันทึกเป็น PDF */}
          <button
            onClick={() => handleExportDocument('PDF')}
            disabled={isExporting || isSubmittingSave}
            className="inline-flex items-center px-3.5 py-2.5 rounded-xl border border-rose-200 text-rose-700 bg-rose-50 hover:bg-rose-100 font-semibold text-sm transition cursor-pointer shadow-2xs active:scale-95 disabled:opacity-50"
            title="กดบันทึกเป็นไฟล์ Pure PDF"
          >
            <FileText className="w-4 h-4 mr-1.5 text-rose-600" />
            ส่งออก PDF (Outbox)
          </button>

          {/* ปุ่มบันทึกข้อมูลฟอร์มลงระบบ (Quick Save) */}
          <button
            onClick={commitSaveToSystem}
            disabled={isSubmittingSave}
            className="inline-flex items-center px-3.5 py-2.5 rounded-xl border border-emerald-200 text-emerald-700 bg-emerald-50 hover:bg-emerald-100 font-medium text-sm transition cursor-pointer shadow-2xs active:scale-95 disabled:opacity-50"
            title="บันทึกข้อมูลและลายเซ็นลงระบบ iMed"
          >
            <Check className="w-4 h-4 mr-1.5 text-emerald-600" />
            {isSubmittingSave ? 'กำลังบันทึก...' : 'บันทึกข้อมูลลงระบบ'}
          </button>
        </div>

        <div className="flex items-center space-x-2 sm:space-x-3">
          {hasUnsavedChanges ? (
            <span className="inline-flex items-center px-3.5 py-2 rounded-xl bg-amber-50 text-amber-800 border border-amber-300 text-xs font-bold animate-pulse">
              <Clock className="w-4 h-4 mr-1.5 text-amber-600" />
              มีข้อมูลรอการกดบันทึก (Draft)
            </span>
          ) : isPending ? (
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center px-3.5 py-2 rounded-xl bg-slate-50 text-slate-700 border border-slate-200 text-xs font-bold">
                รอการลงนาม
              </span>
            </div>
          ) : (
            <div className="flex items-center space-x-2">
              <span className="inline-flex items-center px-3.5 py-2 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold">
                <CheckCircle2 className="w-4 h-4 mr-1.5 text-emerald-600" />
                บันทึกและลงนามเรียบร้อยแล้ว
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Patient Information Banner (Hospital Style) */}
      <div className="bg-gradient-to-r from-blue-900 via-slate-800 to-slate-900 text-white p-5 sm:p-6 rounded-3xl shadow-md">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center space-x-2">
              <span className="bg-blue-500/30 text-blue-200 font-mono text-xs font-bold px-2.5 py-0.5 rounded border border-blue-400/30">
                HN: {document.hn}
              </span>
            </div>
            <h2 className="text-xl sm:text-2xl font-black tracking-tight pt-1">
              {document.patientName}
            </h2>
            <p className="text-xs text-slate-300">
              เพศ: {document.patientGender} • อายุ: {document.patientAge} ปี • บัตร ปชช/Passport: {document.idCard}
            </p>
          </div>

          <div className="bg-white/10 rounded-2xl p-3 border border-white/10 text-xs space-y-1 shrink-0">
            <div className="text-slate-300">รหัสเอกสาร:</div>
            <div className="font-semibold text-white">{document.id}</div>
          </div>
        </div>
      </div>

      {/* PDF-like Formal Document Container (A4 Paper Aesthetic) */}
      <div ref={documentRef} className="bg-white rounded-3xl paper-shadow border border-slate-200 p-6 sm:p-12 space-y-8">
        {/* Hospital Document Letterhead */}
        <div className="border-b border-slate-200 pb-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-center sm:text-left">
          <div className="flex items-center space-x-4">
            <div className="w-16 h-16 rounded-2xl bg-blue-700 text-white flex items-center justify-center font-black text-2xl shadow-inner">
              BSI
            </div>
            <div>
              <div className="text-base font-extrabold text-slate-900">
                โรงพยาบาลกรุงเทพสิริโรจน์ (Bangkok Hospital Siriroj)
              </div>
              <div className="text-xs text-slate-500">
                44 ถนนเฉลิมพระเกียรติ ร.9 ต.วิชิต อ.เมืองภูเก็ต จ.ภูเก็ต 83000 • โทร. 076-361-888
              </div>
              <div className="text-[11px] text-slate-400">
                เครือข่ายบริษัท กรุงเทพดุสิตเวชการ จำกัด (มหาชน) - BDMS
              </div>
            </div>
          </div>

          <div className="text-right text-xs text-slate-500 hidden sm:block">
            <div className="font-bold text-slate-800">iMed Electronic Consent Record</div>
            <div>วันที่เอกสาร: {document.createdDate}</div>
            <div className="font-mono text-[11px] text-slate-400">Doc Ref: {document.id}</div>
          </div>
        </div>

        {/* Document Title Header */}
        <div className="text-center space-y-1 py-2">
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
            {document.content?.title || document.documentType}
          </h1>
          <p className="text-xs text-slate-500 font-medium">
            (หนังสือยินยอมและข้อตกลงการเข้ารับการบริบาลทางการแพทย์ตามมาตรฐาน JCI)
          </p>
        </div>

        {/* Summary Pill */}
        <div className="bg-slate-50 border border-slate-200 p-4 rounded-2xl text-xs sm:text-sm text-slate-700 flex items-start space-x-2">
          <Info className="w-4 h-4 text-blue-600 mt-0.5 shrink-0" />
          <div>
            <span className="font-bold text-slate-800">สรุปแผนการรักษา: </span>
            {document.summary}
          </div>
        </div>

        {/* Legal & Medical Clauses Sections */}
        <div className="space-y-6 text-slate-700 leading-relaxed text-sm sm:text-base">
          {document.content?.sections?.map((section, idx) => (
            <div key={idx} className="space-y-2">
              <h3 className="font-bold text-slate-900 text-base sm:text-lg">
                {section.heading}
              </h3>
              <p className="text-slate-600 text-sm sm:text-base text-justify pl-1">
                {section.body}
              </p>
            </div>
          ))}
        </div>

        {/* Signatures & Execution Section (The Core of iPad App) */}
        <div className="pt-8 border-t border-slate-200">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            {/* 1. Patient / Representative Signature Box */}
            <div className="bg-slate-50/70 p-5 rounded-2xl border border-slate-200 flex flex-col justify-between min-h-[220px]">
              <div>
                <div className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">
                  ลายมือชื่อผู้ป่วย หรือ ผู้แทนโดยชอบธรรม
                </div>

                {isPending ? (
                  // Pending state - clickable prompt for iPad
                  <div
                    onClick={() => setIsSignModalOpen(true)}
                    className="border-2 border-dashed border-blue-400 bg-blue-50/50 hover:bg-blue-100/60 rounded-xl p-6 text-center cursor-pointer transition flex flex-col items-center justify-center my-3"
                  >
                    <PenTool className="w-8 h-8 text-blue-600 mb-2 animate-bounce" />
                    <span className="text-sm font-bold text-blue-800">แตะที่นี่เพื่อลงลายมือชื่อ</span>
                    <span className="text-xs text-blue-600 mt-0.5">รองรับ Apple Pencil และการทัชบน iPad</span>
                  </div>
                ) : (
                  // Signed State - Display Real Signature Image
                  <div className="my-2 bg-white rounded-xl border border-emerald-300 p-3 shadow-xs relative group">
                    <div className="h-24 flex items-center justify-center border-b border-slate-100 pb-2 overflow-hidden">
                      <img 
                        src={signature.signatureDataUrl} 
                        alt="Digital Signature" 
                        className="max-h-full max-w-full object-contain scale-[1.25] mix-blend-multiply"
                      />
                    </div>
                    <div className="pt-2 text-center text-xs text-slate-600">
                      <div className="font-bold text-slate-800">
                        ({signature.signerName || document.patientName})
                      </div>
                      <div className="text-[11px] text-slate-500">
                        ฐานะ: {signature.relationship || 'ผู้ป่วย'}
                      </div>
                    </div>
                    <button
                      onClick={() => setIsSignModalOpen(true)}
                      className="export-hide print:hidden absolute top-2 right-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] font-medium px-2 py-0.5 rounded-full border border-slate-300 shadow-2xs transition cursor-pointer"
                      title="เซ็นใหม่"
                    >
                      เซ็นใหม่
                    </button>
                  </div>
                )}
              </div>

              {/* Timestamp & Verification Seal */}
              <div className="pt-2 border-t border-slate-200/80 text-[11px] text-slate-500 flex items-center justify-between">
                <span>
                  {signature ? `ลงนามเมื่อ: ${signature.signedAt}` : 'สถานะ: ยังไม่ได้ลงนาม'}
                </span>
                {signature && (
                  <span className="inline-flex items-center text-emerald-700 font-semibold">
                    <ShieldCheck className="w-3.5 h-3.5 mr-1" />
                    Verified
                  </span>
                )}
              </div>
            </div>

            {/* 2. Witness / Nurse Signature Box */}
            <div className="bg-slate-50/70 p-5 rounded-2xl border border-slate-200 flex flex-col justify-between min-h-[220px]">
              <div>
                <div className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">
                  ลายมือชื่อพยาน / เจ้าหน้าที่ผู้ให้ข้อมูล
                </div>

                <div className="my-2 bg-white rounded-xl border border-slate-200 p-3 shadow-xs text-center flex flex-col items-center justify-center h-32">
                  <div className="font-script text-2xl text-slate-700 italic select-none">
                    Supaporn S.
                  </div>
                  <div className="text-xs font-bold text-slate-800 mt-2">
                    ({document.content?.witnessName || 'พว. สุภาพร สุขสมบูรณ์'})
                  </div>
                  <div className="text-[11px] text-slate-500">
                    พยาบาลวิชาชีพชำนาญการ (ว. 98124)
                  </div>
                </div>
              </div>

              <div className="pt-2 border-t border-slate-200/80 text-[11px] text-slate-500 flex items-center justify-between">
                <span>วันที่: {document.createdDate.split(' ')[0]}</span>
                <span className="text-slate-400">โรงพยาบาลกรุงเทพสิริโรจน์</span>
              </div>
            </div>
          </div>
        </div>

        {/* Document Footer Audit Trail */}
        <div className="text-[11px] text-slate-400 border-t border-slate-100 pt-4 flex flex-col sm:flex-row justify-between gap-2">
          <div>
            System Reference: iMed-eSign-v1.0 • Device: {signature?.deviceInfo || 'iPad Station'}
          </div>
          <div>
            ISO/IEC 27001 Medical Data Security Standard Compliant
          </div>
        </div>
      </div>

      {/* Signature Modal */}
      <SignatureModal
        document={document}
        isOpen={isSignModalOpen}
        onClose={() => setIsSignModalOpen(false)}
        onConfirmSignature={handleConfirmSignature}
      />

      {/* Save / Export Modal (PDF / JPEG + Save Button) */}
      <SaveExportModal
        isOpen={isSaveModalOpen}
        onClose={() => setIsSaveModalOpen(false)}
        onConfirmSave={({ format }) => handleExportDocument(format)}
        document={document}
        isSaving={isExporting || isSubmittingSave}
      />

      {/* Exit Confirmation Dialog when there are unsaved changes */}
      {showExitConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white rounded-3xl p-6 max-w-md w-full shadow-2xl border border-slate-100">
            <div className="flex items-center space-x-3 text-amber-600 mb-3">
              <AlertCircle className="w-6 h-6" />
              <h3 className="font-bold text-base text-slate-900">มีข้อมูลที่ยังไม่ได้กดบันทึก</h3>
            </div>
            <p className="text-xs text-slate-600 mb-5 leading-relaxed">
              คุณมีลายเซ็นที่เพิ่งลงนามและยังไม่ได้กด <strong>บันทึก (Save)</strong> หากออกจากหน้านี้ ลายเซ็นใหม่จะไม่ถูกบันทึกเข้าสู่ระบบ
            </p>
            <div className="flex flex-col sm:flex-row gap-2 justify-end">
              <button
                onClick={() => setShowExitConfirm(false)}
                className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-700 text-xs font-semibold hover:bg-slate-50 cursor-pointer"
              >
                อยู่ในหน้านี้ต่อ
              </button>
              <button
                onClick={() => {
                  setShowExitConfirm(false);
                  onBack();
                }}
                className="px-4 py-2.5 rounded-xl bg-slate-100 text-rose-600 text-xs font-semibold hover:bg-rose-50 cursor-pointer"
              >
                ออกโดยไม่บันทึก
              </button>
              <button
                onClick={async () => {
                  const success = await commitSaveToSystem();
                  if (success) {
                    setShowExitConfirm(false);
                    onBack();
                  }
                }}
                className="px-4 py-2.5 rounded-xl bg-blue-600 text-white text-xs font-bold hover:bg-blue-700 shadow-sm cursor-pointer"
              >
                💾 บันทึกและออก
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
