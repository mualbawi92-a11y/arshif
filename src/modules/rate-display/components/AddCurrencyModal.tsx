import React, { useState } from 'react';
import { CurrencyItem, UsdRateData } from '../types';
import { POPULAR_PRESETS, PresetCurrency } from '../data/popularCurrencies';
import { X, Plus, Search, Sparkles, Globe, DollarSign, Check, Calculator } from 'lucide-react';
import { formatNumber } from '../utils/formatters';
import { formatAmountWithCommas, parseFormattedNumber } from '../../../utils/numberFormat';
import { FlagIcon } from './Flags';

interface AddCurrencyModalProps {
  isOpen: boolean;
  onClose: () => void;
  existingCurrencies?: CurrencyItem[];
  currencies?: CurrencyItem[];
  usdRateData?: UsdRateData;
  onAddCurrency?: (currency: CurrencyItem) => void;
  setCurrencies?: React.Dispatch<React.SetStateAction<CurrencyItem[]>>;
  onSaveSuccess?: (msg?: any, data?: any) => Promise<any> | void;
}

export const AddCurrencyModal: React.FC<AddCurrencyModalProps> = ({
  isOpen,
  onClose,
  existingCurrencies,
  currencies,
  usdRateData,
  onAddCurrency,
  setCurrencies,
  onSaveSuccess,
}) => {
  const safeCurrencies = existingCurrencies || currencies || [];
  const [mode, setMode] = useState<'presets' | 'custom'>('presets');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');

  // Custom Form state
  const [nameAr, setNameAr] = useState<string>('');
  const [nameEn, setNameEn] = useState<string>('');
  const [code, setCode] = useState<string>('');
  const [flag, setFlag] = useState<string>('🌐');
  const [priceInputMode, setPriceInputMode] = useState<'usd' | 'iqd'>('usd');
  const [buyPriceUsdStr, setBuyPriceUsdStr] = useState<string>('107');
  const [sellPriceUsdStr, setSellPriceUsdStr] = useState<string>('108');
  const [buyPriceStr, setBuyPriceStr] = useState<string>('164,000');
  const [sellPriceStr, setSellPriceStr] = useState<string>('166,000');
  const [unit, setUnit] = useState<number>(100);
  const [unitNameAr, setUnitNameAr] = useState<string>('100 وحدة');
  const [isGold, setIsGold] = useState<boolean>(false);

  if (!isOpen) return null;

  const usdBuyPerDollar = (usdRateData?.buy100 || 154000) / 100;
  const usdSellPerDollar = (usdRateData?.sell100 || 154500) / 100;

  const buyPriceUsdNum = parseFormattedNumber(buyPriceUsdStr);
  const sellPriceUsdNum = parseFormattedNumber(sellPriceUsdStr);
  const buyPriceIqdNum = parseFormattedNumber(buyPriceStr);
  const sellPriceIqdNum = parseFormattedNumber(sellPriceStr);

  const calculatedBuyIqdFromUsd = buyPriceUsdNum >= 1 ? Math.round(buyPriceUsdNum * usdBuyPerDollar) : Number((buyPriceUsdNum * usdBuyPerDollar).toFixed(12));
  const calculatedSellIqdFromUsd = sellPriceUsdNum >= 1 ? Math.round(sellPriceUsdNum * usdSellPerDollar) : Number((sellPriceUsdNum * usdSellPerDollar).toFixed(12));

  const existingCodes = new Set(safeCurrencies.map((c) => c?.code ? c.code.toUpperCase() : ''));

  const filteredPresets = POPULAR_PRESETS.filter((p) => {
    if (selectedCategory !== 'all' && p.category !== selectedCategory) return false;
    const q = searchQuery.toLowerCase().trim();
    if (!q) return true;
    return (
      p.nameAr.includes(q) ||
      p.nameEn.toLowerCase().includes(q) ||
      p.code.toLowerCase().includes(q)
    );
  });

  const unaddedPresets = POPULAR_PRESETS.filter((p) => !existingCodes.has(p.code.toUpperCase()));

  const handleSelectPreset = async (preset: PresetCurrency) => {
    const approxBuyUsd = Number((preset.defaultBuy / usdBuyPerDollar).toFixed(2));
    const approxSellUsd = Number((preset.defaultSell / usdSellPerDollar).toFixed(2));

    const newCurrency: CurrencyItem = {
      id: `curr_${preset.code.toLowerCase()}_${Date.now()}`,
      code: preset.code,
      nameAr: preset.nameAr,
      nameEn: preset.nameEn,
      flag: preset.flag,
      buyPrice: preset.defaultBuy,
      sellPrice: preset.defaultSell,
      buyPriceUsd: approxBuyUsd,
      sellPriceUsd: approxSellUsd,
      priceCalculationMode: 'usd_rate',
      unit: preset.unit,
      unitNameAr: preset.unitNameAr,
      trend: 'stable',
      lastUpdated: new Date().toLocaleTimeString('ar-IQ', { hour: '2-digit', minute: '2-digit' }),
      enabled: true,
      isGold: preset.isGold,
    };

    if (onAddCurrency) {
      onAddCurrency(newCurrency);
    } else if (setCurrencies) {
      const updated = [...safeCurrencies, newCurrency];
      setCurrencies(updated);
      if (onSaveSuccess) {
        await onSaveSuccess(`تمت إضافة عملة ${newCurrency.nameAr} بنجاح ✅`, { currencies: updated });
      }
    }
    onClose();
  };

  const handleAddAllRemaining = async () => {
    if (unaddedPresets.length === 0) return;

    const newItems: CurrencyItem[] = unaddedPresets.map((preset, idx) => {
      const approxBuyUsd = Number((preset.defaultBuy / usdBuyPerDollar).toFixed(2));
      const approxSellUsd = Number((preset.defaultSell / usdSellPerDollar).toFixed(2));
      return {
        id: `curr_${preset.code.toLowerCase()}_${Date.now()}_${idx}`,
        code: preset.code,
        nameAr: preset.nameAr,
        nameEn: preset.nameEn,
        flag: preset.flag,
        buyPrice: preset.defaultBuy,
        sellPrice: preset.defaultSell,
        buyPriceUsd: approxBuyUsd,
        sellPriceUsd: approxSellUsd,
        priceCalculationMode: 'usd_rate',
        unit: preset.unit,
        unitNameAr: preset.unitNameAr,
        trend: 'stable',
        lastUpdated: new Date().toLocaleTimeString('ar-IQ', { hour: '2-digit', minute: '2-digit' }),
        enabled: true,
        isGold: preset.isGold,
      };
    });

    if (setCurrencies) {
      const updated = [...safeCurrencies, ...newItems];
      setCurrencies(updated);
      if (onSaveSuccess) {
        await onSaveSuccess(`تمت إضافة ${newItems.length} عملة بنجاح ✅`, { currencies: updated });
      }
    } else if (onAddCurrency) {
      newItems.forEach(item => onAddCurrency(item));
    }
    onClose();
  };

  const handlePickPresetForCustom = (presetCode: string) => {
    const preset = POPULAR_PRESETS.find(p => p.code === presetCode);
    if (!preset) return;
    setNameAr(preset.nameAr);
    setNameEn(preset.nameEn);
    setCode(preset.code);
    setFlag(preset.flag);
    setUnit(preset.unit);
    setUnitNameAr(preset.unitNameAr);
    setIsGold(!!preset.isGold);
    setBuyPriceStr(formatAmountWithCommas(preset.defaultBuy));
    setSellPriceStr(formatAmountWithCommas(preset.defaultSell));
    const buyUsd = Number((preset.defaultBuy / usdBuyPerDollar).toFixed(2));
    const sellUsd = Number((preset.defaultSell / usdSellPerDollar).toFixed(2));
    setBuyPriceUsdStr(formatAmountWithCommas(buyUsd));
    setSellPriceUsdStr(formatAmountWithCommas(sellUsd));
  };

  const CATEGORIES = [
    { id: 'all', label: 'الكل (جميع العملات والمعادن)' },
    { id: 'gulf', label: 'الخليج العربي 🇸🇦' },
    { id: 'arab', label: 'العربية والإقليمية 🇪🇬' },
    { id: 'major', label: 'العالمية الرئيسية 🇪🇺' },
    { id: 'asia', label: 'الآسيوية والدولية 🇯🇵' },
    { id: 'metals', label: 'الذهب والمعادن 🏅' },
    { id: 'crypto', label: 'الرقمية و USDT ⚡' },
  ];

  const handleCreateCustom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nameAr.trim() || !code.trim()) return;

    const finalBuyIqd = priceInputMode === 'usd' ? calculatedBuyIqdFromUsd : buyPriceIqdNum;
    const finalSellIqd = priceInputMode === 'usd' ? calculatedSellIqdFromUsd : sellPriceIqdNum;

    const finalBuyUsd = priceInputMode === 'usd' ? buyPriceUsdNum : (usdBuyPerDollar > 0 ? (finalBuyIqd >= 1 ? Number((finalBuyIqd / usdBuyPerDollar).toFixed(2)) : Number((finalBuyIqd / usdBuyPerDollar).toFixed(12))) : 0);
    const finalSellUsd = priceInputMode === 'usd' ? sellPriceUsdNum : (usdSellPerDollar > 0 ? (finalSellIqd >= 1 ? Number((finalSellIqd / usdSellPerDollar).toFixed(2)) : Number((finalSellIqd / usdSellPerDollar).toFixed(12))) : 0);

    const newCurrency: CurrencyItem = {
      id: `curr_${code.toLowerCase().trim()}_${Date.now()}`,
      code: code.toUpperCase().trim(),
      nameAr: nameAr.trim(),
      nameEn: nameEn.trim() || code.toUpperCase().trim(),
      flag: flag.trim() || '🌐',
      buyPrice: finalBuyIqd,
      sellPrice: finalSellIqd,
      buyPriceUsd: finalBuyUsd,
      sellPriceUsd: finalSellUsd,
      priceCalculationMode: priceInputMode === 'usd' ? 'usd_rate' : 'manual_iqd',
      unit: Number(unit) || 1,
      unitNameAr: unitNameAr.trim() || `${unit} ${nameAr}`,
      trend: 'stable',
      lastUpdated: new Date().toLocaleTimeString('ar-IQ', { hour: '2-digit', minute: '2-digit' }),
      enabled: true,
      isGold,
    };

    if (onAddCurrency) {
      onAddCurrency(newCurrency);
    } else if (setCurrencies) {
      const updated = [...safeCurrencies, newCurrency];
      setCurrencies(updated);
      if (onSaveSuccess) {
        await onSaveSuccess(`تمت إضافة عملة ${newCurrency.nameAr} بنجاح ✅`, { currencies: updated });
      }
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4 dir-rtl animate-fadeIn">
      <div className="fin-window rounded-2xl shadow-2xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[90vh]">
        
        {/* Header */}
        <div className="fin-window-header text-white px-6 py-4 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="fin-header-badge w-10 h-10 rounded-xl flex items-center justify-center">
              <Plus className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-black text-white">إضافة عملة جديدة لشاشة العرض</h2>
              <p className="text-xs text-[#2ee6d5] font-bold">اختر من العملات العالمية الجاهزة أو أضف عملة مخصصة بالكامل</p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-lg bg-white/10 text-white hover:bg-white/20 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Selector Tabs */}
        <div className="flex border-b border-[#bfc7d4] bg-[#eef1f6] px-6 shrink-0">
          <button
            onClick={() => setMode('presets')}
            className={`py-3 px-4 text-xs font-black border-b-2 flex items-center gap-2 transition cursor-pointer ${
              mode === 'presets'
                ? 'border-[#009e94] text-[#071115] bg-white'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <Sparkles className={`w-4 h-4 ${mode === 'presets' ? 'text-[#009e94]' : ''}`} />
            <span>قائمة العملات والمعادن الجاهزة</span>
          </button>

          <button
            onClick={() => setMode('custom')}
            className={`py-3 px-4 text-xs font-black border-b-2 flex items-center gap-2 transition cursor-pointer ${
              mode === 'custom'
                ? 'border-[#009e94] text-[#071115] bg-white'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <Globe className={`w-4 h-4 ${mode === 'custom' ? 'text-[#009e94]' : ''}`} />
            <span>إدخال عملة مخصصة يدوياً</span>
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto flex-1 bg-white">
          {mode === 'presets' ? (
            <div className="space-y-4">
              
              {/* Category Filter Chips */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
                {CATEGORIES.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedCategory(cat.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition cursor-pointer ${
                      selectedCategory === cat.id
                        ? 'fin-btn-dark text-[#2ee6d5]'
                        : 'fin-btn-silver text-[#071115]'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>

              {/* Bulk Add All Button if there are unadded currencies */}
              {unaddedPresets.length > 0 && (
                <div className="p-3 bg-[#e6faf7] rounded-xl border border-[#009e94]/60 flex flex-col sm:flex-row items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-5 h-5 text-[#006967] shrink-0" />
                    <div>
                      <div className="text-xs font-black text-[#071115]">
                        متاح {unaddedPresets.length} عملة ومعدن غير مضافة في شاشتك حالياً
                      </div>
                      <div className="text-[11px] text-[#5c4200] font-bold">
                        يمكنك إضافة جميع العملات العالمية والعربية والخليجية والمعادن دفعة واحدة وبضغطة زر.
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleAddAllRemaining}
                    className="fin-btn-gold w-full sm:w-auto px-4 py-2 rounded-lg text-xs font-black flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>إضافة الكل دفعة واحدة ({unaddedPresets.length})</span>
                  </button>
                </div>
              )}

              {/* Search Bar */}
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="ابحث بالاسم أو الرمز (مثل: جنيه، ريال، يورو، ذهب، USDT، CAD...)"
                  className="fin-input w-full rounded-xl pr-10 pl-4 py-2.5 text-xs font-bold text-slate-900 placeholder:text-slate-400 shadow-2xs"
                />
              </div>

              {/* Presets Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[50vh] overflow-y-auto pr-1">
                {filteredPresets.map((preset) => {
                  const isAdded = existingCodes.has(preset.code.toUpperCase());
                  return (
                    <div
                      key={preset.code}
                      className={`p-3 rounded-xl border flex items-center justify-between gap-3 transition ${
                        isAdded
                          ? 'bg-slate-50 border-slate-200 opacity-60'
                          : 'bg-white border-slate-200 hover:border-[#00d2be] hover:shadow-xs cursor-pointer'
                      }`}
                      onClick={() => !isAdded && handleSelectPreset(preset)}
                    >
                      <div className="flex items-center gap-2.5">
                        <FlagIcon code={preset.code} flagEmoji={preset.flag} className="w-8 h-6 rounded shadow-2xs shrink-0" />
                        <div>
                          <div className="font-bold text-xs text-slate-900 flex items-center gap-1.5">
                            <span>{preset.nameAr}</span>
                            <span className="font-mono text-[10px] text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">
                              {preset.code}
                            </span>
                          </div>
                          <div className="text-[10px] text-slate-500 font-mono mt-0.5">
                            شراء {formatNumber(preset.defaultBuy)} | بيع {formatNumber(preset.defaultSell)} ({preset.unitNameAr})
                          </div>
                        </div>
                      </div>

                      {isAdded ? (
                        <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-1 rounded-lg flex items-center gap-1">
                          <Check className="w-3 h-3" />
                          موجودة
                        </span>
                      ) : (
                        <button
                          type="button"
                          className="p-1.5 rounded-lg bg-[#132028] text-[#2ee6d5] hover:bg-[#00d2be] hover:text-[#071115] transition"
                        >
                          <Plus className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

            </div>
          ) : (
            /* Custom Currency Form */
            <form onSubmit={handleCreateCustom} className="space-y-4">
              
              {/* Quick Template Picker */}
              <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  ⚡ تعبئة سريعة من عملة نموذجية (اختياري للتسهيل):
                </label>
                <select
                  onChange={(e) => handlePickPresetForCustom(e.target.value)}
                  defaultValue=""
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-800 shadow-2xs"
                >
                  <option value="" disabled>-- اختر عملة لملء الحقول تلقائياً وتعديلها --</option>
                  {POPULAR_PRESETS.map((p) => (
                    <option key={p.code} value={p.code}>
                      {p.flag} {p.nameAr} ({p.code})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    رمز العلم أو الأيقونة (Emoji)
                  </label>
                  <input
                    type="text"
                    value={flag}
                    onChange={(e) => setFlag(e.target.value)}
                    placeholder="مثال: 🇸🇦 أو 🌐 أو 🏅"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-center text-lg shadow-2xs"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    اسم العملة بالعربي
                  </label>
                  <input
                    type="text"
                    value={nameAr}
                    onChange={(e) => setNameAr(e.target.value)}
                    placeholder="مثال: ريال سعودي"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-bold text-xs text-slate-900 shadow-2xs"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    الرمز بالإنجليزية (Code)
                  </label>
                  <input
                    type="text"
                    value={code}
                    onChange={(e) => setCode(e.target.value.toUpperCase())}
                    placeholder="SAR"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-bold font-mono text-xs text-center text-slate-900 shadow-2xs uppercase"
                    required
                  />
                </div>
              </div>

              {/* Pricing Mode Selector */}
              <div className="bg-[#f4f6f9] p-3.5 rounded-xl border border-[#bfc7d4]">
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <Calculator className="w-4 h-4 text-[#006967]" />
                    <span className="text-xs font-black text-slate-800">طريقة احتساب السعر</span>
                  </div>
                  <div className="flex items-center bg-white rounded-lg p-0.5 border border-[#bfc7d4]">
                    <button
                      type="button"
                      onClick={() => setPriceInputMode('usd')}
                      className={`px-3 py-1 text-[11px] font-black rounded-md transition cursor-pointer ${
                        priceInputMode === 'usd'
                          ? 'bg-[#132028] text-[#2ee6d5] shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      💵 بالدولار الأمريكي ($)
                    </button>
                    <button
                      type="button"
                      onClick={() => setPriceInputMode('iqd')}
                      className={`px-3 py-1 text-[11px] font-black rounded-md transition cursor-pointer ${
                        priceInputMode === 'iqd'
                          ? 'bg-[#132028] text-[#2ee6d5] shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      🇮🇶 بالدينار المباشر (IQD)
                    </button>
                  </div>
                </div>

                <p className="text-[11px] text-slate-600 font-bold">
                  {priceInputMode === 'usd'
                    ? `💡 يتم ضرب السعر بالدولار في سعر الصرف الحالي (شراء: ${formatNumber(usdBuyPerDollar)} د.ع | بيع: ${formatNumber(usdSellPerDollar)} د.ع لكل 1$) ويظهر الناتج بالدينار على شاشة العرض.`
                    : '💡 يتم إدخال السعر بالدينار العراقي مباشرة كما يظهر على الشاشة.'}
                </p>
              </div>

              {priceInputMode === 'usd' ? (
                /* USD Price Inputs with Instant IQD Result */
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="bg-emerald-50/40 p-3 rounded-xl border border-emerald-200">
                    <label className="block text-xs font-black text-[#008751] mb-1">
                      سعر الشراء بالدولار ($ USD)
                    </label>
                    <div className="relative">
                      <input
                        type="text"
                        inputMode="decimal"
                        value={buyPriceUsdStr}
                        onChange={(e) => setBuyPriceUsdStr(formatAmountWithCommas(e.target.value))}
                        placeholder="مثال: 0.000000015 أو 107"
                        className="w-full px-3 py-2 bg-white border border-emerald-300 rounded-xl font-black font-mono text-base text-[#008751] text-left dir-ltr shadow-2xs"
                        required
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 font-black text-xs text-slate-400">$</span>
                    </div>
                    <div className="mt-1.5 flex items-center justify-between text-[11px] font-bold">
                      <span className="text-slate-500">الناتج على الشاشة:</span>
                      <span className="font-mono font-black text-[#008751]">
                        {formatNumber(calculatedBuyIqdFromUsd)} د.ع
                      </span>
                    </div>
                  </div>

                  <div className="bg-red-50/40 p-3 rounded-xl border border-red-200">
                    <label className="block text-xs font-black text-[#dc2626] mb-1">
                      سعر البيع بالدولار ($ USD)
                    </label>
                    <div className="relative">
                      <input
                        type="text"
                        inputMode="decimal"
                        value={sellPriceUsdStr}
                        onChange={(e) => setSellPriceUsdStr(formatAmountWithCommas(e.target.value))}
                        placeholder="مثال: 0.000000015 أو 108"
                        className="w-full px-3 py-2 bg-white border border-red-300 rounded-xl font-black font-mono text-base text-[#dc2626] text-left dir-ltr shadow-2xs"
                        required
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 font-black text-xs text-slate-400">$</span>
                    </div>
                    <div className="mt-1.5 flex items-center justify-between text-[11px] font-bold">
                      <span className="text-slate-500">الناتج على الشاشة:</span>
                      <span className="font-mono font-black text-[#dc2626]">
                        {formatNumber(calculatedSellIqdFromUsd)} د.ع
                      </span>
                    </div>
                  </div>
                </div>
              ) : (
                /* Direct IQD Inputs */
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-[#008751] mb-1">
                      سعر الشراء (دينار عراقي)
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={buyPriceStr}
                      onChange={(e) => setBuyPriceStr(formatAmountWithCommas(e.target.value))}
                      placeholder="مثال: 164,000 أو 0.00002"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-bold font-mono text-sm text-left dir-ltr shadow-2xs"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#dc2626] mb-1">
                      سعر البيع (دينار عراقي)
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={sellPriceStr}
                      onChange={(e) => setSellPriceStr(formatAmountWithCommas(e.target.value))}
                      placeholder="مثال: 166,000 أو 0.00002"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-bold font-mono text-sm text-left dir-ltr shadow-2xs"
                      required
                    />
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    كمية الوحدة الحسابية
                  </label>
                  <input
                    type="number"
                    value={unit || ''}
                    onChange={(e) => setUnit(parseInt(e.target.value) || 1)}
                    placeholder="100 أو 1"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-bold font-mono text-xs text-left dir-ltr shadow-2xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    نص الوحدة المعروضة
                  </label>
                  <input
                    type="text"
                    value={unitNameAr}
                    onChange={(e) => setUnitNameAr(e.target.value)}
                    placeholder="مثال: 100 ريال أو لكل مثقال"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-bold text-xs text-slate-900 shadow-2xs"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2 pt-2">
                <input
                  type="checkbox"
                  id="isGoldCheck"
                  checked={isGold}
                  onChange={(e) => setIsGold(e.target.checked)}
                  className="w-4 h-4 text-amber-500 rounded focus:ring-amber-400"
                />
                <label htmlFor="isGoldCheck" className="text-xs font-bold text-slate-700 cursor-pointer">
                  هذا الصنف يتبع الذهب / المعادن الثمينة 🏅
                </label>
              </div>

              <div className="pt-3">
                <button
                  type="submit"
                  className="fin-btn-gold w-full py-3 rounded-xl font-black text-sm flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>إضافة العملة إلى القائمة</span>
                </button>
              </div>

            </form>
          )}
        </div>

        {/* Footer */}
        <div className="fin-footer-bar px-6 py-3 flex items-center justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="fin-btn-silver px-4 py-2 rounded-xl text-xs font-bold cursor-pointer"
          >
            إغلاق
          </button>
        </div>

      </div>
    </div>
  );
};
