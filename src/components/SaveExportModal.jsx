import React, { useState } from 'react';
import { 
  X, 
  FileText, 
  Save, 
  CheckCircle2, 
  Clock, 
  ShieldCheck, 
  Loader2, 
  Check, 
  Download,
  FolderOutput,
  Sparkles
} from 'lucide-react';

export default function SaveExportModal({ 
  isOpen, 
  onClose, 
  onConfirmSave, 
  document, 
  isSaving = false 
}) {
  const [saveFormData, setSaveFormData] = useState(true);

  if (!isOpen || !document) return null;

  const handleSave = () => {
    onConfirmSave({
      format: 'PDF', // Pure PDF standard only
      saveFormData
    });
  };

  const isSigned = document.status === 'SIGNED' || document.status === 'EDSCARE_ARCHIVED';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs transition-opacity animate-in fade-in duration-200">
      <div 
        className="bg-white rounded-3xl shadow-2xl max-w-lg w-full overflow-hidden border border-slate-100 flex flex-col transform transition-all scale-100"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header - Medical Pure PDF Pipeline */}
        <div className="bg-gradient-to-r from-blue-900 via-slate-800 to-slate-900 text-white p-5 sm:p-6 flex items-start justify-between">
          <div className="flex items-center space-x-3">
            <div className="w-12 h-12 rounded-2xl bg-rose-500/20 border border-rose-400/30 flex items-center justify-center text-rose-300">
              <FileText className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h3 className="text-lg font-bold">บันทึกเอกสารเวชระเบียน</h3>
                <span className="text-[10px] bg-rose-500/30 text-rose-200 border border-rose-400/30 px-2 py-0.5 rounded-full font-bold">
                  Pure PDF
                </span>
              </div>
              <p className="text-xs text-blue-200 mt-0.5">
                บันทึกลายเซ็น & ส่งออกไฟล์ Signed PDF สู่โฟลเดอร์ Outbox
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            disabled={isSaving}
            className="text-slate-400 hover:text-white rounded-xl p-1.5 transition hover:bg-white/10"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 space-y-5">
          {/* Document Summary Info */}
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 flex items-center justify-between text-xs">
            <div className="space-y-0.5">
              <div className="font-bold text-slate-800">{document.patientName}</div>
              <div className="text-slate-500">HN: {document.hn} • VN: {document.vn}</div>
            </div>
            <div>
              {document.status === 'EDSCARE_ARCHIVED' ? (
                <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-800 font-semibold text-[11px]">
                  <ShieldCheck className="w-3.5 h-3.5 mr-1 text-emerald-600" />
                  เข้า EDSCare แล้ว
                </span>
              ) : isSigned ? (
                <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-blue-100 text-blue-800 font-semibold text-[11px]">
                  <CheckCircle2 className="w-3.5 h-3.5 mr-1 text-blue-600" />
                  เซ็นแล้ว (รอเข้า EDSCare)
                </span>
              ) : (
                <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-amber-100 text-amber-800 font-semibold text-[11px]">
                  <Clock className="w-3.5 h-3.5 mr-1 text-amber-600" />
                  พร้อมบันทึก
                </span>
              )}
            </div>
          </div>

          {/* Standard Hospital PDF Specification Banner */}
          <div className="border-2 border-rose-500/80 bg-rose-50/50 rounded-2xl p-4 space-y-2 relative">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2.5">
                <div className="w-9 h-9 rounded-xl bg-rose-600 text-white flex items-center justify-center font-bold text-xs shadow-xs">
                  PDF
                </div>
                <div>
                  <h4 className="text-sm font-bold text-slate-900">
                    มาตรฐานเอกสารเวชระเบียนสากล (A4 Pure PDF)
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    ความคมชัดระดับ Vector ไร้การบีบอัดภาพแตก • ฝัง Audit Trail ลายเซ็น
                  </p>
                </div>
              </div>
              <span className="text-[10px] bg-rose-600 text-white px-2 py-0.5 rounded-full font-bold">
                100% PDF Only
              </span>
            </div>

            <div className="pt-2 border-t border-rose-200/60 grid grid-cols-2 gap-2 text-[11px] text-slate-600">
              <div className="flex items-center space-x-1.5">
                <Check className="w-3.5 h-3.5 text-emerald-600" strokeWidth={3} />
                <span>ขนาดไฟล์เล็ก (~150-300 KB)</span>
              </div>
              <div className="flex items-center space-x-1.5">
                <Check className="w-3.5 h-3.5 text-emerald-600" strokeWidth={3} />
                <span>รองรับหลายหน้าในไฟล์เดียว</span>
              </div>
              <div className="flex items-center space-x-1.5">
                <Check className="w-3.5 h-3.5 text-emerald-600" strokeWidth={3} />
                <span>พร้อมส่งต่อไปยังระบบ EDSCare</span>
              </div>
              <div className="flex items-center space-x-1.5">
                <Check className="w-3.5 h-3.5 text-emerald-600" strokeWidth={3} />
                <span>ตัด JPEG ออก 100% ตามข้อตกลง</span>
              </div>
            </div>
          </div>

          {/* Form Options */}
          <div className="bg-slate-50 rounded-2xl p-3.5 border border-slate-200 space-y-2">
            <label className="flex items-center space-x-2.5 cursor-pointer text-xs text-slate-700 select-none">
              <input
                type="checkbox"
                checked={saveFormData}
                onChange={(e) => setSaveFormData(e.target.checked)}
                className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 border-slate-300"
              />
              <span className="font-semibold">
                อัปเดตข้อมูลแบบฟอร์มลงระบบ (หมายเหตุ, ยอดมัดจำ, ขีดฆ่า, ลายมือชื่อ)
              </span>
            </label>
            <div className="text-[11px] text-slate-500 pl-6.5 flex items-center space-x-1">
              <FolderOutput className="w-3.5 h-3.5 text-blue-600 shrink-0" />
              <span>
                โฟลเดอร์ปลายทาง: <span className="font-mono text-slate-700 font-semibold">\Outbox\cost-estimate-{document.hn}.pdf</span>
              </span>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="bg-slate-50 px-6 py-4 border-t border-slate-200 flex items-center justify-end space-x-3">
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 font-medium text-sm transition cursor-pointer"
          >
            ยกเลิก
          </button>
          
          <button
            type="button"
            onClick={handleSave}
            disabled={isSaving}
            className="inline-flex items-center justify-center px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm transition shadow-lg shadow-blue-500/25 active:scale-95 disabled:opacity-50 cursor-pointer"
          >
            {isSaving ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                กำลังสร้างไฟล์ PDF และบันทึก...
              </>
            ) : (
              <>
                <Save className="w-4 h-4 mr-2" />
                บันทึกเอกสาร PDF (Save to Outbox)
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
