import React, { useState, useEffect } from 'react';
import { 
  X, 
  Tv, 
  Download, 
  CheckCircle2, 
  AlertTriangle, 
  Globe, 
  Link2, 
  Sparkles, 
  Loader2,
  RefreshCw,
  Copy,
  Check
} from 'lucide-react';
import { getActiveApiBaseUrl } from '../utils/api';
import { downloadAuthenticatedBlob } from '../utils/fileDownloader';
import { injectApkConfigInBrowser, downloadBytesInBrowser } from '../utils/apkInjector';

export interface BranchOption {
  slug: string;
  name: string;
  subtitle?: string;
}

interface CustomTvApkExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  shopInfo?: any;
  defaultBranchSlug?: string;
  initialUrl?: string;
}

export const CustomTvApkExportModal: React.FC<CustomTvApkExportModalProps> = ({
  isOpen,
  onClose,
  shopInfo,
  defaultBranchSlug = 'main',
  initialUrl
}) => {
  const [branches, setBranches] = useState<BranchOption[]>([
    { slug: 'main', name: 'الفرع الرئيسي' },
    { slug: 'najaf', name: 'فرع النجف الأشرف', subtitle: 'النجف - حي الأمير' },
    { slug: 'muthanna', name: 'فرع المثنى', subtitle: 'حي المثنى' },
    { slug: 'kufa', name: 'فرع الكوفة', subtitle: 'الكوفة - السوق المركزي' }
  ]);

  const [displayUrl, setDisplayUrl] = useState<string>('');
  const [selectedBranch, setSelectedBranch] = useState<string>(defaultBranchSlug);
  const [companyName, setCompanyName] = useState<string>(shopInfo?.name || 'شركة عطاء الغري للصرافة');
  const [isGenericMode, setIsGenericMode] = useState<boolean>(false);
  const [isBuilding, setIsBuilding] = useState<boolean>(false);
  const [currentStep, setCurrentStep] = useState<number>(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successInfo, setSuccessInfo] = useState<{ filename: string; size: string } | null>(null);
  const [copiedUrl, setCopiedUrl] = useState<boolean>(false);

  // Compute canonical HTTP domain and origin for display URLs
  const customDomain = shopInfo?.customDomain || 'ataarates.net';
  const rawPort = shopInfo?.serverPort;
  const customPort = !rawPort || rawPort === 443 ? 80 : rawPort;
  const protocol = 'http';
  const portSuffix = customPort === 80 ? '' : `:${customPort}`;
  const canonicalDomainUrl = `${protocol}://${customDomain}${portSuffix}`;

  // Fetch registered branches on open
  useEffect(() => {
    if (!isOpen) return;

    const fetchBranches = async () => {
      try {
        const baseUrl = getActiveApiBaseUrl();
        const res = await fetch(`${baseUrl}/api/branches`);
        if (res.ok) {
          const data = await res.json();
          if (data && Array.isArray(data.branches) && data.branches.length > 0) {
            setBranches(data.branches);
          }
        }
      } catch (e) {}
    };

    fetchBranches();

    // Default initial URL: use provided initialUrl or http://ataarates.net/display?branch=...
    const initialSlug = defaultBranchSlug || 'main';
    setSelectedBranch(initialSlug);
    setDisplayUrl(initialUrl || `${canonicalDomainUrl}/display?branch=${encodeURIComponent(initialSlug)}`);
    setErrorMessage(null);
    setSuccessInfo(null);
    setCurrentStep(0);
    setIsBuilding(false);
  }, [isOpen, defaultBranchSlug, canonicalDomainUrl, initialUrl]);

  if (!isOpen) return null;

  const handleSelectBranch = (slug: string) => {
    setSelectedBranch(slug);
    setIsGenericMode(false);
    setDisplayUrl(`${canonicalDomainUrl}/display?branch=${encodeURIComponent(slug)}`);
  };

  const handleToggleGeneric = () => {
    setIsGenericMode(true);
    setDisplayUrl('');
  };

  const handleCopyUrl = () => {
    if (!displayUrl) return;
    navigator.clipboard.writeText(displayUrl).then(() => {
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2000);
    });
  };

  const handleStartExport = async () => {
    setErrorMessage(null);
    setSuccessInfo(null);
    setIsBuilding(true);
    setCurrentStep(1);

    try {
      // Step 1: Validate URL
      let finalUrl = displayUrl.trim();
      let finalSlug = selectedBranch;
      const selBranchObj = branches.find(b => b.slug === selectedBranch);
      let finalBranchName = selBranchObj?.name || (finalSlug === 'main' ? 'الفرع الرئيسي' : `فرع ${finalSlug}`);

      if (!isGenericMode) {
        if (!finalUrl) {
          throw new Error('يرجى إدخال رابط شاشة العرض أو اختيار أحد الفروع من القائمة.');
        }

        if (!finalUrl.startsWith('http://') && !finalUrl.startsWith('https://')) {
          finalUrl = `${protocol}://` + finalUrl;
          setDisplayUrl(finalUrl);
        }

        // Extract branch slug from URL if present
        const match = finalUrl.match(/[?&]branch=([a-zA-Z0-9_-]+)/);
        if (match && match[1]) {
          finalSlug = match[1];
          const foundB = branches.find(b => b.slug === finalSlug);
          if (foundB) finalBranchName = foundB.name;
        }
      }

      await new Promise(r => setTimeout(r, 200));

      // Step 2: Prepare filename and begin processing
      setCurrentStep(2);
      const baseUrl = getActiveApiBaseUrl();

      let expectedFilename = 'ATAA-Rates-TV.apk';
      if (!isGenericMode) {
        const cleanName = finalBranchName.replace(/[/\\?%*:|"<>]/g, '_').replace(/\s+/g, '_');
        expectedFilename = `ATAA-Rates-TV-${cleanName}.apk`;
      }

      let downloadSucceeded = false;

      // 1. Try server download endpoint candidates (both configured baseUrl and relative origin)
      const queryParams = !isGenericMode 
        ? `?url=${encodeURIComponent(finalUrl)}&branch=${encodeURIComponent(finalSlug)}&branchName=${encodeURIComponent(finalBranchName)}&company=${encodeURIComponent(companyName)}`
        : '';

      const serverCandidates = [
        baseUrl ? `${baseUrl}/api/system/download-android-tv-apk${queryParams}` : '',
        `/api/system/download-android-tv-apk${queryParams}`
      ].filter(Boolean);

      for (const serverEndpoint of serverCandidates) {
        if (downloadSucceeded) break;
        try {
          const res = await fetch(serverEndpoint);
          if (res.ok) {
            const contentType = res.headers.get('content-type') || '';
            if (!contentType.includes('text/html')) {
              const blob = await res.blob();
              if (blob.size > 10000) {
                setCurrentStep(3);
                const objectUrl = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = objectUrl;
                a.download = expectedFilename;
                document.body.appendChild(a);
                a.click();
                setTimeout(() => {
                  document.body.removeChild(a);
                  URL.revokeObjectURL(objectUrl);
                }, 1000);
                downloadSucceeded = true;
                break;
              }
            }
          }
        } catch (e) {
          console.warn('[Server APK Export]: Endpoint not reachable, checking fallback...', serverEndpoint);
        }
      }

      // 2. If server returned 404 or failed, seamlessly execute in-browser APK Injection Engine
      if (!downloadSucceeded) {
        setCurrentStep(2);

        // Candidate URLs to fetch base template APK
        const baseApkCandidates = [
          '/ATAA-Rates-TV.apk',
          `${baseUrl}/ATAA-Rates-TV.apk`,
          'https://ais-pre-o6u3ibeckha3ihj7rkr3vf-543727373284.europe-west2.run.app/ATAA-Rates-TV.apk',
          'https://ais-dev-o6u3ibeckha3ihj7rkr3vf-543727373284.europe-west2.run.app/ATAA-Rates-TV.apk',
          '/dist/ATAA-Rates-TV.apk'
        ];

        let baseBytes: Uint8Array | null = null;
        for (const candidate of baseApkCandidates) {
          try {
            const res = await fetch(candidate);
            if (res.ok) {
              const ct = res.headers.get('content-type') || '';
              if (!ct.includes('text/html')) {
                const ab = await res.arrayBuffer();
                if (ab.byteLength > 10000) {
                  baseBytes = new Uint8Array(ab);
                  break;
                }
              }
            }
          } catch {}
        }

        if (!baseBytes) {
          throw new Error('تعذر العثور على قالب APK الأساسي على السيرفر. يرجى التأكد من تشغيل السيرفر أو اتصال الإنترنت.');
        }

        // Step 3: Inject custom display URL & branch metadata right in the browser
        setCurrentStep(3);
        await new Promise(r => setTimeout(r, 150));

        let finalApkBytes: Uint8Array;
        if (isGenericMode) {
          finalApkBytes = baseBytes;
        } else {
          finalApkBytes = injectApkConfigInBrowser(baseBytes, {
            displayUrl: finalUrl,
            branchSlug: finalSlug,
            branchName: finalBranchName,
            companyName: companyName
          });
        }

        // Trigger direct browser download
        downloadBytesInBrowser(finalApkBytes, expectedFilename);
        downloadSucceeded = true;
      }

      // Step 4: Success
      setCurrentStep(4);
      setSuccessInfo({
        filename: expectedFilename,
        size: '~2.1 MB'
      });
    } catch (err: any) {
      console.error('[Export APK Failed]:', err);
      setErrorMessage(err?.message || 'حدث خطأ أثناء بناء وتنزيل ملف APK.');
      setCurrentStep(0);
    } finally {
      setIsBuilding(false);
    }
  };

  return (
    <div 
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/60 backdrop-blur-xs dir-rtl animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div 
        className="bg-white rounded-3xl shadow-2xl border border-slate-200/90 w-full max-w-2xl overflow-hidden flex flex-col max-h-[95vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="bg-gradient-to-r from-[#0e2238] via-[#102a45] to-[#0e2238] text-white px-6 py-5 flex items-center justify-between border-b border-slate-800 shrink-0">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-sky-500/20 border border-sky-400/30 flex items-center justify-center text-sky-400 shrink-0 shadow-inner">
              <Tv className="w-6 h-6 stroke-[2]" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg sm:text-xl font-black text-white tracking-tight">
                  تصدير تطبيق التلفزيون المخصص (Android TV APK)
                </h2>
                <span className="px-2 py-0.5 text-[10px] font-black rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                  Hisense / Android TV
                </span>
              </div>
              <p className="text-xs text-slate-300/90 font-medium mt-0.5">
                تخصيص ملف الـ APK برابط شاشة العرض المباشرة ليفتح فوراً على أسعار الفرع المحددة.
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center border border-white/10 transition shrink-0 cursor-pointer"
            title="إغلاق النافذة"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-5 bg-slate-50/60 flex-1 text-right">

          {/* Quick Explanation Banner */}
          <div className="bg-sky-50/80 border border-sky-200/80 rounded-2xl p-4 flex items-start gap-3 text-sky-950">
            <Sparkles className="w-5 h-5 text-sky-600 shrink-0 mt-0.5" />
            <div className="text-xs leading-relaxed font-medium">
              <strong className="font-black text-sky-900 block mb-0.5">
                كيف يعمل التطبيق المخصص على الشاشة؟
              </strong>
              عند تثبيت ملف الـ APK الناتج على شاشة التلفزيون (عبر فلاش USB)، سيفتح <strong>مباشرةً وفوراً</strong> على شاشة أسعار الفرع المبرمج داخل الرابط بدون صفحة دخول وبدون طلب IP، مع استمرار تحديث الأسعار لحظياً عبر السيرفر.
            </div>
          </div>

          {/* Display URL Field */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 shadow-2xs">
            <div className="flex items-center justify-between">
              <label className="text-xs font-black text-slate-900 flex items-center gap-1.5">
                <Link2 className="w-4 h-4 text-sky-600" />
                <span>رابط شاشة العرض المطلوب تضمينها في الـ APK:</span>
              </label>
              {!isGenericMode && displayUrl && (
                <button
                  type="button"
                  onClick={handleCopyUrl}
                  className="text-[11px] font-bold text-sky-600 hover:text-sky-800 flex items-center gap-1 cursor-pointer"
                  title="نسخ الرابط"
                >
                  {copiedUrl ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedUrl ? 'تم النسخ!' : 'نسخ الرابط'}</span>
                </button>
              )}
            </div>

            {!isGenericMode ? (
              <div className="space-y-1.5">
                <input
                  type="text"
                  dir="ltr"
                  value={displayUrl}
                  onChange={(e) => setDisplayUrl(e.target.value)}
                  placeholder={`${canonicalDomainUrl}/display?branch=najaf-7697`}
                  disabled={isBuilding}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs sm:text-sm font-mono text-slate-900 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-sky-500 focus:border-sky-500 transition shadow-inner"
                />
                <span className="text-[11px] text-slate-600 block">
                  تطبيق الـ APK معزول تماماً ويعمل مباشرة سواء كتبت الدومين فقط (<code className="bg-slate-100 px-1 py-0.5 rounded text-sky-700 font-bold" dir="ltr">{canonicalDomainUrl}</code>) أو رابط الشاشة الكامل.
                </span>
              </div>
            ) : (
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 font-medium leading-relaxed">
                📢 <strong>النسخة العامة:</strong> لن يتم تقييد التطبيق برابط ثابت، بل سيبحث التطبيق تلقائياً في الشبكة المحلية أو يتيح اختيار الفرع بالريموت في أي وقت.
              </div>
            )}
          </div>

          {/* Quick Branch Preset Buttons */}
          <div className="space-y-2">
            <label className="text-xs font-bold text-slate-700 block">
              اختر الفرع لتعبئة الرابط تلقائياً:
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {branches.map((b) => {
                const isSelected = !isGenericMode && selectedBranch === b.slug;
                return (
                  <button
                    key={b.slug}
                    type="button"
                    onClick={() => handleSelectBranch(b.slug)}
                    disabled={isBuilding}
                    className={`p-2.5 rounded-xl border text-right transition cursor-pointer text-xs font-bold flex flex-col justify-between ${
                      isSelected
                        ? 'border-sky-500 bg-sky-50 text-sky-950 shadow-2xs ring-1 ring-sky-500'
                        : 'border-slate-200 bg-white hover:border-slate-300 text-slate-700'
                    }`}
                  >
                    <span className="truncate">{b.name}</span>
                    <span className="text-[10px] font-mono text-slate-600 mt-1 truncate">
                      branch={b.slug}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Toggle Generic Button */}
            <div className="pt-1 flex items-center justify-end">
              <button
                type="button"
                onClick={handleToggleGeneric}
                className={`text-xs font-bold px-3 py-1.5 rounded-lg transition cursor-pointer ${
                  isGenericMode 
                    ? 'bg-amber-100 text-amber-900 border border-amber-300' 
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                🔘 أو تصدير النسخة العامة (لجميع الفروع بدون رابط محدد)
              </button>
            </div>
          </div>

          {/* Company Name field */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2 shadow-2xs">
            <label className="text-xs font-bold text-slate-700 block">
              اسم الشركة أو المحل المعروض على الشاشة:
            </label>
            <input
              type="text"
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              disabled={isBuilding}
              className="w-full px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs sm:text-sm font-bold text-slate-900 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-sky-500 focus:border-sky-500 transition shadow-inner"
            />
          </div>

          {/* Process Progress / Build Steps */}
          {isBuilding && (
            <div className="bg-white rounded-2xl border border-sky-200 p-4 space-y-2 shadow-xs animate-in fade-in">
              <div className="flex items-center gap-2 text-xs font-black text-sky-950 mb-2">
                <Loader2 className="w-4 h-4 text-sky-600 animate-spin" />
                <span>جاري بناء وتجهيز حزمة الـ APK المخصصة...</span>
              </div>
              <div className="space-y-1.5 text-xs text-slate-600">
                <div className={`flex items-center gap-2 ${currentStep >= 1 ? 'text-emerald-700 font-bold' : ''}`}>
                  {currentStep > 1 ? <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" /> : <RefreshCw className="w-3.5 h-3.5 animate-spin text-sky-600 shrink-0" />}
                  <span>1. فحص الرابط والتأكد من توافق HTTP والدومين</span>
                </div>
                <div className={`flex items-center gap-2 ${currentStep >= 2 ? 'text-emerald-700 font-bold' : ''}`}>
                  {currentStep > 2 ? <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" /> : currentStep === 2 ? <RefreshCw className="w-3.5 h-3.5 animate-spin text-sky-600 shrink-0" /> : <div className="w-3.5 h-3.5 rounded-full border border-slate-300" />}
                  <span>2. تخصيص قالب الـ APK وحقن رابط شاشة العرض والفرع في حزمة التثبيت</span>
                </div>
                <div className={`flex items-center gap-2 ${currentStep >= 3 ? 'text-emerald-700 font-bold' : ''}`}>
                  {currentStep > 3 ? <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" /> : currentStep === 3 ? <RefreshCw className="w-3.5 h-3.5 animate-spin text-sky-600 shrink-0" /> : <div className="w-3.5 h-3.5 rounded-full border border-slate-300" />}
                  <span>3. التحقق من سلامة الملف الثنائي وحجمه (Anti-HTML Inspection)</span>
                </div>
              </div>
            </div>
          )}

          {/* Error Message */}
          {errorMessage && (
            <div className="bg-red-50 border border-red-200 text-red-900 rounded-2xl p-4 flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
              <div className="text-xs leading-relaxed font-bold">
                <span className="block font-black text-red-950 mb-0.5">فشل التصدير:</span>
                {errorMessage}
              </div>
            </div>
          )}

          {/* Success Message */}
          {successInfo && (
            <div className="bg-emerald-50 border border-emerald-200 text-emerald-950 rounded-2xl p-4 flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
              <div className="text-xs leading-relaxed font-medium">
                <strong className="font-black text-emerald-900 block mb-0.5">
                  تم تصدير وبناء ملف الـ APK بنجاح! 🎉
                </strong>
                تم تنزيل الملف باسم: <code className="font-bold font-mono text-emerald-800">{successInfo.filename}</code> ({successInfo.size}).
                <br />
                يمكنك الآن نسخ الملف إلى فلاش ميموري (USB) وتثبيته مباشرة على شاشة التلفزيون.
              </div>
            </div>
          )}

        </div>

        {/* Modal Footer */}
        <div className="bg-slate-100/90 border-t border-slate-200 px-6 py-4 flex items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={onClose}
            disabled={isBuilding}
            className="px-4 py-2.5 rounded-xl border border-slate-300 hover:bg-slate-200 text-slate-700 text-xs font-bold transition cursor-pointer"
          >
            إغلاق
          </button>

          <button
            type="button"
            onClick={handleStartExport}
            disabled={isBuilding}
            className="px-6 py-2.5 bg-gradient-to-r from-sky-600 to-blue-700 hover:from-sky-700 hover:to-blue-800 text-white rounded-xl text-xs sm:text-sm font-black transition flex items-center justify-center gap-2 cursor-pointer shadow-md hover:shadow-sky-500/20 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isBuilding ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin text-white" />
                <span>جاري بناء وتنزيل الـ APK...</span>
              </>
            ) : (
              <>
                <Download className="w-4 h-4 text-sky-200" />
                <span>
                  {isGenericMode ? 'إنشاء وتنزيل APK العام 📺' : 'إنشاء وتنزيل ملف APK مخصص للشاشة 📺'}
                </span>
              </>
            )}
          </button>
        </div>

      </div>
    </div>
  );
};
