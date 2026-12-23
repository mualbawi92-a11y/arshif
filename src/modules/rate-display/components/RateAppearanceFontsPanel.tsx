import React, { useState } from 'react';
import {
  ArrowUpDown,
  Check,
  Coins,
  Moon,
  Palette,
  Save,
  Sparkles,
  Sun,
  Type,
  Volume2,
} from 'lucide-react';
import { ShopInfo } from '../types';
import { FlagIcon } from './Flags';
import {
  AirportChimeStyle,
  getAirportChimeStyle,
  isAudioAlertEnabled,
  playUsdRateChangeAlert,
  setAirportChimeStyle,
  setAudioAlertEnabled,
} from '../utils/audioAlert';
import { formatAmountWithCommas, parseFormattedNumber } from '../../../utils/numberFormat';

interface RateAppearanceFontsPanelProps {
  shopInfo: ShopInfo;
  canEdit: boolean;
  isSaving?: boolean;
  officialRate100?: number;
  onOfficialRateChange?: (value: number) => void;
  onChange: (patch: Partial<ShopInfo>) => void;
  onSaveAndPropagate: (patch?: Partial<ShopInfo>) => Promise<void> | void;
}

export const RateAppearanceFontsPanel: React.FC<RateAppearanceFontsPanelProps> = ({
  shopInfo,
  canEdit,
  isSaving = false,
  officialRate100,
  onOfficialRateChange,
  onChange,
  onSaveAndPropagate,
}) => {
  const [chimeStyle, setChimeStyle] = useState<AirportChimeStyle>(() => getAirportChimeStyle());
  const [audioEnabled, setAudioEnabled] = useState<boolean>(() => isAudioAlertEnabled());
  const [officialRateDraft, setOfficialRateDraft] = useState<string | undefined>(undefined);

  const handleToggleAudio = (enabled: boolean) => {
    setAudioEnabled(enabled);
    setAudioAlertEnabled(enabled);
    if (enabled) {
      playUsdRateChangeAlert(true, chimeStyle);
    }
  };

  const handleSelectChime = (style: AirportChimeStyle) => {
    setChimeStyle(style);
    setAirportChimeStyle(style);
    playUsdRateChangeAlert(true, style);
  };

  return (
    <div className="space-y-5 text-right">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-[#13212a] text-[#2ee6d5] border border-[#293f4f] flex items-center justify-center shrink-0">
            <Type className="w-4 h-4" />
          </div>
          <div>
            <h4 className="text-sm font-black text-slate-900">
              مظهر وخطوط شاشة عرض الأسعار (التلفزيون)
            </h4>
            <p className="text-[11px] text-slate-500 font-bold">
              ثيم شاشة العرض المباشرة، نوع وحجم الخطوط والأرقام، الأعلام، وتباعد الأسطر لكافة الفروع
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled={!canEdit || isSaving}
          onClick={() => void onSaveAndPropagate()}
          className="fin-btn-gold px-4 py-2 rounded-xl disabled:opacity-50 text-xs flex items-center gap-2 cursor-pointer"
        >
          <Save className="w-3.5 h-3.5" />
          <span>{isSaving ? 'جاري التعميم...' : 'حفظ وتعميم المظهر والخطوط'}</span>
        </button>
      </div>

      {/* 1. TV Screen Theme */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <label className="text-xs font-black text-slate-900 flex items-center gap-1.5">
            <Palette className="w-4 h-4 text-sky-600" />
            <span>ثيم شاشة العرض التلفزيونية</span>
          </label>
          <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-lg border bg-slate-50 text-slate-700">
            {shopInfo.theme === 'black' || shopInfo.theme === 'dark'
              ? '🌙 الأسود الملكي'
              : shopInfo.theme === 'white'
                ? '☀️ الأبيض الكلاسيكي'
                : '✨ السمائي الفاتح'}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {/* Sky */}
          <button
            type="button"
            disabled={!canEdit}
            onClick={() => void onSaveAndPropagate({ theme: 'sky' })}
            className={`p-3.5 rounded-2xl border-2 text-right transition cursor-pointer disabled:opacity-60 ${
              !shopInfo.theme || shopInfo.theme === 'sky'
                ? 'border-[#0284c7] bg-sky-50/70 ring-2 ring-sky-400/25'
                : 'border-slate-200 bg-white hover:bg-slate-50'
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-sky-600" />
                <span className="text-xs font-black text-slate-900">سمائي فاتح بلمعة</span>
              </div>
              {(!shopInfo.theme || shopInfo.theme === 'sky') && (
                <span className="w-5 h-5 rounded-full bg-[#0284c7] text-white flex items-center justify-center">
                  <Check className="w-3 h-3" />
                </span>
              )}
            </div>
            <div
              className="h-10 rounded-xl border border-sky-300 px-2 flex items-center justify-between text-[10px] font-black"
              style={{ background: 'linear-gradient(180deg, #38bdf8 0%, #bae6fd 50%, #ffffff 100%)' }}
            >
              <span className="bg-white/95 text-red-600 px-1.5 py-0.5 rounded font-mono">157,000</span>
              <span className="bg-white/95 text-emerald-700 px-1.5 py-0.5 rounded font-mono">156,000</span>
            </div>
          </button>

          {/* Black */}
          <button
            type="button"
            disabled={!canEdit}
            onClick={() => void onSaveAndPropagate({ theme: 'black' })}
            className={`p-3.5 rounded-2xl border-2 text-right transition cursor-pointer disabled:opacity-60 ${
              shopInfo.theme === 'black' || shopInfo.theme === 'dark'
                ? 'border-[#00e676] bg-slate-950 text-white ring-2 ring-emerald-500/30'
                : 'border-slate-800 bg-[#090e1a] text-white hover:border-slate-700'
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <Moon className="w-4 h-4 text-amber-300" />
                <span className="text-xs font-black text-white">أسود ملكي بلمعة</span>
              </div>
              {(shopInfo.theme === 'black' || shopInfo.theme === 'dark') && (
                <span className="w-5 h-5 rounded-full bg-[#008751] text-white flex items-center justify-center">
                  <Check className="w-3 h-3" />
                </span>
              )}
            </div>
            <div
              className="h-10 rounded-xl border border-sky-500/30 px-2 flex items-center justify-between text-[10px] font-black"
              style={{ background: 'radial-gradient(ellipse at 50% -20%, #152744 0%, #060a12 100%)' }}
            >
              <span className="bg-[#0b1220] text-[#ff3b30] px-1.5 py-0.5 rounded font-mono">157,000</span>
              <span className="bg-[#0b1220] text-[#00e676] px-1.5 py-0.5 rounded font-mono">156,000</span>
            </div>
          </button>

          {/* White */}
          <button
            type="button"
            disabled={!canEdit}
            onClick={() => void onSaveAndPropagate({ theme: 'white' })}
            className={`p-3.5 rounded-2xl border-2 text-right transition cursor-pointer disabled:opacity-60 ${
              shopInfo.theme === 'white'
                ? 'border-[#008751] bg-emerald-50/50 ring-2 ring-emerald-500/20'
                : 'border-slate-200 bg-white hover:bg-slate-50'
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <Sun className="w-4 h-4 text-amber-600" />
                <span className="text-xs font-black text-slate-900">أبيض كلاسيكي</span>
              </div>
              {shopInfo.theme === 'white' && (
                <span className="w-5 h-5 rounded-full bg-[#008751] text-white flex items-center justify-center">
                  <Check className="w-3 h-3" />
                </span>
              )}
            </div>
            <div
              className="h-10 rounded-xl border border-slate-300 px-2 flex items-center justify-between text-[10px] font-black"
              style={{ background: 'linear-gradient(180deg, #2f95e5 0%, #d1ecfb 100%)' }}
            >
              <span className="bg-white text-red-600 px-1.5 py-0.5 rounded font-mono">157,000</span>
              <span className="bg-white text-emerald-700 px-1.5 py-0.5 rounded font-mono">156,000</span>
            </div>
          </button>
        </div>
      </div>

      {/* 2. Arabic Font Family */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <label className="text-xs font-black text-slate-900">نوع الخط العربي العام لشاشة النشرة</label>
          <span className="text-[11px] font-mono font-bold bg-emerald-50 text-emerald-700 px-2.5 py-0.5 rounded border border-emerald-200">
            {shopInfo.fontFamily || 'cairo'}
          </span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
          {[
            { id: 'cairo', name: 'Cairo' },
            { id: 'tajawal', name: 'Tajawal' },
            { id: 'alexandria', name: 'Alexandria' },
            { id: 'ibm-plex', name: 'IBM Plex' },
            { id: 'almarai', name: 'Almarai' },
            { id: 'noto-sans', name: 'Noto Sans' },
            { id: 'kufi', name: 'Noto Kufi' },
          ].map((f) => {
            const active = (shopInfo.fontFamily || 'cairo') === f.id;
            return (
              <button
                key={f.id}
                type="button"
                disabled={!canEdit}
                onClick={() => onChange({ fontFamily: f.id as ShopInfo['fontFamily'] })}
                className={`p-2.5 rounded-xl border-2 text-center transition cursor-pointer disabled:opacity-60 ${
                  active
                    ? 'border-[#00d2be] bg-[#132028] text-[#2ee6d5]'
                    : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-800'
                }`}
              >
                <div className="text-[11px] font-black">{f.name}</div>
                <div className={`text-xs mt-1 font-fam-${f.id} font-bold`}>154,000 د.ع</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. General Font Size & Weight */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
          <div className="flex items-center justify-between">
            <label className="text-xs font-black text-slate-800">حجم الخط العام (px)</label>
            <span className="text-xs font-mono font-black text-[#071115] bg-[#e6faf7] px-2 py-0.5 rounded border border-[#00d2be]">
              {shopInfo.fontSizePx || 16} px
            </span>
          </div>
          <input
            type="range"
            min={10}
            max={40}
            step={1}
            disabled={!canEdit}
            value={shopInfo.fontSizePx || 16}
            onChange={(e) => onChange({ fontSizePx: Number(e.target.value), fontSize: undefined })}
            className="w-full accent-[#00d2be] cursor-pointer"
          />
          <div className="grid grid-cols-4 gap-1.5">
            {[14, 16, 18, 22].map((sz) => (
              <button
                key={sz}
                type="button"
                disabled={!canEdit}
                onClick={() => onChange({ fontSizePx: sz, fontSize: undefined })}
                className={`py-1 rounded-lg border text-[11px] font-mono font-bold cursor-pointer ${
                  (shopInfo.fontSizePx || 16) === sz
                    ? 'border-[#132028] bg-[#132028] text-[#2ee6d5]'
                    : 'border-slate-200 bg-white text-slate-700'
                }`}
              >
                {sz}px
              </button>
            ))}
          </div>
        </div>

        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
          <label className="block text-xs font-black text-slate-800">سُمك الخط (Font Weight)</label>
          <div className="grid grid-cols-2 gap-2">
            {[
              { id: 'normal', label: 'عادي (400)' },
              { id: 'semibold', label: 'شبه عريض (600)' },
              { id: 'bold', label: 'عريض (700)' },
              { id: 'black', label: 'فائق السُمك (900)' },
            ].map((wt) => (
              <button
                key={wt.id}
                type="button"
                disabled={!canEdit}
                onClick={() => onChange({ fontWeight: wt.id as ShopInfo['fontWeight'] })}
                className={`py-2 px-3 rounded-xl border text-xs font-bold cursor-pointer ${
                  (shopInfo.fontWeight || 'bold') === wt.id
                    ? 'border-[#132028] bg-[#132028] text-[#2ee6d5]'
                    : 'border-slate-200 bg-white text-slate-800'
                }`}
              >
                {wt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 4. USD & Currency Numbers Sizes + Font */}
      <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-4">
        <div className="flex items-center justify-between border-b border-slate-200 pb-2">
          <span className="text-xs font-black text-slate-900 flex items-center gap-1.5">
            <Coins className="w-4 h-4 text-[#008751]" />
            <span>أحجام وخطوط أرقام الأسعار وأسماء العملات في شاشة التلفزيون</span>
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-bold text-slate-800">
              <span>حجم أرقام الدولار ($)</span>
              <span className="font-mono text-emerald-700">{shopInfo.usdPriceFontSizePx || 70} px</span>
            </div>
            <input
              type="range"
              min={46}
              max={84}
              step={2}
              disabled={!canEdit}
              value={shopInfo.usdPriceFontSizePx || 70}
              onChange={(e) => onChange({ usdPriceFontSizePx: Number(e.target.value) })}
              className="w-full accent-[#008751] cursor-pointer"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-bold text-slate-800">
              <span>حجم أرقام أسعار العملات</span>
              <span className="font-mono text-emerald-700">{shopInfo.currencyPriceFontSizePx || 30} px</span>
            </div>
            <input
              type="range"
              min={18}
              max={48}
              step={1}
              disabled={!canEdit}
              value={shopInfo.currencyPriceFontSizePx || 30}
              onChange={(e) => onChange({ currencyPriceFontSizePx: Number(e.target.value) })}
              className="w-full accent-[#008751] cursor-pointer"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-bold text-slate-800">
              <span>حجم اسم العملة</span>
              <span className="font-mono text-emerald-700">{shopInfo.currencyNameFontSizePx || 20} px</span>
            </div>
            <input
              type="range"
              min={14}
              max={28}
              step={1}
              disabled={!canEdit}
              value={shopInfo.currencyNameFontSizePx || 20}
              onChange={(e) => onChange({ currencyNameFontSizePx: Number(e.target.value) })}
              className="w-full accent-[#008751] cursor-pointer"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
          <div className="space-y-1.5">
            <label className="text-[11px] font-bold text-slate-700 block">خط أرقام الأسعار</label>
            <div className="grid grid-cols-3 gap-1.5">
              {[
                { id: 'mono', label: 'Mono' },
                { id: 'cairo', label: 'Cairo' },
                { id: 'tajawal', label: 'Tajawal' },
                { id: 'alexandria', label: 'Alexandria' },
                { id: 'ibm-plex', label: 'IBM Plex' },
                { id: 'almarai', label: 'Almarai' },
              ].map((pf) => (
                <button
                  key={pf.id}
                  type="button"
                  disabled={!canEdit}
                  onClick={() => onChange({ currencyPriceFontFamily: pf.id as ShopInfo['currencyPriceFontFamily'] })}
                  className={`py-1.5 px-2 rounded-lg border text-[11px] font-bold cursor-pointer ${
                    (shopInfo.currencyPriceFontFamily || 'mono') === pf.id
                      ? 'border-[#132028] bg-[#132028] text-[#2ee6d5]'
                      : 'border-slate-200 bg-white text-slate-800'
                  }`}
                >
                  {pf.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-[11px] font-bold text-slate-700 block">سُمك أرقام الأسعار</label>
            <div className="grid grid-cols-2 gap-2">
              {[
                { id: 'bold', label: 'عريض (Bold 700)' },
                { id: 'black', label: 'فائق السُمك (Black 900)' },
              ].map((pw) => (
                <button
                  key={pw.id}
                  type="button"
                  disabled={!canEdit}
                  onClick={() => onChange({ currencyPriceFontWeight: pw.id as ShopInfo['currencyPriceFontWeight'] })}
                  className={`py-2 px-3 rounded-lg border text-xs font-bold cursor-pointer ${
                    (shopInfo.currencyPriceFontWeight || 'black') === pw.id
                      ? 'border-[#132028] bg-[#132028] text-[#2ee6d5]'
                      : 'border-slate-200 bg-white text-slate-800'
                  }`}
                >
                  {pw.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* 5. Flags Width + Row Height */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
          <div className="flex items-center justify-between text-xs font-bold text-slate-800">
            <span>حجم أعلام العملات</span>
            <span className="font-mono text-sky-700">{shopInfo.flagWidthPx || 38} px</span>
          </div>
          <input
            type="range"
            min={24}
            max={60}
            step={2}
            disabled={!canEdit}
            value={shopInfo.flagWidthPx || 38}
            onChange={(e) => onChange({ flagWidthPx: Number(e.target.value) })}
            className="w-full accent-[#008751] cursor-pointer"
          />
          <div className="flex items-center gap-2 pt-1">
            {['EUR', 'GBP', 'SAR', 'AED'].map((code) => (
              <FlagIcon
                key={code}
                code={code}
                style={{
                  width: `${shopInfo.flagWidthPx || 38}px`,
                  height: `${Math.round((shopInfo.flagWidthPx || 38) * 0.65)}px`,
                }}
                className="rounded border border-slate-300 object-cover"
              />
            ))}
          </div>
        </div>

        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
          <div className="flex items-center justify-between text-xs font-bold text-slate-800">
            <span>حجم علم الدولار (USD)</span>
            <span className="font-mono text-sky-700">{shopInfo.usdFlagWidthPx || 40} px</span>
          </div>
          <input
            type="range"
            min={28}
            max={60}
            step={2}
            disabled={!canEdit}
            value={shopInfo.usdFlagWidthPx || 40}
            onChange={(e) => onChange({ usdFlagWidthPx: Number(e.target.value) })}
            className="w-full accent-[#008751] cursor-pointer"
          />
          <div className="pt-1">
            <FlagIcon
              code="USD"
              style={{
                width: `${shopInfo.usdFlagWidthPx || 40}px`,
                height: `${Math.round((shopInfo.usdFlagWidthPx || 40) * 0.65)}px`,
              }}
              className="rounded border border-slate-300 object-cover"
            />
          </div>
        </div>

        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
          <div className="flex items-center justify-between text-xs font-bold text-slate-800">
            <span className="flex items-center gap-1">
              <ArrowUpDown className="w-3.5 h-3.5 text-indigo-600" />
              <span>ارتفاع وتباعد الأسطر</span>
            </span>
            <span className="font-mono text-indigo-700">{shopInfo.tableRowHeightPx || 42} px</span>
          </div>
          <input
            type="range"
            min={24}
            max={75}
            step={1}
            disabled={!canEdit}
            value={shopInfo.tableRowHeightPx || 42}
            onChange={(e) => onChange({ tableRowHeightPx: Number(e.target.value) })}
            className="w-full accent-indigo-600 cursor-pointer"
          />
          <div className="flex items-center gap-1.5 pt-1">
            {[32, 42, 52, 60].map((rh) => (
              <button
                key={rh}
                type="button"
                disabled={!canEdit}
                onClick={() => onChange({ tableRowHeightPx: rh })}
                className={`flex-1 py-1 rounded-lg border text-[11px] font-mono font-bold cursor-pointer ${
                  (shopInfo.tableRowHeightPx || 42) === rh
                    ? 'border-indigo-600 bg-indigo-600 text-white'
                    : 'border-slate-200 bg-white text-slate-700'
                }`}
              >
                {rh}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 6. Alert Chime Sound & Official Central Bank Rate */}
      <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="text-xs font-black text-slate-800 flex items-center gap-2">
            <Volume2 className="w-4 h-4 text-[#006967]" />
            <span>صوت جرس التنبيه ونداء المطار عند تغير سعر الدولار</span>
          </label>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={!canEdit}
              onClick={() => handleToggleAudio(!audioEnabled)}
              className={`px-3 py-1.5 rounded-lg border text-[11px] font-black transition cursor-pointer ${
                audioEnabled
                  ? 'bg-[#e6faf7] border-[#00a89d] text-[#005250]'
                  : 'bg-white border-slate-300 text-slate-600'
              }`}
            >
              {audioEnabled ? 'مفعّل' : 'متوقف'}
            </button>

            <button
              type="button"
              onClick={() => playUsdRateChangeAlert(true, chimeStyle)}
              className="fin-btn-gold px-3 py-1.5 rounded-lg text-[11px] flex items-center gap-1.5 cursor-pointer"
              title="استماع فوري لدكة المطار وصوت المذيعة"
            >
              <Volume2 className="w-3.5 h-3.5" />
              <span>تجربة الصوت الآن</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {[
            { id: 'authentic' as AirportChimeStyle, label: 'نداء المطار الأصلي + صوت المذيعة الفصيح' },
            { id: 'dingdong' as AirportChimeStyle, label: 'نغمة المطار الكلاسيكية المزدوجة (Ding-Dong)' },
          ].map((c) => (
            <button
              key={c.id}
              type="button"
              disabled={!canEdit}
              onClick={() => handleSelectChime(c.id)}
              className={`py-2 px-3 rounded-xl border text-xs font-bold flex items-center justify-between cursor-pointer ${
                chimeStyle === c.id
                  ? 'border-[#00a89d] bg-[#e6faf7] text-[#005250]'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
              }`}
            >
              <span>{c.label}</span>
              <Volume2 className="w-3.5 h-3.5 shrink-0 opacity-70" />
            </button>
          ))}
        </div>

        {/* Central Bank Official Rate */}
        <div className="pt-3 border-t border-slate-200 space-y-2.5">
          <div className="flex items-center justify-between gap-3">
            <label htmlFor="settingsOfficialToggle" className="text-xs font-black text-slate-800 cursor-pointer">
              إظهار سعر البنك المركزي العراقي الرسمي في شاشة العرض
            </label>
            <input
              type="checkbox"
              id="settingsOfficialToggle"
              disabled={!canEdit}
              checked={Boolean(shopInfo.showOfficialRate)}
              onChange={(e) => onChange({ showOfficialRate: e.target.checked })}
              className="w-4 h-4 accent-[#00a89d] rounded cursor-pointer"
            />
          </div>

          {shopInfo.showOfficialRate && onOfficialRateChange && (
            <div className="flex flex-wrap items-center gap-3">
              <label className="text-xs font-bold text-slate-600">
                السعر الرسمي للبنك المركزي (لكل 100$):
              </label>
              <input
                type="text"
                inputMode="decimal"
                disabled={!canEdit}
                value={
                  officialRateDraft !== undefined
                    ? officialRateDraft
                    : officialRate100
                    ? formatAmountWithCommas(officialRate100)
                    : ''
                }
                onChange={(e) => {
                  const formatted = formatAmountWithCommas(e.target.value);
                  setOfficialRateDraft(formatted);
                  onOfficialRateChange(parseFormattedNumber(formatted));
                }}
                className="w-44 px-3 py-1.5 bg-white border border-slate-300 rounded-lg font-bold font-mono text-slate-900 text-sm text-left dir-ltr"
                placeholder="132,000"
              />
            </div>
          )}
        </div>
      </div>

      {/* 7. Live Preview Strip */}
      <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 text-white space-y-2.5">
        <div className="flex items-center justify-between text-[11px] font-black text-slate-300 border-b border-slate-800 pb-2">
          <span>معاينة حية لسطر العملة بالخط والأحجام المختارة</span>
          <span className="font-mono text-emerald-400">
            {shopInfo.fontFamily || 'cairo'} · {shopInfo.currencyPriceFontSizePx || 30}px · ارتفاع {shopInfo.tableRowHeightPx || 42}px
          </span>
        </div>
        <div
          style={{ minHeight: `${shopInfo.tableRowHeightPx || 42}px`, height: `${shopInfo.tableRowHeightPx || 42}px` }}
          className="grid grid-cols-12 items-center bg-[#0c1527] rounded-lg px-3 border border-slate-700/70"
        >
          <div className="col-span-5 flex items-center justify-between border-l border-slate-700 pl-2 min-w-0">
            <span
              style={{ fontSize: `${shopInfo.currencyNameFontSizePx || 20}px` }}
              className={`font-black text-white truncate font-fam-${shopInfo.fontFamily || 'cairo'}`}
            >
              يورو أوربي
            </span>
            <FlagIcon
              code="EUR"
              flagEmoji="🇪🇺"
              style={{
                width: `${shopInfo.flagWidthPx || 38}px`,
                height: `${Math.round((shopInfo.flagWidthPx || 38) * 0.65)}px`,
              }}
              className="rounded border border-white/20 object-cover shrink-0"
            />
          </div>
          <div className="col-span-3 text-center border-l border-slate-700 px-2">
            <span
              style={{ fontSize: `${Math.min(36, shopInfo.currencyPriceFontSizePx || 30)}px` }}
              className={`tabular-nums font-fam-${shopInfo.currencyPriceFontFamily || 'mono'} font-black text-[#00e676]`}
            >
              164,780
            </span>
          </div>
          <div className="col-span-4 text-center px-2">
            <span
              style={{ fontSize: `${Math.min(36, shopInfo.currencyPriceFontSizePx || 30)}px` }}
              className={`tabular-nums font-fam-${shopInfo.currencyPriceFontFamily || 'mono'} font-black text-[#ff3b30]`}
            >
              166,860
            </span>
          </div>
        </div>
      </div>

      <div className="flex justify-end">
        <button
          type="button"
          disabled={!canEdit || isSaving}
          onClick={() => void onSaveAndPropagate()}
          className="fin-btn-gold px-6 py-2.5 rounded-xl disabled:opacity-50 text-xs flex items-center gap-2 cursor-pointer"
        >
          <Save className="w-4 h-4" />
          <span>{isSaving ? 'جاري التعميم...' : 'حفظ وتعميم المظهر والخطوط على كل الفروع'}</span>
        </button>
      </div>
    </div>
  );
};
