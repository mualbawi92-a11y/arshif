import React, { useState } from 'react';
import { ShopInfo, UsdRateData, CurrencyItem } from '../types';
import { formatIQD, formatNumber, getCurrentDateArabic, getCurrentTimeArabic } from '../utils/formatters';
import { Share2, Printer, Copy, Check, Building2, PhoneCall, Calendar, X } from 'lucide-react';
import { FlagIcon } from './Flags';

interface PosterExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  shopInfo: ShopInfo;
  usdData: UsdRateData;
  currencies: CurrencyItem[];
}

export const PosterExportModal: React.FC<PosterExportModalProps> = ({
  isOpen,
  onClose,
  shopInfo,
  usdData,
  currencies,
}) => {
  const [copiedText, setCopiedText] = useState<boolean>(false);

  if (!isOpen) return null;

  const enabledCurrencies = currencies.filter((c) => c.enabled);
  const currentDate = getCurrentDateArabic();
  const currentTime = getCurrentTimeArabic();

  // Generate WhatsApp/Telegram channel text report
  const generateTextReport = (): string => {
    let report = `📢 *${shopInfo.name}*\n`;
    report += `🗓️ ${currentDate} | ⏰ ${currentTime}\n`;
    report += `------------------------------------\n`;
    report += `🇺🇸 *أسعار صرف الدولار مقابل الدينار:* \n`;
    report += `• 🟢 الشراء (نشتري منك): ${formatIQD(usdData.buy100)} / $100\n`;
    report += `• 🔴 البيع (نبيع لك): ${formatIQD(usdData.sell100)} / $100\n\n`;

    if (enabledCurrencies.length > 0) {
      report += `🌍 *أسعار العملات الأجنبية والمعادن:* \n`;
      enabledCurrencies.forEach((c) => {
        report += `${c.flag} *${c.nameAr} (${c.code})*: شراء ${formatNumber(c.buyPrice)} | بيع ${formatNumber(c.sellPrice)} IQD (${c.unitNameAr || 'وحدة'})\n`;
      });
    }

    report += `\n------------------------------------\n`;
    report += `📞 التواصل: ${shopInfo.phone}\n`;
    report += `📍 الموقع: ${shopInfo.location}\n`;
    report += `⚠️ الأسعار متغيرة بحسب حركات البورصة.`;

    return report;
  };

  const handleCopyText = () => {
    navigator.clipboard.writeText(generateTextReport());
    setCopiedText(true);
    setTimeout(() => setCopiedText(false), 2000);
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4 overflow-y-auto dir-rtl">
      <div className="bg-white border border-slate-200 rounded-2xl max-w-2xl w-full shadow-2xl space-y-0 my-6 overflow-hidden flex flex-col max-h-[90vh]">
        
        {/* Header */}
        <div className="bg-[#0f172a] text-white px-6 py-4 flex items-center justify-between shrink-0 no-print">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-400">
              <Share2 className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-white">بوستر النشر والطباعة</h3>
              <p className="text-xs text-slate-400">تصدير بوستر احترافي للطباعة أو مشاركته لنشره على التليجرام والواتساب</p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* PRINTABLE POSTER CARD */}
        <div className="p-6 overflow-y-auto flex-1 space-y-6 bg-slate-50">
          <div id="printable-poster" className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-6 text-slate-900 relative overflow-hidden">
            
            {/* Header Branding */}
            <div className="text-center border-b border-slate-200 pb-4 space-y-2">
              <div className="w-12 h-12 rounded-xl bg-[#008751] text-white flex items-center justify-center mx-auto shadow-xs">
                <Building2 className="w-7 h-7" />
              </div>
              <h1 className="text-2xl font-black text-[#0f172a]">{shopInfo.name}</h1>
              <p className="text-xs font-bold text-emerald-700">{shopInfo.subTitle}</p>
              
              <div className="flex items-center justify-center gap-4 text-xs font-mono text-slate-500 pt-1">
                <span className="flex items-center gap-1 font-bold">
                  <Calendar className="w-3.5 h-3.5 text-slate-400" />
                  {currentDate}
                </span>
                <span>•</span>
                <span className="font-bold">{currentTime}</span>
              </div>
            </div>

            {/* Main USD Box */}
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
              <div className="text-center">
                <span className="text-sm font-black text-[#0f172a]">🇺🇸 سعر صرف الدولار الأمريكي (USD / IQD)</span>
              </div>

              <div className="grid grid-cols-2 gap-4 text-center">
                <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200">
                  <span className="text-xs font-bold text-[#008751] block">الشراء (نشتري منك)</span>
                  <span className="text-2xl sm:text-3xl font-black font-mono text-[#008751] block mt-1">
                    {formatIQD(usdData.buy100)}
                  </span>
                  <span className="text-[10px] text-slate-500 font-bold">لكل 100 دولار</span>
                </div>

                <div className="p-4 rounded-xl bg-red-50 border border-red-200">
                  <span className="text-xs font-bold text-[#dc2626] block">البيع (نبيع لك)</span>
                  <span className="text-2xl sm:text-3xl font-black font-mono text-[#dc2626] block mt-1">
                    {formatIQD(usdData.sell100)}
                  </span>
                  <span className="text-[10px] text-slate-500 font-bold">لكل 100 دولار</span>
                </div>
              </div>
            </div>

            {/* Foreign Currencies List */}
            {enabledCurrencies.length > 0 && (
              <div className="space-y-3">
                <h4 className="text-xs font-black text-slate-800 border-r-2 border-[#008751] pr-2">
                  أسعار العملات الأجنبية والمعادن المعتمدة:
                </h4>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  {enabledCurrencies.map((c) => (
                    <div key={c.id} className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <FlagIcon code={c.code} flagEmoji={c.flag} className="w-6 h-4.5 rounded shadow-2xs shrink-0" />
                        <span className="font-bold text-slate-800">{c.nameAr}</span>
                      </div>

                      <div className="font-mono text-[11px] font-bold">
                        <span className="text-[#008751]">{formatNumber(c.buyPrice)}</span>
                        <span className="text-slate-400 mx-1">|</span>
                        <span className="text-[#dc2626]">{formatNumber(c.sellPrice)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Footer Contact Info */}
            <div className="pt-3 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-slate-600 font-bold">
              <span className="flex items-center gap-1">
                <PhoneCall className="w-3.5 h-3.5 text-[#008751]" />
                {shopInfo.phone}
              </span>
              <span>📍 {shopInfo.location}</span>
            </div>

          </div>
        </div>

        {/* Modal Bottom Actions */}
        <div className="bg-slate-50 px-6 py-4 border-t border-slate-200 flex items-center justify-between shrink-0 no-print">
          <button
            onClick={handleCopyText}
            className="px-4 py-2 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 font-bold text-xs flex items-center gap-2 shadow-2xs"
          >
            {copiedText ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
            <span>{copiedText ? 'تم النسخ!' : 'نسخ النص'}</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              onClick={handlePrint}
              className="px-5 py-2 rounded-xl bg-[#008751] hover:bg-emerald-700 text-white font-bold text-xs flex items-center gap-2 shadow-xs"
            >
              <Printer className="w-4 h-4" />
              <span>طباعة البوستر</span>
            </button>

            <button
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 font-bold text-xs"
            >
              إغلاق
            </button>
          </div>
        </div>

      </div>
    </div>
  );
};
