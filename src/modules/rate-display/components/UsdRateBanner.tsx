import React from 'react';
import { UsdRateData, ThemeMode } from '../types';
import { formatNumber } from '../utils/formatters';
import { ArrowUpRight, ArrowDownLeft } from 'lucide-react';
import { FlagIcon } from './Flags';

interface UsdRateBannerProps {
  usdData: UsdRateData;
  setUsdData?: React.Dispatch<React.SetStateAction<UsdRateData>>;
  showOfficialRate?: boolean;
  themeMode?: ThemeMode;
  onToggleUnitMode?: () => void;
  isFullScreen?: boolean;
}

export const UsdRateBanner: React.FC<UsdRateBannerProps> = ({
  usdData,
  isFullScreen = false,
}) => {
  // Exchange offices in Iraq ALWAYS display the main rate per 100 USD (e.g. 153,000 / 154,000 IQD)
  const buyPrice = usdData.buy100;
  const sellPrice = usdData.sell100;

  return (
    <div className="w-full max-w-[1920px] mx-auto dir-rtl my-0 transition-all duration-300 select-none shrink-0">
      {/* 2 Main USD Exchange Cards - Optimized for 100% viewport TV Screens & Mobile */}
      <div className="grid grid-cols-2 gap-2 sm:gap-4 md:gap-5 w-full">
        
        {/* RIGHT CARD: SELL (سعر البيع) */}
        <div className="bg-white rounded-xl sm:rounded-2xl border-2 border-red-200/90 shadow-2xs hover:shadow-xs transition-all duration-300 overflow-hidden flex flex-col justify-between">
          
          {/* Card Header */}
          <div className="bg-red-50/85 border-b border-red-100 px-2.5 sm:px-5 py-1.5 sm:py-2 flex items-center justify-between">
            <div className="flex items-center gap-1.5 sm:gap-2">
              <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg sm:rounded-xl bg-red-600 text-white flex items-center justify-center shadow-2xs shrink-0">
                <ArrowUpRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 stroke-[2.5]" />
              </div>
              <div>
                <span className="text-xs sm:text-base md:text-lg font-black text-red-700 tracking-tight block leading-tight">
                  سعر البيع
                </span>
                <span className="text-[9px] sm:text-[10px] font-bold text-red-500/90 hidden xs:block">
                  ( نبيع لك )
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 bg-white/95 px-2 sm:px-3 py-0.5 sm:py-1 rounded-lg sm:rounded-xl border border-red-200 shadow-2xs">
              <span className="text-xs sm:text-sm font-black text-slate-800 font-mono">100$</span>
              <FlagIcon code="USD" className="w-7 h-5 sm:w-9 sm:h-6 rounded-md shadow-2xs border border-slate-300 object-cover" />
            </div>
          </div>

          {/* Price Display Body */}
          <div className="px-2 sm:px-4 py-2.5 sm:py-4 flex flex-col items-center justify-center text-center bg-gradient-to-b from-white to-red-50/25">
            <div className="flex items-baseline justify-center gap-1 sm:gap-2 text-red-600">
              <span className={`font-black font-mono tracking-tight tabular-nums select-none ${isFullScreen ? 'text-3xl sm:text-5xl lg:text-7xl' : 'text-2xl sm:text-4xl md:text-5xl lg:text-6xl xl:text-7xl'} drop-shadow-2xs`}>
                {formatNumber(sellPrice)}
              </span>
              <span className="text-xs sm:text-sm md:text-base font-black text-slate-600 font-sans">
                د.ع
              </span>
            </div>

            <p className="text-[10px] sm:text-xs md:text-sm font-bold text-slate-500 mt-1 truncate max-w-full">
              سعر بيع 100$ أمريكي <span className="text-slate-400 font-mono text-[11px] font-bold">(1$ = {formatNumber(Math.round(sellPrice / 100))} د.ع)</span>
            </p>
          </div>

        </div>

        {/* LEFT CARD: BUY (سعر الشراء) */}
        <div className="bg-white rounded-xl sm:rounded-2xl border-2 border-emerald-200/90 shadow-2xs hover:shadow-xs transition-all duration-300 overflow-hidden flex flex-col justify-between">
          
          {/* Card Header */}
          <div className="bg-emerald-50/85 border-b border-emerald-100 px-2.5 sm:px-5 py-1.5 sm:py-2 flex items-center justify-between">
            <div className="flex items-center gap-1.5 sm:gap-2">
              <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg sm:rounded-xl bg-[#008751] text-white flex items-center justify-center shadow-2xs shrink-0">
                <ArrowDownLeft className="w-3.5 h-3.5 sm:w-4 sm:h-4 stroke-[2.5]" />
              </div>
              <div>
                <span className="text-xs sm:text-base md:text-lg font-black text-[#008751] tracking-tight block leading-tight">
                  سعر الشراء
                </span>
                <span className="text-[9px] sm:text-[10px] font-bold text-emerald-600/90 hidden xs:block">
                  ( نشتري منك )
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 bg-white/95 px-2 sm:px-3 py-0.5 sm:py-1 rounded-lg sm:rounded-xl border border-emerald-200 shadow-2xs">
              <span className="text-xs sm:text-sm font-black text-slate-800 font-mono">100$</span>
              <FlagIcon code="USD" className="w-7 h-5 sm:w-9 sm:h-6 rounded-md shadow-2xs border border-slate-300 object-cover" />
            </div>
          </div>

          {/* Price Display Body */}
          <div className="px-2 sm:px-4 py-2.5 sm:py-4 flex flex-col items-center justify-center text-center bg-gradient-to-b from-white to-emerald-50/25">
            <div className="flex items-baseline justify-center gap-1 sm:gap-2 text-[#008751]">
              <span className={`font-black font-mono tracking-tight tabular-nums select-none ${isFullScreen ? 'text-3xl sm:text-5xl lg:text-7xl' : 'text-2xl sm:text-4xl md:text-5xl lg:text-6xl xl:text-7xl'} drop-shadow-2xs`}>
                {formatNumber(buyPrice)}
              </span>
              <span className="text-xs sm:text-sm md:text-base font-black text-slate-600 font-sans">
                د.ع
              </span>
            </div>

            <p className="text-[10px] sm:text-xs md:text-sm font-bold text-slate-500 mt-1 truncate max-w-full">
              سعر شراء 100$ أمريكي <span className="text-slate-400 font-mono text-[11px] font-bold">(1$ = {formatNumber(Math.round(buyPrice / 100))} د.ع)</span>
            </p>
          </div>

        </div>

      </div>
    </div>
  );
};

