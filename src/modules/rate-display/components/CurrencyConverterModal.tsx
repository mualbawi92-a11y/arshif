import React, { useState } from 'react';
import { UsdRateData, CurrencyItem } from '../types';
import { formatIQD, formatNumber } from '../utils/formatters';
import { formatAmountWithCommas, parseFormattedNumber } from '../../../utils/numberFormat';
import { Calculator, ArrowRightLeft, Copy, Check, X } from 'lucide-react';

interface CurrencyConverterModalProps {
  isOpen: boolean;
  onClose: () => void;
  usdData: UsdRateData;
  currencies: CurrencyItem[];
}

export const CurrencyConverterModal: React.FC<CurrencyConverterModalProps> = ({
  isOpen,
  onClose,
  usdData,
  currencies,
}) => {
  const [amountStr, setAmountStr] = useState<string>('100');
  const amount = parseFormattedNumber(amountStr);
  const [selectedCurrencyId, setSelectedCurrencyId] = useState<string>('usd');
  const [type, setType] = useState<'buy' | 'sell'>('buy');
  const [direction, setDirection] = useState<'foreignToIqd' | 'iqdToForeign'>('foreignToIqd');
  const [copied, setCopied] = useState<boolean>(false);

  if (!isOpen) return null;

  let ratePerOne = 0;
  let currencyName = 'دولار أمريكي';
  let currencySymbol = '$';

  if (selectedCurrencyId === 'usd') {
    const rate100 = type === 'buy' ? usdData.buy100 : usdData.sell100;
    ratePerOne = rate100 / 100;
    currencyName = 'دولار أمريكي (USD)';
    currencySymbol = '$';
  } else {
    const curr = currencies.find((c) => c.id === selectedCurrencyId);
    if (curr) {
      const price = type === 'buy' ? curr.buyPrice : curr.sellPrice;
      ratePerOne = price / (curr.unit || 1);
      currencyName = `${curr.nameAr} (${curr.code})`;
      currencySymbol = curr.flag;
    }
  }

  let resultIQD = 0;
  let resultForeign = 0;

  if (direction === 'foreignToIqd') {
    resultIQD = amount * ratePerOne;
  } else {
    resultForeign = ratePerOne > 0 ? amount / ratePerOne : 0;
  }

  const handleCopy = () => {
    const text = direction === 'foreignToIqd'
      ? `${amount} ${currencyName} (${type === 'buy' ? 'شراء' : 'بيع'}) = ${formatIQD(resultIQD)}`
      : `${formatIQD(amount)} = ${formatNumber(resultForeign)} ${currencyName}`;
    
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4 dir-rtl">
      <div className="bg-white border border-slate-200 rounded-2xl max-w-lg w-full overflow-hidden shadow-2xl flex flex-col max-h-[90vh]">
        
        {/* Header */}
        <div className="bg-[#0f172a] text-white px-6 py-4 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400">
              <Calculator className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-lg font-extrabold text-white">حاسبة التحويل المالي</h3>
              <p className="text-xs text-slate-400">حساب قيمة تحويل المبالغ فورياً أسعار البورصة</p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-5 text-xs flex-1">
          
          {/* Select Currency */}
          <div>
            <label className="font-bold text-slate-700 block mb-1.5">اختر العملة المراد تحويلها</label>
            <select
              value={selectedCurrencyId}
              onChange={(e) => setSelectedCurrencyId(e.target.value)}
              className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm font-bold text-slate-900 outline-none focus:ring-2 focus:ring-emerald-500 shadow-2xs"
            >
              <option value="usd">🇺🇸 الدولار الأمريكي (USD)</option>
              {currencies.filter((c) => c.enabled).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.flag} {c.nameAr} ({c.code})
                </option>
              ))}
            </select>
          </div>

          {/* Type: Buy or Sell */}
          <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-xl border border-slate-200">
            <button
              onClick={() => setType('buy')}
              className={`py-2.5 rounded-lg font-bold transition flex items-center justify-center gap-1 ${
                type === 'buy'
                  ? 'bg-[#008751] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <span>شراء (المكتب يشتري منك)</span>
            </button>

            <button
              onClick={() => setType('sell')}
              className={`py-2.5 rounded-lg font-bold transition flex items-center justify-center gap-1 ${
                type === 'sell'
                  ? 'bg-[#dc2626] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <span>بيع (المكتب يبيع لك)</span>
            </button>
          </div>

          {/* Direction switcher */}
          <div className="flex items-center justify-between text-xs font-bold text-slate-600">
            <span>اتجاه العملية:</span>
            <button
              onClick={() => setDirection(direction === 'foreignToIqd' ? 'iqdToForeign' : 'foreignToIqd')}
              className="px-3 py-1.5 rounded-lg bg-slate-100 border border-slate-300 hover:bg-slate-200 text-slate-800 flex items-center gap-1 transition"
            >
              <ArrowRightLeft className="w-3.5 h-3.5 text-emerald-600" />
              <span>{direction === 'foreignToIqd' ? 'من العملة الأجنبية إلى الدينار' : 'من الدينار العراقي إلى العملة'}</span>
            </button>
          </div>

          {/* Amount Input */}
          <div>
            <label className="font-bold text-slate-700 block mb-1.5">
              المبلغ المراد تحويله ({direction === 'foreignToIqd' ? currencyName : 'دينار عراقي'})
            </label>
            <input
              type="text"
              inputMode="decimal"
              value={amountStr}
              onChange={(e) => setAmountStr(formatAmountWithCommas(e.target.value))}
              placeholder="0"
              className="w-full bg-slate-50 border-2 border-emerald-500/50 rounded-xl px-4 py-3 text-2xl font-black font-mono text-emerald-700 outline-none shadow-2xs text-left dir-ltr"
            />
          </div>

          {/* Result Card */}
          <div className="p-5 rounded-2xl bg-emerald-50/50 border border-emerald-200 shadow-2xs space-y-1 text-center">
            <span className="text-xs font-bold text-slate-500 block">النتيجة الإجمالية</span>
            
            {direction === 'foreignToIqd' ? (
              <div>
                <div className="text-3xl font-black text-[#008751] font-mono">
                  {formatIQD(resultIQD)}
                </div>
                <div className="text-xs text-slate-500 mt-1 font-mono">
                  سعر الصرف المعتمد: {formatNumber(ratePerOne * (selectedCurrencyId === 'usd' ? 100 : 1))} IQD
                </div>
              </div>
            ) : (
              <div>
                <div className="text-3xl font-black text-emerald-700 font-mono">
                  {formatNumber(resultForeign)} {currencySymbol}
                </div>
                <div className="text-xs text-slate-500 mt-1 font-mono">
                  سعر الصرف المعتمد: {formatNumber(ratePerOne * (selectedCurrencyId === 'usd' ? 100 : 1))} IQD
                </div>
              </div>
            )}
          </div>

        </div>

        {/* Footer */}
        <div className="bg-slate-50 px-6 py-4 border-t border-slate-200 flex items-center justify-between shrink-0">
          <button
            onClick={handleCopy}
            className="px-4 py-2 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 font-bold text-xs flex items-center gap-2 shadow-2xs"
          >
            {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
            <span>{copied ? 'تم النسخ!' : 'نسخ النتيجة'}</span>
          </button>

          <button
            onClick={onClose}
            className="px-6 py-2 rounded-xl bg-[#0f172a] hover:bg-slate-800 text-white font-bold text-xs shadow-xs"
          >
            إغلاق
          </button>
        </div>

      </div>
    </div>
  );
};
