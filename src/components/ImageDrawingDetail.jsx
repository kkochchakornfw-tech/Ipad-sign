import React, { useState, useRef, useEffect } from 'react';
import { 
  ChevronLeft, 
  Eraser, 
  Download, 
  CheckCircle2, 
  AlertCircle, 
  ArrowLeft,
  Save,
  FileText,
  Image,
  Loader2
} from 'lucide-react';
import { toJpeg } from 'html-to-image';
import { jsPDF } from 'jspdf';
import { saveAs } from 'file-saver';
import SaveExportModal from './SaveExportModal';

export default function ImageDrawingDetail({ document, onBack, onSaveSignature }) {
  const [toastMessage, setToastMessage] = useState(null);
  const [errorToast, setErrorToast] = useState(null);
  const [isExporting, setIsExporting] = useState(false);
  const [isSaveModalOpen, setIsSaveModalOpen] = useState(false);
  
  const containerRef = useRef(null);
  const canvasRef = useRef(null);
  const ctxRef = useRef(null);
  const [isDrawing, setIsDrawing] = useState(false);
  
  // Resize canvas to match the image dimensions
  const initCanvas = () => {
    if (canvasRef.current && containerRef.current) {
      const canvas = canvasRef.current;
      const rect = containerRef.current.getBoundingClientRect();
      
      if (canvas.width !== rect.width || canvas.height !== rect.height) {
        canvas.width = rect.width;
        canvas.height = rect.height;
      }
      
      const ctx = canvas.getContext('2d');
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#2563eb'; // Blue ink
      ctxRef.current = ctx;
    }
  };

  useEffect(() => {
    // Wait a bit for the image to load and take up space
    const timer = setTimeout(initCanvas, 500);
    window.addEventListener('resize', initCanvas);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('resize', initCanvas);
    };
  }, []);

  const getCoordinates = (e) => {
    if (!canvasRef.current) return { offsetX: 0, offsetY: 0 };
    const rect = canvasRef.current.getBoundingClientRect();
    if (e.touches && e.touches.length > 0) {
      return {
        offsetX: e.touches[0].clientX - rect.left,
        offsetY: e.touches[0].clientY - rect.top
      };
    }
    return {
      offsetX: e.nativeEvent.offsetX,
      offsetY: e.nativeEvent.offsetY
    };
  };

  const startDrawing = (e) => {
    if (!ctxRef.current) return;
    const { offsetX, offsetY } = getCoordinates(e);
    ctxRef.current.beginPath();
    ctxRef.current.moveTo(offsetX, offsetY);
    setIsDrawing(true);
  };

  const draw = (e) => {
    if (!isDrawing || !ctxRef.current) return;
    e.preventDefault(); 
    const { offsetX, offsetY } = getCoordinates(e);
    ctxRef.current.lineTo(offsetX, offsetY);
    ctxRef.current.stroke();
  };

  const stopDrawing = () => {
    if (!ctxRef.current) return;
    ctxRef.current.closePath();
    setIsDrawing(false);
  };

  const clearCanvas = () => {
    if (canvasRef.current && ctxRef.current) {
      ctxRef.current.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
    }
  };

  const handleExportDocument = async (format = 'PDF') => {
    if (!containerRef.current) return;
    setIsExporting(true);
    try {
      const node = containerRef.current;
      
      const exportOptions = {
        quality: 0.98,
        backgroundColor: 'white',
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

      await new Promise(resolve => setTimeout(resolve, 50));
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
        const filename = `annotated-doc-${document.hn}.pdf`;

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

        setToastMessage('บันทึกเป็นไฟล์ PDF สำเร็จ!');
      } else {
        const response = await fetch(dataUrl);
        const blob = await response.blob();
        const filename = `annotated-doc-${document.hn}.jpg`;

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

        setToastMessage('บันทึกเป็นไฟล์ JPEG สำเร็จ!');
      }

      // Update status in mock service
      if (onSaveSignature) {
        await onSaveSignature({ 
          documentId: document.id,
          status: 'COMPLETED'
        });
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
    }
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-16 print:m-0 print:p-0 print:space-y-0">
      {toastMessage && (
        <div className="print:hidden fixed top-6 right-6 z-50 bg-emerald-600 text-white px-5 py-3.5 rounded-2xl shadow-xl flex items-center space-x-2 animate-bounce">
          <CheckCircle2 className="w-5 h-5" />
          <span className="text-sm font-semibold">{toastMessage}</span>
        </div>
      )}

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
            onClick={onBack}
            className="inline-flex items-center px-3.5 py-2.5 rounded-xl border border-slate-200 text-slate-700 bg-white hover:bg-slate-50 font-medium text-sm transition cursor-pointer shadow-2xs"
          >
            <ArrowLeft className="w-4 h-4 mr-2 text-slate-500" />
            กลับไปหน้ารายการเอกสาร
          </button>
          
          <button
            onClick={clearCanvas}
            className="inline-flex items-center px-3.5 py-2.5 rounded-xl border border-rose-200 text-rose-700 bg-rose-50 hover:bg-rose-100 font-medium text-sm transition cursor-pointer shadow-2xs"
          >
            <Eraser className="w-4 h-4 mr-1.5" />
            ล้างภาพวาด
          </button>

          {/* Primary Save Button */}
          <button
            onClick={() => setIsSaveModalOpen(true)}
            disabled={isExporting}
            className="inline-flex items-center px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm transition cursor-pointer shadow-md shadow-blue-500/20 active:scale-95 disabled:opacity-50"
            title="บันทึกเอกสารและเลือกรูปแบบไฟล์ (PDF หรือ JPEG)"
          >
            <Save className="w-4 h-4 mr-2" />
            บันทึกเอกสาร (Save)
          </button>

          <div className="h-6 w-px bg-slate-200 mx-1 hidden sm:block" />

          {/* ปุ่มด่วน: บันทึกเป็น PDF */}
          <button
            onClick={() => handleExportDocument('PDF')}
            disabled={isExporting}
            className="inline-flex items-center px-3.5 py-2.5 rounded-xl border border-rose-200 text-rose-700 bg-rose-50 hover:bg-rose-100 font-semibold text-sm transition cursor-pointer shadow-2xs active:scale-95 disabled:opacity-50"
            title="กดบันทึกเป็นไฟล์ PDF"
          >
            <FileText className="w-4 h-4 mr-1.5 text-rose-600" />
            บันทึกเป็น PDF
          </button>

          {/* ปุ่มด่วน: บันทึกเป็น JPEG */}
          <button
            onClick={() => handleExportDocument('JPEG')}
            disabled={isExporting}
            className="inline-flex items-center px-3.5 py-2.5 rounded-xl border border-slate-200 text-slate-700 bg-slate-50 hover:bg-slate-100 font-semibold text-sm transition cursor-pointer shadow-2xs active:scale-95 disabled:opacity-50"
            title="กดบันทึกเป็นไฟล์ JPEG"
          >
            <Image className="w-4 h-4 mr-1.5 text-blue-600" />
            บันทึกเป็น JPEG
          </button>
        </div>
        
        <div className="flex items-center space-x-2">
          <span className="inline-flex items-center px-3.5 py-2 rounded-xl bg-blue-50 text-blue-700 border border-blue-200 text-xs font-bold">
            โหมดขีดเขียนอิสระ (Freehand Draw)
          </span>
        </div>
      </div>

      {/* Drawing Canvas Container */}
      <div 
        ref={containerRef} 
        className="bg-white mx-auto relative paper-shadow print:shadow-none print:m-0 cursor-crosshair overflow-hidden"
        style={{ width: 'fit-content' }}
      >
        <img 
          src={document.imageUrl} 
          alt="Scanned Document" 
          className="max-w-[210mm] w-full h-auto select-none pointer-events-none block" 
          onLoad={initCanvas}
        />
        <canvas
          ref={canvasRef}
          onMouseDown={startDrawing}
          onMouseMove={draw}
          onMouseUp={stopDrawing}
          onMouseLeave={stopDrawing}
          onTouchStart={startDrawing}
          onTouchMove={draw}
          onTouchEnd={stopDrawing}
          className="absolute top-0 left-0 w-full h-full z-10 touch-none"
        />
      </div>

      {/* Save / Export Modal (PDF / JPEG + Save Button) */}
      <SaveExportModal
        isOpen={isSaveModalOpen}
        onClose={() => setIsSaveModalOpen(false)}
        onConfirmSave={({ format }) => handleExportDocument(format)}
        document={document}
        isSaving={isExporting}
      />
    </div>
  );
}
