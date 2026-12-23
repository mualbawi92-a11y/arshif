import React, { useState, useEffect } from 'react';
import { 
  Download, 
  Smartphone, 
  Share, 
  PlusSquare, 
  X, 
  CheckCircle2, 
  Sparkles, 
  ExternalLink,
  ChevronLeft,
  Info
} from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

interface PwaMobileInstallGuideProps {
  currentViewName?: string; // e.g., 'شاشة الأسعار'
}

// Strict check: Only returns true for actual handheld mobile phones in portrait mode with touch screen
export const isHandheldMobilePhone = (): boolean => {
  if (typeof window === 'undefined') return false;

  const ua = (navigator.userAgent || '').toLowerCase();
  const search = window.location.search || '';
  const pathname = window.location.pathname || '';
  const hash = (window.location.hash || '').toLowerCase();

  // 0. Hard block: Never display mobile guide on display routes, landscape screens, or TV boards
  if (
    hash.includes('display') || 
    hash.includes('tv') ||
    pathname.includes('/tv') ||
    pathname.includes('/display')
  ) {
    return false;
  }

  // 1. Local files & APK indicators
  if (
    window.location.protocol === 'file:' ||
    window.location.href.includes('android_asset') ||
    Boolean((window as any).__IS_TV_APK__) ||
    (typeof document !== 'undefined' && document.body.classList.contains('is-android-tv-apk'))
  ) {
    return false;
  }

  // 2. Query parameters indicating Android TV, Smart TV, or custom display screen
  if (
    search.includes('app=android_tv') ||
    search.includes('tv=true') ||
    search.includes('tv=1') ||
    search.includes('screen=tv') ||
    search.includes('device=tv') ||
    search.includes('device=desktop') ||
    pathname.includes('/tv')
  ) {
    return false;
  }

  // 3. Any TV user agent keyword
  const tvKeywords = [
    'tv', 'googletv', 'smarttv', 'smart-tv', 'appletv', 'crkey', 'tizen', 
    'webos', 'tcl', 'bravia', 'hisense', 'mitv', 'firetv', 'aftt', 'aftm', 
    'aftb', 'hbbtv', 'box', 'netcast', 'viera', 'roku', 'large-screen', 'ataaratestv'
  ];
  if (tvKeywords.some(kw => ua.includes(kw))) {
    return false;
  }

  // 4. Must have a real physical touchscreen
  const hasTouch = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);
  if (!hasTouch) {
    return false;
  }

  // 5. Must be in portrait mode (width < height) with width <= 500px
  // TVs, desktop monitors, and horizontal displays are ALWAYS landscape (width >= height)
  const width = window.innerWidth;
  const height = window.innerHeight;
  if (width >= height || width > 500) {
    return false;
  }

  // 6. Must be an iOS iPhone/iPod or Android mobile phone
  const isIPhone = /iphone|ipod/.test(ua);
  const isAndroidMobile = /android/.test(ua) && /mobile/.test(ua);

  return isIPhone || isAndroidMobile;
};

