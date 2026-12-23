import React, { useState, useMemo, useEffect, useRef } from 'react';
import { 
  Search, 
  Filter, 
  FileText, 
  Clock, 
  CheckCircle2, 
  AlertCircle, 
  AlertTriangle,
  User, 
  Calendar, 
  Building2, 
  ArrowRight,
  PenTool,
  ChevronRight,
  ShieldCheck,
  Send,
  Check,
  X,
  CalendarDays,
  FolderCheck,
  RefreshCw,
  Upload,
  Loader2
} from 'lucide-react';

export default function DocumentList({ documents, onSelectDocument, onConfirmEDSCare, onUploadPdfs, loading }) {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL'); // ALL | PENDING | SIGNED | EDSCARE_ARCHIVED
  const [dateFilter, setDateFilter] = useState('TODAY'); // TODAY | YESTERDAY | LAST_7_DAYS | CUSTOM | ALL
  const [customStartDate, setCustomStartDate] = useState('');
  const [customEndDate, setCustomEndDate] = useState('');
  
  // Modal state for EDSCare confirmation
  const [archivingDoc, setArchivingDoc] = useState(null);
  const [staffName, setStaffName] = useState('พว. สุภาพร ชัยเจริญ (เวชระเบียน)');
  const [isSubmittingArchive, setIsSubmittingArchive] = useState(false);

  // PDF upload
  const fileInputRef = useRef(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadResults, setUploadResults] = useState([]);

  const handleFilesSelected = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = ''; // allow picking the same file again
    if (files.length === 0) return;

    setIsUploading(true);
    setUploadResults([]);
    try {
      const results = await onUploadPdfs(files);
      setUploadResults(results);
      const accepted = results.filter((r) => r.ok);
      if (accepted.length > 0) {
        // Clear filters that could hide the uploaded documents
        setStatusFilter('ALL');
        setSearchTerm('');
        setDateFilter(accepted.some((r) => r.duplicate) ? 'ALL' : 'TODAY');
      }
    } finally {
      setIsUploading(false);
    }
  };

  // Time boundaries with real-time clock (updates every 15s)
  const [currentTime, setCurrentTime] = useState(new Date());

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 15000);
    return () => clearInterval(timer);
  }, []);

  const todayStart = useMemo(() => new Date(currentTime.getFullYear(), currentTime.getMonth(), currentTime.getDate(), 0, 0, 0), [currentTime]);
  const todayEnd = useMemo(() => new Date(currentTime.getFullYear(), currentTime.getMonth(), currentTime.getDate(), 23, 59, 59, 999), [currentTime]);
  const yesterdayStart = useMemo(() => new Date(todayStart.getTime() - 24 * 60 * 60 * 1000), [todayStart]);
  const yesterdayEnd = useMemo(() => new Date(todayStart.getTime() - 1), [todayStart]);
  const last7DaysStart = useMemo(() => new Date(todayStart.getTime() - 7 * 24 * 60 * 60 * 1000), [todayStart]);

  // Alert 1: Signed documents waiting > 2 hours for EDSCare
  const delayedSignedDocs = useMemo(() => {
    return documents.filter(doc => {
      if (doc.status !== 'SIGNED') return false;
      const signedTime = doc.isoSignedAt 
        ? new Date(doc.isoSignedAt) 
        : (doc.isoCreatedAt ? new Date(doc.isoCreatedAt) : new Date(doc.createdDate));
      if (isNaN(signedTime.getTime())) return false;
      const diffHours = (currentTime.getTime() - signedTime.getTime()) / (1000 * 60 * 60);
      return diffHours >= 2;
    });
  }, [documents, currentTime]);

  // Alert 2: Overdue documents from yesterday or earlier that are not archived yet
  const overdueDocs = useMemo(() => {
    return documents.filter(doc => {
      if (doc.status === 'EDSCARE_ARCHIVED') return false;
      const createdTime = doc.isoCreatedAt ? new Date(doc.isoCreatedAt) : new Date(doc.createdDate);
      if (isNaN(createdTime.getTime())) return false;
      return createdTime < todayStart;
    });
  }, [documents, todayStart]);

  // Filtered documents
  const filteredDocs = useMemo(() => {
    return documents.filter((doc) => {
      const docDate = doc.isoCreatedAt ? new Date(doc.isoCreatedAt) : new Date(doc.createdDate);
      
      // Date Filter
      if (dateFilter === 'TODAY') {
        if (isNaN(docDate.getTime()) || docDate < todayStart || docDate > todayEnd) return false;
      } else if (dateFilter === 'YESTERDAY') {
        if (isNaN(docDate.getTime()) || docDate < yesterdayStart || docDate > yesterdayEnd) return false;
      } else if (dateFilter === 'LAST_7_DAYS') {
        if (isNaN(docDate.getTime()) || docDate < last7DaysStart || docDate > todayEnd) return false;
      } else if (dateFilter === 'CUSTOM') {
        if (customStartDate) {
          const start = new Date(customStartDate);
          start.setHours(0, 0, 0, 0);
          if (docDate < start) return false;
        }
        if (customEndDate) {
          const end = new Date(customEndDate);
          end.setHours(23, 59, 59, 999);
          if (docDate > end) return false;
        }
      }

      // Status match
      if (statusFilter !== 'ALL' && doc.status !== statusFilter) {
        return false;
      }

      // Search term match
      if (searchTerm.trim()) {
        const term = searchTerm.toLowerCase();
        const matchesHN = doc.hn && doc.hn.toLowerCase().includes(term);
        const matchesName = doc.patientName && doc.patientName.toLowerCase().includes(term);
        const matchesType = doc.documentType && doc.documentType.toLowerCase().includes(term);
        const matchesDept = doc.department && doc.department.toLowerCase().includes(term);
        const matchesProc = doc.procedure && doc.procedure.toLowerCase().includes(term);
        return matchesHN || matchesName || matchesType || matchesDept || matchesProc;
      }
      return true;
    });
  }, [documents, statusFilter, dateFilter, customStartDate, customEndDate, searchTerm, todayStart, todayEnd, yesterdayStart, yesterdayEnd, last7DaysStart]);

  // Statistics calculation
  const pendingCount = documents.filter(d => d.status === 'PENDING').length;
  const signedCount = documents.filter(d => d.status === 'SIGNED').length;
  const archivedCount = documents.filter(d => d.status === 'EDSCARE_ARCHIVED').length;

  // Handle Quick EDSCare Confirm
  const handleOpenArchiveModal = (e, doc) => {
    e.stopPropagation();
    setArchivingDoc(doc);
  };

  const handleConfirmArchiveSubmit = async () => {
    if (!archivingDoc || !onConfirmEDSCare) return;
    setIsSubmittingArchive(true);
    try {
      await onConfirmEDSCare(archivingDoc.id, staffName);
      setArchivingDoc(null);
    } catch (err) {
      console.error(err);
      alert('เกิดข้อผิดพลาดในการบันทึก EDSCare: ' + err.message);
    } finally {
      setIsSubmittingArchive(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* PDF upload */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-slate-900">รายการเอกสาร</h2>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/pdf,.pdf"
            multiple
            onChange={handleFilesSelected}
            className="hidden"
            aria-label="เลือกไฟล์ PDF จาก iMed"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isUploading}
            className="inline-flex items-center justify-center px-5 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 active:bg-blue-800 disabled:opacity-60 disabled:cursor-wait text-white font-semibold text-sm shadow-xs transition cursor-pointer"
          >
            {isUploading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Upload className="w-4 h-4 mr-2" />}
            {isUploading ? 'กำลังอัปโหลด...' : 'อัปโหลด PDF จาก iMed'}
          </button>
        </div>

        {uploadResults.length > 0 && (
          <div role="status" className="bg-white border border-slate-200 rounded-2xl p-4 flex items-start justify-between gap-3">
            <ul className="space-y-2 text-sm min-w-0">
              {uploadResults.map((r, i) => (
                <li key={i} className="flex items-start gap-2">
                  {r.ok
                    ? <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0 text-emerald-600" />
                    : <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-rose-600" />}
                  <span className="min-w-0 break-words">
                    <span className="font-semibold text-slate-800">{r.name}</span>
                    <span className={r.ok ? 'text-slate-600' : 'text-rose-700'}>
                      {' - '}
                      {r.ok
                        ? `${r.duplicate ? 'มีในระบบอยู่แล้ว' : 'อัปโหลดแล้ว'} (HN ${r.document.hn}, ${r.document.patientName})`
                        : r.message}
                    </span>
                    {r.ok && r.document.costItemsWarning && (
                      <span className="block text-amber-800">{r.document.costItemsWarning}</span>
                    )}
                  </span>
                </li>
              ))}
            </ul>
            <button
              type="button"
              onClick={() => setUploadResults([])}
              aria-label="ปิดผลการอัปโหลด"
              className="p-2 -m-1 shrink-0 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      {/* ======================================================== */}
      {/* 1. ALERT BANNERS (Section 3.3 in INTEGRATION_PLAN)       */}
      {/* ======================================================== */}
      
      {/* Banner 1: Overdue Documents (Red) */}
      {overdueDocs.length > 0 && (
        <div className="bg-rose-50 border-2 border-rose-300/80 rounded-2xl p-4 sm:p-5 text-rose-900 shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 animate-in fade-in slide-in-from-top-2 duration-300">
          <div className="flex items-center space-x-3.5">
            <div className="w-10 h-10 rounded-xl bg-rose-500 text-white flex items-center justify-center shrink-0 shadow-xs">
              <AlertCircle className="w-6 h-6 animate-pulse" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <span className="font-bold text-sm sm:text-base text-rose-950">
                  แจ้งเตือนเอกสารตกค้างข้ามวัน (Overdue Documents)
                </span>
                <span className="bg-rose-600 text-white font-extrabold text-xs px-2 py-0.5 rounded-full">
                  {overdueDocs.length} ฉบับ
                </span>
              </div>
              <p className="text-xs text-rose-700 mt-0.5">
                มีเอกสารที่ส่งมาจากวันก่อนหน้าแต่ยังไม่ได้เซ็น หรือยังไม่ถูกนำเข้า EDSCare กรุณาตรวจสอบเพื่อป้องกันเวชระเบียนตกหล่น
              </p>
            </div>
          </div>
          <button
            onClick={() => {
              setDateFilter('ALL');
              setStatusFilter('PENDING');
            }}
            className="self-end sm:self-center px-4 py-2 bg-rose-600 hover:bg-rose-700 active:bg-rose-800 text-white text-xs font-bold rounded-xl transition shadow-sm cursor-pointer whitespace-nowrap"
          >
            ตรวจสอบเอกสารค้าง ({overdueDocs.length})
          </button>
        </div>
      )}

      {/* Banner 2: Delayed Signed Documents > 2 hours (Yellow / Amber) */}
      {delayedSignedDocs.length > 0 && (
        <div className="bg-amber-50 border-2 border-amber-300/80 rounded-2xl p-4 sm:p-5 text-amber-900 shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 animate-in fade-in slide-in-from-top-2 duration-300">
          <div className="flex items-center space-x-3.5">
            <div className="w-10 h-10 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0 shadow-xs">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <span className="font-bold text-sm sm:text-base text-amber-950">
                  แจ้งเตือนเอกสารเซ็นเสร็จค้างเกิน 2 ชั่วโมง
                </span>
                <span className="bg-amber-600 text-white font-extrabold text-xs px-2 py-0.5 rounded-full">
                  {delayedSignedDocs.length} ฉบับ
                </span>
              </div>
              <p className="text-xs text-amber-800 mt-0.5">
                มีเอกสารที่เซ็นเสร็จสมบูรณ์แล้วเกิน 2 ชั่วโมง แต่ยังไม่ได้รับการกด [ยืนยันเข้า EDSCare แล้ว]
              </p>
            </div>
          </div>
          <button
            onClick={() => {
              setDateFilter('ALL');
              setStatusFilter('SIGNED');
            }}
            className="self-end sm:self-center px-4 py-2 bg-amber-600 hover:bg-amber-700 active:bg-amber-800 text-white text-xs font-bold rounded-xl transition shadow-sm cursor-pointer whitespace-nowrap"
          >
            ดูกลุ่มค้างนำเข้า ({delayedSignedDocs.length})
          </button>
        </div>
      )}

      {/* ======================================================== */}
      {/* 2. SUMMARY KPI CARDS (3-Level Workflow)                 */}
      {/* ======================================================== */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {/* Card 1: PENDING */}
        <div 
          onClick={() => setStatusFilter(statusFilter === 'PENDING' ? 'ALL' : 'PENDING')}
          className={`cursor-pointer transition-all p-4 rounded-2xl border ${
            statusFilter === 'PENDING' 
              ? 'bg-amber-50 border-amber-400 ring-3 ring-amber-400/20 shadow-sm' 
              : 'bg-white border-slate-200 hover:border-amber-300 hover:shadow-xs'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs sm:text-sm font-semibold text-slate-600">1. รอลงนาม (iPad)</span>
            <div className="w-8 h-8 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline space-x-2">
            <span className="text-2xl sm:text-3xl font-extrabold text-amber-600">{pendingCount}</span>
            <span className="text-[11px] text-amber-700 font-medium">ฉบับรอเซ็น</span>
          </div>
          <div className="mt-1 text-[11px] text-slate-400">สถานะ: PENDING</div>
        </div>

        {/* Card 2: SIGNED (Waiting EDSCare) */}
        <div 
          onClick={() => setStatusFilter(statusFilter === 'SIGNED' ? 'ALL' : 'SIGNED')}
          className={`cursor-pointer transition-all p-4 rounded-2xl border ${
            statusFilter === 'SIGNED' 
              ? 'bg-blue-50 border-blue-400 ring-3 ring-blue-400/20 shadow-sm' 
              : 'bg-white border-slate-200 hover:border-blue-300 hover:shadow-xs'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs sm:text-sm font-semibold text-slate-600">2. เซ็นแล้ว (รอเข้า EDS)</span>
            <div className="w-8 h-8 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center">
              <Send className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline space-x-2">
            <span className="text-2xl sm:text-3xl font-extrabold text-blue-600">{signedCount}</span>
            <span className="text-[11px] text-blue-700 font-medium">ฉบับพร้อมส่ง</span>
          </div>
          <div className="mt-1 text-[11px] text-slate-400">สถานะ: SIGNED</div>
        </div>

        {/* Card 3: EDSCARE_ARCHIVED */}
        <div 
          onClick={() => setStatusFilter(statusFilter === 'EDSCARE_ARCHIVED' ? 'ALL' : 'EDSCARE_ARCHIVED')}
          className={`cursor-pointer transition-all p-4 rounded-2xl border ${
            statusFilter === 'EDSCARE_ARCHIVED' 
              ? 'bg-emerald-50 border-emerald-400 ring-3 ring-emerald-400/20 shadow-sm' 
              : 'bg-white border-slate-200 hover:border-emerald-300 hover:shadow-xs'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs sm:text-sm font-semibold text-slate-600">3. นำเข้า EDSCare แล้ว</span>
            <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
              <ShieldCheck className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline space-x-2">
            <span className="text-2xl sm:text-3xl font-extrabold text-emerald-600">{archivedCount}</span>
            <span className="text-[11px] text-emerald-700 font-medium">ฉบับสมบูรณ์</span>
          </div>
          <div className="mt-1 text-[11px] text-slate-400">สถานะ: ARCHIVED</div>
        </div>

        {/* Card 4: ALL DOCUMENTS */}
        <div 
          onClick={() => { setStatusFilter('ALL'); setDateFilter('ALL'); setSearchTerm(''); }}
          className={`cursor-pointer transition-all p-4 rounded-2xl border ${
            statusFilter === 'ALL' && dateFilter === 'ALL' && !searchTerm
              ? 'bg-slate-900 text-white shadow-sm' 
              : 'bg-white border-slate-200 hover:border-slate-300 hover:shadow-xs'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className={`text-xs sm:text-sm font-semibold ${statusFilter === 'ALL' && dateFilter === 'ALL' && !searchTerm ? 'text-slate-300' : 'text-slate-600'}`}>
              เอกสารทั้งหมด
            </span>
            <div className={`w-8 h-8 rounded-xl flex items-center justify-center ${statusFilter === 'ALL' && dateFilter === 'ALL' && !searchTerm ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-700'}`}>
              <FileText className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline space-x-2">
            <span className={`text-2xl sm:text-3xl font-extrabold ${statusFilter === 'ALL' && dateFilter === 'ALL' && !searchTerm ? 'text-white' : 'text-slate-800'}`}>
              {documents.length}
            </span>
            <span className={`text-[11px] font-medium ${statusFilter === 'ALL' && dateFilter === 'ALL' && !searchTerm ? 'text-slate-300' : 'text-slate-500'}`}>
              ฉบับในฐานข้อมูล
            </span>
          </div>
          <div className={`mt-1 text-[11px] ${statusFilter === 'ALL' && dateFilter === 'ALL' && !searchTerm ? 'text-slate-400' : 'text-slate-400'}`}>
            คลิกเพื่อดูทั้งหมด
          </div>
        </div>
      </div>

      {/* ======================================================== */}
      {/* 3. TOOLBAR: DATE FILTERS & SEARCH                       */}
      {/* ======================================================== */}
      <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
        {/* Date Filter Tabs (Section 3.1) */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div className="flex items-center space-x-2">
            <CalendarDays className="w-4 h-4 text-blue-600 shrink-0" />
            <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">
              ช่วงวันที่แสดงผล (Date Filter):
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <button
              onClick={() => setDateFilter('TODAY')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer flex items-center space-x-1.5 ${
                dateFilter === 'TODAY'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              <span>วันนี้ (Today)</span>
              {dateFilter === 'TODAY' && <span className="w-2 h-2 rounded-full bg-white"></span>}
            </button>

            <button
              onClick={() => setDateFilter('YESTERDAY')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                dateFilter === 'YESTERDAY'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              เมื่อวาน (Yesterday)
            </button>

            <button
              onClick={() => setDateFilter('LAST_7_DAYS')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                dateFilter === 'LAST_7_DAYS'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              7 วันย้อนหลัง
            </button>

            <button
              onClick={() => setDateFilter('CUSTOM')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                dateFilter === 'CUSTOM'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              เลือกช่วงวันที่...
            </button>

            <button
              onClick={() => setDateFilter('ALL')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                dateFilter === 'ALL'
                  ? 'bg-slate-800 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              ดูทุกช่วงเวลา
            </button>
          </div>
        </div>

        {/* Custom Date Picker Fields (Shown when CUSTOM is selected) */}
        {dateFilter === 'CUSTOM' && (
          <div className="p-3 bg-blue-50/60 border border-blue-200 rounded-xl flex flex-wrap items-center gap-3 text-xs animate-in fade-in duration-200">
            <span className="font-semibold text-blue-900">กำหนดวันที่เริ่มต้น - สิ้นสุด:</span>
            <div className="flex items-center space-x-2">
              <label className="text-slate-500">ตั้งแต่:</label>
              <input 
                type="date" 
                value={customStartDate} 
                onChange={(e) => setCustomStartDate(e.target.value)}
                className="bg-white border border-slate-300 rounded-lg px-2.5 py-1 text-slate-700 text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none"
              />
            </div>
            <div className="flex items-center space-x-2">
              <label className="text-slate-500">ถึง:</label>
              <input 
                type="date" 
                value={customEndDate} 
                onChange={(e) => setCustomEndDate(e.target.value)}
                className="bg-white border border-slate-300 rounded-lg px-2.5 py-1 text-slate-700 text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none"
              />
            </div>
            {(customStartDate || customEndDate) && (
              <button
                onClick={() => { setCustomStartDate(''); setCustomEndDate(''); }}
                className="text-xs text-rose-600 hover:underline font-semibold"
              >
                ล้างวันที่
              </button>
            )}
          </div>
        )}

        {/* Search Box & Status Filter Bar */}
        <div className="flex flex-col md:flex-row gap-3">
          {/* Search Box */}
          <div className="relative flex-1">
            <Search className="w-5 h-5 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="ค้นหาด้วย HN (เช่น 67-26-...), ชื่อผู้ป่วย, หรือหัตถการ..."
              className="w-full pl-12 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white transition"
            />
            {searchTerm && (
              <button 
                onClick={() => setSearchTerm('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400 hover:text-slate-600 px-2 py-1"
              >
                ล้าง
              </button>
            )}
          </div>

          {/* Status Filter Buttons */}
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            <button
              onClick={() => setStatusFilter('ALL')}
              className={`px-3.5 py-2.5 rounded-xl text-xs font-bold transition shrink-0 cursor-pointer ${
                statusFilter === 'ALL'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              ทั้งหมด
            </button>
            <button
              onClick={() => setStatusFilter('PENDING')}
              className={`px-3.5 py-2.5 rounded-xl text-xs font-bold transition shrink-0 cursor-pointer flex items-center ${
                statusFilter === 'PENDING'
                  ? 'bg-amber-500 text-white shadow-xs'
                  : 'bg-amber-50 text-amber-700 border border-amber-200 hover:bg-amber-100'
              }`}
            >
              <Clock className="w-3.5 h-3.5 mr-1" />
              รอเซ็น ({pendingCount})
            </button>
            <button
              onClick={() => setStatusFilter('SIGNED')}
              className={`px-3.5 py-2.5 rounded-xl text-xs font-bold transition shrink-0 cursor-pointer flex items-center ${
                statusFilter === 'SIGNED'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100'
              }`}
            >
              <Send className="w-3.5 h-3.5 mr-1" />
              รอเข้า EDS ({signedCount})
            </button>
            <button
              onClick={() => setStatusFilter('EDSCARE_ARCHIVED')}
              className={`px-3.5 py-2.5 rounded-xl text-xs font-bold transition shrink-0 cursor-pointer flex items-center ${
                statusFilter === 'EDSCARE_ARCHIVED'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5 mr-1" />
              เข้า EDS แล้ว ({archivedCount})
            </button>
          </div>
        </div>
      </div>

      {/* ======================================================== */}
      {/* 4. DOCUMENT ITEMS LIST (iPad Touch Optimized)            */}
      {/* ======================================================== */}
      <div className="space-y-3 max-h-[62vh] overflow-y-auto pr-1 pb-4">
        {loading ? (
          <div className="p-12 text-center bg-white rounded-2xl border border-slate-200 text-slate-400">
            <div className="animate-spin w-8 h-8 border-3 border-blue-600 border-t-transparent rounded-full mx-auto mb-3"></div>
            กำลังโหลดรายการเอกสารเวชระเบียน...
          </div>
        ) : filteredDocs.length === 0 ? (
          <div className="p-12 text-center bg-white rounded-2xl border border-dashed border-slate-300 text-slate-500">
            <FileText className="w-12 h-12 mx-auto text-slate-300 mb-3" />
            <h3 className="text-base font-semibold text-slate-700">ไม่พบเอกสารตรงกับเงื่อนไขที่เลือก</h3>
            <p className="text-xs text-slate-400 mt-1">
              {dateFilter === 'TODAY' 
                ? 'ไม่มีเอกสารของวันนี้ ลองกดปุ่ม "ดูทุกช่วงเวลา" หรือ "7 วันย้อนหลัง"' 
                : 'ลองเปลี่ยนคำค้นหา หรือรีเซ็ตตัวกรองวันที่'}
            </p>
            <button
              onClick={() => { setDateFilter('ALL'); setStatusFilter('ALL'); setSearchTerm(''); }}
              className="mt-4 px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl transition cursor-pointer"
            >
              แสดงเอกสารทั้งหมด
            </button>
          </div>
        ) : (
          filteredDocs.map((doc) => {
            const isPending = doc.status === 'PENDING';
            const isSigned = doc.status === 'SIGNED';
            const isArchived = doc.status === 'EDSCARE_ARCHIVED';

            // Check if this doc is signed > 2 hours
            const signedTime = doc.isoSignedAt ? new Date(doc.isoSignedAt) : null;
            const isOver2Hours = isSigned && signedTime && ((currentTime - signedTime) / (1000 * 60 * 60) >= 2);

            return (
              <div
                key={doc.id}
                onClick={() => onSelectDocument(doc.id)}
                className={`group bg-white rounded-2xl border p-4 sm:p-5 transition-all shadow-xs hover:shadow-md cursor-pointer ${
                  isPending 
                    ? 'border-slate-200 hover:border-amber-400 hover:ring-2 hover:ring-amber-100' 
                    : isSigned
                    ? (isOver2Hours 
                        ? 'border-amber-300 bg-amber-50/30 hover:border-amber-400 hover:ring-2 hover:ring-amber-200' 
                        : 'border-slate-200 bg-blue-50/20 hover:border-blue-400 hover:ring-2 hover:ring-blue-100')
                    : 'border-slate-200 bg-emerald-50/15 hover:border-emerald-400'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  {/* Left Column: Patient & Document Info */}
                  <div className="space-y-2 flex-1">
                    {/* Badges Bar */}
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold px-2.5 py-1 rounded-md bg-blue-50 text-blue-700 border border-blue-200">
                        HN {doc.hn}
                      </span>
                      <span className="font-mono text-xs text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
                        VN: {doc.vn}
                      </span>

                      {/* Status Badges */}
                      {isPending && (
                        <span className="inline-flex items-center text-xs font-bold px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 border border-amber-300/50">
                          <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse mr-1.5"></span>
                          1. รอลงนาม (iPad)
                        </span>
                      )}

                      {isSigned && (
                        <span className="inline-flex items-center text-xs font-bold px-2.5 py-1 rounded-full bg-blue-100 text-blue-800 border border-blue-300/50">
                          <CheckCircle2 className="w-3.5 h-3.5 mr-1 text-blue-600" />
                          2. เซ็นแล้ว (รอเข้า EDSCare)
                        </span>
                      )}

                      {isArchived && (
                        <span className="inline-flex items-center text-xs font-bold px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300/50">
                          <ShieldCheck className="w-3.5 h-3.5 mr-1 text-emerald-600" />
                          3. นำเข้า EDSCare แล้ว
                        </span>
                      )}

                      {/* Over 2h warning badge */}
                      {isOver2Hours && (
                        <span className="inline-flex items-center text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500 text-white animate-pulse">
                          ค้างเกิน 2 ชม.
                        </span>
                      )}
                    </div>

                    {/* Patient Name & Procedure */}
                    <div>
                      <h3 className="text-base sm:text-lg font-bold text-slate-900 group-hover:text-blue-700 transition flex items-center">
                        <User className="w-4 h-4 mr-2 text-slate-400" />
                        {doc.patientName} 
                        <span className="ml-2 text-xs font-normal text-slate-500">
                          ({doc.patientGender}, {doc.patientAge} ปี)
                        </span>
                      </h3>
                      
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-sm">
                        <span className="font-semibold text-slate-800 flex items-center">
                          <FileText className="w-4 h-4 mr-1.5 text-blue-600 shrink-0" />
                          หัตถการ: {doc.procedure || doc.documentType}
                        </span>
                        {doc.totalAmount && (
                          <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                            ยอดประเมิน: ฿{doc.totalAmount.toLocaleString()} (มัดจำ 80%: ฿{doc.depositAmount || (doc.totalAmount * 0.8).toLocaleString()})
                          </span>
                        )}
                      </div>

                      <p className="text-xs text-slate-500 mt-0.5">
                        {doc.department} • แพทย์: {doc.attendingPhysician}
                      </p>
                    </div>

                    {/* Meta Timestamps */}
                    <div className="flex flex-wrap items-center gap-y-1 gap-x-4 text-xs text-slate-400 pt-1 border-t border-slate-100">
                      <span className="flex items-center">
                        <Calendar className="w-3.5 h-3.5 mr-1" />
                        สร้างเมื่อ: {doc.createdDate}
                      </span>
                      {doc.signature && (
                        <span className="text-blue-700 font-medium">
                          เซ็นเมื่อ: {doc.signature.signedAt}
                        </span>
                      )}
                      {isArchived && doc.archivedAt && (
                        <span className="text-emerald-700 font-medium flex items-center">
                          <ShieldCheck className="w-3.5 h-3.5 mr-1 text-emerald-600" />
                          เข้า EDSCare: {doc.archivedAt} โดย {doc.archivedBy}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Right Column: Actions */}
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
                    {/* Primary Button by Status */}
                    {isPending ? (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectDocument(doc.id);
                        }}
                        className="inline-flex items-center justify-center px-5 py-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white font-semibold text-sm shadow-md shadow-blue-500/20 group-hover:translate-x-0.5 transition cursor-pointer"
                      >
                        <PenTool className="w-4 h-4 mr-2" />
                        เปิดเอกสารเพื่อเซ็น
                        <ChevronRight className="w-4 h-4 ml-1.5" />
                      </button>
                    ) : isSigned ? (
                      <div className="flex flex-col sm:flex-row gap-2">
                        {/* Quick Action: Confirm EDSCare Button */}
                        <button
                          onClick={(e) => handleOpenArchiveModal(e, doc)}
                          className="inline-flex items-center justify-center px-4 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white font-bold text-xs shadow-md shadow-emerald-500/20 transition cursor-pointer"
                          title="คลิกเพื่อยืนยันว่านำไฟล์ Signed PDF เข้า EDSCare เรียบร้อยแล้ว"
                        >
                          <Check className="w-4 h-4 mr-1.5" strokeWidth={3} />
                          นำเข้า EDSCare แล้ว
                        </button>

                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectDocument(doc.id);
                          }}
                          className="inline-flex items-center justify-center px-3.5 py-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium text-xs transition cursor-pointer"
                        >
                          <FileText className="w-4 h-4 mr-1 text-slate-500" />
                          ดูเอกสาร
                        </button>
                      </div>
                    ) : (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectDocument(doc.id);
                        }}
                        className="inline-flex items-center justify-center px-4 py-3 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-semibold text-xs transition cursor-pointer"
                      >
                        <ShieldCheck className="w-4 h-4 mr-1.5 text-emerald-600" />
                        ดูเวชระเบียนที่สมบูรณ์
                        <ChevronRight className="w-4 h-4 ml-1" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* ======================================================== */}
      {/* 5. MODAL: CONFIRM EDSCARE ARCHIVED                      */}
      {/* ======================================================== */}
      {archivingDoc && (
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
                onClick={() => setArchivingDoc(null)}
                className="text-emerald-300 hover:text-white p-1 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 text-xs space-y-1">
                <div className="font-bold text-slate-800">{archivingDoc.patientName}</div>
                <div className="text-slate-500">HN: {archivingDoc.hn} • {archivingDoc.procedure || archivingDoc.documentType}</div>
                <div className="text-blue-700 font-semibold pt-1">
                  Signed PDF: <span className="font-mono">cost-estimate-{archivingDoc.hn}.pdf</span>
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  ชื่อเจ้าหน้าที่ผู้ทำรายการนำเข้า:
                </label>
                <input
                  type="text"
                  value={staffName}
                  onChange={(e) => setStaffName(e.target.value)}
                  placeholder="ระบุชื่อเจ้าหน้าที่..."
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:bg-white"
                />
                <p className="text-[11px] text-slate-400 mt-1">
                  ระบบจะบันทึกวัน-เวลา และชื่อเจ้าหน้าที่ลงใน Audit Log อัตโนมัติ
                </p>
              </div>
            </div>

            <div className="bg-slate-50 px-6 py-4 border-t border-slate-200 flex justify-end space-x-2">
              <button
                type="button"
                onClick={() => setArchivingDoc(null)}
                disabled={isSubmittingArchive}
                className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 text-xs font-semibold cursor-pointer"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                onClick={handleConfirmArchiveSubmit}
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
