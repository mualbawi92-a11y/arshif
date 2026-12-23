import React, { useState, useEffect } from 'react';
import { X, Save, DollarSign, Globe } from 'lucide-react';
import { UsdRateData, CurrencyItem } from '../types';
import { formatPreciseNumber } from '../utils/formatters';
import { formatAmountWithCommas, parseFormattedNumber } from '../../../utils/numberFormat';

interface QuickEditModalProps {
  isOpen: boolean;
  onClose: () => void;
  usdData: UsdRateData;
  setUsdData: React.Dispatch<React.SetStateAction<UsdRateData>>;
  currencies: CurrencyItem[];
  setCurrencies: React.Dispatch<React.SetStateAction<CurrencyItem[]>>;
  onSaveSuccess: (
    msg?: string,
    dataOverride?: {
      usdData?: UsdRateData;
      currencies?: CurrencyItem[];
    }
  ) => void;
}

export const QuickEditModal: React.FC<QuickEditModalProps> = ({
  isOpen,
  onClose,
  usdData,
  setUsdData,
  currencies,
  setCurrencies,
  onSaveSuccess,
}) => {
  const [buy100Str, setBuy100Str] = useState<string>(() => (usdData.buy100 ? formatAmountWithCommas(usdData.buy100) : ''));
  const [sell100Str, setSell100Str] = useState<string>(() => (usdData.sell100 ? formatAmountWithCommas(usdData.sell100) : ''));
  const [localCurrencies, setLocalCurrencies] = useState<CurrencyItem[]>([]);
  const [drafts, setDrafts] = useState<Record<string, string>>({});

  // Only initialize local modal state when the modal actually opens
  useEffect(() => {
    if (isOpen) {
      setBuy100Str(usdData.buy100 ? formatAmountWithCommas(usdData.buy100) : '');
      setSell100Str(usdData.sell100 ? formatAmountWithCommas(usdData.sell100) : '');
      setLocalCurrencies(JSON.parse(JSON.stringify(currencies)));
      setDrafts({});
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleCurrencyChange = (id: string, field: 'buyPrice' | 'sellPrice', rawStr: string) => {
    const formatted = formatAmountWithCommas(rawStr);
    setDrafts((prev) => ({ ...prev, [`${id}_${field}`]: formatted }));
    const numVal = parseFormattedNumber(formatted);
    setLocalCurrencies((prev) =>
      prev.map((c) => (c.id === id ? { ...c, [field]: numVal } : c))
    );
  };

  const handleSave = () => {
    const updatedUsd = {
      ...usdData,
      buy100: parseFormattedNumber(buy100Str),
      sell100: parseFormattedNumber(sell100Str),
    };
    setUsdData(updatedUsd);
    setCurrencies(localCurrencies);
    onSaveSuccess('تم حفظ وتحديث أسعار الصرف بنجاح وبثها للشاشة!', {
      usdData: updatedUsd,
      currencies: localCurrencies,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4 dir-rtl animate-fadeIn">
      <div className="fin-window rounded-2xl shadow-xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[90vh]">
        
        {/* Modal Header */}
        <div className="fin-window-header text-white px-6 py-4 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="fin-header-badge w-9 h-9 rounded-xl flex items-center justify-center">
              <DollarSign className="w-5 h-5" />
            </div>
            <h2 className="text-lg font-black text-white">التعديل السريع لأسعار الصرف والعملات</h2>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg bg-white/10 text-white hover:bg-white/20 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Content */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1 bg-white">
          
          {/* USD Rates Section */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
            <h3 className="text-sm font-extrabold text-slate-800 mb-3 flex items-center gap-2">
              <DollarSign className="w-4 h-4 text-emerald-600" />
              <span>سعر الدولار الأمريكي (لكل 100$)</span>
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  سعر الشراء (دينار)
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={buy100Str}
                  onChange={(e) => setBuy100Str(formatAmountWithCommas(e.target.value))}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl font-bold font-mono text-slate-900 focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 text-left dir-ltr text-base shadow-2xs"
                  placeholder="154,000"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  سعر البيع (دينار)
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={sell100Str}
                  onChange={(e) => setSell100Str(formatAmountWithCommas(e.target.value))}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl font-bold font-mono text-slate-900 focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 text-left dir-ltr text-base shadow-2xs"
                  placeholder="154,500"
                />
              </div>

            </div>
          </div>

          {/* Foreign Currencies Section */}
          <div>
            <h3 className="text-sm font-extrabold text-slate-800 mb-3 flex items-center gap-2">
              <Globe className="w-4 h-4 text-emerald-600" />
              <span>أسعار العملات الأجنبية</span>
            </h3>
            
            <div className="space-y-3">
              {localCurrencies.map((c) => (
                <div key={c.id} className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex flex-col sm:flex-row items-center justify-between gap-3 shadow-2xs">
                  <div className="flex items-center gap-2 w-full sm:w-auto">
                    <span className="text-xl">{c.flag}</span>
                    <span className="font-bold text-sm text-slate-800">{c.nameAr}</span>
                    <span className="text-xs text-slate-500 font-mono">({c.code})</span>
                  </div>

                  <div className="grid grid-cols-2 gap-3 w-full sm:w-72">
                    <div>
                      <label className="block text-[10px] font-bold text-emerald-700 mb-0.5">الشراء</label>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={drafts[`${c.id}_buyPrice`] !== undefined ? drafts[`${c.id}_buyPrice`] : (c.buyPrice ? formatPreciseNumber(c.buyPrice) : '')}
                        onChange={(e) => handleCurrencyChange(c.id, 'buyPrice', e.target.value)}
                        placeholder="مثال: 0.000000015 أو 154000"
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-bold font-mono text-slate-900 text-xs text-left dir-ltr shadow-2xs"
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-red-700 mb-0.5">البيع</label>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={drafts[`${c.id}_sellPrice`] !== undefined ? drafts[`${c.id}_sellPrice`] : (c.sellPrice ? formatPreciseNumber(c.sellPrice) : '')}
                        onChange={(e) => handleCurrencyChange(c.id, 'sellPrice', e.target.value)}
                        placeholder="مثال: 0.000000015 أو 154500"
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-bold font-mono text-slate-900 text-xs text-left dir-ltr shadow-2xs"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

        </div>

        {/* Modal Footer */}
        <div className="fin-footer-bar px-6 py-4 flex items-center justify-between shrink-0">
          <button
            onClick={onClose}
            className="fin-btn-silver px-4 py-2 rounded-xl text-xs font-bold cursor-pointer"
          >
            إلغاء
          </button>
          <button
            onClick={handleSave}
            className="fin-btn-gold px-5 py-2.5 rounded-xl font-black text-sm flex items-center gap-2 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>حفظ الأسعار والتحديث</span>
          </button>
        </div>

      </div>
    </div>
  );
};