export const PwaMobileInstallGuide: React.FC<PwaMobileInstallGuideProps> = ({
  currentViewName = 'شاشة الأسعار',
}) => {
  // Hard early exit if this is TV, APK, Desktop, or landscape screen
  if (!isHandheldMobilePhone()) {
    return null;
  }

  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalone, setIsStandalone] = useState<boolean>(false);
  const [isMobile, setIsMobile] = useState<boolean>(true);
  const [isIOS, setIsIOS] = useState<boolean>(false);
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<'ios' | 'android'>('android');
  const [installSuccess, setInstallSuccess] = useState<boolean>(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !isHandheldMobilePhone()) return;

    // Detect standalone mode (already running as installed PWA app)
    const checkStandalone = () => {
      const isStandaloneMedia = window.matchMedia('(display-mode: standalone)').matches;
      const isIOSStandalone = (window.navigator as any).standalone === true;
      return isStandaloneMedia || isIOSStandalone;
    };

    const standalone = checkStandalone();
    setIsStandalone(standalone);

    const ua = window.navigator.userAgent.toLowerCase();
    const isIOSDevice = /iphone|ipod/.test(ua);
    setIsIOS(isIOSDevice);
    setActiveTab(isIOSDevice ? 'ios' : 'android');

    // Capture beforeinstallprompt for Android/Chromium
    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsStandalone(true);
      setInstallSuccess(true);
      setDeferredPrompt(null);
      setTimeout(() => setIsOpen(false), 2500);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const handleInstallClick = async () => {
    if (!deferredPrompt) {
      // If prompt isn't supported, switch to manual instruction tab
      setActiveTab('android');
      return;
    }

    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        setInstallSuccess(true);
        setIsStandalone(true);
        setDeferredPrompt(null);
        setTimeout(() => setIsOpen(false), 2000);
      }
    } catch (e) {
      console.warn('Install prompt error:', e);
    }
  };

  const handleClose = () => {
    setIsOpen(false);
    try {
      sessionStorage.setItem('pwa_mobile_guide_dismissed', 'true');
    } catch {}
  };

  // If running in standalone mode (already installed), no need to display prompt
  if (isStandalone && !isOpen) {
    return null;
  }

  return (
    <>
      {/* Floating Badge Button (Always available on mobile for quick access) */}
      {isMobile && !isStandalone && (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          title="تحويل الرابط إلى تطبيق ويب للهاتف"
          className="fixed bottom-14 left-3 z-45 bg-[#008751] hover:bg-[#007043] text-white px-3 py-1.5 rounded-full shadow-lg border border-emerald-300/40 flex items-center gap-1.5 text-[11px] font-black cursor-pointer active:scale-95 transition-all select-none animate-bounce"
          style={{ animationDuration: '3s' }}
        >
          <Smartphone className="w-3.5 h-3.5 text-emerald-200" />
          <span>تثبيت كتطبيق 📱</span>
        </button>
      )}

      {/* Main Bottom Sheet / Modal for Mobile Instructions */}
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs p-0 sm:p-4 dir-rtl animate-in fade-in duration-200">
          
          <div 
            className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden border border-slate-200 flex flex-col max-h-[90vh] animate-in slide-in-from-bottom-6 duration-200 text-slate-800"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="bg-gradient-to-r from-[#008751] via-[#007546] to-[#004d2e] text-white p-4 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-white/20 border border-white/30 flex items-center justify-center text-white shrink-0 shadow-xs">
                  <Smartphone className="w-5 h-5 text-emerald-200" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-black leading-tight flex items-center gap-1.5">
                    <span>تحويل الرابط إلى تطبيق هاتف</span>
                    <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                  </h3>
                  <p className="text-[11px] text-emerald-100 font-medium mt-0.5">
                    تثبيت {currentViewName} مباشرة بدون متجر وتصفح فوري
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleClose}
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Platform Selector Tabs */}
            <div className="flex border-b border-slate-200 bg-slate-50 p-1 shrink-0">
              <button
                type="button"
                onClick={() => setActiveTab('android')}
                className={`flex-1 py-2 rounded-xl text-xs font-black transition flex items-center justify-center gap-1.5 ${
                  activeTab === 'android'
                    ? 'bg-white text-[#008751] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <span>أندرويد / سامسونج 🤖</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('ios')}
                className={`flex-1 py-2 rounded-xl text-xs font-black transition flex items-center justify-center gap-1.5 ${
                  activeTab === 'ios'
                    ? 'bg-white text-[#008751] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <span>آيفون / آيباد (Safari) 🍎</span>
              </button>
            </div>

            {/* Content Body */}
            <div className="p-4 sm:p-5 overflow-y-auto space-y-4">
              
              {installSuccess ? (
                <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl text-center space-y-2">
                  <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
                  <h4 className="text-sm font-black text-emerald-950">تم التثبيت بنجاح!</h4>
                  <p className="text-xs text-emerald-700">
                    أصبح التطبيق متاحاً الآن على شاشة هاتفك الرئيسية.
                  </p>
                </div>
              ) : activeTab === 'android' ? (
                /* Android / Chrome instructions */
                <div className="space-y-3.5">
                  
                  {/* One-click install if beforeinstallprompt is ready */}
                  {deferredPrompt && (
                    <button
                      type="button"
                      onClick={handleInstallClick}
                      className="w-full py-3 bg-gradient-to-r from-[#008751] to-[#006b40] hover:bg-emerald-700 text-white rounded-2xl font-black text-sm shadow-md flex items-center justify-center gap-2 transition active:scale-98 cursor-pointer"
                    >
                      <Download className="w-4 h-4" />
                      <span>📲 تثبيت التطبيق الآن بنقرة واحدة</span>
                    </button>
                  )}

                  <div className="text-xs font-black text-slate-700">
                    خطوات التثبيت السريعة على أجهزة الأندرويد:
                  </div>

                  <div className="space-y-2.5">
                    {/* Step 1 */}
                    <div className="flex items-start gap-3 p-2.5 bg-slate-50 border border-slate-200/80 rounded-xl">
                      <span className="w-6 h-6 rounded-full bg-emerald-100 text-[#008751] font-black text-xs flex items-center justify-center shrink-0">
                        1
                      </span>
                      <div className="text-xs">
                        <span className="font-bold text-slate-900">اضغط على زر الخيارات (⋮):</span>
                        <p className="text-slate-600 text-[11px] mt-0.5">
                          تجد القائمة الثلاثية في أعلى أو أسفل متصفح كروم / سامسونج.
                        </p>
                      </div>
                    </div>

                    {/* Step 2 */}
                    <div className="flex items-start gap-3 p-2.5 bg-slate-50 border border-slate-200/80 rounded-xl">
                      <span className="w-6 h-6 rounded-full bg-emerald-100 text-[#008751] font-black text-xs flex items-center justify-center shrink-0">
                        2
                      </span>
                      <div className="text-xs">
                        <span className="font-bold text-slate-900">اختر "تثبيت التطبيق" أو "إضافة إلى الشاشة الرئيسية":</span>
                        <p className="text-slate-600 text-[11px] mt-0.5">
                          (Install App / Add to Home Screen)
                        </p>
                      </div>
                    </div>

                    {/* Step 3 */}
                    <div className="flex items-start gap-3 p-2.5 bg-slate-50 border border-slate-200/80 rounded-xl">
                      <span className="w-6 h-6 rounded-full bg-emerald-100 text-[#008751] font-black text-xs flex items-center justify-center shrink-0">
                        3
                      </span>
                      <div className="text-xs">
                        <span className="font-bold text-slate-900">اضغط "تثبيت" (Install):</span>
                        <p className="text-slate-600 text-[11px] mt-0.5">
                          ستظهر أيقونة التطبيق فوراً على شاشة هاتفك وتفتح بملء الشاشة بدون أشرطة المتصفح!
                        </p>
                      </div>
                    </div>
                  </div>

                </div>
              ) : (
                /* iPhone / iPad Safari instructions */
                <div className="space-y-3.5">
                  <div className="text-xs font-black text-slate-700">
                    خطوات التثبيت على الآيفون (متصفح Safari):
                  </div>

                  <div className="space-y-2.5">
                    {/* Step 1 */}
                    <div className="flex items-start gap-3 p-2.5 bg-sky-50/60 border border-sky-200/80 rounded-xl">
                      <span className="w-6 h-6 rounded-full bg-sky-100 text-sky-800 font-black text-xs flex items-center justify-center shrink-0">
                        1
                      </span>
                      <div className="text-xs">
                        <span className="font-bold text-slate-900 flex items-center gap-1.5">
                          <span>اضغط على زر المشاركة</span>
                          <Share className="w-3.5 h-3.5 text-sky-600 inline" />
                          <span>(Share):</span>
                        </span>
                        <p className="text-slate-600 text-[11px] mt-0.5">
                          موجود في الشريط السفلي لمتصفح سفاري (أيقونة المربع مع السهم للأعلى).
                        </p>
                      </div>
                    </div>

                    {/* Step 2 */}
                    <div className="flex items-start gap-3 p-2.5 bg-sky-50/60 border border-sky-200/80 rounded-xl">
                      <span className="w-6 h-6 rounded-full bg-sky-100 text-sky-800 font-black text-xs flex items-center justify-center shrink-0">
                        2
                      </span>
                      <div className="text-xs">
                        <span className="font-bold text-slate-900 flex items-center gap-1.5">
                          <span>مرر للأسفل واختر "إضافة إلى الشاشة الرئيسية"</span>
                          <PlusSquare className="w-3.5 h-3.5 text-sky-600 inline" />
                        </span>
                        <p className="text-slate-600 text-[11px] mt-0.5">
                          (Add to Home Screen) من بين الخيارات.
                        </p>
                      </div>
                    </div>

                    {/* Step 3 */}
                    <div className="flex items-start gap-3 p-2.5 bg-sky-50/60 border border-sky-200/80 rounded-xl">
                      <span className="w-6 h-6 rounded-full bg-sky-100 text-sky-800 font-black text-xs flex items-center justify-center shrink-0">
                        3
                      </span>
                      <div className="text-xs">
                        <span className="font-bold text-slate-900">اضغط على "إضافة" (Add):</span>
                        <p className="text-slate-600 text-[11px] mt-0.5">
                          في الزاوية العلوية اليسرى، وسيتم تثبيت التطبيق وتثبيت أيقونته فوراً على جهازك!
                        </p>
                      </div>
                    </div>
                  </div>

                </div>
              )}

              {/* Bottom Feature Highlights */}
              <div className="bg-emerald-50/60 p-3 rounded-2xl border border-emerald-100 flex items-center gap-2.5 text-[11px] text-emerald-900 font-bold">
                <Sparkles className="w-4 h-4 text-[#008751] shrink-0" />
                <span>
                  مميزات الويب اب: فتح فوري، بدون إعلانات، تحديث مباشر للأسعار لحظة بلحظة، وعمل دون الحاجة لفتح المتصفح.
                </span>
              </div>

            </div>

            {/* Footer */}
            <div className="p-3 bg-slate-50 border-t border-slate-200 flex items-center justify-end shrink-0">
              <button
                type="button"
                onClick={handleClose}
                className="w-full sm:w-auto px-5 py-2 rounded-xl text-xs font-bold text-slate-600 hover:text-slate-900 hover:bg-slate-200 transition"
              >
                فهمت، إغلاق الإرشادات
              </button>
            </div>

          </div>
        </div>
      )}
    </>
  );
};
