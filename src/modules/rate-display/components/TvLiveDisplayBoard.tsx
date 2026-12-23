import React, { useState, useEffect, useMemo } from 'react';
import { UsdRateData, CurrencyItem, ShopInfo } from '../types';
import { formatNumber, toEnglishDigits } from '../utils/formatters';
import { FlagIcon } from './Flags';
import { 
  Building2,
  Clock,
  Globe, 
  ChevronsUp, 
  ChevronsDown, 
  PhoneCall, 
  MapPin, 
  Radio,
  TrendingUp,
  Sparkles,
  ShieldCheck
} from 'lucide-react';

interface BranchOption {
  id: string;
  slug: string;
  name: string;
  code?: string;
  city?: string;
}

const DEFAULT_TV_BRANCHES: BranchOption[] = [
  { id: 'main', slug: 'main', name: 'الفرع الرئيسي', code: 'HQ', city: 'المركز' },
  { id: 'al-gharee', slug: 'al-gharee', name: 'شركة الغري للصرافة', code: 'GHR', city: 'النجف' },
  { id: 'najaf', slug: 'najaf', name: 'فرع النجف الأشرف', code: 'NJF', city: 'النجف' },
  { id: 'kufa', slug: 'kufa', name: 'فرع الكوفة', code: 'KUF', city: 'الكوفة' },
  { id: 'karbala', slug: 'karbala', name: 'فرع كربلاء المقدسة', code: 'KRB', city: 'كربلاء' },
  { id: 'baghdad', slug: 'baghdad', name: 'فرع بغداد - الكرادة', code: 'BGD', city: 'بغداد' },
  { id: 'basra', slug: 'basra', name: 'فرع البصرة الفيحاء', code: 'BSR', city: 'البصرة' },
];

interface TvLiveDisplayBoardProps {
  usdData: UsdRateData;
  currencies: CurrencyItem[];
  shopInfo: ShopInfo;
  onRequestAdminAccess: () => void;
  isFullScreen?: boolean;
  toggleFullScreen?: () => void;
  refreshSecondsLeft?: number;
  onManualRefresh?: () => void;
  onThemeChange?: (newTheme: 'sky' | 'black' | 'white') => void;
  activeBranch?: string;
  onSwitchBranch?: (slug: string) => void;
  embedded?: boolean;
}

