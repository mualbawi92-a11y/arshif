import React, { useState, useEffect } from 'react';
import { 
  Building2, 
  Key, 
  Calendar, 
  Copy, 
  Check, 
  Download, 
  ShieldCheck, 
  Clock, 
  Sparkles, 
  Search, 
  Trash2, 
  UserCheck, 
  MessageSquare, 
  Plus, 
  X, 
  Loader2, 
  Package, 
  RefreshCw,
  Crown,
  FileCheck,
  AlertCircle,
  Tv
} from 'lucide-react';
import { generateProductKey, formatProductKeyMask } from '../utils/licenseEngine';
import { getActiveApiBaseUrl } from '../utils/api';
import { downloadAuthenticatedBlob } from '../utils/fileDownloader';

export interface ExportedLicense {
  id: string;
  companyName: string;
  clientPhone?: string;
  notes?: string;
  exportDate: string;
  version: number;
  licenseKey: string;
  trialDays: number;
  trialEndsAt: string;
  status: 'trial' | 'activated' | 'expired';
}

interface ClientLicensesManagerProps {
  currentVersion: number;
}

export const ClientLicensesManager: React.FC<ClientLicensesManagerProps> = ({ currentVersion }) => {
  const [licenses, setLicenses] = useState<ExportedLicense[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [copiedKeyId, setCopiedKeyId] = useState<string | null>(null);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);

  // New Client Export Modal State
  const [isExportModalOpen, setIsExportModalOpen] = useState<boolean>(false);
  const [companyName, setCompanyName] = useState<string>('');
  const [clientPhone, setClientPhone] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [generatedKey, setGeneratedKey] = useState<string>('');
  const [preActivated, setPreActivated] = useState<boolean>(false);
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [exportError, setExportError] = useState<string | null>(null);

  // Client Export Progress / Error State
  const [downloadProgress, setDownloadProgress] = useState<{ percent: number; loaded: string; total: string; filename: string } | null>(null);
  const [masterError, setMasterError] = useState<string | null>(null);

  // Fetch licenses list
  const fetchLicenses = async () => {
    setIsLoading(true);
    try {
      const baseUrl = getActiveApiBaseUrl();
      const res = await fetch(`${baseUrl}/api/system/licenses`);
      if (res.ok) {
        const data = await res.json();
        setLicenses(data.licenses || []);
      }
    } catch (e) {
      console.warn('Failed to fetch licenses:', e);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchLicenses();
  }, []);

  // Auto-generate key when company name changes in modal
  useEffect(() => {
    if (companyName.trim()) {
      const key = generateProductKey(companyName.trim());
      setGeneratedKey(key);
    } else {
      setGeneratedKey('');
    }
  }, [companyName]);

  // Open modal and reset fields
  const handleOpenExportModal = () => {
    setCompanyName('');
    setClientPhone('');
    setNotes('');
    setGeneratedKey('');
    setPreActivated(false);
    setExportError(null);
    setIsExportModalOpen(true);
  };

  const triggerBrowserDownload = (url: string, filename?: string) => {
    const a = document.createElement('a');
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    if (filename) a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      if (document.body.contains(a)) {
        document.body.removeChild(a);
      }
    }, 2000);
  };

  // Submit client export
  const handleConfirmExportClient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!companyName.trim()) {
      setExportError('يرجى كتابة اسم الشركة أو العميل');
      return;
    }

    setIsExporting(true);
    setExportError(null);

    try {
      const baseUrl = getActiveApiBaseUrl();
      const res = await fetch(`${baseUrl}/api/system/licenses/export-client`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyName: companyName.trim(),
          clientPhone: clientPhone.trim(),
          notes: notes.trim(),
          customKey: generatedKey.trim(),
          preActivated
        })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'فشل تسجيل وتصدير نسخة العميل');
      }

      // Add to list and close modal
      if (data.license) {
        setLicenses(prev => [data.license, ...prev.filter(l => l.id !== data.license.id)]);
      }

      setIsExportModalOpen(false);

      // Trigger download of the customized client setup .exe
      const downloadUrl = `${baseUrl}/api/system/licenses/download-client-setup/${data.license.id}`;
      const safeName = data.license.companyName.replace(/[^a-zA-Z0-9\u0600-\u06FF]/g, '_').slice(0, 30);
      const filename = `تثبيت_أسعار_الصرف_${safeName}.exe`;
      setDownloadProgress({ percent: 0, loaded: '0', total: '26.6', filename });
      try {
        await downloadAuthenticatedBlob(downloadUrl, filename, (percent, loadedMb, totalMb) => {
          setDownloadProgress({ percent, loaded: loadedMb, total: totalMb, filename });
        });
      } catch (dlErr: any) {
        console.error('Download error:', dlErr);
        setMasterError(`تم تسجيل وتصدير ترخيص شركة "${data.license.companyName}" بنجاح في السجل. إذا لم يبدأ التنزيل تلقائياً، يمكنك الضغط على زر التحميل الأخضر بجانب اسم الشركة في الجدول بالأسفل لتحميل المثبت.`);
      }
    } catch (err: any) {
      setExportError(err.message || 'حدث خطأ أثناء تصدير نسخة العميل');
    } finally {
      setIsExporting(false);
      setTimeout(() => setDownloadProgress(null), 1200);
    }
  };

  // Download client setup directly from table
  const handleDownloadClientSetup = async (lic: ExportedLicense) => {
    setMasterError(null);
    const safeName = lic.companyName.replace(/[^a-zA-Z0-9\u0600-\u06FF]/g, '_').slice(0, 30);
    const filename = `تثبيت_أسعار_الصرف_${safeName}.exe`;
    setDownloadProgress({ percent: 0, loaded: '0', total: '25.9', filename });
    try {
      const baseUrl = getActiveApiBaseUrl();
      const downloadUrl = `${baseUrl}/api/system/licenses/download-client-setup/${lic.id}`;
      await downloadAuthenticatedBlob(downloadUrl, filename, (percent, loadedMb, totalMb) => {
        setDownloadProgress({ percent, loaded: loadedMb, total: totalMb, filename });
      });
    } catch (err: any) {
      console.warn('Authenticated download failed, falling back to direct static file:', err);
      // Direct browser fallback to the static pre-compiled installer
      try {
        const directLink = document.createElement('a');
        directLink.href = '/downloads/ATAA-Rates-Client-Setup.exe';
        directLink.download = filename;
        document.body.appendChild(directLink);
        directLink.click();
        setTimeout(() => {
          if (document.body.contains(directLink)) document.body.removeChild(directLink);
        }, 1500);
      } catch (directErr: any) {
        setMasterError(err?.message || 'فشل تحميل نسخة العميل. يمكنك الضغط على زر "مثبت العميل (.exe)" بالأعلى.');
      }
    } finally {
      setTimeout(() => setDownloadProgress(null), 1200);
    }
  };

  // Copy key to clipboard
  const handleCopyKey = (id: string, key: string) => {
    navigator.clipboard.writeText(key);
    setCopiedKeyId(id);
    setTimeout(() => setCopiedKeyId(null), 2000);
  };

  // Copy WhatsApp client onboarding message
  const handleCopyWhatsAppMsg = (lic: ExportedLicense) => {
    const msg = `السلام عليكم ورحمة الله وبركاته،
عزيزنا العميل في (${lic.companyName})،
تم تجهيز وإصدار نسختكم الرسمية من برنامج شاشة أسعار الصرف (الإصدار v${lic.version}).

🔑 كود التفعيل الخاص بشركتكم:
${lic.licenseKey}

⏱️ النسخة تعمل بفترة تجريبية مجانية لمدة 30 يوماً من تاريخ أول تشغيل، ويمكنكم إدخال كود التفعيل في أي وقت لتفعيل النسخة مدى الحياة.
مع أطيب التحيات،
إدارة عطاء الغري`;

    navigator.clipboard.writeText(msg);
    setCopiedMsgId(lic.id);
    setTimeout(() => setCopiedMsgId(null), 2500);
  };

  // Toggle activation status
  const handleToggleStatus = async (lic: ExportedLicense) => {
    const newStatus = lic.status === 'activated' ? 'trial' : 'activated';
    try {
      const baseUrl = getActiveApiBaseUrl();
      const res = await fetch(`${baseUrl}/api/system/licenses/update-status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: lic.id, status: newStatus })
      });
      if (res.ok) {
        setLicenses(prev => prev.map(l => l.id === lic.id ? { ...l, status: newStatus } : l));
      }
    } catch (e) {
      console.error('Failed to update status:', e);
    }
  };

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [copiedModalKey, setCopiedModalKey] = useState(false);

  // Delete license record
  const handleDeleteLicense = async (id: string, _name: string) => {
    if (confirmDeleteId !== id) {
      setConfirmDeleteId(id);
      setTimeout(() => setConfirmDeleteId((prev) => (prev === id ? null : prev)), 4000);
      return;
    }
    setConfirmDeleteId(null);
    try {
      const baseUrl = getActiveApiBaseUrl();
      const res = await fetch(`${baseUrl}/api/system/licenses/${id}`, {
        method: 'DELETE'
      });
      if (res.ok) {
        setLicenses(prev => prev.filter(l => l.id !== id));
      }
    } catch (e) {
      console.error('Failed to delete license:', e);
    }
  };

  const [statusFilter, setStatusFilter] = useState<'all' | 'activated' | 'trial'>('all');

  // Filter licenses by search term and status
  const filteredLicenses = licenses.filter(l => {
    const matchesSearch = 
      l.companyName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      l.licenseKey.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (l.clientPhone && l.clientPhone.includes(searchTerm));
    if (!matchesSearch) return false;
    if (statusFilter === 'all') return true;
    return l.status === statusFilter;
  });

  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-6 space-y-6 dir-rtl text-right">
      
      {/* Top Header & Actions */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-slate-100 pb-5">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-11 h-11 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center border border-indigo-100 shrink-0">
            <Crown className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-base font-black text-slate-900">سجل النسخ المصدرة وإدارة التراخيص للعملاء</h3>
              <span className="bg-indigo-100 text-indigo-800 text-[10px] font-black px-2 py-0.5 rounded-full font-mono">
                {licenses.length} نسخة مصدرة
              </span>
            </div>
            <p className="text-xs text-slate-500 font-bold mt-0.5 leading-relaxed">
              تصدير نسخ مخصصة للشركات، توليد أكواد تفعيل بنمط Microsoft Windows، ومتابعة مدة الـ 30 يوماً
            </p>
          </div>
        </div>

        {/* Main Action: Export New Client */}
        <div className="flex items-center shrink-0 w-full sm:w-auto">
          <button
            type="button"
            onClick={handleOpenExportModal}
            className="w-full sm:w-auto px-4 py-2.5 bg-[#004d2e] hover:bg-[#003822] text-white rounded-xl text-xs font-black transition flex items-center justify-center gap-2 shadow-xs cursor-pointer active:scale-95 whitespace-nowrap"
            title="تصدير نسخة جديدة مخصصة باسم شركة العميل مع كود تفعيل 30 يوم"
          >
            <Plus className="w-4 h-4 text-emerald-300" />
            <span>تصدير نسخة جديدة للعميل ✨</span>
          </button>
        </div>
      </div>

      {/* Download Progress Banner */}
      {downloadProgress && (
        <div className="bg-indigo-50 border border-indigo-200 rounded-xl p-4 text-xs space-y-2 animate-fade-in shadow-xs">
          <div className="flex items-center justify-between text-indigo-900 font-black">
            <div className="flex items-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
              <span>جاري تنزيل الملف بأمان إلى جهازك ({downloadProgress.filename})...</span>
            </div>
            <span className="font-mono text-indigo-700 bg-white px-2 py-0.5 rounded-lg border border-indigo-100 shadow-2xs">
              {downloadProgress.percent}% ({downloadProgress.loaded} MB / {downloadProgress.total} MB)
            </span>
          </div>
          <div className="w-full bg-indigo-200/70 h-2.5 rounded-full overflow-hidden">
            <div 
              className="bg-indigo-600 h-full rounded-full transition-all duration-200 ease-out" 
              style={{ width: `${downloadProgress.percent}%` }}
            />
          </div>
          <p className="text-[11px] text-indigo-700 font-bold">
            💡 يتم استلام الملف كاملاً من السيرفر كحزمة بيانات ثنائية لضمان سلامته ومنع أي تلف أثناء التحميل.
          </p>
        </div>
      )}

      {/* Master Error Banner */}
      {masterError && (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-xl p-3 text-xs flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 font-bold">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{masterError}</span>
          </div>
          <button 
            type="button" 
            onClick={() => setMasterError(null)} 
            className="text-rose-600 hover:text-rose-800 text-xs font-black cursor-pointer"
          >
            إغلاق
          </button>
        </div>
      )}

      {/* Search and Stats Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
        <div className="relative w-full sm:w-80">
          <input
            type="text"
            placeholder="بحث باسم الشركة أو كود التفعيل..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-3 pr-9 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition"
          />
          <Search className="w-4 h-4 text-slate-400 absolute right-3 top-2.5" />
          {searchTerm && (
            <button
              onClick={() => setSearchTerm('')}
              className="absolute left-2.5 top-2 text-slate-400 hover:text-slate-600"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 self-end sm:self-auto text-xs font-bold">
          <button
            type="button"
            onClick={() => setStatusFilter('all')}
            className={`px-3 py-1.5 rounded-lg transition cursor-pointer flex items-center gap-1.5 ${
              statusFilter === 'all'
                ? 'bg-slate-900 text-white shadow-2xs font-black'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            <span>الكل:</span>
            <span className="font-mono">{licenses.length}</span>
          </button>

          <button
            type="button"
            onClick={() => setStatusFilter('activated')}
            className={`px-3 py-1.5 rounded-lg transition cursor-pointer flex items-center gap-1.5 ${
              statusFilter === 'activated'
                ? 'bg-emerald-700 text-white shadow-2xs font-black'
                : 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
            }`}
          >
            <span>مفعلة:</span>
            <span className="font-mono">{licenses.filter(l => l.status === 'activated').length}</span>
          </button>

          <button
            type="button"
            onClick={() => setStatusFilter('trial')}
            className={`px-3 py-1.5 rounded-lg transition cursor-pointer flex items-center gap-1.5 ${
              statusFilter === 'trial'
                ? 'bg-amber-600 text-white shadow-2xs font-black'
                : 'bg-amber-50 text-amber-900 hover:bg-amber-100'
            }`}
          >
            <span>في التجربة:</span>
            <span className="font-mono">{licenses.filter(l => l.status === 'trial').length}</span>
          </button>

          <button
            type="button"
            onClick={fetchLicenses}
            disabled={isLoading}
            className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-500 hover:text-slate-800 transition cursor-pointer"
            title="تحديث القائمة"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Licenses Table with the exact requested order */}
      <div className="border border-slate-200/90 rounded-xl overflow-hidden shadow-2xs">
        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead>
              <tr className="bg-slate-100/80 text-slate-700 font-black border-b border-slate-200">
                <th className="py-3 px-4">اسم الشركة / العميل</th>
                <th className="py-3 px-4">تاريخ تصدير النسخة</th>
                <th className="py-3 px-4">رقم الإصدار</th>
                <th className="py-3 px-4">كود التفعيل (Windows Style)</th>
                <th className="py-3 px-4">حالة التفعيل والمدة</th>
                <th className="py-3 px-4 text-center">إجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredLicenses.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-400">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <Package className="w-8 h-8 text-slate-300" />
                      <span className="font-bold">
                        {searchTerm ? 'لا توجد نتائج تطابق بحثك' : 'لم يتم تصدير أي نسخة للعملاء بعد'}
                      </span>
                      {!searchTerm && (
                        <button
                          type="button"
                          onClick={handleOpenExportModal}
                          className="mt-1 text-xs text-emerald-700 hover:text-emerald-800 font-black underline cursor-pointer"
                        >
                          اضغط هنا لتصدير أول نسخة لعميل الآن
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ) : (
                filteredLicenses.map((lic) => {
                  const exportDateFormatted = new Date(lic.exportDate).toLocaleDateString('ar-IQ', {
                    year: 'numeric',
                    month: 'short',
                    day: 'numeric'
                  });

                  return (
                    <tr key={lic.id} className="hover:bg-slate-50/80 transition">
                      
                      {/* 1. اسم الشركة */}
                      <td className="py-3 px-4 font-black text-slate-900">
                        <div className="flex items-center gap-2">
                          <Building2 className="w-4 h-4 text-slate-400 shrink-0" />
                          <div>
                            <span className="block">{lic.companyName}</span>
                            {lic.clientPhone && (
                              <span className="text-[10px] text-slate-400 font-mono block">
                                {lic.clientPhone}
                              </span>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* 2. تاريخ تصدير النسخة */}
                      <td className="py-3 px-4 font-medium text-slate-600 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span>{exportDateFormatted}</span>
                        </div>
                      </td>

                      {/* 3. رقم الإصدار */}
                      <td className="py-3 px-4 font-mono font-bold text-slate-700 whitespace-nowrap">
                        <span className="bg-slate-100 text-slate-800 px-2 py-0.5 rounded-md text-[11px]">
                          v{lic.version}
                        </span>
                      </td>

                      {/* 4. كود التفعيل (Windows/Office Product Key) */}
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2 font-mono text-[11px] font-bold text-indigo-900 bg-indigo-50/70 border border-indigo-100 px-2.5 py-1 rounded-lg w-fit">
                          <span dir="ltr">{lic.licenseKey}</span>
                          <button
                            type="button"
                            onClick={() => handleCopyKey(lic.id, lic.licenseKey)}
                            className="text-indigo-600 hover:text-indigo-800 p-0.5 rounded transition cursor-pointer"
                            title="نسخ كود التفعيل"
                          >
                            {copiedKeyId === lic.id ? (
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      </td>

                      {/* 5. حالة التفعيل والمدة التجريبية */}
                      <td className="py-3 px-4 whitespace-nowrap">
                        {lic.status === 'activated' ? (
                          <span className="inline-flex items-center gap-1 bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-black px-2.5 py-0.5 rounded-full">
                            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                            <span>مفعل مدى الحياة</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-black px-2.5 py-0.5 rounded-full">
                            <Clock className="w-3.5 h-3.5 text-amber-600" />
                            <span>تجريبي (30 يوماً)</span>
                          </span>
                        )}
                      </td>

                      {/* 6. إجراءات */}
                      <td className="py-3 px-4 text-center whitespace-nowrap">
                        <div className="flex items-center justify-center gap-1.5">
                          
                          {/* Copy WhatsApp Onboarding Message */}
                          <button
                            type="button"
                            onClick={() => handleCopyWhatsAppMsg(lic)}
                            className="p-1.5 text-slate-500 hover:text-emerald-700 hover:bg-emerald-50 rounded-lg transition cursor-pointer"
                            title="نسخ رسالة واتساب للعميل مع كود التفعيل"
                          >
                            {copiedMsgId === lic.id ? (
                              <Check className="w-4 h-4 text-emerald-600" />
                            ) : (
                              <MessageSquare className="w-4 h-4" />
                            )}
                          </button>

                          {/* Download Client Setup (.exe Installer) */}
                          <button
                            type="button"
                            onClick={() => handleDownloadClientSetup(lic)}
                            className="p-1.5 text-emerald-700 hover:bg-emerald-50 rounded-lg transition cursor-pointer"
                            title="تنزيل مثبت العميل الجاهز للتثبيت المباشر (Setup.exe)"
                          >
                            <Download className="w-4 h-4" />
                          </button>

                          {/* Download License Document (.txt) */}
                          <a
                            href={`${getActiveApiBaseUrl()}/api/system/licenses/download-doc/${lic.id}`}
                            target="_blank"
                            rel="noreferrer"
                            className="p-1.5 text-indigo-600 hover:bg-indigo-50 rounded-lg transition cursor-pointer"
                            title="تنزيل وثيقة الترخيص وكود التفعيل (ملف نصي للعميل)"
                          >
                            <FileCheck className="w-4 h-4" />
                          </a>

                          {/* Download Custom Android TV APK for this Company */}
                          <a
                            href={`${getActiveApiBaseUrl()}/api/system/download-android-tv-apk?company=${encodeURIComponent(lic.companyName)}&licenseKey=${encodeURIComponent(lic.licenseKey)}`}
                            download={`ATAA-Rates-TV-${lic.companyName.replace(/\s+/g, '_')}.apk`}
                            className="p-1.5 text-sky-700 hover:text-sky-900 hover:bg-sky-50 rounded-lg transition cursor-pointer"
                            title={`تنزيل تطبيق التلفزيون (APK) مخصص ومبرمج لشركة ${lic.companyName}`}
                          >
                            <Tv className="w-4 h-4" />
                          </a>

                          {/* Toggle Status (Trial / Activated) */}
                          <button
                            type="button"
                            onClick={() => handleToggleStatus(lic)}
                            className="p-1.5 text-slate-500 hover:text-amber-700 hover:bg-amber-50 rounded-lg transition cursor-pointer"
                            title={lic.status === 'activated' ? 'إعادة إلى وضع التجربة' : 'تفعيل مباشر'}
                          >
                            <Key className="w-4 h-4" />
                          </button>

                          {/* Delete */}
                          <button
                            type="button"
                            onClick={() => handleDeleteLicense(lic.id, lic.companyName)}
                            className={`p-1.5 rounded-lg transition cursor-pointer flex items-center gap-1 ${
                              confirmDeleteId === lic.id
                                ? 'bg-rose-600 text-white px-2 text-[10px] font-bold'
                                : 'text-slate-400 hover:text-rose-600 hover:bg-rose-50'
                            }`}
                            title="حذف من السجل"
                          >
                            <Trash2 className="w-4 h-4" />
                            {confirmDeleteId === lic.id && <span>تأكيد؟</span>}
                          </button>
                        </div>
                      </td>

                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Export Client Edition Modal */}
      {isExportModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl p-6 text-slate-900 max-w-lg w-full shadow-2xl space-y-4 animate-in fade-in">
            
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-emerald-50 rounded-xl text-emerald-800">
                  <Package className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-black text-sm text-slate-900">تصدير نسخة جديدة للعميل مع كود التفعيل</h3>
                  <p className="text-[11px] text-slate-500">
                    تسجيل النسخة باسم الشركة وتوليد مفتاح تفعيل بنمط Microsoft Windows (30 يوم تجريبي)
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsExportModalOpen(false)}
                className="text-slate-400 hover:text-slate-700 p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmExportClient} className="space-y-4 text-xs">
              
              {/* Company Name (Required) */}
              <div>
                <label className="block font-black text-slate-800 mb-1">
                  اسم الشركة / اسم العميل <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="مثال: شركة الأمان للصرافة والتحويل المالي"
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 transition"
                />
              </div>

              {/* Phone / Contact (Optional) */}
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  رقم الهاتف / وسيلة التواصل (اختياري)
                </label>
                <input
                  type="text"
                  placeholder="مثال: 07801234567 أو بغداد - الكرادة"
                  value={clientPhone}
                  onChange={(e) => setClientPhone(e.target.value)}
                  className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 transition"
                />
              </div>

              {/* Generated Product Key (Windows / Office Style) */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-black text-slate-800 flex items-center gap-1.5">
                    <Key className="w-3.5 h-3.5 text-indigo-600" />
                    <span>كود التفعيل (Windows/Office Key):</span>
                  </label>
                  {companyName.trim() && (
                    <button
                      type="button"
                      onClick={() => setGeneratedKey(generateProductKey(companyName.trim(), String(Date.now())))}
                      className="text-[10px] text-indigo-600 hover:text-indigo-800 font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <span>توليد كود بديل ↻</span>
                    </button>
                  )}
                </div>
                <div className="relative">
                  <input
                    type="text"
                    readOnly
                    dir="ltr"
                    value={generatedKey || 'اكتب اسم الشركة بالأعلى لتوليد الكود تلقائياً...'}
                    className={`w-full px-3.5 py-2.5 rounded-xl font-mono text-xs font-bold border transition ${
                      generatedKey 
                        ? 'bg-indigo-50/80 border-indigo-200 text-indigo-950 font-black' 
                        : 'bg-slate-100 border-slate-200 text-slate-400 italic'
                    }`}
                  />
                  {generatedKey && (
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(generatedKey);
                        setCopiedModalKey(true);
                        setTimeout(() => setCopiedModalKey(false), 2000);
                      }}
                      className="absolute right-2 top-2 p-1 text-indigo-600 hover:text-indigo-800"
                      title="نسخ الكود"
                    >
                      {copiedModalKey ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                    </button>
                  )}
                </div>
              </div>

              {/* Trial Period Info Box */}
              <div className="bg-amber-50/80 border border-amber-200/80 rounded-xl p-3 text-[11px] text-amber-950 space-y-1">
                <div className="flex items-center gap-1.5 font-bold">
                  <Clock className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                  <span>فترة التجربة الافتراضية: 30 يوماً</span>
                </div>
                <p className="text-amber-800 font-medium leading-relaxed">
                  النسخة تعمل بكامل طاقتها مجاناً لمدة 30 يوماً من تاريخ التثبيت، وبعد انقضاء الـ 30 يوماً تطلب إدخال كود التفعيل أعلاه للاستمرار.
                </p>
              </div>

              {/* Optional Pre-activation Checkbox */}
              <label className="flex items-center gap-2 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={preActivated}
                  onChange={(e) => setPreActivated(e.target.checked)}
                  className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 w-4 h-4 cursor-pointer"
                />
                <span className="font-bold text-slate-700 text-xs">
                  تصدير النسخة مفعّلة مسبقاً مدى الحياة (بدون فترة تجريبية)
                </span>
              </label>

              {/* Error Message */}
              {exportError && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl flex items-center gap-2 font-bold text-xs">
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                  <span>{exportError}</span>
                </div>
              )}

              {/* Modal Actions */}
              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsExportModalOpen(false)}
                  disabled={isExporting}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-bold text-xs transition cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={isExporting || !companyName.trim()}
                  className="px-5 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl font-black text-xs transition flex items-center gap-2 shadow-md cursor-pointer disabled:opacity-50"
                >
                  {isExporting ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>جاري حفظ السجل وتجهيز النسخة...</span>
                    </>
                  ) : (
                    <>
                      <Download className="w-4 h-4" />
                      <span>تأكيد وتنزيل مثبت العميل (Setup.exe)</span>
                    </>
                  )}
                </button>
              </div>

            </form>

          </div>
        </div>
      )}

    </div>
  );
};
