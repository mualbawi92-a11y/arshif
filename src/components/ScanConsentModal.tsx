import React, { useEffect, useState } from 'react';
import { Scan, ShieldCheck, CheckCircle, X, Monitor, Layers } from 'lucide-react';
import { LocalScannerDevice } from '../services/scannerBridge';

interface ScanConsentModalProps {
  isOpen: boolean;
  computerName?: string;
  scanners: LocalScannerDevice[];
  selectedScannerId: string;
  dpi: number;
  colorMode: 'color' | 'grayscale' | 'bw';
  duplex?: boolean;
  outputLabel?: string;
  onSelectScanner?: (scannerId: string) => void;
  onCancel: () => void;
  onApprove: (approvedScannerId: string, approvedDuplex: boolean) => void;
}

export const ScanConsentModal: React.FC<ScanConsentModalProps> = ({
  isOpen,
  computerName,
  scanners,
  selectedScannerId,
  dpi,
  colorMode,
  duplex = false,
  outputLabel = 'تحويل الصفحات إلى PDF وحفظها في الأرشيف المركزي',
  onSelectScanner,
  onCancel,
  onApprove,
}) => {
  const [activeScannerId, setActiveScannerId] = useState(selectedScannerId);
  const [useDuplex, setUseDuplex] = useState(duplex);

  useEffect(() => {
    if (isOpen) {
      const initialId =
        (selectedScannerId && scanners.some((s) => s.id === selectedScannerId)
          ? selectedScannerId
          : scanners[0]?.id) || '';
      setActiveScannerId(initialId);
      setUseDuplex(duplex);
    }
  }, [isOpen, selectedScannerId, scanners, duplex]);

  if (!isOpen) return null;

  const chosenScanner =
    scanners.find((s) => s.id === activeScannerId) || scanners[0];

  const colorModeLabel =
    colorMode === 'color'
      ? 'ملون (Color)'
      : colorMode === 'grayscale'
      ? 'تدرج رمادي'
      : 'أبيض وأسود';

  return (
    <div className="fixed inset-0 z-[70] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div
        dir="rtl"
        className="w-full max-w-lg rounded-2xl bg-[#0f172a] border border-slate-700 shadow-2xl overflow-hidden text-right"
      >
        <div className="p-4 border-b border-slate-800 bg-[#1e293b] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center">
              <ShieldCheck className="w-5 h-5 text-amber-400" />
            </div>
            <div>
              <h3 className="text-sm font-black text-white">
                موافقة المستخدم قبل تشغيل السكنر
              </h3>
              <p className="text-[11px] text-slate-400">
                سيقوم الموقع بإرسال أمر مسح إلى خدمة Windows المحلية على حاسوبك
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onCancel}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs">
          <div className="p-3 rounded-xl bg-[#0a121e] border border-slate-800 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-emerald-400 font-bold">
              <Monitor className="w-4 h-4 shrink-0" />
              <span>الحاسوب المتصل: {computerName || 'جهاز المستخدم المحلي'}</span>
            </div>
            <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 text-[10px] font-bold">
              WIA / TWAIN متصل
            </span>
          </div>

          {scanners.length > 0 && (
            <div className="space-y-1.5">
              <label className="block font-bold text-slate-300">
                جهاز السكنر المثبت على حاسوبك:
              </label>
              <select
                value={activeScannerId}
                onChange={(e) => {
                  setActiveScannerId(e.target.value);
                  onSelectScanner?.(e.target.value);
                }}
                className="w-full px-3 py-2.5 rounded-xl bg-[#142238] border border-slate-700 text-xs text-white focus:outline-none focus:border-amber-500"
              >
                {scanners.map((sc) => (
                  <option key={sc.id} value={sc.id}>
                    {sc.name} [{sc.protocol || 'WIA'} ·{' '}
                    {sc.connectionType === 'Network' || sc.connectionType === 'WSD'
                      ? 'شبكة'
                      : 'USB'}
                    ]
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="p-3.5 rounded-xl bg-[#142238] border border-slate-800 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-slate-400">التعريف المستخدم:</span>
              <span className="font-bold text-amber-300">
                {chosenScanner?.protocol || 'WIA'} ({chosenScanner?.connectionType || 'USB'})
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-400">الدقة والألوان:</span>
              <span className="font-bold text-slate-100">
                {dpi} DPI · {colorModeLabel}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-400">صيغة الأرشفة:</span>
              <span className="font-bold text-emerald-300">{outputLabel}</span>
            </div>

            {(chosenScanner?.supportsDuplex || chosenScanner?.supportsFeeder || duplex) && (
              <label className="pt-2 mt-1 border-t border-slate-700/70 flex items-center justify-between cursor-pointer">
                <span className="text-slate-200 font-bold flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-amber-400" />
                  <span>سحب متعدد الصفحات / الوجهين (ADF / Duplex)</span>
                </span>
                <input
                  type="checkbox"
                  checked={useDuplex}
                  onChange={(e) => setUseDuplex(e.target.checked)}
                  className="w-4 h-4 accent-amber-500 rounded cursor-pointer"
                />
              </label>
            )}
          </div>

          <div className="p-3 rounded-xl bg-amber-950/50 border border-amber-500/35 text-amber-200 text-[11px] leading-relaxed">
            تأكد من وضع الورقة في السكنر وتشغيل الجهاز، ثم اضغط <strong>«موافقة وبدء المسح»</strong> لتشغيل السكنر واستلام الصفحات داخل صفحة الأرشفة.
          </div>
        </div>

        <div className="p-4 border-t border-slate-800 bg-[#1e293b] flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold transition"
          >
            إلغاء
          </button>

          <button
            type="button"
            disabled={!chosenScanner}
            onClick={() => onApprove(activeScannerId, useDuplex)}
            className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-black transition flex items-center gap-2 shadow-lg shadow-emerald-600/20"
          >
            <CheckCircle className="w-4 h-4" />
            <Scan className="w-4 h-4" />
            <span>موافقة وبدء المسح الآن</span>
          </button>
        </div>
      </div>
    </div>
  );
};
