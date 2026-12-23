import React, { useState } from 'react';
import {
  X,
  Monitor,
  Download,
  Copy,
  Check,
  RefreshCw,
  ExternalLink,
  AlertCircle,
  CheckCircle,
  Terminal,
  ShieldCheck,
} from 'lucide-react';
import { LocalBridgeStatus, ScannerBridgeService } from '../services/scannerBridge';

interface WindowsBridgeSetupModalProps {
  isOpen: boolean;
  onClose: () => void;
  bridgeStatus: LocalBridgeStatus;
  onRefreshConnection: (interactivePermission?: boolean) => Promise<LocalBridgeStatus>;
}

export const WindowsBridgeSetupModal: React.FC<WindowsBridgeSetupModalProps> = ({
  isOpen,
  onClose,
  bridgeStatus,
  onRefreshConnection,
}) => {
  const [isChecking, setIsChecking] = useState(false);
  const [copiedCmd, setCopiedCmd] = useState(false);
  const [diagMessage, setDiagMessage] = useState('');
  const [diagKind, setDiagKind] = useState<'none' | 'error' | 'success' | 'warning'>('none');

  if (!isOpen) return null;

  const isInIframe = ScannerBridgeService.isRunningInIframe();
  const quickCommand = ScannerBridgeService.getQuickInstallCommand();

  const handleCopyCommand = async () => {
    try {
      await navigator.clipboard.writeText(quickCommand);
      setCopiedCmd(true);
      setTimeout(() => setCopiedCmd(false), 3000);
    } catch {
      // Fallback copy via temporary textarea
      try {
        const ta = document.createElement('textarea');
        ta.value = quickCommand;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        setCopiedCmd(true);
        setTimeout(() => setCopiedCmd(false), 3000);
      } catch {}
    }
  };

  const handleTestConnection = async () => {
    setIsChecking(true);
    setDiagMessage('');
    setDiagKind('none');
    try {
      const st = await onRefreshConnection(true);
      if (st.connected) {
        if (st.scanners.length > 0) {
          setDiagKind('success');
          setDiagMessage(
            `تم الاتصال بنجاح بحاسوب (${st.computerName}) وجلب ${st.scanners.length} جهاز سكنر WIA/TWAIN.`
          );
        } else {
          setDiagKind('warning');
          setDiagMessage(
            `تم الاتصال بالخدمة على حاسوب (${st.computerName}) ولكن نظام Windows لم يُبلغ عن أجهزة سكنر WIA/TWAIN نشطة — تأكد من توصيل السكنر وتثبيت تعريف WIA/TWAIN الخاص بالشركة المصنعة وتشغيل خدمة (Windows Image Acquisition).`
          );
        }
      } else if (st.diagnostics?.isInIframe) {
        setDiagKind('error');
        setDiagMessage(
          'الموقع مفتوح حالياً داخل إطار معاينة يقيد إذن الشبكة المحلية (127.0.0.1). اضغط «فتح النظام في تبويب متصفح مستقل» أعلاه ثم أعد الفحص.'
        );
      } else if (st.diagnostics?.localNetworkPermission === 'denied') {
        setDiagKind('error');
        setDiagMessage(
          'تم حظر إذن «الشبكة المحلية / Local network access» في المتصفح — اضغط أيقونة القفل/الإعدادات بجانب رابط الموقع في الأعلى وفعّل «السماح / Allow» للشبكة المحلية ثم أعد الضغط على «فحص الاتصال الآن».'
        );
      } else {
        setDiagKind('error');
        setDiagMessage(
          'تعذر الاتصال بالخدمة المحلية على المنفذ 18624: تأكد أولاً من تشغيل المثبّت المحدّث (v10) حتى يظهر [SUCCESS] في نافذة CMD (وإذا ظهر تنبيه ScanGear سابقاً أغلقه وأعد تشغيل المثبّت الجديد)، ثم اضغط «فحص الاتصال الآن» ووافق على إذن المتصفح (Allow) إن ظهر.'
        );
      }
    } finally {
      setIsChecking(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm overflow-y-auto no-print">
      <div className="w-full max-w-2xl rounded-2xl bg-[#0f172a] border border-slate-700 shadow-2xl overflow-hidden text-slate-100 text-right">
        {/* Header */}
        <div className="p-5 border-b border-slate-800 bg-[#1e293b] flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/20 text-amber-400 border border-amber-500/40 flex items-center justify-center">
              <Monitor className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">
                ربط وتشغيل خدمة السكنر المحلية في Windows (WIA / TWAIN)
              </h2>
              <p className="text-xs text-slate-400">
                تعمل في خلفية حاسوب الموظف بدون صلاحيات مسؤول (Admin) وتُظهر جميع السكنرات المثبتة داخل الموقع
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[82vh] overflow-y-auto">
          {/* تنبيه إطار المعاينة */}
          {isInIframe && (
            <div className="p-3.5 rounded-xl bg-amber-950/60 border border-amber-500/40 text-amber-100 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2 leading-relaxed">
                <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <span>
                  أنت تستخدم النظام داخل إطار معاينة؛ المتصفح قد يمنع الاتصال بـ <span className="font-mono">127.0.0.1</span> أو تحميل الملفات من داخل الإطار. افتح النظام في تبويب مستقل ليعمل الربط فوراً:
                </span>
              </div>
              <a
                href={typeof window !== 'undefined' ? window.location.href : '#'}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-[11px] inline-flex items-center gap-1.5 shrink-0 transition"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>فتح النظام في تبويب متصفح مستقل</span>
              </a>
            </div>
          )}

          {/* الحالة الحالية */}
          <div className="p-3.5 rounded-xl bg-[#142238] border border-slate-800 space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-slate-300">حالة الخدمة المحلية على هذه الحاسبة:</span>
              {bridgeStatus.connected ? (
                <span className="px-2.5 py-0.5 rounded-lg bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-bold">
                  متصلة ({bridgeStatus.computerName})
                </span>
              ) : (
                <span className="px-2.5 py-0.5 rounded-lg bg-rose-500/20 text-rose-300 border border-rose-500/40 font-bold">
                  غير متصلة على هذه الحاسبة
                </span>
              )}
            </div>

            {bridgeStatus.connected && bridgeStatus.scanners.length > 0 && (
              <div className="pt-2 border-t border-slate-800 space-y-1.5">
                <span className="text-[11px] text-emerald-300 font-bold block">
                  الأجهزة المعرّفة والمستعدة للمسح الآن:
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {bridgeStatus.scanners.map((sc) => (
                    <span
                      key={sc.id}
                      className="px-2.5 py-1 rounded-lg bg-[#0a121e] border border-emerald-500/30 text-white text-[11px] font-bold"
                    >
                      {sc.name} ({sc.protocol || 'WIA'} ·{' '}
                      {sc.connectionType === 'Network' || sc.connectionType === 'WSD' ? 'شبكة' : 'USB'})
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>

          {diagMessage && (
            <div
              className={`p-3.5 rounded-xl border text-xs flex items-start gap-2 leading-relaxed ${
                diagKind === 'success'
                  ? 'bg-emerald-950/70 border-emerald-500/40 text-emerald-200'
                  : diagKind === 'warning'
                  ? 'bg-amber-950/70 border-amber-500/40 text-amber-200'
                  : 'bg-rose-950/70 border-rose-500/40 text-rose-200'
              }`}
            >
              {diagKind === 'success' ? (
                <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <span>{diagMessage}</span>
            </div>
          )}

          {/* الطريقة الأولى: التشغيل الفوري عبر PowerShell (مضمونة ولا يحجبها المتصفح) */}
          <div className="p-4 rounded-xl bg-[#142238] border border-amber-500/30 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-amber-300">
                <Terminal className="w-4 h-4" />
                <span>الطريقة السريعة (موصى بها — لا يحجبها متصفح Chrome):</span>
              </div>
              <button
                type="button"
                onClick={() => void handleCopyCommand()}
                className="px-3 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-[11px] inline-flex items-center gap-1 transition"
              >
                {copiedCmd ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedCmd ? 'تم النسخ!' : 'نسخ الأمر'}</span>
              </button>
            </div>
            <p className="text-[11px] text-slate-300 leading-relaxed">
              انسخ الأمر التالي ثم افتح <strong className="text-white">PowerShell</strong> على حاسوبك والصقه واضغط Enter ليتم تشغيل خدمة السكنر المحلية خلال ثوانٍ:
            </p>
            <div
              dir="ltr"
              className="p-2.5 rounded-lg bg-[#0a121e] border border-slate-700 font-mono text-[11px] text-emerald-300 select-all break-all"
            >
              {quickCommand}
            </div>
          </div>

          {/* الطريقة الثانية: تحميل المثبت المباشر */}
          <div className="p-4 rounded-xl bg-[#142238] border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="text-xs font-bold text-white">
                أو تحميل المثبّت التلقائي (.bat):
              </div>
              <p className="text-[11px] text-slate-400">
                حمّل الملف وشغّله مرة واحدة على حاسوبك؛ سيعمل تلقائياً مع إقلاع Windows مستقبلاً.
              </p>
            </div>
            <button
              type="button"
              onClick={() => ScannerBridgeService.downloadWindowsBridgeScript()}
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-amber-300 font-bold text-xs inline-flex items-center gap-1.5 shrink-0 transition"
            >
              <Download className="w-4 h-4" />
              <span>تحميل المثبّت (.bat)</span>
            </button>
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-slate-800 bg-[#1e293b] flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold transition"
          >
            إغلاق
          </button>

          <button
            type="button"
            disabled={isChecking}
            onClick={() => void handleTestConnection()}
            className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs inline-flex items-center gap-2 transition disabled:opacity-60"
          >
            {isChecking ? (
              <RefreshCw className="w-4 h-4 animate-spin" />
            ) : (
              <ShieldCheck className="w-4 h-4" />
            )}
            <span>{isChecking ? 'جاري الفحص...' : 'فحص الاتصال الآن وجلب أجهزة السكنر'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
