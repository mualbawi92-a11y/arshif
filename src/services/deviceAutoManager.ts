import { useEffect, useState } from 'react';
import { ArchiveStorage } from './storage';
import { ScannerBridgeService, LocalBridgeStatus } from './scannerBridge';
import { BrowserScannerService, BrowserUsbDevice } from './browserScanner';

export interface AutoDevicesSnapshot {
  bridgeStatus: LocalBridgeStatus;
  usbDevices: BrowserUsbDevice[];
  cameras: MediaDeviceInfo[];
  networkScannerModel: string;
  isChecking: boolean;
  hasCompletedFirstScan: boolean;
  activeScannerLabel: string;
  activePrinterLabel: string;
}

type Listener = (snapshot: AutoDevicesSnapshot) => void;

class DeviceAutoManagerClass {
  private started = false;
  private inFlight: Promise<AutoDevicesSnapshot> | null = null;
  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private listeners = new Set<Listener>();

  private state: AutoDevicesSnapshot = {
    bridgeStatus: {
      connected: false,
      scanners: [],
      printers: [],
    },
    usbDevices: [],
    cameras: [],
    networkScannerModel: '',
    isChecking: false,
    hasCompletedFirstScan: false,
    activeScannerLabel: '',
    activePrinterLabel: '',
  };

  private computeSummaryLabels(
    bridge: LocalBridgeStatus,
    usb: BrowserUsbDevice[],
    cams: MediaDeviceInfo[],
    netModel: string
  ): { activeScannerLabel: string; activePrinterLabel: string } {
    const saved = ArchiveStorage.getDeviceSettings();

    let activeScannerLabel = '';
    if (!saved.scannerCleared) {
      if (bridge.connected && bridge.scanners.length > 0) {
        const matched =
          (saved.defaultScannerId &&
            bridge.scanners.find((s) => s.id === saved.defaultScannerId)) ||
          bridge.scanners[0];
        activeScannerLabel = matched.name;
      } else if (saved.defaultScanMode === 'network_escl' && saved.networkScannerUrl) {
        activeScannerLabel = netModel || saved.networkScannerUrl;
      } else if (usb.some((d) => BrowserScannerService.hasIppUsbInterface(d))) {
        const compatibleUsb = usb.filter((d) => BrowserScannerService.hasIppUsbInterface(d));
        const matched =
          (saved.defaultScannerId &&
            compatibleUsb.find((d) => BrowserScannerService.isUsbDeviceId(d) === saved.defaultScannerId)) ||
          compatibleUsb[0];
        activeScannerLabel =
          matched.productName || matched.manufacturerName || 'سكنر USB';
      } else if (!saved.cameraCleared && saved.defaultScanMode === 'doc_camera' && cams.length > 0) {
        const matched =
          (saved.defaultCameraId &&
            cams.find((c) => c.deviceId === saved.defaultCameraId)) ||
          cams[0];
        activeScannerLabel = matched.label || 'كاميرا المستندات';
      } else if (saved.defaultScannerName) {
        activeScannerLabel = saved.defaultScannerName;
      }
    }

    let activePrinterLabel = '';
    if (!saved.printerCleared) {
      if (bridge.connected && bridge.printers.length > 0) {
        const matched =
          (saved.defaultPrinterName &&
            bridge.printers.find((p) => p.name === saved.defaultPrinterName)) ||
          bridge.printers.find((p) => p.isDefault) ||
          bridge.printers[0];
        activePrinterLabel = matched.name;
      } else {
        activePrinterLabel = 'طابعات النظام عبر المتصفح (تلقائي)';
      }
    }

    return { activeScannerLabel, activePrinterLabel };
  }

  public syncFromSettings(clearNetModel: boolean = false): void {
    const nextNetModel = clearNetModel ? '' : this.state.networkScannerModel;
    const summary = this.computeSummaryLabels(
      this.state.bridgeStatus,
      this.state.usbDevices,
      this.state.cameras,
      nextNetModel
    );
    this.state = {
      ...this.state,
      networkScannerModel: nextNetModel,
      ...summary,
    };
    this.emit();
  }

  private emit() {
    for (const listener of this.listeners) {
      try {
        listener(this.state);
      } catch {
        // ignore listener errors
      }
    }
  }

  public getSnapshot(): AutoDevicesSnapshot {
    return this.state;
  }

  public subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    listener(this.state);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public start(): void {
    if (typeof window === 'undefined') return;
    if (this.started) return;
    this.started = true;

    void this.refresh(false);

    const handleTrigger = () => {
      if (document.visibilityState === 'hidden') return;
      void this.refresh(false);
    };

    window.addEventListener('focus', handleTrigger);
    document.addEventListener('visibilitychange', handleTrigger);

    try {
      navigator.mediaDevices?.addEventListener?.('devicechange', () => {
        void this.refresh(false);
      });
    } catch {}

    try {
      const usb = (navigator as any).usb;
      usb?.addEventListener?.('connect', () => {
        void this.refresh(false);
      });
      usb?.addEventListener?.('disconnect', () => {
        void this.refresh(false);
      });
    } catch {}

    // فحص تلقائي دوري خفيف في الخلفية لاكتشاف أي جهاز جديد بمجرد توصيله
    this.pollTimer = setInterval(() => {
      if (document.visibilityState === 'visible') {
        void this.refresh(false);
      }
    }, 15000);
  }

  public stop(): void {
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
    this.started = false;
  }

