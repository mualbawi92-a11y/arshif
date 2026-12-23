import React, { useState, useEffect } from 'react';
import { 
  Clock,
  Building2,
  Tv,
  RefreshCw
} from 'lucide-react';
import { ShopInfo, ThemeMode, AppViewMode } from '../types';
import { toEnglishDigits } from '../utils/formatters';
import { useDeviceDetector } from '../utils/deviceDetector';

interface HeaderProps {
  shopInfo: ShopInfo;
  viewMode: AppViewMode;
  onRequestAdminAccess: () => void;
  onSwitchToDisplay: () => void;
  onOpenExternalLinks?: () => void;
  onOpenCalculator?: () => void;
  onOpenPoster?: () => void;
  themeMode?: ThemeMode;
  setThemeMode?: (theme: ThemeMode) => void;
  isFullScreen: boolean;
  toggleFullScreen: () => void;
  onOpenTvPureMode?: () => void;
  zoomLevel: number;
  setZoomLevel: React.Dispatch<React.SetStateAction<number>>;
  refreshSecondsLeft?: number;
  onManualRefresh?: () => void;
  isServerConnected?: boolean;
  connectionStatus?: 'connected' | 'syncing' | 'offline' | 'reconnecting';
}

export const Header: React.FC<HeaderProps> = ({
  shopInfo,
  viewMode,
  onRequestAdminAccess,
  onSwitchToDisplay,
  refreshSecondsLeft = 30,
  onManualRefresh,
}) => {
  const [timeStr, setTimeStr] = useState<string>('');
  const [dateStr, setDateStr] = useState<string>('');
  const isAdmin = viewMode === 'admin-panel';
  const deviceInfo = useDeviceDetector();

  useEffect(() => {
    const updateClock = () => {
      const now = new Date();
      const time = now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true });
      const rawDate = now.toLocaleDateString('ar-IQ-u-nu-latn', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
      setTimeStr(toEnglishDigits(time));
      setDateStr(toEnglishDigits(rawDate));
    };
    
    updateClock();
    const clockTimer = setInterval(updateClock, 1000);
    return () => clearInterval(clockTimer);
  }, []);

  return (
    <header className={`bg-white border-b border-slate-200 px-3 sm:px-6 py-1.5 sm:py-2 text-slate-900 shadow-2xs w-full shrink-0 dir-rtl select-none ${!isAdmin ? `font-fam-${shopInfo.fontFamily || 'cairo'} font-w-${shopInfo.fontWeight || 'bold'}` : 'font-fam-cairo'}`}>
      <div className="w-full max-w-[1920px] mx-auto flex items-center justify-between gap-3 sm:gap-4">
        
        {/* Right Section: Company Logo & Info (اسم الشركة فقط بدون زر) */}
        <div 
          className="flex items-center gap-2 sm:gap-3 min-w-0 select-none"
        >
          <div 
            className="w-8 h-8 sm:w-10 sm:h-10 bg-[#008751] text-white rounded-xl sm:rounded-2xl flex items-center justify-center shadow-2xs shrink-0"
          >
            <Building2 className="w-4.5 h-4.5 sm:w-5 sm:h-5" />
          </div>
          <div className="text-right min-w-0">
            <h1 className="text-sm sm:text-xl font-black text-[#0f172a] tracking-tight leading-tight truncate">
              {shopInfo.name || 'شركة عطاء الغري للصرافة'}
            </h1>
            <p className="text-[9px] sm:text-[11px] text-slate-500 font-bold mt-0.5 truncate">
              {shopInfo.subTitle || 'أسعار الصرف والعملات الأجنبية المباشرة'}
            </p>
          </div>
        </div>

        {/* Left Section: Unified Navigation and Controls Container */}
        <div className="flex items-center gap-2 shrink-0">
          {!isAdmin ? (
            <div className="flex items-center gap-1.5 sm:gap-2.5 bg-[#f1f5f9] px-2 sm:px-3 py-1.5 rounded-2xl border border-slate-200 shadow-xs">
              
              {/* 1. Live Date & Time */}
              <div className="flex items-center gap-1.5 sm:gap-2">
                <Clock className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#008751] shrink-0" />
                <div className="text-right dir-rtl leading-tight">
                  <div className="text-xs sm:text-sm font-black text-[#008751] font-mono tracking-tight">{timeStr}</div>
                  <div className="text-[10px] text-slate-500 font-bold hidden md:block">{dateStr}</div>
                </div>
              </div>
              
              <div className="w-px h-5 bg-slate-300"></div>

              {/* 2. Live Auto-Sync Status Indicator without standalone seconds counter */}
              <div 
                className="flex items-center gap-1.5 bg-white px-2 sm:px-2.5 py-1 rounded-xl border border-slate-200 shadow-2xs select-none"
              >
                <RefreshCw className={`w-3 h-3 sm:w-3.5 sm:h-3.5 text-emerald-600 ${refreshSecondsLeft <= 2 ? 'animate-spin' : ''}`} />
                <span className="text-[11px] sm:text-xs font-bold text-slate-700">
                  تحديث تلقائي مباشر
                </span>
              </div>

            </div>
          ) : (
            /* In Admin Mode */
            <div className="flex items-center gap-2">
              {/* Return to Display Board Button */}
              <button
                type="button"
                onClick={onSwitchToDisplay}
                className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-2xl transition flex items-center gap-1.5 font-bold text-xs shadow-xs active:scale-95"
                title="الرجوع إلى شاشة عرض الأسعار"
              >
                <Tv className="w-4 h-4 text-emerald-400" />
                <span>شاشة العرض</span>
              </button>

              {/* Time Badge */}
              <div className="flex items-center gap-2 bg-[#f1f5f9] px-3 py-1.5 rounded-2xl border border-slate-200 shadow-xs">
                <Clock className="w-4 h-4 text-[#008751] shrink-0" />
                <div className="text-right dir-rtl leading-tight">
                  <div className="text-xs sm:text-sm font-black text-[#008751] font-mono tracking-tight">{timeStr}</div>
                  <div className="text-[10px] text-slate-500 font-bold hidden md:block">{dateStr}</div>
                </div>
              </div>
            </div>
          )}
        </div>

      </div>
    </header>
  );
};
