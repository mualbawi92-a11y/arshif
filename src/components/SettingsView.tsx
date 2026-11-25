import React, { useState, useEffect, useRef } from 'react';
import {
  Settings,
  Palette,
  Scan,
  Printer,
  Camera,
  Check,
  RefreshCw,
  ShieldCheck,
  ExternalLink,
  CheckCircle,
  AlertCircle,
  Monitor,
  Save,
  Wifi,
  Trash2,
  Download,
} from 'lucide-react';
import { AppThemeId, DeviceSettings, ScanSizeMode, ScanSourceMode } from '../types';
import { ArchiveStorage } from '../services/storage';
import { ScannerBridgeService } from '../services/scannerBridge';
import { BrowserScannerService } from '../services/browserScanner';
import { DeviceAutoManager, useAutoDevices } from '../services/deviceAutoManager';
import { SCAN_SIZE_OPTIONS } from '../services/scanCropper';
import { PrintDialogModal } from './PrintDialogModal';
import { ScanProgressBanner } from './ScanProgressBanner';
import { WindowsBridgeSetupModal } from './WindowsBridgeSetupModal';

interface SettingsViewProps {
  currentTheme: AppThemeId;
  onThemeChange: (theme: AppThemeId) => void;
}

const THEMES: Array<{
  id: AppThemeId;
  name: string;
  description: string;
  bgClass: string;
  cardClass: string;
  accentClass: string;
}> = [
  {
    id: 'midnight-gold',
    name: 'الكحلي الذهبي (الافتراضي)',
    description: 'تصميم ليلي احترافي بخلفية كحلية داكنة ولمسات ذهبية',
    bgClass: 'bg-[#0a121e]',
    cardClass: 'bg-[#142238]',
    accentClass: 'bg-amber-500',
  },
  {
    id: 'royal-blue',
    name: 'الأزرق الملكي',
    description: 'خلفية نيلية عميقة مع أزرار وأيقونات باللون الأزرق السماوي',
    bgClass: 'bg-[#070d1f]',
    cardClass: 'bg-[#111e3d]',
    accentClass: 'bg-sky-400',
  },
  {
    id: 'emerald-slate',
    name: 'الزمردي الداكن',
    description: 'مظهر داكن مريح للعين بدرجات الأخضر الزمردي الرسمي',
    bgClass: 'bg-[#071310]',
    cardClass: 'bg-[#102620]',
    accentClass: 'bg-emerald-500',
  },
  {
    id: 'classic-light',
    name: 'الوضع النهاري الفاتح',
    description: 'خلفية بيضاء ورمادية فاتحة عالية الوضوح للاستخدام الصباحي',
    bgClass: 'bg-slate-100',
    cardClass: 'bg-white',
    accentClass: 'bg-amber-600',
  },
];

