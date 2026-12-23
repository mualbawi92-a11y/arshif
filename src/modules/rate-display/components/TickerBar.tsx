import React from 'react';
import { ShopInfo, ThemeMode } from '../types';
import { PhoneCall, MapPin, Radio, TrendingUp } from 'lucide-react';
import { toEnglishDigits } from '../utils/formatters';

interface TickerBarProps {
  shopInfo: ShopInfo;
  themeMode?: ThemeMode;
}

export const TickerBar: React.FC<TickerBarProps> = ({ shopInfo }) => {
  // If explicitly disabled, do not render
  if (shopInfo.showTicker === false) return null;

  const durationSec = shopInfo.tickerSpeedSeconds || 55;

  const renderTickerContent = (keySuffix: string) => (
    <div key={keySuffix} dir="rtl" className="flex items-center flex-nowrap gap-6 sm:gap-8 shrink-0 px-4 sm:px-6">
      {/* Primary Ticker Message - Always displays shop ticker whether online or local */}
      <span className="text-amber-300 font-black flex items-center gap-2.5 whitespace-nowrap text-xs sm:text-sm">
        <span className="bg-gradient-to-r from-amber-500/20 to-yellow-500/10 text-amber-300 border border-amber-400/40 px-2 py-0.5 rounded-lg text-xs font-black inline-flex items-center gap-1.5 shadow-2xs">
          <TrendingUp className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          <span>تنويه البورصة:</span>
        </span>
        <span>{shopInfo.tickerText || 'أسعار العملات والذهب مباشرة وفق حركة البورصة المحلية'}</span>
      </span>

      <span className="text-slate-500 font-black shrink-0">•</span>

      {/* Phone numbers */}
      {shopInfo.phone && (
        <>
          <span className="flex items-center gap-1.5 text-emerald-400 font-bold whitespace-nowrap text-xs sm:text-sm">
            <PhoneCall className="w-3.5 h-3.5 text-emerald-400 inline shrink-0" />
            <span className="text-slate-300">للحوالات والاستفسار:</span>
            <span className="font-mono text-white tracking-wide font-black" dir="ltr">{toEnglishDigits(shopInfo.phone)}</span>
          </span>
          <span className="text-slate-500 font-black shrink-0">•</span>
        </>
      )}

      {/* Location */}
      {shopInfo.location && (
        <>
          <span className="flex items-center gap-1.5 text-slate-300 font-bold whitespace-nowrap text-xs sm:text-sm">
            <MapPin className="w-3.5 h-3.5 text-emerald-400 inline shrink-0" />
            <span className="text-slate-400">العنوان:</span>
            <span className="text-white font-bold">{shopInfo.location}</span>
          </span>
          <span className="text-slate-500 font-black shrink-0">•</span>
        </>
      )}

      {/* Trust & Guarantee Motto */}
      <span className="text-slate-200 font-bold whitespace-nowrap text-xs sm:text-sm">
        {shopInfo.name || 'شركة عطاء الغري للصرافة'} - سرعة، أمان ودقة في إنجاز كافة المعاملات المالية
      </span>

      <span className="text-slate-500 font-black shrink-0">•</span>
    </div>
  );

  return (
    <div className="no-print w-full bg-[#0b132b] border-slate-800 text-white border-t border-b h-8 sm:h-9.5 shadow-md relative z-20 overflow-hidden flex items-center shrink-0">
      <div className="w-full h-full flex items-center font-bold overflow-hidden" dir="rtl">
        
        {/* Right Badge: News Title (Anchored on the right side) */}
        <div className="h-full bg-gradient-to-r from-red-600 via-rose-600 to-red-700 text-white border-red-500/40 px-3 sm:px-4 flex items-center gap-2 text-xs font-black shrink-0 z-10 border-l shadow-xs">
          <span className="relative flex h-2 w-2 shrink-0">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-90"></span>
            <span className="relative inline-flex rounded-full h-2 w-2 bg-white"></span>
          </span>
          <Radio className="w-3.5 h-3.5 text-white shrink-0" />
          <span className="whitespace-nowrap hidden xs:inline">شريط الأخبار</span>
        </div>

        {/* Continuous Scrolling Marquee Track (Moving from Left to Right) */}
        <div className="relative overflow-hidden w-full h-full flex items-center select-none" dir="ltr">
          <div 
            key={`ticker-speed-${durationSec}`}
            className="animate-marquee-arabic flex items-center flex-nowrap h-full"
            style={{ 
              '--ticker-duration': `${durationSec}s`,
              animationDuration: `${durationSec}s`
            } as React.CSSProperties}
          >
            {renderTickerContent('chunk-1')}
            {renderTickerContent('chunk-2')}
            {renderTickerContent('chunk-3')}
            {renderTickerContent('chunk-4')}
          </div>
        </div>

      </div>
    </div>
  );
};