  public async refresh(interactivePermission: boolean = false): Promise<AutoDevicesSnapshot> {
    if (this.inFlight && !interactivePermission) {
      return this.inFlight;
    }

    this.state = { ...this.state, isChecking: true };
    this.emit();

    const run = async (): Promise<AutoDevicesSnapshot> => {
      try {
        const savedBefore = ArchiveStorage.getDeviceSettings();

        // تحديث USB والكاميرات فوراً في أجزاء من الثانية دون انتظار مهلة الجسر المحلي
        const [usbDevices, allMediaDevices] = await Promise.all([
          BrowserScannerService.getAuthorizedUsbDevices(),
          navigator.mediaDevices?.enumerateDevices
            ? navigator.mediaDevices.enumerateDevices().catch(() => [] as MediaDeviceInfo[])
            : Promise.resolve([] as MediaDeviceInfo[]),
        ]);
        const camerasNow = allMediaDevices.filter((d) => d.kind === 'videoinput');
        const quickSummary = this.computeSummaryLabels(
          this.state.bridgeStatus,
          usbDevices,
          camerasNow,
          this.state.networkScannerModel
        );
        this.state = {
          ...this.state,
          usbDevices,
          cameras: camerasNow,
          ...quickSummary,
        };
        this.emit();

        const bridgeStatus = interactivePermission
          ? await ScannerBridgeService.requestPermissionAndConnect()
          : await ScannerBridgeService.checkBridgeStatus(2000);

        const cameras = camerasNow;

        let networkScannerModel = savedBefore.scannerCleared ? '' : this.state.networkScannerModel;
        if (!savedBefore.scannerCleared && savedBefore.networkScannerUrl) {
          try {
            const probe = await BrowserScannerService.probeNetworkEsclScanner(
              savedBefore.networkScannerUrl
            );
            if (probe.ok) {
              networkScannerModel = probe.model || probe.baseUrl || '';
            }
          } catch {}
        }

        // اختيار تلقائي وحفظ أفضل سكنر وطابعة متاحة ما لم يقم المستخدم بحذف التعريف من الإعدادات
        const nextSettings = { ...savedBefore };
        let changed = false;

        if (!nextSettings.scannerCleared) {
          if (bridgeStatus.connected && bridgeStatus.scanners.length > 0) {
            const stillExists =
              nextSettings.defaultScannerId &&
              bridgeStatus.scanners.some((s) => s.id === nextSettings.defaultScannerId);

            if (!stillExists) {
              nextSettings.defaultScannerId = bridgeStatus.scanners[0].id;
              nextSettings.defaultScannerName = bridgeStatus.scanners[0].name;
              changed = true;
            }
            if (
              nextSettings.defaultScanMode !== 'local_pc' &&
              nextSettings.defaultScanMode !== 'network_escl'
            ) {
              nextSettings.defaultScanMode = 'local_pc';
              changed = true;
            }
          } else if (usbDevices.some((d) => BrowserScannerService.hasIppUsbInterface(d))) {
            const compatibleUsb = usbDevices.filter((d) =>
              BrowserScannerService.hasIppUsbInterface(d)
            );
            const usbIds = compatibleUsb.map((d) => BrowserScannerService.isUsbDeviceId(d));
            if (!nextSettings.defaultScannerId || !usbIds.includes(nextSettings.defaultScannerId)) {
              nextSettings.defaultScannerId = usbIds[0];
              nextSettings.defaultScannerName =
                compatibleUsb[0].productName ||
                compatibleUsb[0].manufacturerName ||
                'سكنر USB';
              changed = true;
            }
          }
        }

        if (!nextSettings.cameraCleared && cameras.length > 0) {
          if (
            !nextSettings.defaultCameraId ||
            !cameras.some((c) => c.deviceId === nextSettings.defaultCameraId)
          ) {
            nextSettings.defaultCameraId = cameras[0].deviceId;
            nextSettings.defaultCameraLabel = cameras[0].label || 'كاميرا المستندات';
            changed = true;
          }
        }

        if (!nextSettings.printerCleared && bridgeStatus.connected && bridgeStatus.printers.length > 0) {
          const printerExists =
            nextSettings.defaultPrinterName &&
            bridgeStatus.printers.some((p) => p.name === nextSettings.defaultPrinterName);
          if (!printerExists) {
            const defPrinter =
              bridgeStatus.printers.find((p) => p.isDefault) || bridgeStatus.printers[0];
            nextSettings.defaultPrinterName = defPrinter.name;
            changed = true;
          }
        }

        if (changed) {
          ArchiveStorage.saveDeviceSettings(nextSettings);
        }

        const summary = this.computeSummaryLabels(
          bridgeStatus,
          usbDevices,
          cameras,
          networkScannerModel
        );

        this.state = {
          bridgeStatus,
          usbDevices,
          cameras,
          networkScannerModel,
          isChecking: false,
          hasCompletedFirstScan: true,
          ...summary,
        };
        this.emit();
        return this.state;
      } finally {
        this.inFlight = null;
      }
    };

    this.inFlight = run();
    return this.inFlight;
  }
}

export const DeviceAutoManager = new DeviceAutoManagerClass();

export function useAutoDevices() {
  const [snapshot, setSnapshot] = useState<AutoDevicesSnapshot>(() =>
    DeviceAutoManager.getSnapshot()
  );

  useEffect(() => {
    DeviceAutoManager.start();
    const unsub = DeviceAutoManager.subscribe(setSnapshot);
    return unsub;
  }, []);

  return {
    ...snapshot,
    refreshDevices: (interactivePermission = false) =>
      DeviceAutoManager.refresh(interactivePermission),
  };
}
