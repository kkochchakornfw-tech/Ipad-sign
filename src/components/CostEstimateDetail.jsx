import React, { useState, useRef, useEffect } from 'react';
import { 
  ArrowLeft, 
  PenTool, 
  CheckCircle2, 
  Clock,
  Printer, 
  QrCode, 
  UserCircle2, 
  Check, 
  Square, 
  CheckSquare, 
  AlertCircle, 
  Download, 
  Save, 
  FileText, 
  ShieldCheck,
  Send,
  Loader2,
  X,
  Sparkles
} from 'lucide-react';
import { toJpeg } from 'html-to-image';
import { jsPDF } from 'jspdf';
import { saveAs } from 'file-saver';
import SignatureModal from './SignatureModal';
import SaveExportModal from './SaveExportModal';

export default function CostEstimateDetail({ 
  document, 
  onBack, 
  onSaveSignature, 
  onUpdateDocument,
  onConfirmEDSCare 
}) {
  const [signModalRole, setSignModalRole] = useState(null);
  const [toastMessage, setToastMessage] = useState(null);
  const [isSaveModalOpen, setIsSaveModalOpen] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [isSubmittingSave, setIsSubmittingSave] = useState(false);
  const [showExitConfirm, setShowExitConfirm] = useState(false);
  const [showArchiveModal, setShowArchiveModal] = useState(false);
  const [staffNameInput, setStaffNameInput] = useState('พว. สุภาพร ชัยเจริญ (เวชระเบียน)');
  const [isSubmittingArchive, setIsSubmittingArchive] = useState(false);
  const documentRef = useRef(null);
  
  const [note, setNote] = useState(document?.note || '');
  const [depositAmount, setDepositAmount] = useState(() => {
    if (document?.depositAmount) return document.depositAmount;
    if (document?.totalAmount) {
      return (document.totalAmount * 0.8).toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
      });
    }
    return '';
  });
  const [struckExclusions, setStruckExclusions] = useState(document?.struckExclusions || []);
  
  // Local staged signatures (ไม่เซฟลงระบบอัตโนมัติ จนกว่าจะกด Save)
  const [signatures, setSignatures] = useState(
    document?.signatures || (document?.signature ? { PATIENT: document.signature } : {})
  );
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);

  // Sync state if external document prop updates (and no unsaved edits)
  useEffect(() => {
    if (document && !hasUnsavedChanges) {
      setNote(document.note || '');
      setDepositAmount(document.depositAmount || '');
      setStruckExclusions(document.struckExclusions || []);
      setSignatures(document.signatures || (document.signature ? { PATIENT: document.signature } : {}));
      setAgree1(document.agree1 || document.status === 'SIGNED');
      setAgree2(document.agree2 || document.status === 'SIGNED');
    }
  }, [document]);
  
  // Auto-format deposit amount with commas and decimals on blur
  const handleDepositBlur = () => {
    const numericValue = parseFloat(depositAmount.replace(/,/g, ''));
    if (!isNaN(numericValue)) {
      setDepositAmount(numericValue.toLocaleString('en-US', { 
        minimumFractionDigits: 2, 
        maximumFractionDigits: 2 
      }));
    }
  };

  // Agreement Checkboxes
  const [agree1, setAgree1] = useState(document?.agree1 || document?.status === 'SIGNED');
  const [agree2, setAgree2] = useState(document?.agree2 || document?.status === 'SIGNED');
  const [showErrorHighlight, setShowErrorHighlight] = useState(false);
  const [errorToast, setErrorToast] = useState(null);

  React.useEffect(() => {
    if (document?.status === 'SIGNED') {
      setAgree1(true);
      setAgree2(true);
    }
  }, [document]);

  if (!document) return null;

  const isPending = document.status === 'PENDING' && !hasUnsavedChanges;
  const canSign = agree1 && agree2;

  // แนบลายมือชื่อชั่วคราวลงในเอกสาร (Stage signature locally) ไม่เซฟออโต้!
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

    setSignatures(prev => ({
      ...prev,
      [signModalRole]: signatureRecord
    }));
    setHasUnsavedChanges(true);
    setSignModalRole(null);
    setToastMessage('แนบลายเซ็นลงบนเอกสารเรียบร้อย (กรุณากดปุ่ม "บันทึก" เพื่อบันทึกข้อมูลเข้าสู่ระบบ)');
    setTimeout(() => setToastMessage(null), 4000);
  };

  // ฟังก์ชันบันทึกข้อมูลและลายเซ็นทั้งหมดเข้าสู่ระบบ iMed เมื่อผู้ใช้กดปุ่ม Save
  const commitSaveToSystem = async (overrideStatus = null) => {
    setIsSubmittingSave(true);
    setErrorToast(null);
    try {
      const hasAnySig = signatures && Object.keys(signatures).length > 0;
      const finalStatus = overrideStatus || (hasAnySig ? 'SIGNED' : document.status);

      let savedDoc = null;
      if (onUpdateDocument) {
        savedDoc = await onUpdateDocument(document.id, {
          note,
          depositAmount,
          struckExclusions,
          agree1,
          agree2,
          signatures,
          signature: signatures.PATIENT || document.signature,
          status: finalStatus
        });
      }
      setHasUnsavedChanges(false);
      setToastMessage(hasAnySig && savedDoc?.outboxPdf
        ? 'บันทึกลายเซ็นและสร้าง PDF ลง Outbox เรียบร้อยแล้ว!'
        : 'บันทึกข้อมูลเอกสารและลายเซ็นลงระบบเรียบร้อยแล้ว!');
      setTimeout(() => setToastMessage(null), 4000);
      return true;
    } catch (err) {
      console.error(err);
      setErrorToast(err.message || 'เกิดข้อผิดพลาดในการบันทึกข้อมูลลงระบบ');
      setTimeout(() => setErrorToast(null), 8000);
      return false;
    } finally {
      setIsSubmittingSave(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  // ฟังก์ชันคำนวณ 80% อัตโนมัติจากยอดประเมิน
  const handleRecalculate80Percent = () => {
    if (document?.totalAmount) {
      const val = (document.totalAmount * 0.8).toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
      });
      setDepositAmount(val);
      setHasUnsavedChanges(true);
      setToastMessage(`คำนวณยอดมัดจำ 80% อัตโนมัติ: ฿${val}`);
      setTimeout(() => setToastMessage(null), 3000);
    }
  };

  // ฟังก์ชันยืนยันนำเข้า EDSCare
  const handleConfirmArchive = async () => {
    if (!onConfirmEDSCare) return;
    setIsSubmittingArchive(true);
    try {
      await onConfirmEDSCare(document.id, staffNameInput);
      setShowArchiveModal(false);
      setToastMessage('ยืนยันนำเข้า EDSCare เรียบร้อยแล้ว!');
      setTimeout(() => setToastMessage(null), 3500);
    } catch (err) {
      alert('เกิดข้อผิดพลาดในการบันทึก EDSCare: ' + err.message);
    } finally {
      setIsSubmittingArchive(false);
    }
  };

  // ฟังก์ชันปุ่มบันทึกข้อมูล (Quick Save)
  const handleSaveFormData = async () => {
    await commitSaveToSystem();
  };

  // ฟังก์ชันย้อนกลับพร้อมตรวจสอบข้อมูลที่ยังไม่ได้เซฟ
  const handleBack = () => {
    if (hasUnsavedChanges) {
      setShowExitConfirm(true);
    } else {
      onBack();
    }
  };

  // ฟังก์ชัน Export และดาวน์โหลดเอกสาร (Pure PDF Standard Only - Phase 1)
  const handleExportDocument = async (format = 'PDF', saveFormData = true) => {
    if (!documentRef.current) return;
    setIsExporting(true);
    try {
      if (saveFormData) {
        await commitSaveToSystem('SIGNED');
      }
      const node = documentRef.current;
      node.classList.add('export-mode'); // เปิดโหมด Export เพื่อซ่อน UI นำทาง

      // ลบ placeholder ออกชั่วคราวก่อนถ่ายรูป
      const inputs = node.querySelectorAll('input');
      const originalPlaceholders = [];
      inputs.forEach(input => {
        originalPlaceholders.push(input.placeholder);
        input.placeholder = '';
      });
      documentRef.current._originalPlaceholders = originalPlaceholders;

      // ตั้งค่าเพื่อให้ได้ภาพ A4 คมชัดระดับ Retina ไร้การแตก
      const exportOptions = {
        quality: 0.98,
        backgroundColor: '#ffffff',
        pixelRatio: 2,
        width: node.offsetWidth,
        height: node.offsetHeight,
        filter: (domNode) => {
          if (domNode.id === 'strikethrough-hint') return false;
          if (domNode.classList && domNode.classList.contains('export-hide')) return false;
          return true;
        },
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

      // สร้างไฟล์ Pure PDF A4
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
      const filename = `cost-estimate-${document.hn}.pdf`;

      if (window.showSaveFilePicker) {
        try {
          const handle = await window.showSaveFilePicker({
            suggestedName: filename,
            types: [{
              description: 'Pure PDF Document (A4)',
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

      setToastMessage('บันทึกเอกสารเป็นไฟล์ Pure PDF สำเร็จ!');

      // บันทึกข้อมูลแบบฟอร์มลงระบบด้วย
      if (saveFormData && onUpdateDocument) {
        await onUpdateDocument(document.id, {
          note,
          depositAmount,
          struckExclusions,
          agree1,
          agree2,
          status: 'SIGNED'
        });
      }

      setIsSaveModalOpen(false);
      setTimeout(() => setToastMessage(null), 4000);
    } catch (err) {
      console.error(err);
      if (err.name !== 'AbortError') {
        setErrorToast('เกิดข้อผิดพลาดในการบันทึกเอกสาร PDF');
        setTimeout(() => setErrorToast(null), 4000);
      }
    } finally {
      setIsExporting(false);
      if (documentRef.current) {
        documentRef.current.classList.remove('export-mode');
        const inputs = documentRef.current.querySelectorAll('input');
        const originalPlaceholders = documentRef.current._originalPlaceholders || [];
        inputs.forEach((input, index) => {
          if (originalPlaceholders[index] !== undefined) {
            input.placeholder = originalPlaceholders[index];
          }
        });
        delete documentRef.current._originalPlaceholders;
      }
    }
  };


  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-16 print:m-0 print:p-0 print:space-y-0">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="print:hidden fixed top-6 right-6 z-50 bg-emerald-600 text-white px-5 py-3.5 rounded-2xl shadow-xl flex items-center space-x-2 animate-bounce">
          <CheckCircle2 className="w-5 h-5" />
          <span className="text-sm font-semibold">{toastMessage}</span>
        </div>
      )}

      {/* Error Toast */}
      {errorToast && (
        <div className="print:hidden fixed top-6 right-6 z-50 bg-rose-600 text-white px-5 py-3.5 rounded-2xl shadow-xl flex items-center space-x-2 animate-bounce">
          <AlertCircle className="w-5 h-5" />
          <span className="text-sm font-semibold">{errorToast}</span>
        </div>
      )}

      {/* Top Action Bar */}
      <div className="print:hidden bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleBack}
            className="inline-flex items-center px-3.5 py-2.5 rounded-xl border border-slate-200 text-slate-700 bg-white hover:bg-slate-50 font-medium text-sm transition cursor-pointer shadow-2xs"
          >
            <ArrowLeft className="w-4 h-4 mr-2 text-slate-500" />
            กลับไปหน้ารายการเอกสาร
          </button>
          
          {/* Primary Save Button - บันทึกข้อมูลและสร้างไฟล์ Vector PDF สู่ Outbox */}
          <button
            onClick={() => handleSaveFormData()}
            disabled={isExporting || isSubmittingSave}
            className={`inline-flex items-center px-4 py-2.5 rounded-xl font-bold text-sm transition cursor-pointer shadow-md active:scale-95 disabled:opacity-50 ${
              hasUnsavedChanges
                ? 'bg-emerald-600 hover:bg-emerald-700 text-white ring-2 ring-emerald-400/50 shadow-emerald-500/30'
                : 'bg-blue-600 hover:bg-blue-700 text-white shadow-blue-500/20'
            }`}
            title="บันทึกข้อมูลและสร้างไฟล์ Vector Signed PDF ส่ง Outbox"
          >
            <Save className="w-4 h-4 mr-2" />
            {isSubmittingSave ? 'กำลังบันทึก...' : hasUnsavedChanges ? '💾 ยืนยันและบันทึกเอกสาร *' : '💾 บันทึกเอกสาร (Save PDF)'}
          </button>

          <div className="h-6 w-px bg-slate-200 mx-1 hidden sm:block" />

          {/* ปุ่มพิมพ์เอกสาร AirPrint จาก iPad */}
          <button
            onClick={handlePrint}
            className="inline-flex items-center px-3.5 py-2.5 rounded-xl border border-slate-300 text-slate-700 bg-white hover:bg-slate-50 font-semibold text-sm transition cursor-pointer shadow-2xs active:scale-95"
            title="สั่งพิมพ์เอกสารผ่าน AirPrint หรือเครื่องพิมพ์ประจำเคาน์เตอร์"
          >
            <Printer className="w-4 h-4 mr-1.5 text-slate-600" />
            พิมพ์สำเนา (AirPrint)
          </button>

          {/* EDSCare Action Button when signed */}
          {document.status === 'SIGNED' && (
            <button
              onClick={() => setShowArchiveModal(true)}
              className="inline-flex items-center px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-md shadow-emerald-500/20 active:scale-95 cursor-pointer ml-1"
              title="คลิกเพื่อยืนยันว่านำ Signed PDF เข้าสู่ EDSCare เรียบร้อยแล้ว"
            >
              <Check className="w-4 h-4 mr-1.5" strokeWidth={3} />
              ยืนยันนำเข้า EDSCare แล้ว
            </button>
          )}
        </div>

        <div className="flex items-center space-x-2 sm:space-x-3">
          {hasUnsavedChanges ? (
            <span className="inline-flex items-center px-3.5 py-2 rounded-xl bg-amber-50 text-amber-800 border border-amber-300 text-xs font-bold animate-pulse">
              <Clock className="w-4 h-4 mr-1.5 text-amber-600" />
              มีข้อมูลรอการกดบันทึก (Draft)
            </span>
          ) : document.status === 'EDSCARE_ARCHIVED' ? (
            <span className="inline-flex items-center px-3.5 py-2 rounded-xl bg-emerald-100 text-emerald-800 border border-emerald-300 text-xs font-bold">
              <ShieldCheck className="w-4 h-4 mr-1.5 text-emerald-600" />
              นำเข้า EDSCare แล้ว ({document.archivedAt})
            </span>
          ) : document.status === 'SIGNED' ? (
            <span className="inline-flex items-center px-3.5 py-2 rounded-xl bg-blue-50 text-blue-700 border border-blue-200 text-xs font-bold">
              <CheckCircle2 className="w-4 h-4 mr-1.5 text-blue-600" />
              เซ็นแล้ว (รอเข้า EDSCare)
            </span>
          ) : (
            <span className="inline-flex items-center px-3.5 py-2 rounded-xl bg-amber-50 text-amber-800 border border-amber-200 text-xs font-bold">
              <Clock className="w-4 h-4 mr-1.5 text-amber-600" />
              รอการลงนาม (PENDING)
            </span>
          )}
        </div>
      </div>

      {document.costItemsWarning && (
        <div role="alert" className="print:hidden bg-amber-50 border border-amber-300 text-amber-900 rounded-2xl p-4 flex items-start gap-3 text-sm font-semibold">
          <AlertCircle className="w-5 h-5 shrink-0 text-amber-600" />
          <span>{document.costItemsWarning}</span>
        </div>
      )}

      {/* PDF-like Formal Document Container (A4 Paper Aesthetic) */}
      <div 
        ref={documentRef} 
        className="bg-white rounded-xl shadow-md border border-slate-300 mx-auto w-full max-w-[210mm] min-h-[297mm] flex flex-col p-[10mm] sm:p-[15mm] print:shadow-none print:border-none print:mx-auto print:p-[10mm] print:w-full print:max-w-none print:h-auto print:min-h-0 print:max-h-none print:overflow-visible print:box-border relative"
      >
        {/* Content Wrapper */}
        <div className="relative z-0">
          {/* Row 1: Header Logos & Patient Info */}
        <div className="grid grid-cols-12 gap-2 mb-2 text-[11px] font-sans">
          {/* Logo Column */}
          <div className="col-span-3 flex flex-col justify-between">
            <div className="flex items-start justify-center w-full">
              <img 
                src="/siriroj-logo.svg" 
                alt="Bangkok Hospital Siriroj" 
                className="w-[140px] h-auto object-contain print:grayscale" 
              />
            </div>
            <div className="border border-black w-full text-center py-0.5 bg-white">
              <div className="font-bold text-[9px] leading-tight tracking-tight whitespace-nowrap">แบบฟอร์มประเมินค่ารักษาพยาบาล</div>
              <div className="text-[7px] leading-tight tracking-tighter whitespace-nowrap">Medical Treatment Cost Estimate Form</div>
            </div>
          </div>
          
          {/* Photo Column */}
          <div className="col-span-2 border border-black bg-gray-200 flex items-center justify-center overflow-hidden">
            {document.patientPhoto ? (
               <img src={document.patientPhoto} alt="Patient" className="w-full h-full object-cover grayscale" />
            ) : (
               <UserCircle2 className="w-16 h-16 text-gray-400" />
            )}
          </div>

          {/* Patient Details Column */}
          <div className="col-span-5 border border-black p-1.5 flex flex-col justify-center leading-[1.1]">
            <div className="flex items-end mb-1">
              <span className="font-semibold shrink-0 mr-1">Patient Name :</span>
              <span className="font-bold flex-grow border-b border-dotted border-black">{document.patientName}</span>
            </div>
            <div className="flex items-end mb-1">
              <span className="font-semibold shrink-0 mr-1">Date of birth (DD/MM/YYYY) :</span>
              <span className="flex-grow border-b border-dotted border-black">{document.patientDOB}</span>
            </div>
            <div className="flex items-end mb-1">
              <span className="font-semibold shrink-0 mr-1">Age :</span>
              <span className="flex-grow border-b border-dotted border-black">{document.patientAgeDetail}</span>
            </div>
            <div className="flex items-end mb-1">
              <span className="font-semibold shrink-0 mr-1">HN :</span>
              <span className="w-24 border-b border-dotted border-black mr-2">{document.hn}</span>
              <span className="font-semibold shrink-0 mr-1">VN/AN :</span>
              <span className="flex-grow border-b border-dotted border-black">{document.vn}</span>
            </div>
            <div className="flex items-end mb-1">
              <span className="font-semibold shrink-0 mr-1">Visit/Admit Date:</span>
              <span className="w-20 border-b border-dotted border-black mr-2">{document.orDate}</span>
              <span className="font-semibold shrink-0 mr-1">Gender :</span>
              <span className="flex-grow border-b border-dotted border-black">{document.patientGender}</span>
            </div>
            <div className="flex items-end">
              <span className="font-semibold shrink-0 mr-1">Allergies:</span>
              <span className="font-bold flex-grow border-b border-dotted border-black">{document.allergies}</span>
            </div>
          </div>

          {/* QR Code Column */}
          <div className="col-span-2 flex flex-col items-center justify-center">
            <QrCode className="w-[70px] h-[70px] text-black" />
          </div>
        </div>

        {/* Row 2: Medical Details */}
        <div className="grid grid-cols-12 gap-0 border border-black mb-2 text-[11px] bg-gray-50/50">
          <div className="col-span-3 p-1.5 border-r border-black flex flex-col">
            <div>
              <span className="font-semibold block">เลขที่อ้างอิง การตรวจสอบสิทธิ์/</span>
              <span className="text-[10px] block mb-1">Pre-Authorize-Ref.:</span>
            </div>
            <div>{document.preAuthorizeRef}</div>
          </div>
          <div className="col-span-6 p-1.5 border-r border-black flex flex-col justify-between relative">
            <div className="mb-1">
              <span className="font-semibold whitespace-nowrap mr-1">วินิจฉัยโรค/Diagnosis :</span>
              <span>{document.diagnosis}</span>
            </div>
            <div className="mb-3">
              <span className="font-semibold whitespace-nowrap mr-1">หัตถการ/Procedure :</span>
              <span>{document.procedure}</span>
            </div>
            <div className="flex justify-between items-center mt-auto pr-2">
              <div className="flex items-center gap-1.5">
                {document.admitType === 'Admit' ? <CheckSquare className="w-3.5 h-3.5 text-black" strokeWidth={2.5} /> : <Square className="w-3.5 h-3.5 text-black" strokeWidth={2.5} />}
                <span>Admit</span>
              </div>
              <div className="flex gap-1 items-end">
                <span>LOS:</span>
                <span className="border-b border-dotted border-gray-400 w-32 inline-block h-3">{document.los}</span>
              </div>
              <div className="flex items-center gap-1.5">
                {document.admitType === 'Day Case' ? <CheckSquare className="w-3.5 h-3.5 text-black" strokeWidth={2.5} /> : <Square className="w-3.5 h-3.5 text-black" strokeWidth={2.5} />}
                <span>Day Case</span>
              </div>
            </div>
          </div>
          <div className="col-span-3 p-1.5 flex flex-col justify-between">
            <div className="mb-2">
              <span className="font-semibold block">ชนิดของการดมยา/Anesthesia :</span>
              <span>{document.anesthesia}</span>
            </div>
            <div className="whitespace-nowrap text-[10.5px] tracking-tighter">
              <span className="font-semibold">วันนัดผ่าตัด/OR date : </span>
              <span>{document.orDate}</span>
            </div>
          </div>
        </div>

        {/* Row 3: Cost Breakdown Table */}
        <table className="w-full border-collapse border border-black text-[12px] mb-2">
          <thead className="bg-gray-200 font-semibold">
            <tr>
              <th className="border border-black p-1.5 text-left w-20">SIM B</th>
              <th className="border border-black p-1.5 text-left">รายละเอียดค่ารักษาพยาบาล/Medical Cost Details</th>
              <th className="border border-black p-1.5 text-right w-40">จำนวนเงิน (บาท)/Amount (Baht)</th>
            </tr>
          </thead>
          <tbody>
            {(document.costItems || []).map((item, index) => (
              <tr key={index}>
                <td className="border border-black p-1.5">{item.simCode}</td>
                <td className="border border-black p-1.5">{item.description}</td>
                <td className="border border-black p-1.5 text-right">
                  {(item.amount || 0).toLocaleString(undefined, { minimumFractionDigits: 0 })}
                </td>
              </tr>
            ))}
            <tr className="bg-gray-100 font-bold text-[13px]">
              <td className="border border-black p-2" colSpan={2}>รวมค่าใช้จ่ายทั้งสิ้น/Total</td>
              <td className="border border-black p-2 text-right">
                {(document.totalAmount || 0).toLocaleString(undefined, { minimumFractionDigits: 0 })}
              </td>
            </tr>
          </tbody>
        </table>

        {/* Row 4: Note & Agreements */}
        <div className="mb-2 text-[11px] leading-tight space-y-1">
          <div className="flex items-end">
            <span className="font-bold w-10">Note:</span>
            <input 
              type="text"
              value={note}
              disabled={document.status === 'SIGNED' || document.status === 'EDSCARE_ARCHIVED'}
              onChange={(e) => {
                setNote(e.target.value);
                setHasUnsavedChanges(true);
              }}
              placeholder={document.status === 'SIGNED' ? 'ไม่มีหมายเหตุเพิ่มเติม (เอกสารล็อกการแก้ไข)' : 'พิมพ์หมายเหตุที่นี่...'}
              className="border-b border-dotted border-black flex-grow h-5 bg-transparent outline-none focus:bg-yellow-50/50 transition-colors px-1 disabled:opacity-80 disabled:cursor-not-allowed"
            />
          </div>
        </div>
          
        <div className="border border-black p-1.5 font-bold mb-1.5 text-[11px] bg-gray-100/50 flex flex-wrap items-center gap-1">
          <span className="shrink-0 mr-1">โปรดชำระเงินมัดจำ {document.depositPercent}% ของราคาประเมินก่อนเข้ารับบริการ / A Deposit of {document.depositPercent}% is required before surgery =</span>
          <div className="flex items-center flex-grow min-w-[160px]">
            <input 
              type="text"
              value={depositAmount}
              disabled={document.status === 'SIGNED' || document.status === 'EDSCARE_ARCHIVED'}
              onChange={(e) => {
                setDepositAmount(e.target.value);
                setHasUnsavedChanges(true);
              }}
              onBlur={handleDepositBlur}
              placeholder="ระบุยอดเงิน"
              className="flex-grow min-w-0 bg-transparent border-b border-dotted border-black h-5 outline-none focus:bg-yellow-50/50 px-1 font-bold disabled:opacity-80 disabled:cursor-not-allowed"
            />
            {document?.totalAmount && document.status !== 'SIGNED' && document.status !== 'EDSCARE_ARCHIVED' && (
              <button
                type="button"
                onClick={handleRecalculate80Percent}
                title="คลิกเพื่อคำนวณยอดมัดจำ 80% อัตโนมัติ"
                className="export-hide print:hidden text-[9px] text-blue-700 bg-blue-100/80 hover:bg-blue-200 border border-blue-300 rounded px-1.5 py-0.5 ml-2 cursor-pointer font-bold whitespace-nowrap shadow-2xs"
              >
                คำนวณ 80% (฿{((document.totalAmount || 0) * 0.8).toLocaleString()})
              </button>
            )}
          </div>
        </div>

          <div className={`space-y-2 px-2 py-2 rounded-lg transition-colors ${showErrorHighlight ? 'bg-rose-50/80 border border-rose-200' : ''}`}>
            <label className="flex items-start gap-2 cursor-pointer group">
              <div className={`mt-0.5 shrink-0 ${!isPending && !hasUnsavedChanges && 'opacity-50 pointer-events-none'}`}>
                {agree1 ? (
                  <CheckSquare className="w-4 h-4 text-black" strokeWidth={2} />
                ) : (
                  <Square className="w-4 h-4 text-gray-500 group-hover:text-black" strokeWidth={2} />
                )}
                <input 
                  type="checkbox" 
                  className="sr-only" 
                  checked={agree1} 
                  onChange={(e) => {
                    setAgree1(e.target.checked);
                    setHasUnsavedChanges(true);
                  }}
                />
              </div>
              <div className="text-gray-800 text-[11px] leading-relaxed">
                {(document.agreementText1 || '').split('\n').map((line, i) => (
                  <p key={i} className="mb-0.5 last:mb-0">{line}</p>
                ))}
              </div>
            </label>

            <label className="flex items-start gap-2 cursor-pointer group">
              <div className={`mt-0.5 shrink-0 ${!isPending && !hasUnsavedChanges && 'opacity-50 pointer-events-none'}`}>
                {agree2 ? (
                  <CheckSquare className="w-4 h-4 text-black" strokeWidth={2} />
                ) : (
                  <Square className="w-4 h-4 text-gray-500 group-hover:text-black" strokeWidth={2} />
                )}
                <input 
                  type="checkbox" 
                  className="sr-only" 
                  checked={agree2} 
                  onChange={(e) => {
                    setAgree2(e.target.checked);
                    setHasUnsavedChanges(true);
                  }}
                />
              </div>
              <div className="text-gray-800 text-[11px] leading-relaxed">
                {(document.agreementText2 || '').split('\n').map((line, i) => (
                  <p key={i} className="mb-1 last:mb-0">{line}</p>
                ))}
              </div>
            </label>
          </div>

        {/* Row 5: Exclusions */}
        <div className="mb-2 text-[11px] leading-relaxed">
          <div className="font-bold text-[12px] mb-1 flex items-center justify-between">
            <span>การประเมินราคานี้ไม่คุ้มครอง (This Estimate not Include)</span>
            <span id="strikethrough-hint" className="export-hide text-[9px] font-normal text-blue-600 print:hidden bg-blue-50 px-2 py-0.5 rounded-full border border-blue-100">แตะที่ข้อความเพื่อขีดฆ่า</span>
          </div>
          <div className="text-gray-700">
            {(document.exclusions || '').split('\n').map((line, lineIndex) => (
              <p key={lineIndex} className="mb-0.5 last:mb-0">
                {line.split(',').map((part, partIndex) => {
                  const globalIndex = `${lineIndex}-${partIndex}`;
                  const isStruck = struckExclusions.includes(globalIndex);
                  return (
                    <React.Fragment key={partIndex}>
                      <span 
                        onClick={() => {
                          setStruckExclusions(prev => {
                            setHasUnsavedChanges(true);
                            return prev.includes(globalIndex) 
                              ? prev.filter(i => i !== globalIndex) 
                              : [...prev, globalIndex];
                          });
                        }}
                        className={`cursor-pointer transition-colors duration-200 ${
                          isStruck 
                            ? 'line-through text-gray-400 decoration-red-500/70 decoration-2' 
                            : 'hover:bg-yellow-100'
                        }`}
                        title="แตะเพื่อขีดฆ่า/ยกเลิกขีดฆ่า"
                      >
                        {part}
                      </span>
                      {partIndex < line.split(',').length - 1 && <span>,</span>}
                    </React.Fragment>
                  );
                })}
              </p>
            ))}
          </div>
        </div>

        {/* Row 6: Signatures (ใช้ local signatures ไม่เซฟออโต้จนกว่าจะกด Save) */}
        <div className="grid grid-cols-3 gap-8 text-[11px] mt-6 mb-1 px-4">
          
          {/* Patient Signature Slot (iPad Interactive) */}
          <div className="flex flex-col items-center">
            <div className="w-full border-b border-dotted border-black h-10 mb-2 flex items-end justify-center pb-1 relative">
              {!signatures?.PATIENT ? (
                <div 
                  className={`export-hide print:hidden absolute inset-0 -top-4 rounded-xl border-2 border-dashed flex flex-col items-center justify-center transition-all ${
                    canSign 
                      ? 'border-blue-400 bg-blue-50/50 cursor-pointer hover:bg-blue-100/60' 
                      : 'border-gray-300 bg-gray-50 opacity-60 cursor-not-allowed'
                  }`}
                  onClick={() => {
                    if (canSign) {
                      setSignModalRole('PATIENT');
                    } else {
                      setErrorToast("กรุณาติ๊กช่องสี่เหลี่ยมด้านบน เพื่อยอมรับเงื่อนไขการประเมินราคาให้ครบก่อนเซ็นเอกสารครับ");
                      setShowErrorHighlight(true);
                      setTimeout(() => {
                        setErrorToast(null);
                        setShowErrorHighlight(false);
                      }, 3500);
                    }
                  }}
                >
                  <PenTool className={`w-5 h-5 mb-1 ${canSign ? 'text-blue-500 animate-bounce' : 'text-gray-400'}`} />
                  <span className={`font-bold text-xs ${canSign ? 'text-blue-700' : 'text-gray-500'}`}>
                    {canSign ? 'แตะที่นี่เพื่อลงลายมือชื่อ' : 'กรุณาติ๊กยอมรับเงื่อนไขก่อนเซ็น'}
                  </span>
                </div>
              ) : (
                <div className="absolute bottom-0 w-full flex items-center justify-center translate-y-1 group">
                  <img 
                    src={signatures.PATIENT.signatureDataUrl} 
                    alt="Signature" 
                    className="max-h-20 w-auto object-contain scale-[1.3] mix-blend-multiply"
                  />
                  <button
                    onClick={() => setSignModalRole('PATIENT')}
                    className="export-hide print:hidden absolute -top-4 right-0 bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] font-medium px-2 py-0.5 rounded-full border border-slate-300 shadow-2xs transition cursor-pointer"
                    title="เซ็นใหม่"
                  >
                    เซ็นใหม่
                  </button>
                </div>
              )}
            </div>
            <div className="text-center w-full text-[9px] whitespace-nowrap tracking-tighter">
              (ผู้ป่วย, ญาติ / Patient or Representative)
            </div>
            {signatures?.PATIENT && (
               <div className="text-[9px] text-gray-500 mt-1">
                 {signatures.PATIENT.signedAt}
               </div>
            )}
          </div>

          {/* Hospital Estimator Slot */}
          <div className="flex flex-col items-center">
            <div className="w-full border-b border-dotted border-black h-10 mb-2 flex items-end justify-center pb-1 relative">
              {!signatures?.ESTIMATOR ? (
                <div 
                  className={`export-hide print:hidden absolute inset-0 -top-4 rounded-xl border-2 border-dashed flex flex-col items-center justify-center transition-all border-blue-400 bg-blue-50/50 cursor-pointer hover:bg-blue-100/60`}
                  onClick={() => setSignModalRole('ESTIMATOR')}
                >
                  <PenTool className={`w-5 h-5 mb-1 text-blue-500`} />
                  <span className={`font-bold text-xs text-blue-700`}>แตะเพื่อลงลายมือชื่อ</span>
                </div>
              ) : (
                <div className="absolute bottom-0 w-full flex items-center justify-center translate-y-1 group">
                  <img 
                    src={signatures.ESTIMATOR.signatureDataUrl} 
                    alt="Signature" 
                    className="max-h-20 w-auto object-contain scale-[1.3] mix-blend-multiply"
                  />
                  <button
                    onClick={() => setSignModalRole('ESTIMATOR')}
                    className="export-hide print:hidden absolute -top-4 right-0 bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] font-medium px-2 py-0.5 rounded-full border border-slate-300 shadow-2xs transition cursor-pointer"
                    title="เซ็นใหม่"
                  >
                    เซ็นใหม่
                  </button>
                </div>
              )}
            </div>
            <div className="text-center w-full text-[9px] whitespace-nowrap tracking-tighter">
              (เจ้าหน้าที่ประเมินค่าใช้จ่าย / Hospital Estimator)
            </div>
            {signatures?.ESTIMATOR && (
               <div className="text-[9px] text-gray-500 mt-1">
                 {signatures.ESTIMATOR.signedAt}
               </div>
            )}
          </div>

          {/* International Coordinator Slot */}
          <div className="flex flex-col items-center">
            <div className="w-full border-b border-dotted border-black h-10 mb-2 flex items-end justify-center pb-1 relative">
              {!signatures?.COORDINATOR ? (
                <div 
                  className={`export-hide print:hidden absolute inset-0 -top-4 rounded-xl border-2 border-dashed flex flex-col items-center justify-center transition-all border-blue-400 bg-blue-50/50 cursor-pointer hover:bg-blue-100/60`}
                  onClick={() => setSignModalRole('COORDINATOR')}
                >
                  <PenTool className={`w-5 h-5 mb-1 text-blue-500`} />
                  <span className={`font-bold text-xs text-blue-700`}>แตะเพื่อลงลายมือชื่อ</span>
                </div>
              ) : (
                <div className="absolute bottom-0 w-full flex items-center justify-center translate-y-1 group">
                  <img 
                    src={signatures.COORDINATOR.signatureDataUrl} 
                    alt="Signature" 
                    className="max-h-20 w-auto object-contain scale-[1.3] mix-blend-multiply"
                  />
                  <button
                    onClick={() => setSignModalRole('COORDINATOR')}
                    className="export-hide print:hidden absolute -top-4 right-0 bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] font-medium px-2 py-0.5 rounded-full border border-slate-300 shadow-2xs transition cursor-pointer"
                    title="เซ็นใหม่"
                  >
                    เซ็นใหม่
                  </button>
                </div>
              )}
            </div>
            <div className="text-center w-full text-[9px] whitespace-nowrap tracking-tighter">
              (ผู้ประสานงาน / International Coordinator)
            </div>
            {signatures?.COORDINATOR && (
               <div className="text-[9px] text-gray-500 mt-1">
                 {signatures.COORDINATOR.signedAt}
               </div>
            )}
          </div>
        </div>

        <div className="text-[9px] text-gray-600 mt-3">
          <span className="font-bold">***หมายเหตุ เอกสารนี้มีระยะเวลา {document.validDays || 30} วัน นับจากวันที่ทำการประเมินราคา</span>
          <span> Remark: This document is valid {document.validDays || 30} days after agreement to this estimate.</span>
        </div>

        {/* Row 7: Footer */}
        <div className="mt-auto pt-4 flex justify-between items-end text-[9px] text-gray-600">
          <div className="w-1/3"></div>
          <div className="w-1/3 text-center">1/1</div>
          <div className="w-1/3 text-right">{document.formCode || 'M/R-ADM-001.1 Rev.0'}</div>
        </div>
        
        </div> {/* End Content Wrapper */}
      </div>

      {/* Signature Modal */}
      <SignatureModal
        document={document}
        isOpen={!!signModalRole}
        role={signModalRole}
        onClose={() => setSignModalRole(null)}
        onConfirmSignature={handleConfirmSignature}
      />

      {/* Save / Export Modal (PDF / JPEG + Save Button) */}
      <SaveExportModal
        isOpen={isSaveModalOpen}
        onClose={() => setIsSaveModalOpen(false)}
        onConfirmSave={({ format, saveFormData }) => handleExportDocument(format, saveFormData)}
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
              คุณมีลายเซ็นหรือข้อมูลในแบบฟอร์มที่เพิ่งแก้ไขและยังไม่ได้กด <strong>บันทึก (Save)</strong> หากออกจากหน้านี้ ข้อมูลใหม่จะไม่ถูกบันทึกเข้าสู่ระบบ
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

      {/* EDSCare Confirmation Modal */}
      {showArchiveModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200">
          <div 
            className="bg-white rounded-3xl shadow-2xl max-w-md w-full overflow-hidden border border-slate-100"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-gradient-to-r from-emerald-800 to-teal-900 text-white p-5 flex items-start justify-between">
              <div className="flex items-center space-x-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center text-emerald-300">
                  <ShieldCheck className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="font-bold text-base">ยืนยันการนำเข้า EDSCare</h3>
                  <p className="text-xs text-emerald-200">บันทึกประวัติการนำเข้าไฟล์เวชระเบียน</p>
                </div>
              </div>
              <button 
                onClick={() => setShowArchiveModal(false)}
                className="text-emerald-300 hover:text-white p-1 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 text-xs space-y-1">
                <div className="font-bold text-slate-800">{document.patientName}</div>
                <div className="text-slate-500">HN: {document.hn} • {document.procedure || document.documentType}</div>
                <div className="text-blue-700 font-semibold pt-1">
                  Signed PDF: <span className="font-mono">cost-estimate-{document.hn}.pdf</span>
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  ชื่อเจ้าหน้าที่ผู้ทำรายการนำเข้า:
                </label>
                <input
                  type="text"
                  value={staffNameInput}
                  onChange={(e) => setStaffNameInput(e.target.value)}
                  placeholder="ระบุชื่อเจ้าหน้าที่..."
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:bg-white"
                />
                <p className="text-[11px] text-slate-400 mt-1">
                  ระบบจะบันทึกวัน-เวลา และชื่อเจ้าหน้าที่ลงใน Audit Log อัตโนมัติ และเปลี่ยนสถานะเป็นสีเขียว
                </p>
              </div>
            </div>

            <div className="bg-slate-50 px-6 py-4 border-t border-slate-200 flex justify-end space-x-2">
              <button
                type="button"
                onClick={() => setShowArchiveModal(false)}
                disabled={isSubmittingArchive}
                className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 text-xs font-semibold cursor-pointer"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                onClick={handleConfirmArchive}
                disabled={isSubmittingArchive}
                className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-md shadow-emerald-500/20 active:scale-95 disabled:opacity-50 cursor-pointer flex items-center"
              >
                <Check className="w-4 h-4 mr-1.5" strokeWidth={3} />
                {isSubmittingArchive ? 'กำลังบันทึก...' : 'ยืนยันปิดงาน EDSCare'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
