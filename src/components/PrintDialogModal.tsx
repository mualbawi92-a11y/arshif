import React, { useState, useEffect } from 'react';
import {
  Printer,
  X,
  RefreshCw,
  CheckCircle,
  AlertCircle,
  Loader2,
  Monitor,
  SlidersHorizontal,
} from 'lucide-react';
import { ArchiveStorage } from '../services/storage';
import { ScannerBridgeService } from '../services/scannerBridge';
import { useAutoDevices } from '../services/deviceAutoManager';

interface PrintDialogModalProps {
  isOpen: boolean;
  onClose: () => void;
  pages: string[];
  documentTitle?: string;
  onBrowserPrintFallback?: () => void;
  onPrinted?: (printerName: string) => void;
}

export const PrintDialogModal: React.FC<PrintDialogModalProps> = ({
  isOpen,
  onClose,
  pages,
  documentTitle = 'مستند الأرشفة الإلكترونية',
  onBrowserPrintFallback,
  onPrinted,
}) => {
  const { bridgeStatus, isChecking: isLoading, refreshDevices } = useAutoDevices();
  const [selectedPrinter, setSelectedPrinter] = useState('');
  const [copies, setCopies] = useState(1);
  const [isPrinting, setIsPrinting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    const saved = ArchiveStorage.getDeviceSettings();
    if (bridgeStatus.connected && bridgeStatus.printers.length > 0) {
      const preferred =
        bridgeStatus.printers.find((p) => p.name === saved.defaultPrinterName) ||
        bridgeStatus.printers.find((p) => p.isDefault) ||
        bridgeStatus.printers[0];
      setSelectedPrinter(preferred.name);
    }
  }, [bridgeStatus]);

  const loadPrinters = async (promptPermission: boolean = false) => {
    setErrorMessage('');
    await refreshDevices(promptPermission);
  };

  useEffect(() => {
    if (isOpen && !bridgeStatus.connected) {
      void loadPrinters(false);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handlePrintSelected = async (useNativeWindowsDialog: boolean = false) => {
    if (pages.length === 0) return;
    setIsPrinting(true);
    setErrorMessage('');
    try {
      const res = await ScannerBridgeService.printPagesToLocalPrinter(
        pages,
        selectedPrinter || undefined,
        bridgeStatus,
        {
          showDialog: useNativeWindowsDialog,
          copies,
        }
      );

      if (res.cancelled) {
        setIsPrinting(false);
        return;
      }

      if (selectedPrinter) {
        const saved = ArchiveStorage.getDeviceSettings();
        ArchiveStorage.saveDeviceSettings({
          ...saved,
          defaultPrinterName: res.printer || selectedPrinter,
        });
      }

      onPrinted?.(res.printer || selectedPrinter || 'طابعة Windows');
      onClose();
    } catch (err: any) {
      setErrorMessage(err?.message || 'تعذر تنفيذ الطباعة عبر الطابعة المحددة');
    } finally {
      setIsPrinting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm no-print">
      <div className="w-full max-w-xl rounded-2xl bg-[#0f172a] border border-slate-700 shadow-2xl overflow-hidden text-slate-100 text-right">
        {/* Header */}
        <div className="p-4 border-b border-slate-800 bg-[#1e293b] flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-500/20 text-amber-400 border border-amber-500/40 flex items-center justify-center">
              <Printer className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">اختيار طابعة Windows المحلية</h3>
              <p className="text-[11px] text-slate-400">
                {documentTitle} ({pages.length} صفحة)
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-[#0a121e] border border-slate-800 text-xs">
            <div className="flex items-center gap-2">
              <Monitor className="w-4 h-4 text-amber-400" />
              {bridgeStatus.connected ? (
                <span className="text-emerald-400 font-bold">
                  الحاسوب المتصل: {bridgeStatus.computerName} ({bridgeStatus.printers.length} طابعة)
                </span>
              ) : (
                <span className="text-amber-300 font-bold">
                  استخدم نافذة طباعة المتصفح لإظهار جميع طابعات ويندوز المثبتة على حاسوبك
                </span>
              )}
            </div>

            <button
              type="button"
              disabled={isLoading}
              onClick={() => void loadPrinters(true)}
              className="px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-bold flex items-center gap-1"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              <span>تحديث الطابعات</span>
            </button>
          </div>

          {errorMessage && (
            <div className="p-3 rounded-xl bg-rose-950/80 border border-rose-500/40 text-rose-200 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          {bridgeStatus.connected && bridgeStatus.printers.length > 0 ? (
            <div className="space-y-3">
              <label className="block text-xs font-bold text-slate-300">
                اختر الطابعة المثبتة على حاسوبك:
              </label>

              <div className="max-h-56 overflow-y-auto space-y-2 pr-1">
                {bridgeStatus.printers.map((pr) => {
                  const isSelected = selectedPrinter === pr.name;
                  return (
                    <button
                      key={pr.name}
                      type="button"
                      onClick={() => setSelectedPrinter(pr.name)}
                      className={`w-full p-3 rounded-xl border text-right transition flex items-center justify-between gap-2 ${
                        isSelected
                          ? 'bg-[#1e3252] border-amber-400 ring-1 ring-amber-400/40'
                          : 'bg-[#0a121e] border-slate-800 hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Printer
                          className={`w-4 h-4 shrink-0 ${
                            isSelected ? 'text-amber-400' : 'text-slate-400'
                          }`}
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-white truncate">{pr.name}</div>
                          <div className="text-[11px] text-slate-400 truncate">
                            {pr.network ? 'طابعة شبكة (Network)' : 'طابعة محلية (USB / Local)'}
                            {pr.driverName ? ` · ${pr.driverName}` : ''}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {pr.isDefault && (
                          <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-bold border border-emerald-500/30">
                            افتراضية
                          </span>
                        )}
                        {isSelected && <CheckCircle className="w-4 h-4 text-amber-400" />}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center justify-between gap-3 pt-1">
                <label className="text-xs font-bold text-slate-300">عدد النسخ:</label>
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={copies}
                  onChange={(e) => setCopies(Math.max(1, Number(e.target.value) || 1))}
                  className="w-24 px-3 py-1.5 rounded-lg bg-[#0a121e] border border-slate-700 text-xs text-white text-center font-mono"
                />
              </div>
            </div>
          ) : (
            <div className="p-4 rounded-xl bg-[#142238] border border-slate-800 text-xs text-slate-300 leading-relaxed">
              <p>
                المتصفح يحجب قراءة أسماء طابعات Windows مباشرةً داخل المواقع السحابية؛ اضغط على <strong>«نافذة طباعة المتصفح / النظام»</strong> أدناه لعرض جميع الطابعات المثبتة على حاسوبك والطباعة فوراً بدون تثبيت أي شيء.
              </p>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-slate-800 bg-[#1e293b] flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold transition"
          >
            إلغاء
          </button>

          <div className="flex flex-wrap items-center gap-2">
            {onBrowserPrintFallback && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onBrowserPrintFallback();
                }}
                className="px-4 py-2 rounded-xl bg-slate-700 hover:bg-slate-600 text-white text-xs font-bold transition"
              >
                نافذة طباعة المتصفح / النظام
              </button>
            )}

            {bridgeStatus.connected && (
              <>
                <button
                  type="button"
                  disabled={isPrinting}
                  onClick={() => void handlePrintSelected(true)}
                  className="px-4 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-300 text-xs font-bold transition inline-flex items-center gap-1.5 disabled:opacity-60"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>فتح نافذة طابعات Windows</span>
                </button>

                <button
                  type="button"
                  disabled={isPrinting || !selectedPrinter}
                  onClick={() => void handlePrintSelected(false)}
                  className="px-5 py-2 rounded-xl bg-[#1b3a4b] hover:bg-[#234b60] border border-amber-400/30 text-white text-xs font-bold transition inline-flex items-center gap-1.5 disabled:opacity-60"
                >
                  {isPrinting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Printer className="w-4 h-4" />
                  )}
                  <span>طباعة على الطابعة المختارة</span>
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