export const SettingsView: React.FC<SettingsViewProps> = ({
  currentTheme,
  onThemeChange,
}) => {
  const {
    bridgeStatus,
    usbDevices,
    cameras,
    isChecking: isCheckingDevices,
    hasCompletedFirstScan,
    activeScannerLabel,
    activePrinterLabel,
    refreshDevices,
  } = useAutoDevices();

  const [settings, setSettings] = useState<DeviceSettings>(() =>
    ArchiveStorage.getDeviceSettings()
  );
  const [cameraPreviewActive, setCameraPreviewActive] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [deviceError, setDeviceError] = useState('');
  const [saveMessage, setSaveMessage] = useState('');
  const [isTestingScanner, setIsTestingScanner] = useState(false);
  const [testScannerPreview, setTestScannerPreview] = useState<string | null>(null);
  const [isPrintDialogOpen, setIsPrintDialogOpen] = useState(false);
  const [testPrintPages, setTestPrintPages] = useState<string[]>([]);
  const [isBridgeSetupOpen, setIsBridgeSetupOpen] = useState(false);

  const videoRef = useRef<HTMLVideoElement>(null);

  const stopCamera = () => {
    if (videoRef.current?.srcObject) {
      const stream = videoRef.current.srcObject as MediaStream;
      stream.getTracks().forEach((t) => t.stop());
      videoRef.current.srcObject = null;
    }
    setCameraPreviewActive(false);
  };

  useEffect(() => {
    setSettings(ArchiveStorage.getDeviceSettings());
  }, [hasCompletedFirstScan, bridgeStatus.connected, usbDevices.length, cameras.length, activeScannerLabel, activePrinterLabel]);

  useEffect(() => {
    void refreshDevices(false);
    return () => stopCamera();
  }, [refreshDevices]);

  const handleRequestBridgePermission = async () => {
    setDeviceError('');
    setSaveMessage('');
    const base = ArchiveStorage.getDeviceSettings();
    if (base.scannerCleared || base.printerCleared) {
      ArchiveStorage.saveDeviceSettings({
        ...base,
        scannerCleared: false,
        printerCleared: false,
      });
    }
    const snap = await refreshDevices(true);
    const status = snap.bridgeStatus;
    setSettings(ArchiveStorage.getDeviceSettings());

    if (status.connected) {
      setSaveMessage(
        `التعرف التلقائي نشط (${status.computerName}): تم ربط ${status.scanners.length} سكنر و ${status.printers.length} طابعة بنجاح.`
      );
    } else if (status.diagnostics?.isInIframe) {
      setDeviceError(
        'المتصفح يمنع إظهار نافذة الإذن داخل إطار المعاينة — اضغط «فتح في تبويب مستقل» ثم أعد المحاولة.'
      );
      setIsBridgeSetupOpen(true);
    } else if (status.diagnostics?.localNetworkPermission === 'denied') {
      setDeviceError(
        'تم رفض إذن الشبكة المحلية في المتصفح: اضغط على أيقونة الإعدادات/القفل بجانب رابط الموقع واجعل خيار «الشبكة المحلية / Local network access» على «سماح / Allow» ثم أعد المحاولة.'
      );
      setIsBridgeSetupOpen(true);
    } else {
      setDeviceError(
        'خدمة السكنر المحلية في Windows (WIA / TWAIN) غير متصلة على هذا الحاسوب بعد — اتبع خطوات التشغيل السريعة.'
      );
      setIsBridgeSetupOpen(true);
    }
    return status;
  };

  const handleRequestUsbPermission = async () => {
    setDeviceError('');
    setSaveMessage('');
    try {
      const dev = await BrowserScannerService.requestUsbScannerPermission(true);
      const id = BrowserScannerService.isUsbDeviceId(dev);
      const next: DeviceSettings = {
        ...settings,
        defaultScanMode: 'browser_usb',
        defaultScannerId: id,
        defaultScannerName: dev.productName || dev.manufacturerName || 'سكنر USB',
        scannerCleared: false,
      };
      setSettings(next);
      ArchiveStorage.saveDeviceSettings(next);
      await refreshDevices(false);
      setSaveMessage(`تم منح إذن المتصفح للسكنر: ${next.defaultScannerName}`);
      setTimeout(() => setSaveMessage(''), 4000);
    } catch (err: any) {
      if (err?.name === 'NotFoundError') {
        setDeviceError('لم يتم تحديد أي جهاز من نافذة المتصفح.');
      } else {
        setDeviceError(
          err?.message ||
            'تعذر فتح نافذة إذن USB في إطار المعاينة — افتح البرنامج في تبويب مستقل لمنح الأذونات.'
        );
      }
    }
  };

  const handleProbeNetworkScanner = async () => {
    setDeviceError('');
    setSaveMessage('');
    try {
      const res = await BrowserScannerService.probeNetworkEsclScanner(settings.networkScannerUrl || '');
      if (!res.ok || !res.baseUrl) {
        setDeviceError(res.error || 'تعذر الوصول لسكنر الشبكة');
        return;
      }
      const next: DeviceSettings = {
        ...settings,
        defaultScanMode: 'network_escl',
        networkScannerUrl: res.baseUrl,
        defaultScannerName: res.model || res.baseUrl,
        scannerCleared: false,
      };
      setSettings(next);
      ArchiveStorage.saveDeviceSettings(next);
      await refreshDevices(false);
      setSaveMessage(`تم الاتصال بسكنر الشبكة (${res.model || res.baseUrl}) بإذن المتصفح بنجاح.`);
      setTimeout(() => setSaveMessage(''), 4000);
    } catch (err: any) {
      setDeviceError(err?.message || 'تعذر فحص سكنر الشبكة');
    }
  };

  const handleTestCamera = async () => {
    setCameraError('');
    stopCamera();
    try {
      const targetId = settings.defaultCameraId;
      const stream = await navigator.mediaDevices.getUserMedia({
        video: targetId ? { deviceId: { exact: targetId } } : true,
      });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        setCameraPreviewActive(true);
      }

      const list = await navigator.mediaDevices.enumerateDevices();
      const videoList = list.filter((d) => d.kind === 'videoinput');
      if (videoList.length > 0 && (!settings.defaultCameraId || settings.cameraCleared)) {
        const next: DeviceSettings = {
          ...settings,
          defaultCameraId: videoList[0].deviceId,
          defaultCameraLabel: videoList[0].label || 'كاميرا المستندات',
          cameraCleared: false,
        };
        setSettings(next);
        ArchiveStorage.saveDeviceSettings(next);
      }
      await refreshDevices(false);
    } catch (err: any) {
      setCameraError(
        'تعذر الوصول للكاميرا: ' +
          (err?.message || 'يرجى السماح بإذن الكاميرا من المتصفح')
      );
    }
  };

  const handleDeleteScannerDefinition = async () => {
    setDeviceError('');
    setTestScannerPreview(null);
    await BrowserScannerService.forgetAllUsbDevices();
    const next: DeviceSettings = {
      ...settings,
      defaultScannerId: '',
      defaultScannerName: '',
      networkScannerUrl: '',
      scannerCleared: true,
    };
    setSettings(next);
    ArchiveStorage.saveDeviceSettings(next);
    DeviceAutoManager.syncFromSettings(true);
    await refreshDevices(false);
    setSaveMessage('تم حذف تعريف السكنر وإلغاء ارتباطه بالبرنامج.');
    setTimeout(() => setSaveMessage(''), 4000);
  };

  const handleDeletePrinterDefinition = async () => {
    setDeviceError('');
    const next: DeviceSettings = {
      ...settings,
      defaultPrinterName: '',
      printerCleared: true,
    };
    setSettings(next);
    ArchiveStorage.saveDeviceSettings(next);
    DeviceAutoManager.syncFromSettings(false);
    setSaveMessage('تم حذف تعريف الطابعة الافتراضية من النظام.');
    setTimeout(() => setSaveMessage(''), 4000);
  };

  const handleDeleteCameraDefinition = async () => {
    setCameraError('');
    stopCamera();
    const next: DeviceSettings = {
      ...settings,
      defaultCameraId: '',
      defaultCameraLabel: '',
      cameraCleared: true,
    };
    setSettings(next);
    ArchiveStorage.saveDeviceSettings(next);
    DeviceAutoManager.syncFromSettings(false);
    setSaveMessage('تم حذف تعريف كاميرا المستندات وإيقافها.');
    setTimeout(() => setSaveMessage(''), 4000);
  };

  const handleDeleteAllDeviceDefinitions = async () => {
    setDeviceError('');
    setCameraError('');
    setTestScannerPreview(null);
    stopCamera();
    await BrowserScannerService.forgetAllUsbDevices();
    const next: DeviceSettings = {
      ...ArchiveStorage.DEFAULT_DEVICE_SETTINGS,
      defaultDpi: settings.defaultDpi,
      defaultColorMode: settings.defaultColorMode,
      defaultDuplex: settings.defaultDuplex,
      defaultScanSize: settings.defaultScanSize,
      scannerCleared: true,
      printerCleared: true,
      cameraCleared: true,
    };
    setSettings(next);
    ArchiveStorage.saveDeviceSettings(next);
    DeviceAutoManager.syncFromSettings(true);
    await refreshDevices(false);
    setSaveMessage('تم حذف جميع تعريفات الأجهزة (السكنر والطابعة والكاميرا) بنجاح.');
    setTimeout(() => setSaveMessage(''), 4500);
  };

  const handleSaveSettings = () => {
    ArchiveStorage.saveDeviceSettings(settings);
    DeviceAutoManager.syncFromSettings(false);
    setSaveMessage('تم حفظ إعدادات الأجهزة والثيم بنجاح.');
    setTimeout(() => setSaveMessage(''), 4000);
  };

  const handleTestScanner = async () => {
    setDeviceError('');
    setSaveMessage('');
    setTestScannerPreview(null);
    setIsTestingScanner(true);
    try {
      let imgUrl = '';
      if (settings.defaultScanMode === 'network_escl') {
        imgUrl = await BrowserScannerService.scanViaNetworkEscl(
          settings.networkScannerUrl || '',
          settings.defaultDpi,
          settings.defaultColorMode
        );
      } else if (settings.defaultScanMode === 'local_pc' && bridgeStatus.connected && bridgeStatus.scanners.length > 0) {
        const target =
          bridgeStatus.scanners.find((s) => s.id === settings.defaultScannerId) ||
          bridgeStatus.scanners[0];
        imgUrl = await ScannerBridgeService.scanPageFromLocalWIA(
          target.id,
          settings.defaultDpi,
          settings.defaultColorMode,
          bridgeStatus
        );
      } else {
        let dev =
          usbDevices.find((d) => BrowserScannerService.isUsbDeviceId(d) === settings.defaultScannerId) ||
          usbDevices[0];
        if (!dev) {
          dev = await BrowserScannerService.requestUsbScannerPermission();
          await refreshDevices(false);
        }
        imgUrl = await BrowserScannerService.scanViaWebUsbDevice(
          dev,
          settings.defaultDpi,
          settings.defaultColorMode
        );
      }
      setTestScannerPreview(imgUrl);
      setSaveMessage('تم سحب الصفحة الاختبارية من السكنر بنجاح.');
    } catch (err: any) {
      setDeviceError(err?.message || 'تعذر السحب الاختباري من الجهاز المختار');
    } finally {
      setIsTestingScanner(false);
    }
  };

  const handlePrintTestPage = async () => {
    setDeviceError('');
    if (bridgeStatus.connected && bridgeStatus.printers.length > 0) {
      const canvas = document.createElement('canvas');
      canvas.width = 1240;
      canvas.height = 1754;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 4;
        ctx.strokeRect(70, 70, canvas.width - 140, canvas.height - 140);
        ctx.fillStyle = '#0f172a';
        ctx.textAlign = 'center';
        ctx.font = 'bold 42px Cairo, sans-serif';
        ctx.fillText('صفحة اختبار الطابعة — نظام الأرشفة الإلكترونية', canvas.width / 2, 260);
        ctx.font = '28px Cairo, sans-serif';
        ctx.fillText(`الحاسوب: ${bridgeStatus.computerName || 'حاسوب المستخدم'}`, canvas.width / 2, 360);
        const testImg = canvas.toDataURL('image/jpeg', 0.92);
        setTestPrintPages([testImg]);
        setIsPrintDialogOpen(true);
        return;
      }
    }
    window.print();
  };

  const isInIframe = ScannerBridgeService.isRunningInIframe();

  return (
    <div className="space-y-6 max-w-5xl mx-auto text-right">
      {/* Header */}
      <div className="no-print p-5 rounded-2xl bg-[#142238] border border-slate-800">
        <h2 className="text-lg font-bold text-white flex items-center gap-2">
          <Settings className="w-5 h-5 text-amber-400" />
          <span>إعدادات النظام والأجهزة</span>
        </h2>
        <p className="text-xs text-slate-400 mt-1">
          تخصيص المظهر وتعريف وحذف السكنر والطابعات والكاميرا حصراً من هذه الشاشة لجميع أجزاء البرنامج
        </p>
      </div>

      {/* 1. اختيار الثيم */}
      <div className="no-print p-6 rounded-2xl bg-[#142238] border border-slate-800 space-y-4">
        <div className="border-b border-slate-800 pb-3">
          <h3 className="text-xs font-bold text-amber-400 flex items-center gap-2">
            <Palette className="w-4 h-4" />
            <span>1. اختيار مظهر وثيم البرنامج:</span>
          </h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {THEMES.map((theme) => {
            const isSelected = currentTheme === theme.id;
            return (
              <button
                key={theme.id}
                type="button"
                onClick={() => onThemeChange(theme.id)}
                className={`p-4 rounded-xl border text-right transition flex flex-col justify-between gap-3 ${
                  isSelected
                    ? 'border-amber-500 ring-2 ring-amber-500/30 bg-[#0a121e]'
                    : 'border-slate-800 bg-[#0a121e]/60 hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between gap-2 w-full">
                  <div className="flex items-center gap-1.5">
                    <span className={`w-5 h-5 rounded-md border border-slate-600/40 ${theme.bgClass}`} />
                    <span className={`w-5 h-5 rounded-md border border-slate-600/40 ${theme.cardClass}`} />
                    <span className={`w-5 h-5 rounded-md ${theme.accentClass}`} />
                  </div>

                  {isSelected && (
                    <span className="w-5 h-5 rounded-full bg-amber-500 text-slate-950 flex items-center justify-center shrink-0">
                      <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                    </span>
                  )}
                </div>

                <div>
                  <div className="text-xs font-bold text-white">{theme.name}</div>
                  <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">
                    {theme.description}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. إعدادات الأجهزة (التعرف التلقائي المدمج مع البرنامج) */}
      <div className="no-print p-6 rounded-2xl bg-[#142238] border border-slate-800 space-y-6">
        <div className="border-b border-slate-800 pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h3 className="text-xs font-bold text-amber-400 flex items-center gap-2">
            <Monitor className="w-4 h-4" />
            <span>2. تعريف وحذف الأجهزة (السكنر · الطابعات · الكاميرا):</span>
          </h3>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isCheckingDevices}
              onClick={() => void refreshDevices(false)}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-bold transition flex items-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isCheckingDevices ? 'animate-spin' : ''}`} />
              <span>إعادة الفحص الآن</span>
            </button>

            <button
              type="button"
              onClick={() => void handleDeleteAllDeviceDefinitions()}
              className="px-3 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-rose-300 text-[11px] font-bold transition flex items-center gap-1.5"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>حذف جميع تعريفات الأجهزة</span>
            </button>

            {!bridgeStatus.connected && (
              <>
                <button
                  type="button"
                  disabled={isCheckingDevices}
                  onClick={handleRequestBridgePermission}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold transition flex items-center gap-1.5 disabled:opacity-60"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>طلب إذن الشبكة المحلية وفحص الأجهزة</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsBridgeSetupOpen(true)}
                  className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] font-black transition flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>تشغيل / تثبيت خدمة Windows المحلية</span>
                </button>
              </>
            )}

            {isInIframe && (
              <a
                href={typeof window !== 'undefined' ? window.location.href : '#'}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-[11px] inline-flex items-center gap-1.5"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>فتح في تبويب مستقل للأذونات</span>
              </a>
            )}
          </div>
        </div>

        {/* شريط الحالة التلقائي المدمج */}
        <div className="p-3.5 rounded-xl bg-[#0a121e] border border-slate-800 flex flex-col gap-2 text-xs">
          {bridgeStatus.connected ? (
            <div className="w-full space-y-2">
              <div className="flex items-center gap-2 text-emerald-400 font-bold">
                <CheckCircle className="w-4 h-4 shrink-0" />
                <span>
                  خدمة Windows المحلية متصلة ({bridgeStatus.computerName}):{' '}
                  {bridgeStatus.scanners.length} سكنر (WIA / TWAIN) و {bridgeStatus.printers.length} طابعة
                  {activeScannerLabel ? ` · السكنر النشط: ${activeScannerLabel}` : ''}
                  {activePrinterLabel ? ` · الطابعة الافتراضية: ${activePrinterLabel}` : ''}
                </span>
              </div>
              {bridgeStatus.scanners.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-300">
                  <span className="text-slate-400">أجهزة السكنر المثبتة على هذا الحاسوب:</span>
                  {bridgeStatus.scanners.map((sc) => (
                    <span
                      key={sc.id}
                      className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-sky-300 font-bold"
                    >
                      {sc.name} ({sc.protocol || 'WIA'})
                    </span>
                  ))}
                </div>
              )}
            </div>
          ) : isInIframe ? (
            <div className="flex items-center gap-2 text-amber-300 font-bold">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>
                التعرف التلقائي مفعّل — ملاحظة: المتصفح يقيد طلب الأذونات (USB / الكاميرا / الشبكة) داخل إطار المعاينة؛ افتح البرنامج في تبويب مستقل لتفعيل الأذونات تلقائياً.
              </span>
            </div>
          ) : (
            <div className="flex items-center gap-2 text-sky-300 font-bold">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>
                خدمة Windows المحلية (WIA / TWAIN) غير متصلة على هذا الحاسوب بعد — ثبّت الخدمة المحلية مرة واحدة ثم اضغط «طلب إذن الشبكة المحلية وفحص الأجهزة» ({activeScannerLabel ? `السكنر المكتشف: ${activeScannerLabel}` : 'جاهز للربط من أي حاسوب'}).
              </span>
            </div>
          )}
        </div>

        {deviceError && (
          <div className="p-3.5 rounded-xl bg-amber-950/70 border border-amber-500/40 text-amber-100 text-xs flex items-start gap-2 leading-relaxed">
            <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <span>{deviceError}</span>
          </div>
        )}

        {saveMessage && (
          <div className="p-3 rounded-xl bg-emerald-950/80 border border-emerald-500/40 text-emerald-300 text-xs flex items-center gap-2">
            <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{saveMessage}</span>
          </div>
        )}

        {/* شبكة إعدادات السكنر والطابعة والكاميرا */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* بطاقة إعدادات السكنر */}
          <div className="p-4 rounded-xl bg-[#0a121e] border border-slate-800 space-y-3">
            <div className="flex items-center justify-between gap-2 text-xs font-bold text-white border-b border-slate-800 pb-2.5">
              <span className="flex items-center gap-2">
                <Scan className="w-4 h-4 text-amber-400" />
                <span>إعدادات السكنر (Scanner)</span>
              </span>
              <span
                className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                  !settings.scannerCleared && (activeScannerLabel || settings.defaultScannerName || settings.networkScannerUrl)
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : 'bg-rose-500/15 text-rose-300'
                }`}
              >
                {!settings.scannerCleared && (activeScannerLabel || settings.defaultScannerName || settings.networkScannerUrl)
                  ? 'معرّف'
                  : 'غير معرّف'}
              </span>
            </div>

            <div>
              <label className="block text-[11px] text-slate-400 mb-1 font-bold">
                مصدر السحب الافتراضي:
              </label>
              <select
                value={settings.defaultScanMode}
                onChange={(e) => {
                  const next = {
                    ...settings,
                    defaultScanMode: e.target.value as ScanSourceMode,
                    scannerCleared: false,
                  };
                  setSettings(next);
                  ArchiveStorage.saveDeviceSettings(next);
                  DeviceAutoManager.syncFromSettings(false);
                }}
                className="w-full px-3 py-2 rounded-lg bg-[#142238] border border-slate-700 text-xs text-white focus:outline-none focus:border-amber-500"
              >
                <option value="local_pc">خدمة Windows المحلية (تعريفات WIA / TWAIN)</option>
                <option value="browser_usb">سكنر USB عبر إذن المتصفح (WebUSB — بدون تنصيب)</option>
                <option value="network_escl">سكنر الشبكة / Wi-Fi المباشر (eSCL / AirScan)</option>
                <option value="doc_camera">كاميرا المستندات (إذن الكاميرا في المتصفح)</option>
              </select>
            </div>

            {settings.defaultScanMode === 'browser_usb' && (
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={handleRequestUsbPermission}
                  className="w-full py-2 px-3 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs transition flex items-center justify-center gap-1.5"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>طلب إذن المتصفح لاختيار سكنر USB</span>
                </button>

                {usbDevices.length > 0 && (
                  <select
                    value={settings.scannerCleared ? '' : settings.defaultScannerId}
                    onChange={(e) => {
                      const dev = usbDevices.find(
                        (d) => BrowserScannerService.isUsbDeviceId(d) === e.target.value
                      );
                      const next = {
                        ...settings,
                        defaultScannerId: e.target.value,
                        defaultScannerName: dev?.productName || dev?.manufacturerName || 'سكنر USB',
                        scannerCleared: !e.target.value,
                      };
                      setSettings(next);
                      ArchiveStorage.saveDeviceSettings(next);
                      DeviceAutoManager.syncFromSettings(false);
                    }}
                    className="w-full px-3 py-2 rounded-lg bg-[#142238] border border-slate-700 text-xs text-white"
                  >
                    <option value="">— اختر سكنر USB لتعريفه —</option>
                    {usbDevices.map((dev) => {
                      const id = BrowserScannerService.isUsbDeviceId(dev);
                      return (
                        <option key={id} value={id}>
                          {dev.productName || dev.manufacturerName || `USB ${dev.vendorId}:${dev.productId}`}
                        </option>
                      );
                    })}
                  </select>
                )}
              </div>
            )}

            {settings.defaultScanMode === 'network_escl' && (
              <div className="space-y-2">
                <label className="block text-[11px] text-slate-400 font-bold">
                  عنوان IP سكنر الشبكة (eSCL / AirScan):
                </label>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={settings.networkScannerUrl || ''}
                    onChange={(e) => {
                      const next = {
                        ...settings,
                        networkScannerUrl: e.target.value,
                        scannerCleared: !e.target.value.trim(),
                      };
                      setSettings(next);
                      ArchiveStorage.saveDeviceSettings(next);
                    }}
                    placeholder="192.168.1.50"
                    className="flex-1 px-2.5 py-2 rounded-lg bg-[#142238] border border-slate-700 text-xs text-white font-mono"
                  />
                  <button
                    type="button"
                    onClick={handleProbeNetworkScanner}
                    className="px-3 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-bold flex items-center gap-1"
                  >
                    <Wifi className="w-3.5 h-3.5" />
                    <span>فحص</span>
                  </button>
                </div>
              </div>
            )}

            {settings.defaultScanMode === 'local_pc' && bridgeStatus.connected && (
              <div>
                <label className="block text-[11px] text-slate-400 mb-1 font-bold">
                  جهاز السكنر المعرّف على هذا الحاسوب:
                </label>
                <select
                  value={settings.scannerCleared ? '' : settings.defaultScannerId}
                  onChange={(e) => {
                    const sc = bridgeStatus.scanners.find((s) => s.id === e.target.value);
                    const next = {
                      ...settings,
                      defaultScannerId: e.target.value,
                      defaultScannerName: sc?.name || '',
                      scannerCleared: !e.target.value,
                    };
                    setSettings(next);
                    ArchiveStorage.saveDeviceSettings(next);
                    DeviceAutoManager.syncFromSettings(false);
                  }}
                  className="w-full px-3 py-2 rounded-lg bg-[#142238] border border-slate-700 text-xs text-white"
                >
                  <option value="">— اختر جهاز السكنر لتعريفه —</option>
                  {bridgeStatus.scanners.map((sc) => (
                    <option key={sc.id} value={sc.id}>
                      {sc.name} [{sc.protocol || 'WIA'} · {sc.connectionType === 'Network' || sc.connectionType === 'WSD' ? 'شبكة' : 'USB'}]
                    </option>
                  ))}
                </select>
              </div>
            )}

            {settings.defaultScanMode === 'local_pc' && !bridgeStatus.connected && (
              <div className="p-2.5 rounded-lg bg-[#142238] border border-amber-500/35 space-y-2 text-[11px]">
                <p className="text-amber-200 leading-relaxed">
                  ثبّت خدمة Windows المحلية على حاسوب الموظف لتشغيل أجهزة WIA / TWAIN من داخل المتصفح.
                </p>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    disabled={isCheckingDevices}
                    onClick={handleRequestBridgePermission}
                    className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold inline-flex items-center gap-1"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>اتصال الآن</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsBridgeSetupOpen(true)}
                    className="px-2.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-black inline-flex items-center gap-1"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>تشغيل / تثبيت</span>
                  </button>
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] text-slate-400 mb-1 font-bold">الدقة (DPI):</label>
                <select
                  value={settings.defaultDpi}
                  onChange={(e) => {
                    const next = {
                      ...settings,
                      defaultDpi: Number(e.target.value) as 150 | 300 | 600,
                    };
                    setSettings(next);
                    ArchiveStorage.saveDeviceSettings(next);
                  }}
                  className="w-full px-2.5 py-2 rounded-lg bg-[#142238] border border-slate-700 text-xs text-white focus:outline-none"
                >
                  <option value={150}>150 DPI</option>
                  <option value={300}>300 DPI</option>
                  <option value={600}>600 DPI</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] text-slate-400 mb-1 font-bold">الألوان:</label>
                <select
                  value={settings.defaultColorMode}
                  onChange={(e) => {
                    const next = {
                      ...settings,
                      defaultColorMode: e.target.value as 'color' | 'grayscale' | 'bw',
                    };
                    setSettings(next);
                    ArchiveStorage.saveDeviceSettings(next);
                  }}
                  className="w-full px-2.5 py-2 rounded-lg bg-[#142238] border border-slate-700 text-xs text-white focus:outline-none"
                >
                  <option value="color">ألوان كاملة</option>
                  <option value="grayscale">رمادي</option>
                  <option value="bw">أبيض وأسود</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] text-slate-400 mb-1 font-bold">وجه المسح الافتراضي:</label>
                <select
                  value={settings.defaultDuplex ? 'duplex' : 'simplex'}
                  onChange={(e) => {
                    const next = { ...settings, defaultDuplex: e.target.value === 'duplex' };
                    setSettings(next);
                    ArchiveStorage.saveDeviceSettings(next);
                  }}
                  className="w-full px-2.5 py-2 rounded-lg bg-[#142238] border border-slate-700 text-xs text-white focus:outline-none"
                >
                  <option value="simplex">وجه واحد (Simplex)</option>
                  <option value="duplex">وجهين (Duplex عند دعم الجهاز)</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] text-slate-400 mb-1 font-bold">أبعاد المسح الافتراضية:</label>
                <select
                  value={settings.defaultScanSize || 'auto'}
                  onChange={(e) => {
                    const next: DeviceSettings = {
                      ...settings,
                      defaultScanSize: e.target.value as ScanSizeMode,
                    };
                    setSettings(next);
                    ArchiveStorage.saveDeviceSettings(next);
                  }}
                  className="w-full px-2.5 py-2 rounded-lg bg-[#142238] border border-slate-700 text-xs text-white focus:outline-none"
                >
                  {SCAN_SIZE_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.shortLabel}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {settings.defaultScanMode !== 'doc_camera' && (
                <button
                  type="button"
                  disabled={isTestingScanner}
                  onClick={handleTestScanner}
                  className="flex-1 py-2.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 font-bold text-xs transition flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  <Scan className={`w-4 h-4 ${isTestingScanner ? 'animate-spin' : ''}`} />
                  <span>{isTestingScanner ? 'جاري السحب الاختباري...' : 'اختبار سحب صفحة'}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => void handleDeleteScannerDefinition()}
                className="px-3 py-2.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/40 font-bold text-xs transition flex items-center justify-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>حذف تعريف السكنر</span>
              </button>
            </div>

            <ScanProgressBanner
              isScanning={isTestingScanner}
              label="جاري سحب الصورة الاختبارية من السكنر..."
            />

            {testScannerPreview && (
              <div className="p-2.5 rounded-lg bg-slate-950 border border-emerald-500/40 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-emerald-400 font-bold">
                    معاينة الصورة المسحوبة:
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={isTestingScanner}
                      onClick={handleTestScanner}
                      className="px-2 py-1 rounded bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 text-[10px] font-bold flex items-center gap-1 transition"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>إعادة سحب</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setTestScannerPreview(null)}
                      className="px-2 py-1 rounded bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 text-[10px] font-bold flex items-center gap-1 transition"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>مسح</span>
                    </button>
                  </div>
                </div>
                <img
                  src={testScannerPreview}
                  alt="معاينة اختبار السكنر"
                  className="w-full max-h-48 object-contain rounded bg-white"
                />
              </div>
            )}
          </div>

          {/* بطاقة إعدادات الطابعة */}
          <div className="p-4 rounded-xl bg-[#0a121e] border border-slate-800 space-y-3 flex flex-col justify-between">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2 text-xs font-bold text-white border-b border-slate-800 pb-2.5">
                <span className="flex items-center gap-2">
                  <Printer className="w-4 h-4 text-sky-400" />
                  <span>إعدادات الطابعة (Printer)</span>
                </span>
                {bridgeStatus.connected && bridgeStatus.printers.length > 0 ? (
                  <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">
                    {bridgeStatus.printers.length} طابعة
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded bg-sky-500/20 text-sky-300 text-[10px] font-bold">
                    جاهزة عبر المتصفح
                  </span>
                )}
              </div>

              {bridgeStatus.connected && bridgeStatus.printers.length > 0 ? (
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1 font-bold">
                    الطابعة الافتراضية للطباعة الفورية ({bridgeStatus.computerName}):
                  </label>
                  <select
                    value={settings.printerCleared ? '' : settings.defaultPrinterName}
                    onChange={(e) => {
                      const next = {
                        ...settings,
                        defaultPrinterName: e.target.value,
                        printerCleared: !e.target.value,
                      };
                      setSettings(next);
                      ArchiveStorage.saveDeviceSettings(next);
                      DeviceAutoManager.syncFromSettings(false);
                    }}
                    className="w-full px-3 py-2 rounded-lg bg-[#142238] border border-slate-700 text-xs text-white"
                  >
                    <option value="">— اختر الطابعة لتعريفها —</option>
                    {bridgeStatus.printers.map((pr) => (
                      <option key={pr.name} value={pr.name}>
                        {pr.name} [{pr.network ? 'شبكة' : 'محلي/USB'}]
                        {pr.isDefault ? ' (الافتراضية)' : ''}
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="p-3 rounded-lg bg-[#142238] border border-slate-700/70 text-[11px] text-slate-300 leading-relaxed space-y-1.5">
                    <div>
                      {settings.printerCleared
                        ? 'تم حذف تعريف الطابعة الافتراضية — يمكنك إعادة تحديدها أو اختبار الطباعة من المتصفح.'
                        : 'المتصفح يعرض جميع طابعات حاسوبك المثبتة تلقائياً عند الضغط على «طباعة».'}
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handlePrintTestPage}
                className="flex-1 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs transition flex items-center justify-center gap-2"
              >
                <Printer className="w-4 h-4" />
                <span>اختبار الطباعة</span>
              </button>

              <button
                type="button"
                onClick={() => void handleDeletePrinterDefinition()}
                className="px-3 py-2.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/40 font-bold text-xs transition flex items-center justify-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>حذف الطابعة</span>
              </button>
            </div>
          </div>

          {/* بطاقة إعدادات كاميرا المستندات */}
          <div className="p-4 rounded-xl bg-[#0a121e] border border-slate-800 space-y-3 flex flex-col justify-between">
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold text-white border-b border-slate-800 pb-2.5">
                <Camera className="w-4 h-4 text-emerald-400" />
                <span>كاميرا المستندات (إذن المتصفح)</span>
              </div>

              <div>
                <label className="block text-[11px] text-slate-400 mb-1 font-bold">
                  الكاميرا الافتراضية لالتقاط الكتب:
                </label>
                <select
                  value={settings.cameraCleared ? '' : settings.defaultCameraId}
                  onChange={(e) => {
                    const cam = cameras.find((c) => c.deviceId === e.target.value);
                    const next = {
                      ...settings,
                      defaultCameraId: e.target.value,
                      defaultCameraLabel: e.target.value ? cam?.label || 'كاميرا مستندات' : '',
                      cameraCleared: !e.target.value,
                    };
                    setSettings(next);
                    ArchiveStorage.saveDeviceSettings(next);
                    DeviceAutoManager.syncFromSettings(false);
                  }}
                  className="w-full px-3 py-2 rounded-lg bg-[#142238] border border-slate-700 text-xs text-white focus:outline-none focus:border-amber-500"
                >
                  {cameras.length === 0 ? (
                    <option value={settings.cameraCleared ? '' : settings.defaultCameraId}>
                      {!settings.cameraCleared && settings.defaultCameraLabel
                        ? settings.defaultCameraLabel
                        : '— اضغط لتشغيل الكاميرا وطلب إذن المتصفح —'}
                    </option>
                  ) : (
                    <>
                      <option value="">— اختر الكاميرا لتعريفها —</option>
                      {cameras.map((cam, idx) => (
                        <option key={cam.deviceId} value={cam.deviceId}>
                          {cam.label || `كاميرا مستندات #${idx + 1}`}
                        </option>
                      ))}
                    </>
                  )}
                </select>
              </div>

              {cameraError && (
                <div className="p-2 rounded-lg bg-rose-950/70 border border-rose-500/40 text-[11px] text-rose-200">
                  {cameraError}
                </div>
              )}

              <div className="rounded-lg overflow-hidden bg-black border border-slate-800 aspect-video flex items-center justify-center">
                <video
                  ref={videoRef}
                  playsInline
                  autoPlay
                  muted
                  className={`w-full h-full object-contain ${
                    cameraPreviewActive ? 'block' : 'hidden'
                  }`}
                />
                {!cameraPreviewActive && (
                  <span className="text-[11px] text-slate-500">
                    اضغط لاختبار الكاميرا وإظهار طلب إذن المتصفح
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleTestCamera}
                className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs transition flex items-center justify-center gap-1.5"
              >
                <Camera className="w-4 h-4" />
                <span>تجربة وتفعيل الكاميرا</span>
              </button>
              {cameraPreviewActive && (
                <button
                  type="button"
                  onClick={stopCamera}
                  className="px-3 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold transition"
                >
                  إيقاف
                </button>
              )}
              <button
                type="button"
                onClick={() => void handleDeleteCameraDefinition()}
                className="px-3 py-2.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/40 text-xs font-bold transition flex items-center justify-center gap-1"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>حذف الكاميرا</span>
              </button>
            </div>
          </div>
        </div>

        {/* زر حفظ الإعدادات */}
        <div className="pt-3 border-t border-slate-800 flex justify-end">
          <button
            type="button"
            onClick={handleSaveSettings}
            className="px-6 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs transition shadow flex items-center gap-2"
          >
            <Save className="w-4 h-4" />
            <span>حفظ إعدادات الأجهزة</span>
          </button>
        </div>
      </div>

      {/* نافذة تثبيت وتشغيل خدمة السكنر المحلية على Windows */}
      <WindowsBridgeSetupModal
        isOpen={isBridgeSetupOpen}
        onClose={() => setIsBridgeSetupOpen(false)}
        bridgeStatus={bridgeStatus}
        onRefreshConnection={handleRequestBridgePermission}
      />

      {/* نافذة اختيار الطابعة المحلية في Windows */}
      <PrintDialogModal
        isOpen={isPrintDialogOpen}
        onClose={() => setIsPrintDialogOpen(false)}
        pages={testPrintPages}
        documentTitle="صفحة اختبار الطابعة"
        onBrowserPrintFallback={() => window.print()}
        onPrinted={(printerName) => {
          setSaveMessage(`تمت طباعة صفحة الاختبار على الطابعة: ${printerName}`);
          setTimeout(() => setSaveMessage(''), 4000);
        }}
      />

      {/* صفحة اختبار طباعة مخفية تظهر فقط عند الضغط على "طباعة صفحة اختبار" */}
      <div className="hidden print-only p-10 text-black bg-white text-right">
        <div className="border-2 border-black p-8 space-y-4">
          <h1 className="text-xl font-bold">صفحة اختبار الطابعة — نظام الأرشفة الإلكترونية</h1>
          <p className="text-sm">
            تم الاتصال بطابعة النظام عبر المتصفح بنجاح. يمكنك الآن طباعة الكتب الصادرة والمرفقات مباشرة بحجم A4.
          </p>
          <p className="text-xs font-mono">
            التاريخ: {new Date().toLocaleDateString('ar-IQ')} · {new Date().toLocaleTimeString('ar-IQ')}
          </p>
        </div>
      </div>
    </div>
  );
};
