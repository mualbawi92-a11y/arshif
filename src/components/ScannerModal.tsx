import React, { useState, useEffect, useRef } from 'react';
import {
  Scan,
  X,
  Camera,
  FileText,
  Trash2,
  CheckCircle,
  AlertCircle,
  ChevronLeft,
  RotateCw,
  RotateCcw,
  Crop,
  RefreshCw,
  Settings,
} from 'lucide-react';
import { ScannedPage, ScanSizeMode, ScanSourceMode } from '../types';
import { ArchiveStorage } from '../services/storage';
import {
  ScannerBridgeService,
  LocalBridgeStatus,
} from '../services/scannerBridge';
import {
  BrowserScannerService,
  BrowserUsbDevice,
} from '../services/browserScanner';
import {
  SCAN_SIZE_OPTIONS,
  cropScannedImageByMode,
} from '../services/scanCropper';
import { ScanProgressBanner } from './ScanProgressBanner';
import { ImageCropModal } from './ImageCropModal';

interface ScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onScanComplete: (images: string[], pageCount: number) => void;
  initialMode?: ScanSourceMode;
  initialError?: string;
  defaultScanSize?: ScanSizeMode;
  onNavigateToSettings?: () => void;
}

export const ScannerModal: React.FC<ScannerModalProps> = ({
  isOpen,
  onClose,
  onScanComplete,
  initialMode,
  initialError,
  defaultScanSize,
  onNavigateToSettings,
}) => {
  const [pages, setPages] = useState<ScannedPage[]>([]);
  const [connectionMode, setConnectionMode] = useState<ScanSourceMode>('local_pc');
  const [scannerCleared, setScannerCleared] = useState(false);
  const [cameraCleared, setCameraCleared] = useState(false);
  const [configuredDeviceLabel, setConfiguredDeviceLabel] = useState('');

  // Browser WebUSB devices (already authorized in Settings)
  const [usbDevices, setUsbDevices] = useState<BrowserUsbDevice[]>([]);
  const [selectedUsbId, setSelectedUsbId] = useState<string>('');

  // Network eSCL / AirScan (already configured in Settings)
  const [networkUrl, setNetworkUrl] = useState<string>('');

  // Optional local WIA/TWAIN bridge (already running & defined in Settings)
  const [bridgeStatus, setBridgeStatus] = useState<LocalBridgeStatus>({
    connected: false,
    scanners: [],
    printers: [],
  });
  const [selectedBridgeScannerId, setSelectedBridgeScannerId] = useState<string>('');

  // Document Camera (already defined in Settings)
  const [selectedCameraId, setSelectedCameraId] = useState<string>('');
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [streamActive, setStreamActive] = useState(false);

  const [isScanning, setIsScanning] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [infoMessage, setInfoMessage] = useState('');
  const [activeStep, setActiveStep] = useState<'scan' | 'preview'>('scan');

  const [dpi, setDpi] = useState<150 | 300 | 600>(300);
  const [colorMode, setColorMode] = useState<'color' | 'grayscale' | 'bw'>('color');
  const [duplex, setDuplex] = useState<boolean>(false);
  const [scanSize, setScanSize] = useState<ScanSizeMode>('auto');
  const [cropTargetIndex, setCropTargetIndex] = useState<number | null>(null);
  const [rescanningIndex, setRescanningIndex] = useState<number | null>(null);

  useEffect(() => {
    if (isOpen) {
      const saved = ArchiveStorage.getDeviceSettings();
      const targetMode: ScanSourceMode =
        initialMode ||
        (saved.defaultScanMode === 'browser_usb' ||
        saved.defaultScanMode === 'network_escl' ||
        saved.defaultScanMode === 'doc_camera'
          ? saved.defaultScanMode
          : 'local_pc');
      setConnectionMode(targetMode);
      setScannerCleared(Boolean(saved.scannerCleared));
      setCameraCleared(Boolean(saved.cameraCleared));
      setConfiguredDeviceLabel(
        saved.defaultScannerName || saved.networkScannerUrl || saved.defaultCameraLabel || ''
      );
      setSelectedUsbId(saved.defaultScannerId || '');
      setSelectedBridgeScannerId(saved.defaultScannerId || '');
      setNetworkUrl(saved.networkScannerUrl || '');
      setSelectedCameraId(saved.defaultCameraId || '');
      setDpi(saved.defaultDpi);
      setColorMode(saved.defaultColorMode);
      setDuplex(Boolean(saved.defaultDuplex));
      setScanSize(defaultScanSize || saved.defaultScanSize || 'auto');
      setCropTargetIndex(null);
      setErrorMessage(initialError || '');
      setInfoMessage('');
      void detectAvailableDevices(targetMode, Boolean(saved.scannerCleared), Boolean(saved.cameraCleared));
    } else {
      stopCameraStream();
      setPages([]);
      setCropTargetIndex(null);
      setActiveStep('scan');
      setErrorMessage('');
      setInfoMessage('');
    }
  }, [isOpen, initialMode, initialError, defaultScanSize]);

  const stopCameraStream = () => {
    if (videoRef.current?.srcObject) {
      const stream = videoRef.current.srcObject as MediaStream;
      stream.getTracks().forEach((track) => track.stop());
      videoRef.current.srcObject = null;
      setStreamActive(false);
    }
  };

  const detectAvailableDevices = async (
    activeMode: ScanSourceMode = connectionMode,
    isScannerCleared: boolean = scannerCleared,
    isCameraCleared: boolean = cameraCleared
  ) => {
    try {
      const saved = ArchiveStorage.getDeviceSettings();
      const [authorizedUsb, optionalBridge] = await Promise.all([
        BrowserScannerService.getAuthorizedUsbDevices(),
        ScannerBridgeService.checkBridgeStatus().catch(() => ({
          connected: false,
          scanners: [],
          printers: [],
        })),
      ]);

      setUsbDevices(authorizedUsb);
      setBridgeStatus(optionalBridge);

      if (!isScannerCleared) {
        if (optionalBridge.connected && optionalBridge.scanners.length > 0) {
          const matched =
            (saved.defaultScannerId &&
              optionalBridge.scanners.find((s) => s.id === saved.defaultScannerId)) ||
            optionalBridge.scanners[0];
          setSelectedBridgeScannerId(matched.id);
          setConfiguredDeviceLabel(matched.name);
        } else if (activeMode === 'browser_usb' && authorizedUsb.length > 0) {
          const matched =
            (saved.defaultScannerId &&
              authorizedUsb.find((d) => BrowserScannerService.isUsbDeviceId(d) === saved.defaultScannerId)) ||
            authorizedUsb[0];
          setSelectedUsbId(BrowserScannerService.isUsbDeviceId(matched));
          setConfiguredDeviceLabel(matched.productName || matched.manufacturerName || 'سكنر USB');
        } else if (activeMode === 'network_escl' && saved.networkScannerUrl) {
          setConfiguredDeviceLabel(saved.defaultScannerName || saved.networkScannerUrl);
        }
      }

      if (activeMode === 'doc_camera' && !isCameraCleared) {
        void handleStartDocCamera(saved.defaultCameraId || undefined);
      }
    } catch {}
  };

  const handleStartDocCamera = async (deviceIdOverride?: string) => {
    if (cameraCleared || scannerCleared) {
      setErrorMessage('تم حذف تعريف الكاميرا — يرجى تعريفها من الإعدادات أولاً.');
      return;
    }
    setErrorMessage('');
    stopCameraStream();
    try {
      const targetId = deviceIdOverride || selectedCameraId;
      const stream = await navigator.mediaDevices.getUserMedia({
        video: targetId
          ? {
              deviceId: { exact: targetId },
              width: { ideal: 2400 },
              height: { ideal: 3200 },
            }
          : {
              facingMode: 'environment',
              width: { ideal: 2400 },
              height: { ideal: 3200 },
            },
      });

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        setStreamActive(true);
      }
    } catch {
      setErrorMessage(
        'تعذر تشغيل الكاميرا المعرّفة — تأكد من توصيل الكاميرا وتعريفها من الإعدادات.'
      );
    }
  };

  // سحب صفحة أو عدة صفحات فعلية من الجهاز المعرّف في الإعدادات حصراً
  const scanImagesForActiveMode = async (forceSinglePage: boolean = false): Promise<string[]> => {
    if (scannerCleared) {
      throw new Error('لا يوجد جهاز سكنر معرّف — يتم تعريف وحذف الأجهزة من الإعدادات حصراً.');
    }
    if (connectionMode === 'browser_usb') {
      const dev =
        usbDevices.find((d) => BrowserScannerService.isUsbDeviceId(d) === selectedUsbId) ||
        usbDevices[0];
      if (!dev) {
        throw new Error('لا يوجد جهاز سكنر USB معرّف حالياً — يرجى تعريف السكنر من الإعدادات أولاً.');
      }
      const single = await BrowserScannerService.scanViaWebUsbDevice(dev, dpi, colorMode);
      return single ? [single] : [];
    } else if (connectionMode === 'network_escl') {
      if (!networkUrl.trim()) {
        throw new Error('لم يتم تعريف عنوان سكنر الشبكة — يرجى تعريفه من الإعدادات أولاً.');
      }
      const single = await BrowserScannerService.scanViaNetworkEscl(networkUrl, dpi, colorMode);
      return single ? [single] : [];
    } else if (connectionMode === 'doc_camera') {
      if (cameraCleared) {
        throw new Error('تم حذف تعريف الكاميرا — يرجى تعريفها من الإعدادات أولاً.');
      }
      if (!streamActive || !videoRef.current || !canvasRef.current) {
        await handleStartDocCamera();
        throw new Error('تم تشغيل الكاميرا — اضغط الآن «سحب الصفحة» لالتقاط المستند.');
      }
      const video = videoRef.current;
      const canvas = canvasRef.current;
      canvas.width = video.videoWidth || 1600;
      canvas.height = video.videoHeight || 2200;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('تعذر تهيئة إطار الالتقاط');
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      return [canvas.toDataURL('image/jpeg', 0.94)];
    } else if (connectionMode === 'local_pc') {
      if (!bridgeStatus.connected || bridgeStatus.scanners.length === 0) {
        throw new Error('جهاز السكنر غير متصل أو غير معرّف — يرجى فحص وتعريف الجهاز من الإعدادات أولاً.');
      }
      const useDuplex = !forceSinglePage && duplex;
      return await ScannerBridgeService.scanPagesFromLocalWIA(
        selectedBridgeScannerId,
        dpi,
        colorMode,
        bridgeStatus,
        { duplex: useDuplex, feeder: useDuplex }
      );
    }
    return [];
  };

  const executeLocalConsentScan = async (
    approvedScannerId: string,
    approvedDuplex: boolean,
    action: { mode: 'scan' | 'rescan'; rescanIndex?: number }
  ) => {
    setSelectedBridgeScannerId(approvedScannerId);
    setDuplex(approvedDuplex);

    const sc = bridgeStatus.scanners.find((s) => s.id === approvedScannerId);
    const saved = ArchiveStorage.getDeviceSettings();
    ArchiveStorage.saveDeviceSettings({
      ...saved,
      defaultScanMode: 'local_pc',
      defaultScannerId: approvedScannerId,
      defaultScannerName: sc?.name || saved.defaultScannerName,
      defaultDuplex: approvedDuplex,
    });

    if (action.mode === 'rescan' && typeof action.rescanIndex === 'number') {
      const idx = action.rescanIndex;
      setRescanningIndex(idx);
      setErrorMessage('');
      setInfoMessage('');
      try {
        const rawUrls = await ScannerBridgeService.scanPagesFromLocalWIA(
          approvedScannerId,
          dpi,
          colorMode,
          bridgeStatus,
          { duplex: false, feeder: false }
        );
        if (rawUrls[0]) {
          const cropped = await cropScannedImageByMode(rawUrls[0], scanSize);
          setPages((prev) =>
            prev.map((p, i) =>
              i === idx ? { ...p, dataUrl: cropped, originalDataUrl: rawUrls[0] } : p
            )
          );
          setInfoMessage(`تمت إعادة مسح الصفحة رقم (${idx + 1}) بنجاح.`);
        }
      } catch (err: any) {
        setErrorMessage(err?.message || `تعذرت إعادة مسح الصفحة (${idx + 1})`);
      } finally {
        setRescanningIndex(null);
      }
      return;
    }

    setIsScanning(true);
    setErrorMessage('');
    setInfoMessage('');
    try {
      const rawUrls = await ScannerBridgeService.scanPagesFromLocalWIA(
        approvedScannerId,
        dpi,
        colorMode,
        bridgeStatus,
        { duplex: approvedDuplex, feeder: approvedDuplex }
      );
      if (rawUrls.length > 0) {
        const processed = await Promise.all(
          rawUrls.map(async (rawUrl) => ({
            rawUrl,
            croppedUrl: await cropScannedImageByMode(rawUrl, scanSize),
          }))
        );
        setPages((prev) => {
          const added: ScannedPage[] = processed.map((item, idx) => ({
            id: `page-${Date.now()}-${idx}`,
            pageNumber: prev.length + idx + 1,
            dataUrl: item.croppedUrl,
            originalDataUrl: item.rawUrl,
          }));
          return [...prev, ...added];
        });
      }
    } catch (err: any) {
      setErrorMessage(err?.message || 'فشل سحب الصفحة من السكنر عبر خدمة Windows المحلية.');
    } finally {
      setIsScanning(false);
    }
  };

  const handleScanPage = async () => {
    if (connectionMode === 'local_pc' && bridgeStatus.connected && bridgeStatus.scanners.length > 0) {
      await executeLocalConsentScan(
        selectedBridgeScannerId || bridgeStatus.scanners[0].id,
        duplex,
        { mode: 'scan' }
      );
      return;
    }

    setIsScanning(true);
    setErrorMessage('');
    setInfoMessage('');

    try {
      const rawUrls = await scanImagesForActiveMode(false);
      if (rawUrls.length > 0) {
        const processed = await Promise.all(
          rawUrls.map(async (rawUrl) => ({
            rawUrl,
            croppedUrl: await cropScannedImageByMode(rawUrl, scanSize),
          }))
        );
        setPages((prev) => {
          const added: ScannedPage[] = processed.map((item, idx) => ({
            id: `page-${Date.now()}-${idx}`,
            pageNumber: prev.length + idx + 1,
            dataUrl: item.croppedUrl,
            originalDataUrl: item.rawUrl,
          }));
          return [...prev, ...added];
        });
      }
    } catch (err: any) {
      if (err?.name === 'NotFoundError') {
        setErrorMessage('لم يتم اختيار جهاز سكنر USB من نافذة المتصفح.');
      } else {
        setErrorMessage(err?.message || 'فشل سحب الصفحة من الجهاز');
      }
    } finally {
      setIsScanning(false);
    }
  };

  const handleRescanPage = async (index: number) => {
    if (connectionMode === 'local_pc' && bridgeStatus.connected && bridgeStatus.scanners.length > 0) {
      await executeLocalConsentScan(
        selectedBridgeScannerId || bridgeStatus.scanners[0].id,
        false,
        { mode: 'rescan', rescanIndex: index }
      );
      return;
    }

    setRescanningIndex(index);
    setErrorMessage('');
    setInfoMessage('');
    try {
      const rawUrls = await scanImagesForActiveMode(true);
      if (rawUrls[0]) {
        const cropped = await cropScannedImageByMode(rawUrls[0], scanSize);
        setPages((prev) =>
          prev.map((p, i) =>
            i === index
              ? { ...p, dataUrl: cropped, originalDataUrl: rawUrls[0] }
              : p
          )
        );
        setInfoMessage(`تمت إعادة مسح الصفحة رقم (${index + 1}) بنجاح.`);
      }
    } catch (err: any) {
      setErrorMessage(err?.message || `تعذرت إعادة مسح الصفحة (${index + 1})`);
    } finally {
      setRescanningIndex(null);
    }
  };

  const handleRotatePage = (index: number) => {
    const target = pages[index];
    if (!target) return;

    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.height;
      canvas.height = img.width;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.translate(canvas.width / 2, canvas.height / 2);
      ctx.rotate((90 * Math.PI) / 180);
      ctx.drawImage(img, -img.width / 2, -img.height / 2);
      const rotatedUrl = canvas.toDataURL('image/jpeg', 0.92);

      setPages((prev) =>
        prev.map((p, i) => (i === index ? { ...p, dataUrl: rotatedUrl } : p))
      );
    };
    img.src = target.dataUrl;
  };

  const handleDeletePage = (index: number) => {
    setPages((prev) => {
      const filtered = prev.filter((_, i) => i !== index);
      return filtered.map((p, idx) => ({ ...p, pageNumber: idx + 1 }));
    });
  };

  const handleGoToPreview = () => {
    if (pages.length === 0) {
      setErrorMessage('يرجى سحب صفحة واحدة على الأقل قبل المعاينة');
      return;
    }
    setActiveStep('preview');
  };

  const handleConfirmAndAttach = () => {
    if (pages.length === 0) return;
    onScanComplete(pages.map((p) => p.dataUrl), pages.length);
    stopCameraStream();
    onClose();
  };

  if (!isOpen) return null;

  const hasConfiguredDevice =
    !scannerCleared &&
    ((connectionMode === 'local_pc' && bridgeStatus.connected && bridgeStatus.scanners.length > 0) ||
      (connectionMode === 'browser_usb' && usbDevices.length > 0) ||
      (connectionMode === 'network_escl' && Boolean(networkUrl.trim())) ||
      (connectionMode === 'doc_camera' && !cameraCleared));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm overflow-y-auto no-print">
      <div className="w-full max-w-4xl rounded-2xl bg-[#0f172a] border border-slate-700 shadow-2xl overflow-hidden text-slate-100 flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="p-5 border-b border-slate-800 bg-[#1e293b] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/20 text-amber-400 border border-amber-500/40 flex items-center justify-center">
              <Scan className="w-5 h-5 stroke-[2.2]" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">السحب المباشر من السكنر أو الكاميرا</h2>
              <p className="text-xs text-slate-400">
                سحب صفحات الكتاب مباشرة على شكل صور واضحة وحفظها في الأرشيف
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              stopCameraStream();
              onClose();
            }}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Step Indicator */}
        <div className="px-6 py-3 bg-[#0c1424] border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setActiveStep('scan')}
              className={`font-bold pb-1 transition flex items-center gap-1.5 ${
                activeStep === 'scan' ? 'text-amber-400 border-b-2 border-amber-500' : 'text-slate-400'
              }`}
            >
              <span>1. سحب الصفحات من الجهاز المعرّف</span>
              <span className="font-mono tabular-nums text-xs bg-slate-800 px-1.5 py-0.5 rounded text-slate-300">
                ({pages.length} صفحة)
              </span>
            </button>

            <button
              type="button"
              disabled={pages.length === 0}
              onClick={handleGoToPreview}
              className={`font-bold pb-1 transition flex items-center gap-1.5 ${
                activeStep === 'preview'
                  ? 'text-amber-400 border-b-2 border-amber-500'
                  : 'text-slate-400 disabled:opacity-40'
              }`}
            >
              <span>2. معاينة الصور المسحوبة قبل الاعتماد</span>
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5 text-right">
          {errorMessage && (
            <div className="p-3.5 rounded-xl bg-rose-950/80 border border-rose-500/40 text-rose-200 text-xs flex flex-wrap items-center justify-between gap-2 leading-relaxed">
              <div className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <span>{errorMessage}</span>
              </div>
              {onNavigateToSettings && (
                <button
                  type="button"
                  onClick={() => {
                    stopCameraStream();
                    onClose();
                    onNavigateToSettings();
                  }}
                  className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-[11px] inline-flex items-center gap-1.5 shrink-0"
                >
                  <Settings className="w-3.5 h-3.5" />
                  <span>فتح الإعدادات</span>
                </button>
              )}
            </div>
          )}

          {infoMessage && (
            <div className="p-3 rounded-xl bg-emerald-950/70 border border-emerald-500/40 text-emerald-300 text-xs flex items-center gap-2">
              <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>{infoMessage}</span>
            </div>
          )}

          {activeStep === 'scan' ? (
            <div className="space-y-5">
              {/* معلومات الجهاز المعرّف من الإعدادات فقط + خيارات صفحة المسح */}
              <div className="p-4 rounded-xl bg-[#142238] border border-slate-800 space-y-4">
                <div className="p-3 rounded-xl bg-[#0a121e] border border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-2">
                    <Scan className={`w-4 h-4 shrink-0 ${hasConfiguredDevice ? 'text-emerald-400' : 'text-amber-400'}`} />
                    {hasConfiguredDevice ? (
                      <span className="text-emerald-300 font-bold">
                        الجهاز المعرّف من الإعدادات: {configuredDeviceLabel || 'جاهز للسحب'}
                      </span>
                    ) : (
                      <span className="text-amber-300 font-bold">
                        لا يوجد جهاز معرّف حالياً — يتم تعريف وحذف الأجهزة من الإعدادات حصراً
                      </span>
                    )}
                  </div>

                  {onNavigateToSettings && (
                    <button
                      type="button"
                      onClick={() => {
                        stopCameraStream();
                        onClose();
                        onNavigateToSettings();
                      }}
                      className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-amber-300 text-[11px] font-bold inline-flex items-center gap-1.5"
                    >
                      <Settings className="w-3.5 h-3.5" />
                      <span>إدارة الأجهزة في الإعدادات</span>
                    </button>
                  )}
                </div>

                {/* إعدادات الدقة والألوان وأبعاد السحب ووجه المسح */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1 font-bold">
                      أبعاد الوثيقة (حجم السحب):
                    </label>
                    <select
                      value={scanSize}
                      onChange={async (e) => {
                        const nextSize = e.target.value as ScanSizeMode;
                        setScanSize(nextSize);
                        if (pages.length > 0) {
                          const updated = await Promise.all(
                            pages.map(async (p) => ({
                              ...p,
                              dataUrl: await cropScannedImageByMode(
                                p.originalDataUrl || p.dataUrl,
                                nextSize
                              ),
                            }))
                          );
                          setPages(updated);
                        }
                      }}
                      className="w-full px-3 py-1.5 rounded-lg bg-[#0a121e] border border-slate-700 text-xs text-white focus:outline-none focus:border-amber-500"
                    >
                      {SCAN_SIZE_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  {connectionMode !== 'doc_camera' && (
                    <>
                      <div>
                        <label className="block text-[11px] text-slate-400 mb-1 font-bold">دقة المسح (DPI):</label>
                        <select
                          value={dpi}
                          onChange={(e) => setDpi(Number(e.target.value) as 150 | 300 | 600)}
                          className="w-full px-3 py-1.5 rounded-lg bg-[#0a121e] border border-slate-700 text-xs text-white focus:outline-none"
                        >
                          <option value={150}>150 DPI (سريع)</option>
                          <option value={300}>300 DPI (قياسي للكتب الرسمية)</option>
                          <option value={600}>600 DPI (دقة عالية جداً)</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] text-slate-400 mb-1 font-bold">نمط الألوان:</label>
                        <select
                          value={colorMode}
                          onChange={(e) => setColorMode(e.target.value as 'color' | 'grayscale' | 'bw')}
                          className="w-full px-3 py-1.5 rounded-lg bg-[#0a121e] border border-slate-700 text-xs text-white focus:outline-none"
                        >
                          <option value="color">ألوان كاملة (Color)</option>
                          <option value="grayscale">رمادي (Grayscale)</option>
                          <option value="bw">أبيض وأسود (B&W)</option>
                        </select>
                      </div>

                      {connectionMode === 'local_pc' && (
                        <div>
                          <label className="block text-[11px] text-slate-400 mb-1 font-bold">وجه المسح:</label>
                          <select
                            value={duplex ? 'duplex' : 'simplex'}
                            onChange={(e) => setDuplex(e.target.value === 'duplex')}
                            className="w-full px-3 py-1.5 rounded-lg bg-[#0a121e] border border-slate-700 text-xs text-white focus:outline-none"
                          >
                            <option value="simplex">وجه واحد (Simplex)</option>
                            <option value="duplex">
                              {bridgeStatus.scanners.find((s) => s.id === selectedBridgeScannerId)?.supportsDuplex
                                ? 'وجهين (Duplex - مدعوم)'
                                : 'وجهين (حسب دعم السكنر)'}
                            </option>
                          </select>
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>

              {/* كاميرا المستندات (عندما تكون الكاميرا هي الجهاز المعرّف في الإعدادات) */}
              {connectionMode === 'doc_camera' && !cameraCleared && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-slate-300 font-bold flex items-center gap-1.5">
                      <Camera className="w-4 h-4 text-emerald-400" />
                      <span>بث كاميرا المستندات المعرّفة</span>
                    </span>

                    <button
                      type="button"
                      onClick={() => void handleStartDocCamera()}
                      className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs transition"
                    >
                      {streamActive ? 'إعادة تشغيل البث' : 'تشغيل الكاميرا'}
                    </button>
                  </div>

                  <div className="relative rounded-2xl overflow-hidden bg-black border border-slate-800 aspect-[4/3] max-h-[320px] flex items-center justify-center mx-auto">
                    <video ref={videoRef} playsInline autoPlay muted className="w-full h-full object-contain" />
                    <canvas ref={canvasRef} className="hidden" />
                    {streamActive && (
                      <div className="absolute top-3 right-3 bg-black/75 px-3 py-1 rounded-lg text-[11px] text-emerald-400 font-bold">
                        بث مباشر من الكاميرا
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* زر سحب الصفحة */}
              <div className="p-5 rounded-2xl bg-[#142238] border border-slate-800 space-y-3">
                <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
                  <div>
                    <h4 className="text-sm font-bold text-white">سحب / التقاط صور الكتاب</h4>
                    <p className="text-xs text-slate-400 mt-0.5">
                      يتم سحب كل صفحة كصورة واضحة وحفظها مباشرة في الأرشيف
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={isScanning || rescanningIndex !== null}
                    onClick={handleScanPage}
                    className="w-full sm:w-auto px-6 py-3 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 text-slate-950 font-black text-sm transition shadow-lg shadow-amber-500/20 flex items-center justify-center gap-2 disabled:opacity-60"
                  >
                    {isScanning ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin" />
                        <span>جاري السحب...</span>
                      </>
                    ) : (
                      <>
                        <Scan className="w-4 h-4" />
                        <span>سحب الصفحة رقم ({pages.length + 1})</span>
                      </>
                    )}
                  </button>
                </div>

                <ScanProgressBanner
                  isScanning={isScanning || rescanningIndex !== null}
                  label={
                    rescanningIndex !== null
                      ? `جاري إعادة سحب الصفحة رقم (${rescanningIndex + 1})...`
                      : `جاري سحب الصورة رقم (${pages.length + 1}) من السكنر...`
                  }
                />
              </div>

              {/* الصفحات المسحوبة */}
              <div>
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-bold text-white">
                    الصور المسحوبة حتى الآن ({pages.length} صورة):
                  </span>
                  {pages.length > 0 && (
                    <button
                      type="button"
                      onClick={handleGoToPreview}
                      className="text-xs font-bold text-amber-400 hover:text-amber-300 flex items-center gap-1"
                    >
                      <span>معاينة الصور قبل الحفظ</span>
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                  )}
                </div>

                {pages.length === 0 ? (
                  <div className="p-8 rounded-xl bg-[#0a121e] border border-dashed border-slate-800 text-center text-xs text-slate-400">
                    لم يتم سحب أي صفحة بعد. اضغط <strong>«سحب الصفحة رقم (1)»</strong> ليطلب المتصفح الإذن أو يبدأ السحب.
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-3">
                    {pages.map((p, idx) => (
                      <div
                        key={p.id}
                        className="relative rounded-xl overflow-hidden bg-white border border-slate-700 shadow aspect-[3/4] group"
                      >
                        <img src={p.dataUrl} alt={`صفحة ${p.pageNumber}`} className="w-full h-full object-cover" />
                        <div className="absolute top-1 right-1 bg-slate-950/85 text-amber-400 font-mono text-[10px] px-1.5 py-0.5 rounded font-bold">
                          #{p.pageNumber}
                        </div>

                        <div className="absolute top-1 left-1 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition">
                          <button
                            type="button"
                            onClick={() => setCropTargetIndex(idx)}
                            className="p-1 rounded bg-amber-500 text-slate-950 hover:bg-amber-400 shadow"
                            title="قص وتعديل الأبعاد"
                          >
                            <Crop className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={rescanningIndex === idx || isScanning}
                            onClick={() => void handleRescanPage(idx)}
                            className="p-1 rounded bg-sky-600 text-white hover:bg-sky-500 shadow disabled:opacity-50"
                            title="إعادة مسح هذه الصفحة"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRotatePage(idx)}
                            className="p-1 rounded bg-slate-900/90 text-white hover:bg-amber-500 hover:text-slate-950 shadow"
                            title="تدوير 90 درجة"
                          >
                            <RotateCw className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeletePage(idx)}
                            className="p-1 rounded bg-rose-600 text-white hover:bg-rose-500 shadow"
                            title="حذف هذه الصفحة"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between p-3 rounded-xl bg-[#142238] border border-slate-800 text-xs">
                <span className="font-bold text-white flex items-center gap-1.5">
                  <FileText className="w-4 h-4 text-amber-400" />
                  <span>معاينة الصور المسحوبة ({pages.length} صورة)</span>
                </span>
                <button
                  type="button"
                  onClick={() => setActiveStep('scan')}
                  className="px-3 py-1 rounded bg-slate-800 text-slate-300 hover:text-white transition font-medium"
                >
                  العودة لسحب صور أخرى
                </button>
              </div>

              <div className="rounded-xl overflow-y-auto border border-slate-700 bg-slate-950 p-4 space-y-4 max-h-[500px]">
                {pages.map((p, idx) => (
                  <div key={p.id} className="flex flex-col items-center gap-1.5">
                    <div className="w-full flex items-center justify-between gap-2">
                      <span className="text-[11px] font-mono font-bold text-amber-400 bg-slate-900 px-2 py-0.5 rounded border border-slate-800">
                        صورة #{idx + 1}
                      </span>
                      <button
                        type="button"
                        onClick={() => setCropTargetIndex(idx)}
                        className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 text-[11px] font-bold inline-flex items-center gap-1"
                      >
                        <Crop className="w-3.5 h-3.5" />
                        <span>قص / تعديل الأبعاد</span>
                      </button>
                    </div>
                    <img
                      src={p.dataUrl}
                      alt={`صورة ${idx + 1}`}
                      className="max-h-[460px] max-w-full object-contain rounded-lg bg-white border border-slate-700"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="p-5 border-t border-slate-800 bg-[#1e293b] flex items-center justify-between shrink-0">
          <button
            type="button"
            onClick={() => {
              stopCameraStream();
              onClose();
            }}
            className="px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold transition"
          >
            إلغاء
          </button>

          {activeStep === 'scan' ? (
            <button
              type="button"
              disabled={pages.length === 0}
              onClick={handleConfirmAndAttach}
              className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-600 hover:from-emerald-400 text-slate-950 font-black text-xs transition disabled:opacity-40 flex items-center gap-1.5"
            >
              <CheckCircle className="w-4 h-4" />
              <span>اعتماد الصور وربطها بالكتاب ({pages.length})</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleConfirmAndAttach}
              className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-600 hover:from-emerald-400 text-slate-950 font-black text-xs transition shadow-lg shadow-emerald-500/20 flex items-center gap-2"
            >
              <CheckCircle className="w-4 h-4" />
              <span>اعتماد الصور وربطها بالكتاب</span>
            </button>
          )}
        </div>
      </div>

      {/* نافذة قص وتعديل أبعاد الوثيقة يدوياً */}
      <ImageCropModal
        isOpen={cropTargetIndex !== null && Boolean(pages[cropTargetIndex])}
        imageUrl={
          cropTargetIndex !== null && pages[cropTargetIndex]
            ? pages[cropTargetIndex].originalDataUrl || pages[cropTargetIndex].dataUrl
            : ''
        }
        initialMode={scanSize}
        onClose={() => setCropTargetIndex(null)}
        onApply={(croppedUrl) => {
          if (cropTargetIndex === null) return;
          setPages((prev) =>
            prev.map((p, i) => (i === cropTargetIndex ? { ...p, dataUrl: croppedUrl } : p))
          );
          setCropTargetIndex(null);
        }}
      />
    </div>
  );
};
