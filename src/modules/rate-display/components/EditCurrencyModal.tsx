import React, { useState, useEffect } from 'react';
import { X, Check, Globe, DollarSign, Eye, EyeOff } from 'lucide-react';
import { CurrencyItem } from '../types';
import { FlagIcon } from './Flags';
import { formatPreciseNumber } from '../utils/formatters';
import { formatAmountWithCommas, parseFormattedNumber } from '../../../utils/numberFormat';

interface EditCurrencyModalProps {
  isOpen: boolean;
  currency: CurrencyItem | null;
  usdBuySingle: number;
  usdSellSingle: number;
  onClose: () => void;
  onSave: (updated: CurrencyItem) => void;
}

export const EditCurrencyModal: React.FC<EditCurrencyModalProps> = ({
  isOpen,
  currency,
  usdBuySingle,
  usdSellSingle,
  onClose,
  onSave,
}) => {
  const [formData, setFormData] = useState<CurrencyItem | null>(null);

  // String draft states for input fields to allow typing any decimal places (e.g. 0.000000015)
  const [buyUsdStr, setBuyUsdStr] = useState<string>('');
  const [sellUsdStr, setSellUsdStr] = useState<string>('');
  const [buyIqdStr, setBuyIqdStr] = useState<string>('');
  const [sellIqdStr, setSellIqdStr] = useState<string>('');

  useEffect(() => {
    if (currency) {
      setFormData({ ...currency });
      setBuyUsdStr(currency.buyPriceUsd !== undefined ? formatPreciseNumber(currency.buyPriceUsd) : '');
      setSellUsdStr(currency.sellPriceUsd !== undefined ? formatPreciseNumber(currency.sellPriceUsd) : '');
      setBuyIqdStr(currency.buyPrice !== undefined ? formatPreciseNumber(currency.buyPrice) : '');
      setSellIqdStr(currency.sellPrice !== undefined ? formatPreciseNumber(currency.sellPrice) : '');
    }
  }, [currency]);

  if (!isOpen || !formData) return null;

  const handleUsdChange = (field: 'buyPriceUsd' | 'sellPriceUsd', rawStr: string) => {
    const formatted = formatAmountWithCommas(rawStr);
    if (field === 'buyPriceUsd') setBuyUsdStr(formatted);
    if (field === 'sellPriceUsd') setSellUsdStr(formatted);

    const val = parseFormattedNumber(formatted);
    const updated = { ...formData, [field]: val };

    if (field === 'buyPriceUsd' && usdBuySingle > 0) {
      const calculatedIqd = val >= 1 ? Math.round(val * usdBuySingle) : Number((val * usdBuySingle).toFixed(12));
      updated.buyPrice = calculatedIqd;
      setBuyIqdStr(formatPreciseNumber(calculatedIqd));
    }
    if (field === 'sellPriceUsd' && usdSellSingle > 0) {
      const calculatedIqd = val >= 1 ? Math.round(val * usdSellSingle) : Number((val * usdSellSingle).toFixed(12));
      updated.sellPrice = calculatedIqd;
      setSellIqdStr(formatPreciseNumber(calculatedIqd));
    }
    setFormData(updated);
  };

  const handleIqdChange = (field: 'buyPrice' | 'sellPrice', rawStr: string) => {
    const formatted = formatAmountWithCommas(rawStr);
    if (field === 'buyPrice') setBuyIqdStr(formatted);
    if (field === 'sellPrice') setSellIqdStr(formatted);

    const val = parseFormattedNumber(formatted);
    const updated = { ...formData, [field]: val };

    if (field === 'buyPrice' && usdBuySingle > 0) {
      const calcUsd = val / usdBuySingle;
      const resUsd = calcUsd >= 1 ? Number(calcUsd.toFixed(2)) : Number(calcUsd.toFixed(12));
      updated.buyPriceUsd = resUsd;
      setBuyUsdStr(formatPreciseNumber(resUsd));
    }
    if (field === 'sellPrice' && usdSellSingle > 0) {
      const calcUsd = val / usdSellSingle;
      const resUsd = calcUsd >= 1 ? Number(calcUsd.toFixed(2)) : Number(calcUsd.toFixed(12));
      updated.sellPriceUsd = resUsd;
      setSellUsdStr(formatPreciseNumber(resUsd));
    }
    setFormData(updated);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData) return;

    const finalBuyUsd = parseFormattedNumber(buyUsdStr);
    const finalSellUsd = parseFormattedNumber(sellUsdStr);
    const finalBuyIqd = parseFormattedNumber(buyIqdStr);
    const finalSellIqd = parseFormattedNumber(sellIqdStr);

    const toSave: CurrencyItem = {
      ...formData,
      buyPriceUsd: finalBuyUsd,
      sellPriceUsd: finalSellUsd,
      buyPrice: finalBuyIqd,
      sellPrice: finalSellIqd,
    };

    onSave(toSave);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="fin-window rounded-3xl w-full max-w-lg shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="fin-window-header px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <FlagIcon code={formData.code} flagEmoji={formData.flag} className="w-9 h-6 rounded-lg object-cover shadow-xs" />
            <div>
              <h3 className="text-base font-black text-white">تعديل عملة {formData.nameAr}</h3>
              <p className="text-xs text-[#2ee6d5] font-mono font-bold">{formData.code} - {formData.nameEn || ''}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 bg-white/10 text-white hover:bg-white/20 rounded-xl transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-4 bg-white">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">الاسم بالعربية</label>
              <input
                type="text"
                value={formData.nameAr}
                onChange={(e) => setFormData({ ...formData, nameAr: e.target.value })}
                required
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-900 focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">الاسم بالإنجليزية</label>
              <input
                type="text"
                value={formData.nameEn || ''}
                onChange={(e) => setFormData({ ...formData, nameEn: e.target.value })}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-900 focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-none dir-ltr text-left"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">رمز العملة (ISO Code)</label>
              <input
                type="text"
                value={formData.code}
                onChange={(e) => setFormData({ ...formData, code: e.target.value.toUpperCase() })}
                required
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-bold text-slate-900 focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-none uppercase dir-ltr text-left"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">صيغة الوحدة على الشاشة</label>
              <input
                type="text"
                value={formData.unitNameAr || ''}
                onChange={(e) => setFormData({ ...formData, unitNameAr: e.target.value })}
                placeholder="لكل 100 دولار"
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-900 focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-none"
              />
            </div>
          </div>

          {/* Pricing Sections */}
          <div className="bg-[#f0fdf4] border border-emerald-200 rounded-2xl p-4 space-y-3">
            <div className="text-xs font-black text-emerald-800 flex items-center justify-between">
              <span>تسعير الشراء (نشتري من الزبون)</span>
              <span className="text-[10px] bg-emerald-200/70 text-emerald-900 px-2 py-0.5 rounded-md font-bold">شراء</span>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-emerald-700 mb-1">السعر بالدولار ($)</label>
                <div className="relative">
                  <input
                    type="text"
                    inputMode="decimal"
                    value={buyUsdStr}
                    onChange={(e) => handleUsdChange('buyPriceUsd', e.target.value)}
                    placeholder="مثال: 0.000000015"
                    className="w-full pl-7 pr-3 py-1.5 bg-white border border-emerald-300 rounded-lg text-xs font-mono font-black text-emerald-800 focus:ring-2 focus:ring-emerald-500 focus:outline-none dir-ltr text-left"
                  />
                  <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-black text-emerald-700">$</span>
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-emerald-700 mb-1">السعر بالدينار (IQD)</label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={buyIqdStr}
                  onChange={(e) => handleIqdChange('buyPrice', e.target.value)}
                  placeholder="مثال: 154000 أو 0.00002"
                  className="w-full px-3 py-1.5 bg-white border border-emerald-300 rounded-lg text-xs font-mono font-black text-emerald-800 focus:ring-2 focus:ring-emerald-500 focus:outline-none dir-ltr text-left"
                />
              </div>
            </div>
          </div>

          <div className="bg-[#fef2f2] border border-red-200 rounded-2xl p-4 space-y-3">
            <div className="text-xs font-black text-red-800 flex items-center justify-between">
              <span>تسعير البيع (نبيع للزبون)</span>
              <span className="text-[10px] bg-red-200/70 text-red-900 px-2 py-0.5 rounded-md font-bold">بيع</span>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-red-700 mb-1">السعر بالدولار ($)</label>
                <div className="relative">
                  <input
                    type="text"
                    inputMode="decimal"
                    value={sellUsdStr}
                    onChange={(e) => handleUsdChange('sellPriceUsd', e.target.value)}
                    placeholder="مثال: 0.000000015"
                    className="w-full pl-7 pr-3 py-1.5 bg-white border border-red-300 rounded-lg text-xs font-mono font-black text-red-800 focus:ring-2 focus:ring-red-500 focus:outline-none dir-ltr text-left"
                  />
                  <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-black text-red-700">$</span>
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-red-700 mb-1">السعر بالدينار (IQD)</label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={sellIqdStr}
                  onChange={(e) => handleIqdChange('sellPrice', e.target.value)}
                  placeholder="مثال: 154500 أو 0.00002"
                  className="w-full px-3 py-1.5 bg-white border border-red-300 rounded-lg text-xs font-mono font-black text-red-800 focus:ring-2 focus:ring-red-500 focus:outline-none dir-ltr text-left"
                />
              </div>
            </div>
          </div>

          {/* Visibility Switch */}
          <div className="flex items-center justify-between p-3 bg-slate-50 border border-slate-200 rounded-2xl">
            <div className="flex items-center gap-2">
              {formData.enabled ? (
                <Eye className="w-4 h-4 text-[#006967]" />
              ) : (
                <EyeOff className="w-4 h-4 text-slate-400" />
              )}
              <span className="text-xs font-bold text-slate-800">عرض العملة على شاشة التلفزيون</span>
            </div>
            <button
              type="button"
              onClick={() => setFormData({ ...formData, enabled: !formData.enabled })}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                formData.enabled ? 'bg-[#00d2be]' : 'bg-slate-300'
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
                  formData.enabled ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          {/* Actions */}
          <div className="pt-3 flex items-center justify-end gap-2 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="fin-btn-silver px-4 py-2 text-xs font-bold rounded-xl cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              className="fin-btn-gold px-5 py-2 text-xs font-black rounded-xl cursor-pointer flex items-center gap-1.5"
            >
              <Check className="w-4 h-4" />
              <span>حفظ التعديلات</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