// 1. Memoized TV Live Clock: Isolates 1-second ticks so the parent TV board and news ticker NEVER re-render every second
const TvLiveClock: React.FC<{ isDark: boolean; refreshSecondsLeft: number }> = React.memo(({ isDark, refreshSecondsLeft }) => {
  const formatNumericDate = (d: Date) => {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}/${m}/${day}`;
  };

  const [timeStr, setTimeStr] = useState<string>(() => {
    return toEnglishDigits(new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true }));
  });
  const [dateStr, setDateStr] = useState<string>(() => {
    return toEnglishDigits(formatNumericDate(new Date()));
  });

  useEffect(() => {
    const updateClock = () => {
      const now = new Date();
      const time = now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true });
      setTimeStr(toEnglishDigits(time));
      setDateStr(toEnglishDigits(formatNumericDate(now)));
    };

    const clockTimer = setInterval(updateClock, 1000);
    return () => clearInterval(clockTimer);
  }, []);

  return (
    <div className={`hidden md:flex items-center gap-1 sm:gap-2.5 px-1.5 sm:px-3.5 py-1 sm:py-1.5 rounded-lg sm:rounded-2xl border shadow-2xs shrink-0 ${
      isDark 
        ? 'bg-[#121a2c] border-slate-800 text-white' 
        : 'bg-[#f1f5f9] border-slate-200 text-slate-800'
    }`}>
      {/* 1. Live Time & Date - Side by Side, Numeric digits, Prominent color */}
      <div className="flex items-center gap-1 sm:gap-2 select-none">
        <Clock className={`w-3 h-3 sm:w-4.5 sm:h-4.5 shrink-0 ${isDark ? 'text-amber-400' : 'text-amber-600'}`} />
        
        {/* Time */}
        <span className={`text-[10.5px] sm:text-base font-black font-mono tracking-tight leading-none whitespace-nowrap ${
          isDark ? 'text-emerald-400' : 'text-emerald-700'
        }`}>
          {timeStr}
        </span>

        {/* Separator */}
        <span className={`text-[9px] sm:text-xs font-bold leading-none ${isDark ? 'text-slate-600' : 'text-slate-300'}`}>•</span>

        {/* Date: Digits only, prominent amber badge */}
        <span className={`text-[10px] sm:text-sm font-black font-mono tracking-tight leading-none whitespace-nowrap px-1 sm:px-2 py-0.5 rounded-md sm:rounded-lg ${
          isDark 
            ? 'bg-amber-400/10 text-amber-300 border border-amber-400/30' 
            : 'bg-amber-100 text-amber-900 border border-amber-200'
        }`}>
          {dateStr}
        </span>
      </div>
    </div>
  );
});

// 2. Memoized News Ticker Bar: Completely isolated from state diffs, running smoothly on GPU hardware acceleration
const TvNewsTickerBar: React.FC<{ shopInfo: ShopInfo; isDark: boolean; isSky: boolean; isStandaloneMobile?: boolean; embedded?: boolean }> = React.memo(({ shopInfo, isDark, isSky, isStandaloneMobile = false, embedded = false }) => {
  if (shopInfo.showTicker === false) return null;

  const durationSec = shopInfo.tickerSpeedSeconds || 50;
  const isReversed = shopInfo.tickerDirection !== 'ltr'; // Default reversed as requested by user
  const marqueeClass = isReversed ? 'animate-marquee-arabic-reverse' : 'animate-marquee-arabic';

  const badgeText = shopInfo.tickerBadgeText || 'تنويه البورصة:';
  const tickerMainText = shopInfo.tickerText || 'ملاحظة: الأسعار متغيرة بحسب حركة البورصة المحلية والأنباء الاقتصادية. يرجى التأكد عند إجراء التحويل.';
  const branchesText = shopInfo.tickerBranchesText || 'فروعنا في النجف - بغداد - البصرة • أمان في التعاملات • سرعة في التحويل';
  const mottoText = shopInfo.tickerMottoText || 'ثقة .. سرعة .. أمان';
  const customAnnouncement = shopInfo.tickerCustomText;

  const activeSegmentsCount =
    1 +
    (customAnnouncement ? 1 : 0) +
    (shopInfo.showTickerPhone !== false && shopInfo.phone ? 1 : 0) +
    (shopInfo.showTickerLocation !== false && shopInfo.location ? 1 : 0) +
    (shopInfo.showTickerBranches !== false && branchesText ? 1 : 0) +
    (shopInfo.showTickerMotto !== false ? 1 : 0);

  // Use 1 copy per half (2 copies total) whenever multiple segments exist so mobile GPUs never exceed max texture width (4096px)
  const copiesPerHalf = activeSegmentsCount >= 2 ? 1 : 2;
  const effectiveDurationSec = copiesPerHalf === 1
    ? Math.max(10, Math.round(durationSec * 0.45))
    : durationSec;

  const renderTickerContent = (keySuffix: string) => (
    <div key={keySuffix} dir="rtl" className="flex items-center flex-nowrap gap-3.5 sm:gap-7 shrink-0 px-3 sm:px-6">
      {/* 1. Primary Ticker Message with customizable badge */}
      <span className="text-amber-300 font-black flex items-center gap-1.5 sm:gap-2 whitespace-nowrap text-xs sm:text-sm">
        <span className="bg-gradient-to-r from-amber-500/25 to-yellow-500/15 text-amber-300 border border-amber-400/40 px-2 sm:px-2.5 py-0.5 rounded-lg text-[11px] sm:text-xs font-black inline-flex items-center gap-1.5 shadow-2xs">
          <TrendingUp className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          <span className="inline-flex items-center">{badgeText}</span>
        </span>
        <span className="font-bold text-amber-100">{tickerMainText}</span>
      </span>

      <span className="text-amber-400/60 font-black text-xs shrink-0 select-none">•</span>

      {/* 2. Optional Extra Custom Announcement */}
      {customAnnouncement && (
        <>
          <span className="text-sky-300 font-black flex items-center gap-2 whitespace-nowrap text-xs sm:text-sm">
            <span className="bg-sky-500/20 text-sky-200 border border-sky-400/40 px-2.5 py-0.5 rounded-lg text-xs font-black inline-flex items-center gap-1.5 shadow-2xs">
              <Sparkles className="w-3.5 h-3.5 text-sky-400 inline shrink-0" />
              <span>إعلان خاص</span>
            </span>
            <span className="font-bold text-white">{customAnnouncement}</span>
          </span>
          <span className="text-sky-400/60 font-black text-xs shrink-0 select-none">•</span>
        </>
      )}

      {/* 3. Phone numbers */}
      {shopInfo.showTickerPhone !== false && shopInfo.phone && (
        <>
          <span className="flex items-center gap-2 text-emerald-300 font-bold whitespace-nowrap text-xs sm:text-sm">
            <span className="bg-emerald-500/20 text-emerald-300 border border-emerald-400/40 px-2.5 py-0.5 rounded-lg text-xs font-black inline-flex items-center gap-1.5 shadow-2xs">
              <PhoneCall className="w-3.5 h-3.5 text-emerald-400 inline shrink-0" />
              <span>للحوالات والاستفسار:</span>
            </span>
            <span className="font-mono text-white tracking-wider font-black text-xs sm:text-sm" dir="ltr">{toEnglishDigits(shopInfo.phone)}</span>
          </span>
          <span className="text-emerald-400/60 font-black text-xs shrink-0 select-none">•</span>
        </>
      )}

      {/* 4. Location */}
      {shopInfo.showTickerLocation !== false && shopInfo.location && (
        <>
          <span className="flex items-center gap-2 text-slate-200 font-bold whitespace-nowrap text-xs sm:text-sm">
            <span className="bg-sky-500/15 text-sky-300 border border-sky-400/30 px-2.5 py-0.5 rounded-lg text-xs font-black inline-flex items-center gap-1.5 shadow-2xs">
              <MapPin className="w-3.5 h-3.5 text-sky-400 inline shrink-0" />
              <span>العنوان:</span>
            </span>
            <span className="text-white font-bold">{shopInfo.location}</span>
          </span>
          <span className="text-sky-400/60 font-black text-xs shrink-0 select-none">•</span>
        </>
      )}

      {/* 5. Customizable Branches & Trust Badges */}
      {shopInfo.showTickerBranches !== false && branchesText && (
        <>
          <span className="flex items-center gap-2 text-teal-200 font-bold whitespace-nowrap text-xs sm:text-sm">
            <span className="bg-teal-500/20 text-teal-300 border border-teal-400/40 px-2.5 py-0.5 rounded-lg text-xs font-black inline-flex items-center gap-1.5 shadow-2xs">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 inline shrink-0" />
              <span>فروعنا وضماناتنا:</span>
            </span>
            <span className="text-teal-100 font-bold">{branchesText}</span>
          </span>
          <span className="text-teal-400/60 font-black text-xs shrink-0 select-none">•</span>
        </>
      )}

      {/* 6. Customizable Company Motto & Name */}
      {shopInfo.showTickerMotto !== false && (
        <>
          <span className="text-amber-200 font-black whitespace-nowrap text-xs sm:text-sm flex items-center gap-2">
            <span className="bg-amber-500/20 text-amber-300 border border-amber-400/40 px-2.5 py-0.5 rounded-lg text-xs font-black shadow-2xs">
              {shopInfo.name || 'شركة عطاء الغري للصرافة'}
            </span>
            {mottoText && <span className="text-amber-100 font-bold">— {mottoText}</span>}
          </span>
          <span className="text-amber-400/60 font-black text-xs shrink-0 select-none">•</span>
        </>
      )}
    </div>
  );

  const renderTickerHalf = (halfKey: string) => (
    <div key={halfKey} className="flex shrink-0 items-center">
      {renderTickerContent(`${halfKey}-r1`)}
      {copiesPerHalf > 1 ? renderTickerContent(`${halfKey}-r2`) : null}
    </div>
  );

  return (
    <div
      style={{
        '--mobile-safe-bottom': embedded
          ? '6px'
          : isStandaloneMobile
            ? 'max(calc(env(safe-area-inset-bottom, 0px) + 12px), 26px)'
            : 'max(calc(env(safe-area-inset-bottom, 0px) + 8px), 10px)',
      } as React.CSSProperties}
      className={
        embedded
          ? 'pb-[var(--mobile-safe-bottom)] w-full shrink-0 relative z-40 select-none px-2 pt-1'
          : 'pb-[var(--mobile-safe-bottom)] md:pb-0 w-full shrink-0 relative z-40 select-none px-2 pt-1 md:p-0'
      }
    >
      <div
        className={`w-full overflow-hidden rounded-full md:rounded-none border md:border-0 md:border-t shadow-[0_8px_28px_rgba(0,0,0,0.38)] md:shadow-2xl ${
          isDark
            ? 'bg-[#040812]/95 border-sky-500/35 text-white'
            : isSky
              ? 'bg-gradient-to-r from-[#0369a1] via-[#0284c7] to-[#0369a1] border-sky-300 text-white'
              : 'bg-[#041a38]/95 border-white/15 text-white'
        }`}
      >
        <div className="h-9 sm:h-11 flex items-center w-full overflow-hidden">
          {/* Pinned Right Badge: Fixed Live News Header (مثل القنوات التلفزيونية والبورصة) */}
          <div
            className="h-full bg-gradient-to-r from-red-600 via-rose-600 to-red-700 text-white px-2.5 sm:px-4 flex items-center gap-1.5 sm:gap-2 text-xs sm:text-sm font-black shrink-0 z-40 border-l border-red-400/40 shadow-[4px_0_15px_rgba(0,0,0,0.5)] select-none"
          >
            <span className="relative flex h-2 w-2 shrink-0">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-90"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-white"></span>
            </span>
            <Radio className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-white shrink-0" />
            <span className="whitespace-nowrap font-black tracking-wide text-[11px] sm:text-sm">شريط الأخبار</span>
          </div>

          {/* Continuous scrolling track */}
          <div className="relative overflow-hidden w-full h-full flex items-center select-none" dir="ltr">
            <div
              key={`ticker-speed-${effectiveDurationSec}-${isReversed ? 'rev' : 'fwd'}-${copiesPerHalf}`}
              style={{
                '--ticker-duration': `${effectiveDurationSec}s`,
                animationDuration: `${effectiveDurationSec}s`,
              } as React.CSSProperties}
              className={`${marqueeClass} flex items-center flex-nowrap h-full will-change-transform`}
            >
              {renderTickerHalf('half-1')}
              {renderTickerHalf('half-2')}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}, (prev, next) => {
  if (prev.isDark !== next.isDark || prev.isSky !== next.isSky || prev.isStandaloneMobile !== next.isStandaloneMobile || prev.embedded !== next.embedded) return false;
  const a = prev.shopInfo;
  const b = next.shopInfo;
  if (a === b) return true;
  return (
    a.showTicker === b.showTicker &&
    a.tickerSpeedSeconds === b.tickerSpeedSeconds &&
    a.tickerDirection === b.tickerDirection &&
    a.tickerBadgeText === b.tickerBadgeText &&
    a.tickerText === b.tickerText &&
    a.tickerBranchesText === b.tickerBranchesText &&
    a.tickerMottoText === b.tickerMottoText &&
    a.tickerCustomText === b.tickerCustomText &&
    a.phone === b.phone &&
    a.location === b.location &&
    a.name === b.name &&
    a.showTickerPhone === b.showTickerPhone &&
    a.showTickerLocation === b.showTickerLocation &&
    a.showTickerBranches === b.showTickerBranches &&
    a.showTickerMotto === b.showTickerMotto
  );
});

const TvLiveDisplayBoardInner: React.FC<TvLiveDisplayBoardProps> = ({
  usdData,
  currencies,
  shopInfo,
  onRequestAdminAccess,
  refreshSecondsLeft = 30,
  onManualRefresh,
  activeBranch = 'main',
  onSwitchBranch,
  embedded = false,
}) => {
  const [branchList, setBranchList] = useState<BranchOption[]>(() => {
    try {
      const saved = localStorage.getItem('client_branches_v60');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore
    }
    return DEFAULT_TV_BRANCHES;
  });

  useEffect(() => {
    fetch('/api/branches')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.branches && Array.isArray(data.branches) && data.branches.length > 0) {
          setBranchList(data.branches);
        }
      })
      .catch(() => {});
  }, []);

  const currentBranchObj = branchList.find((b) => b.slug === activeBranch || b.id === activeBranch);
  const branchDisplayName = currentBranchObj?.name || (activeBranch === 'main' ? 'الفرع الرئيسي' : activeBranch);

  // Support sky (سمائي فاتح بلمعة), black (أسود ملكي فاخر), and white themes (Default is black luxury theme)
  const [activeTheme, setActiveTheme] = useState<'sky' | 'black' | 'white'>(() => {
    if (shopInfo?.theme === 'sky' || (shopInfo?.theme as string) === 'blue') return 'sky';
    if (shopInfo?.theme === 'white' || shopInfo?.theme === 'light') return 'white';
    return 'black'; // Default to the luxury royal dark-navy / black theme
  });

  useEffect(() => {
    if (shopInfo?.theme) {
      if (shopInfo.theme === 'sky' || (shopInfo.theme as string) === 'blue') setActiveTheme('sky');
      else if (shopInfo.theme === 'white' || shopInfo.theme === 'light') setActiveTheme('white');
      else setActiveTheme('black');
    }
  }, [shopInfo?.theme]);

  const isDark = activeTheme === 'black';
  const isSky = activeTheme === 'sky';
  const isWhite = activeTheme === 'white';

  const [isStandaloneMobile, setIsStandaloneMobile] = useState<boolean>(() => {
    if (typeof window === 'undefined' || window.innerWidth >= 768) return false;
    return Boolean(
      (window.navigator as any).standalone === true ||
      window.matchMedia?.('(display-mode: standalone)')?.matches === true ||
      window.matchMedia?.('(display-mode: fullscreen)')?.matches === true ||
      window.matchMedia?.('(display-mode: minimal-ui)')?.matches === true ||
      document.referrer?.startsWith('android-app://') ||
      (window.screen?.height > 0 && window.innerHeight >= window.screen.height - 44)
    );
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const checkStandalone = () => {
      if (window.innerWidth >= 768) {
        setIsStandaloneMobile(false);
        return;
      }
      const standaloneMatch =
        (window.navigator as any).standalone === true ||
        window.matchMedia?.('(display-mode: standalone)')?.matches === true ||
        window.matchMedia?.('(display-mode: fullscreen)')?.matches === true ||
        window.matchMedia?.('(display-mode: minimal-ui)')?.matches === true ||
        document.referrer?.startsWith('android-app://') ||
        (window.screen?.height > 0 && window.innerHeight >= window.screen.height - 44);
      setIsStandaloneMobile(Boolean(standaloneMatch));
    };
    checkStandalone();
    window.addEventListener('resize', checkStandalone);
    return () => window.removeEventListener('resize', checkStandalone);
  }, []);

  // Keep mobile browser/PWA theme-color & body background seamlessly aligned with active display theme
  useEffect(() => {
    if (embedded || typeof document === 'undefined') return;
    const bgHex = isDark ? '#040811' : isSky ? '#ffffff' : '#f8fafc';
    const topHex = isDark ? '#0a0f1d' : '#ffffff';
    document.body.style.backgroundColor = bgHex;
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', topHex);
  }, [embedded, isDark, isSky]);

  const buyPrice = usdData?.buy100 || 156000;
  const sellPrice = usdData?.sell100 || 157000;

  const currencyNameFontSize = shopInfo?.currencyNameFontSizePx || 20;
  const currencyPriceFontSize = shopInfo?.currencyPriceFontSizePx || 26;
  const rawUsdSize = shopInfo?.usdPriceFontSizePx || 70;
  // Bounded safe scaling: ensures USD numbers are bold and fit smoothly on both mobile (iPhone/Android) and large TVs
  const boundedUsdSize = Math.min(Math.max(rawUsdSize, 46), 84);
  const safeUsdFontSize = `clamp(1.35rem, 5.2vw, ${boundedUsdSize}px)`;
  const safeIqdLabelSize = `clamp(11px, 2.2vw, ${Math.max(16, Math.round(boundedUsdSize * 0.35))}px)`;
  const currencyPriceFont = shopInfo?.currencyPriceFontFamily || 'cairo';
  const currencyPriceWeight = shopInfo?.currencyPriceFontWeight || 'bold';
  const flagWidth = shopInfo?.flagWidthPx || 36;
  const usdFlagWidth = shopInfo?.usdFlagWidthPx || 46;
  const usdFlagHeight = Math.round(usdFlagWidth * 0.65);

  // Calculate live dynamic rates based on current USD exchange rate ($1 = usdRate / 100)
  const usdBuyRateSingle = (usdData?.buy100 || 0) / 100;
  const usdSellRateSingle = (usdData?.sell100 || 0) / 100;

  // Process & partition currencies inside useMemo so unrelated updates skip array computation
  const { enabledCurrencies, rightCurrencies, leftCurrencies } = useMemo(() => {
    const processed = (currencies || []).map((c) => {
      if (c.priceCalculationMode !== 'manual_iqd') {
        const bUsd = (c.buyPriceUsd !== undefined && c.buyPriceUsd > 0)
          ? c.buyPriceUsd
          : (usdBuyRateSingle > 0 && c.buyPrice ? Number((c.buyPrice / usdBuyRateSingle).toFixed(2)) : 0);
        const sUsd = (c.sellPriceUsd !== undefined && c.sellPriceUsd > 0)
          ? c.sellPriceUsd
          : (usdSellRateSingle > 0 && c.sellPrice ? Number((c.sellPrice / usdSellRateSingle).toFixed(2)) : 0);

        const liveBuyPrice = (bUsd > 0 && usdBuyRateSingle > 0) ? Math.round(bUsd * usdBuyRateSingle) : c.buyPrice;
        const liveSellPrice = (sUsd > 0 && usdSellRateSingle > 0) ? Math.round(sUsd * usdSellRateSingle) : c.sellPrice;

        return {
          ...c,
          buyPriceUsd: bUsd,
          sellPriceUsd: sUsd,
          buyPrice: liveBuyPrice,
          sellPrice: liveSellPrice,
        };
      }
      return c;
    });

    const enabled = processed.filter((c) => c.enabled !== false);
    const half = Math.ceil(enabled.length / 2);
    return {
      enabledCurrencies: enabled,
      rightCurrencies: enabled.slice(0, half),
      leftCurrencies: enabled.slice(half),
    };
  }, [currencies, usdBuyRateSingle, usdSellRateSingle]);

  // Compact layout: only row count needed, eliminating oversized gaps
  const maxRows = Math.max(rightCurrencies.length, leftCurrencies.length);

  // Controlled clean typography and flag sizes for balanced rows
  const dynamicCurrencyNameSize = Math.min(currencyNameFontSize, 20);
  const dynamicPriceFontSize = Math.min(currencyPriceFontSize, 28);
  const dynamicFlagWidth = Math.min(flagWidth, 34);
  const dynamicFlagHeight = Math.round(dynamicFlagWidth * 0.65);
  const rowHeightPx = shopInfo.tableRowHeightPx || 44;

  return (
    <div 
      onDoubleClick={(e) => { e.preventDefault(); e.stopPropagation(); }}
      className={`w-full h-full max-h-full overflow-hidden dir-rtl select-none flex flex-col justify-between font-fam-cairo relative transition-colors duration-300 ${
        isDark ? 'text-white' : 'text-slate-900'
      }`}
      style={{
        background: isDark 
          ? 'radial-gradient(ellipse at 50% -12%, #1a3356 0%, #0d1a2d 38%, #040811 100%)' 
          : isSky 
            ? 'linear-gradient(180deg, #38bdf8 0%, #7dd3fc 16%, #bae6fd 42%, #e0f2fe 72%, #ffffff 100%)'
            : 'linear-gradient(180deg, #2f95e5 0%, #58abed 22%, #95cff7 55%, #d1ecfb 85%, #f8fafc 100%)',
      }}
    >
      {/* Glossy ambient luster shimmer (لمعة الشاشة الزجاجية اللامعة للسمائي والأسود) */}
      <div 
        className={`absolute inset-0 pointer-events-none transition-opacity duration-300 ${
          isDark 
            ? 'bg-[radial-gradient(ellipse_95%_50%_at_50%_-15%,rgba(56,189,248,0.22),transparent_75%)]' 
            : isSky 
              ? 'bg-[radial-gradient(ellipse_95%_55%_at_50%_-10%,rgba(255,255,255,0.85),transparent_75%)]'
              : 'bg-[radial-gradient(ellipse_90%_40%_at_50%_0%,rgba(255,255,255,0.35),transparent)]'
        }`}
      />
      {/* Dynamic diagonal crystal gloss reflection overlay */}
      <div 
        className={`absolute inset-0 pointer-events-none transition-opacity duration-300 ${
          isDark 
            ? 'bg-[linear-gradient(120deg,rgba(56,189,248,0.12)_0%,rgba(255,255,255,0.05)_15%,transparent_35%,rgba(0,230,118,0.06)_70%,transparent_100%)]' 
            : isSky 
              ? 'bg-[linear-gradient(120deg,rgba(255,255,255,0.7)_0%,rgba(255,255,255,0.25)_20%,transparent_45%,rgba(255,255,255,0.45)_75%,transparent_100%)]'
              : 'hidden'
        }`}
      />
      
      {/* ========================================================================= */}
      {/* 1. TOP HEADER (اسم الشركة على اليمين & مؤقت الثواني والوقت والتاريخ على اليسار)  */}
      {/* ========================================================================= */}
      {!embedded && (
        <header 
          style={{
            '--mobile-safe-top': isStandaloneMobile
              ? 'max(calc(env(safe-area-inset-top, 0px) + 14px), 44px)'
              : 'max(calc(env(safe-area-inset-top, 0px) + 10px), 14px)',
            paddingLeft: 'max(env(safe-area-inset-left, 0px), 12px)',
            paddingRight: 'max(env(safe-area-inset-right, 0px), 12px)',
          } as React.CSSProperties}
          className={`pt-[var(--mobile-safe-top)] md:pt-2.5 px-3 sm:px-6 pb-2.5 md:pb-2 shadow-sm w-full shrink-0 dir-rtl select-none relative z-30 ${
          isDark 
            ? 'bg-[#0a0f1d] border-b border-sky-500/20 text-white' 
            : isSky 
              ? 'bg-white border-b border-sky-200 text-slate-900 shadow-sm'
              : 'bg-white border-b border-slate-200 text-slate-900'
        }`}>
          <div className="w-full max-w-[1920px] mx-auto flex items-center justify-between gap-1.5 sm:gap-4 min-w-0">
            
            {/* Right Section: Company Logo & Info */}
            <div 
              className="flex items-center gap-1.5 sm:gap-3 min-w-0 flex-1 select-none"
            >
              <div 
                className="w-7 h-7 sm:w-11 sm:h-11 bg-[#008751] text-white rounded-lg sm:rounded-2xl flex items-center justify-center shadow-xs shrink-0"
              >
                <Building2 className="w-4 h-4 sm:w-6 sm:h-6" />
              </div>
              <div className="text-right min-w-0 flex-1">
                <h1 className={`text-[13px] sm:text-2xl md:text-3xl font-black tracking-tight leading-tight truncate ${
                  isDark ? 'text-white' : 'text-[#0f172a]'
                }`}>
                  {shopInfo.name || 'شركة عطاء الغري للصرافة'}
                </h1>
              </div>
            </div>

            {/* Left Section: Live Time, Date (Desktop/TV only; hidden on mobile) */}
            <TvLiveClock isDark={isDark} refreshSecondsLeft={refreshSecondsLeft} />
          </div>
        </header>
      )}

      {/* ========================================================================= */}
      {/* 2. TOP USD RATE SECTION (سعر صرف الدولار بالدينار - ثابت في أعلى الشاشة)  */}
      {/* ========================================================================= */}
      <div className={`w-full shrink-0 z-20 px-2 sm:px-3 md:px-4 ${embedded ? 'pt-2' : 'pt-1.5 sm:pt-2'} pb-1 sm:pb-2 max-w-[1920px] mx-auto select-none`}>
        <div className="grid grid-cols-2 gap-1.5 sm:gap-4 md:gap-5 w-full">
          
          {/* RIGHT CARD: SELL (سعر البيع - RED) */}
          <div className={`rounded-[10px] border-2 sm:border-[3px] shadow-lg px-2 sm:px-6 py-1.5 sm:py-2.5 min-h-[76px] sm:min-h-[110px] md:max-h-[155px] flex flex-col justify-between relative overflow-hidden transition-all duration-200 ${
            isDark 
              ? 'bg-gradient-to-b from-[#180e14] via-[#10080d] to-[#0a0508] border-[#ea3943]/80 shadow-[0_8px_30px_rgba(234,57,67,0.25)] ring-1 ring-[#ea3943]/30' 
              : isSky 
                ? 'bg-gradient-to-b from-white via-rose-50/25 to-white/95 border-[#ea3943] shadow-[0_8px_28px_rgba(234,57,67,0.18)] ring-1 ring-rose-200/60'
                : 'bg-white border-[#ea3943] shadow-md'
          }`}>
            {/* Top Title Bar inside Card */}
            <div className="flex items-center justify-between gap-1 w-full">
              {/* Right: Text only */}
              <div className="flex items-center min-w-0">
                <span className="text-[12px] sm:text-2xl md:text-3xl font-black text-[#e31b23] tracking-tight whitespace-nowrap leading-none">
                  سعر البيع
                </span>
              </div>

              {/* Left: Navy US Flag Badge */}
              <div className={`text-white px-1.5 sm:px-3 py-0.5 sm:py-1 rounded-md sm:rounded-xl flex items-center gap-1 sm:gap-1.5 shadow-xs shrink-0 ${
                isDark ? 'bg-[#182338] border border-slate-700' : 'bg-[#0b2b52]'
              }`}>
                <FlagIcon 
                  code="USD" 
                  style={{ width: `${Math.min(usdFlagWidth, 24)}px`, height: `${Math.round(Math.min(usdFlagWidth, 24) * 0.65)}px` }}
                  className="rounded-xs sm:rounded shadow-xs border border-white/30 object-cover shrink-0 max-w-[18px] sm:max-w-none" 
                />
                <span className="font-black text-[10px] sm:text-sm font-mono tracking-wider leading-none">
                  USD
                </span>
              </div>
            </div>

            {/* Number Display Body - Prominent and bold with comfortable breathing space */}
            <div className="flex items-baseline justify-center gap-1 sm:gap-2.5 my-auto pt-1 pb-0.5 select-none">
              <span 
                className={`font-black font-sans shrink-0 leading-none text-[11px] sm:text-base md:text-xl ${
                  isDark ? 'text-slate-400' : 'text-slate-500'
                }`}
              >
                د.ع
              </span>
              <span 
                style={isDark ? { textShadow: '0 2px 12px rgba(255,59,48,0.4)' } : undefined}
                className={`font-black font-mono tracking-tight tabular-nums leading-none whitespace-nowrap text-[24px] sm:text-[46px] md:text-[58px] lg:text-[72px] ${
                isDark 
                  ? 'text-[#ff3b30]' 
                  : 'text-[#e31b23]'
              }`}>
                {formatNumber(sellPrice)}
              </span>
            </div>
          </div>

          {/* LEFT CARD: BUY (سعر الشراء - GREEN) */}
          <div className={`rounded-[10px] border-2 sm:border-[3px] shadow-lg px-2 sm:px-6 py-1.5 sm:py-2.5 min-h-[76px] sm:min-h-[110px] md:max-h-[155px] flex flex-col justify-between relative overflow-hidden transition-all duration-200 ${
            isDark 
              ? 'bg-gradient-to-b from-[#0e1d17] via-[#08130e] to-[#040c08] border-[#009b4e]/80 shadow-[0_8px_30px_rgba(0,155,78,0.25)] ring-1 ring-[#009b4e]/30' 
              : isSky 
                ? 'bg-gradient-to-b from-white via-emerald-50/25 to-white/95 border-[#009b4e] shadow-[0_8px_28px_rgba(0,155,78,0.18)] ring-1 ring-emerald-200/60'
                : 'bg-white border-[#009b4e] shadow-md'
          }`}>
            {/* Top Title Bar inside Card */}
            <div className="flex items-center justify-between gap-1 w-full">
              {/* Right: Text only */}
              <div className="flex items-center min-w-0">
                <span className="text-[12px] sm:text-2xl md:text-3xl font-black text-[#008751] tracking-tight whitespace-nowrap leading-none">
                  سعر الشراء
                </span>
              </div>

              {/* Left: Navy US Flag Badge */}
              <div className={`text-white px-1.5 sm:px-3 py-0.5 sm:py-1 rounded-md sm:rounded-xl flex items-center gap-1 sm:gap-1.5 shadow-xs shrink-0 ${
                isDark ? 'bg-[#182338] border border-slate-700' : 'bg-[#0b2b52]'
              }`}>
                <FlagIcon 
                  code="USD" 
                  style={{ width: `${Math.min(usdFlagWidth, 24)}px`, height: `${Math.round(Math.min(usdFlagWidth, 24) * 0.65)}px` }}
                  className="rounded-xs sm:rounded shadow-xs border border-white/30 object-cover shrink-0 max-w-[18px] sm:max-w-none" 
                />
                <span className="font-black text-[10px] sm:text-sm font-mono tracking-wider leading-none">
                  USD
                </span>
              </div>
            </div>

            {/* Number Display Body - Prominent and bold with comfortable breathing space */}
            <div className="flex items-baseline justify-center gap-1 sm:gap-2.5 my-auto pt-1 pb-0.5 select-none">
              <span 
                className={`font-black font-sans shrink-0 leading-none text-[11px] sm:text-base md:text-xl ${
                  isDark ? 'text-slate-400' : 'text-slate-500'
                }`}
              >
                د.ع
              </span>
              <span 
                style={isDark ? { textShadow: '0 2px 12px rgba(0,230,118,0.4)' } : undefined}
                className={`font-black font-mono tracking-tight tabular-nums leading-none whitespace-nowrap text-[24px] sm:text-[46px] md:text-[58px] lg:text-[72px] ${
                isDark 
                  ? 'text-[#00e676]' 
                  : 'text-[#008751]'
              }`}>
                {formatNumber(buyPrice)}
              </span>
            </div>
          </div>

        </div>
      </div>

      {/* ========================================================================= */}
      {/* 3. CURRENCIES BOARD (وسط الشاشة - قابل للتمرير بسلاسة على الموبايل)       */}
      {/* ========================================================================= */}
      <main className="w-full flex-1 min-h-0 flex flex-col px-2 sm:px-3 md:px-4 pb-1 sm:pb-2 max-w-[1920px] mx-auto overflow-hidden">
        
        {/* Dual / Unified Currencies Board */}
        <div className={`w-full flex-1 min-h-0 flex flex-col rounded-2xl sm:rounded-3xl border-2 shadow-xl overflow-hidden ${
          isDark 
            ? 'bg-[#080d19] border-sky-500/30 shadow-lg' 
            : isSky 
              ? 'bg-white border-sky-300 shadow-lg ring-1 ring-sky-200/60'
              : 'bg-white border-white/80'
        }`}>
          
          {/* Title Ribbon */}
          <div className={`text-white px-2.5 sm:px-6 py-1.5 sm:py-1.5 flex items-center justify-between gap-2 shrink-0 border-b ${
            isDark 
              ? 'bg-gradient-to-r from-[#061020] via-[#091a35] to-[#061020] border-sky-500/20' 
              : isSky 
                ? 'bg-gradient-to-r from-[#0369a1] via-[#0284c7] to-[#0369a1] border-sky-400/40'
                : 'bg-gradient-to-r from-[#0a2f60] via-[#0d3f80] to-[#0a2f60] border-white/10'
          }`}>
            <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
              <div className="w-5 h-5 sm:w-7 sm:h-7 rounded-full bg-white/10 flex items-center justify-center text-sky-200 shrink-0">
                <Globe className="w-3.5 h-3.5 sm:w-4.5 sm:h-4.5" />
              </div>
              <span className="text-[11.5px] sm:text-base md:text-lg font-black tracking-wide truncate">
                أسعار صرف العملات الأجنبية (مقابل الدينار)
              </span>
            </div>

            <div className="flex items-center gap-1.5 bg-white/10 px-2 sm:px-3 py-0.5 rounded-full border border-white/20 shrink-0">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shadow-sm shadow-emerald-400"></span>
              <span className="text-[10px] sm:text-xs font-black text-white whitespace-nowrap">
                مباشر
              </span>
            </div>
          </div>

          {/* A. MOBILE VIEW (< md): Single Unified Smooth-Scrolling Table */}
          <div className="flex md:hidden flex-col flex-1 min-h-0 overflow-hidden">
            {/* Mobile Sticky Table Header Row */}
            <div className="grid grid-cols-12 text-center text-white font-black text-xs sm:text-sm shrink-0 select-none shadow-2xs">
              <div className={`col-span-6 py-1.5 sm:py-2 text-center font-black border-l ${
                isDark ? 'bg-[#0a1e38] text-sky-200 border-slate-700/60' : isSky ? 'bg-[#0284c7] text-white border-white/20' : 'bg-[#0d3f80] border-white/20'
              }`}>
                العملة
              </div>
              <div className={`col-span-3 py-1.5 sm:py-2 text-center font-black border-l ${
                isDark ? 'bg-[#064e3b] text-emerald-200 border-slate-700/60' : 'bg-[#00703c] text-white border-white/20'
              }`}>
                شراء (د.ع)
              </div>
              <div className={`col-span-3 py-1.5 sm:py-2 text-center font-black ${
                isDark ? 'bg-[#7f1d1d] text-rose-200' : 'bg-[#c8102e] text-white'
              }`}>
                بيع (د.ع)
              </div>
            </div>

            {/* Mobile Scrollable Body for all currencies (Block flow guarantees zero flex row compression and smooth touch scroll) */}
            <div
              style={{ WebkitOverflowScrolling: 'touch' }}
              className={`flex-1 min-h-0 block overflow-y-auto overscroll-y-contain touch-pan-y currencies-table-scroll divide-y pb-2 ${
                isDark ? 'divide-slate-800/80' : isSky ? 'divide-sky-100' : 'divide-slate-200'
              }`}
            >
              {enabledCurrencies.map((c, idx) => {
                const isEven = idx % 2 === 0;
                return (
                  <div 
                    key={c.id || idx}
                    className={`grid grid-cols-12 items-center min-h-[44px] sm:min-h-[48px] py-1.5 transition-colors ${
                      isDark 
                        ? (isEven ? 'bg-[#080d19]' : 'bg-[#0d1527]') 
                        : isSky 
                          ? (isEven ? 'bg-white' : 'bg-sky-50/40')
                          : (isEven ? 'bg-white' : 'bg-[#f8fafc]')
                    }`}
                  >
                    {/* Currency Name & Flag */}
                    <div className={`col-span-6 flex items-center gap-2 px-2.5 border-l min-w-0 h-full ${
                      isDark ? 'border-slate-800' : isSky ? 'border-sky-100' : 'border-slate-200'
                    }`}>
                      <FlagIcon 
                        code={c.code} 
                        flagEmoji={c.flag} 
                        style={{ width: '25px', height: '17px' }}
                        className={`rounded-xs border object-cover shrink-0 ${
                          isDark ? 'border-slate-700/80' : 'border-slate-300'
                        }`} 
                      />
                      <span 
                        className={`text-sm sm:text-base font-black leading-tight truncate ${
                          isDark ? 'text-white' : 'text-[#0f2d59]'
                        }`}
                      >
                        {c.nameAr}
                      </span>
                    </div>

                    {/* Buy Price */}
                    <div className={`col-span-3 px-1 text-center border-l flex items-center justify-center h-full ${
                      isDark ? 'border-slate-800' : isSky ? 'border-sky-100' : 'border-slate-200'
                    }`}>
                      <span 
                        className={`text-sm sm:text-base md:text-lg tracking-tight leading-none tabular-nums font-mono font-black ${
                          isDark ? 'text-[#00e676]' : 'text-[#00703c]'
                        }`}
                      >
                        {formatNumber(c.buyPrice)}
                      </span>
                    </div>

                    {/* Sell Price */}
                    <div className="col-span-3 px-1 text-center flex items-center justify-center h-full">
                      <span 
                        className={`text-sm sm:text-base md:text-lg tracking-tight leading-none tabular-nums font-mono font-black ${
                          isDark ? 'text-[#ff3b30]' : 'text-[#d60000]'
                        }`}
                      >
                        {formatNumber(c.sellPrice)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* B. DESKTOP VIEW (hidden md:grid): Dual Tables Side-by-Side with Clean Vertical Divider */}
          <div className={`hidden md:grid md:grid-cols-2 flex-1 min-h-0 overflow-hidden relative ${
            isDark 
              ? 'bg-[#080d19]' 
              : isSky 
                ? 'bg-white'
                : 'bg-white'
          }`}>
            {/* Elegant Central Divider Between the Two Columns */}
            <div 
              className={`absolute inset-y-0 left-1/2 -translate-x-1/2 w-[2px] pointer-events-none z-20 ${
                isDark 
                  ? 'bg-gradient-to-b from-sky-400/40 via-sky-500/70 to-sky-400/30 shadow-[0_0_8px_rgba(56,189,248,0.4)]' 
                  : isSky 
                    ? 'bg-gradient-to-b from-sky-200 via-sky-400/60 to-sky-200' 
                    : 'bg-gradient-to-b from-slate-200 via-slate-400/80 to-slate-200 shadow-xs'
              }`} 
            />
            
            {/* RIGHT SUB-TABLE */}
            <div className="flex flex-col flex-1 min-h-0 overflow-hidden">
              {/* Table Header Row */}
              <div className="grid grid-cols-12 text-center text-white font-black text-xs sm:text-sm md:text-base shrink-0 select-none shadow-2xs">
                <div className={`col-span-6 py-1.5 sm:py-2 text-center font-black border-l ${
                  isDark ? 'bg-[#0a1e38] text-sky-200 border-slate-700/60' : isSky ? 'bg-[#0284c7] text-white border-white/20' : 'bg-[#0d3f80] border-white/20'
                }`}>
                  العملة
                </div>
                <div className={`col-span-3 py-1.5 sm:py-2 text-center font-black border-l ${
                  isDark ? 'bg-[#064e3b] text-emerald-200 border-slate-700/60' : 'bg-[#00703c] text-white border-white/20'
                }`}>
                  سعر الشراء (د.ع)
                </div>
                <div className={`col-span-3 py-1.5 sm:py-2 text-center font-black ${
                  isDark ? 'bg-[#7f1d1d] text-rose-200' : 'bg-[#c8102e] text-white'
                }`}>
                  سعر البيع (د.ع)
                </div>
              </div>

              {/* Table Body Rows: Aligned to top with clean compact height (never centered or bloated) */}
              <div className={`flex-1 min-h-0 flex flex-col justify-start divide-y overflow-y-auto ${
                isDark ? 'divide-slate-800/80' : isSky ? 'divide-sky-100' : 'divide-slate-200'
              }`}>
                {rightCurrencies.map((c, idx) => {
                  const isEven = idx % 2 === 0;
                  const nameLength = (c.nameAr || '').length;
                  const itemFontSize = nameLength > 12 
                    ? Math.max(14, dynamicCurrencyNameSize - 4) 
                    : nameLength > 9 
                      ? Math.max(16, dynamicCurrencyNameSize - 2) 
                      : dynamicCurrencyNameSize;

                  return (
                    <div 
                      key={c.id || idx}
                      className={`grid grid-cols-12 items-center min-h-[48px] sm:min-h-[52px] py-1.5 sm:py-2 ${
                        isDark 
                          ? (isEven ? 'bg-[#080d19]' : 'bg-[#0d1527]') 
                          : isSky 
                            ? (isEven ? 'bg-white' : 'bg-sky-50/40')
                            : (isEven ? 'bg-white' : 'bg-[#f8fafc]')
                      }`}
                    >
                      {/* Currency Name & Balanced Flag */}
                      <div className={`col-span-6 flex items-center justify-between px-2 sm:px-3 border-l min-w-0 h-full ${
                        isDark ? 'border-slate-800' : isSky ? 'border-sky-100' : 'border-slate-200'
                      }`}>
                        <span 
                          style={{ fontSize: `${itemFontSize}px` }}
                          className={`font-black leading-tight whitespace-nowrap overflow-hidden text-ellipsis ${
                            isDark ? 'text-white' : 'text-[#0f2d59]'
                          }`}
                        >
                          {c.nameAr}
                        </span>
                        {/* Neat, dynamic balanced flag */}
                        <FlagIcon 
                          code={c.code} 
                          flagEmoji={c.flag} 
                          style={{ width: `${dynamicFlagWidth}px`, height: `${dynamicFlagHeight}px` }}
                          className={`rounded-md border object-cover shrink-0 ml-1.5 ${
                            isDark ? 'border-slate-700/80' : 'border-slate-300'
                          }`} 
                        />
                      </div>

                      {/* Buy Price */}
                      <div className={`col-span-3 px-1 sm:px-2 text-center border-l flex items-center justify-center h-full ${
                        isDark ? 'border-slate-800' : isSky ? 'border-sky-100' : 'border-slate-200'
                      }`}>
                        <span 
                          style={{ fontSize: `${dynamicPriceFontSize}px` }}
                          className={`tracking-tight leading-none tabular-nums font-fam-${currencyPriceFont} font-w-${currencyPriceWeight} ${
                            isDark ? 'text-[#00e676]' : 'text-[#00703c]'
                          }`}
                        >
                          {formatNumber(c.buyPrice)}
                        </span>
                      </div>

                      {/* Sell Price */}
                      <div className="col-span-3 px-1 sm:px-2 text-center flex items-center justify-center h-full">
                        <span 
                          style={{ fontSize: `${dynamicPriceFontSize}px` }}
                          className={`tracking-tight leading-none tabular-nums font-fam-${currencyPriceFont} font-w-${currencyPriceWeight} ${
                            isDark ? 'text-[#ff3b30]' : 'text-[#d60000]'
                          }`}
                        >
                          {formatNumber(c.sellPrice)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* LEFT SUB-TABLE */}
            <div className="flex flex-col flex-1 min-h-0 overflow-hidden">
              {/* Table Header Row */}
              <div className="grid grid-cols-12 text-center text-white font-black text-xs sm:text-sm md:text-base shrink-0 select-none shadow-2xs">
                <div className={`col-span-6 py-1.5 sm:py-2 text-center font-black border-l ${
                  isDark ? 'bg-[#0a1e38] text-sky-200 border-slate-700/60' : isSky ? 'bg-[#0284c7] text-white border-white/20' : 'bg-[#0d3f80] border-white/20'
                }`}>
                  العملة
                </div>
                <div className={`col-span-3 py-1.5 sm:py-2 text-center font-black border-l ${
                  isDark ? 'bg-[#064e3b] text-emerald-200 border-slate-700/60' : 'bg-[#00703c] text-white border-white/20'
                }`}>
                  سعر الشراء (د.ع)
                </div>
                <div className={`col-span-3 py-1.5 sm:py-2 text-center font-black ${
                  isDark ? 'bg-[#7f1d1d] text-rose-200' : 'bg-[#c8102e] text-white'
                }`}>
                  سعر البيع (د.ع)
                </div>
              </div>

              {/* Table Body Rows: Aligned to top with clean compact height (never centered or bloated) */}
              <div className={`flex-1 min-h-0 flex flex-col justify-start divide-y overflow-y-auto ${
                isDark ? 'divide-slate-800/80' : isSky ? 'divide-sky-100' : 'divide-slate-200'
              }`}>
                {leftCurrencies.map((c, idx) => {
                  const isEven = idx % 2 === 0;
                  const nameLength = (c.nameAr || '').length;
                  const itemFontSize = nameLength > 12 
                    ? Math.max(14, dynamicCurrencyNameSize - 4) 
                    : nameLength > 9 
                      ? Math.max(16, dynamicCurrencyNameSize - 2) 
                      : dynamicCurrencyNameSize;

                  return (
                    <div 
                      key={c.id || idx}
                      className={`grid grid-cols-12 items-center min-h-[48px] sm:min-h-[52px] py-1.5 sm:py-2 ${
                        isDark 
                          ? (isEven ? 'bg-[#080d19]' : 'bg-[#0d1527]') 
                          : isSky 
                            ? (isEven ? 'bg-white' : 'bg-sky-50/40')
                            : (isEven ? 'bg-white' : 'bg-[#f8fafc]')
                      }`}
                    >
                      {/* Currency Name & Balanced Flag */}
                      <div className={`col-span-6 flex items-center justify-between px-2 sm:px-3 border-l min-w-0 h-full ${
                        isDark ? 'border-slate-800' : isSky ? 'border-sky-100' : 'border-slate-200'
                      }`}>
                        <span 
                          style={{ fontSize: `${itemFontSize}px` }}
                          className={`font-black leading-tight whitespace-nowrap overflow-hidden text-ellipsis ${
                            isDark ? 'text-white' : 'text-[#0f2d59]'
                          }`}
                        >
                          {c.nameAr}
                        </span>
                        {/* Neat, dynamic balanced flag */}
                        <FlagIcon 
                          code={c.code} 
                          flagEmoji={c.flag} 
                          style={{ width: `${dynamicFlagWidth}px`, height: `${dynamicFlagHeight}px` }}
                          className={`rounded-md border object-cover shrink-0 ml-1.5 ${
                            isDark ? 'border-slate-700/80' : 'border-slate-300'
                          }`} 
                        />
                      </div>

                      {/* Buy Price */}
                      <div className={`col-span-3 px-1 sm:px-2 text-center border-l flex items-center justify-center h-full ${
                        isDark ? 'border-slate-800' : isSky ? 'border-sky-100' : 'border-slate-200'
                      }`}>
                        <span 
                          style={{ fontSize: `${dynamicPriceFontSize}px` }}
                          className={`tracking-tight leading-none tabular-nums font-fam-${currencyPriceFont} font-w-${currencyPriceWeight} ${
                            isDark ? 'text-[#00e676]' : 'text-[#00703c]'
                          }`}
                        >
                          {formatNumber(c.buyPrice)}
                        </span>
                      </div>

                      {/* Sell Price */}
                      <div className="col-span-3 px-1 sm:px-2 text-center flex items-center justify-center h-full">
                        <span 
                          style={{ fontSize: `${dynamicPriceFontSize}px` }}
                          className={`tracking-tight leading-none tabular-nums font-fam-${currencyPriceFont} font-w-${currencyPriceWeight} ${
                            isDark ? 'text-[#ff3b30]' : 'text-[#d60000]'
                          }`}
                        >
                          {formatNumber(c.sellPrice)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

        </div>

      </main>

      {/* ========================================================================= */}
      {/* 4. CONTINUOUS SCROLLING NEWS TICKER BAR (الشريط الإخباري المتحرك بالكامل) */}
      {/* ========================================================================= */}
      <TvNewsTickerBar
        shopInfo={shopInfo}
        isDark={isDark}
        isSky={isSky}
        isStandaloneMobile={embedded ? false : isStandaloneMobile}
        embedded={embedded}
      />

    </div>
  );
};

export const TvLiveDisplayBoard = React.memo(TvLiveDisplayBoardInner);
