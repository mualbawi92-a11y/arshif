import { getWindowsBridgeBat } from '../../shared/windowsBridgeScripts';
import { GlobalSystemSettingsService } from './globalSystemSettings';

export interface LocalScannerDevice {
  id: string;
  name: string;
  description?: string;
  type?: number;
  protocol?: 'WIA' | 'TWAIN';
  connectionType?: 'USB' | 'Network' | 'WSD' | 'Local';
  supportsDuplex?: boolean;
  supportsFeeder?: boolean;
}

export interface LocalPrinterDevice {
  name: string;
  isDefault: boolean;
  portName?: string;
  driverName?: string;
  network?: boolean;
  status?: string;
}

export interface BrowserBridgeDiagnostics {
  isInIframe: boolean;
  localNetworkPermission: 'granted' | 'denied' | 'prompt' | 'unknown';
  failureKind?: 'none' | 'permission_denied' | 'blocked_or_not_running';
}

export interface LocalBridgeStatus {
  connected: boolean;
  version?: number;
  bridgeUrl?: string;
  computerName?: string;
  scanners: LocalScannerDevice[];
  printers: LocalPrinterDevice[];
  diagnostics?: BrowserBridgeDiagnostics;
  error?: string;
}

const DEFAULT_BRIDGE_URLS = ['http://127.0.0.1:18624', 'http://localhost:18624'];

function getCandidateBridgeUrls(): string[] {
  const configured = GlobalSystemSettingsService.getScannerBridgeUrl().replace(/\/+$/, '');
  const list = [configured, ...DEFAULT_BRIDGE_URLS].filter(Boolean);
  return Array.from(new Set(list));
}

async function fetchLocalBridge(url: string, init: RequestInit = {}): Promise<Response> {
  try {
    return await fetch(url, {
      ...init,
      mode: 'cors',
      cache: 'no-store',
      ...({ targetAddressSpace: 'loopback' } as Record<string, unknown>),
    } as RequestInit);
  } catch (err) {
    // Fallback if browser does not recognize targetAddressSpace option
    if (err instanceof TypeError && String(err.message || '').toLowerCase().includes('targetaddressspace')) {
      return await fetch(url, {
        ...init,
        mode: 'cors',
        cache: 'no-store',
      });
    }
    throw err;
  }
}

async function toDataUrlIfRemote(urlOrDataUrl: string): Promise<string> {
  if (!urlOrDataUrl || urlOrDataUrl.startsWith('data:')) return urlOrDataUrl;
  const res = await fetch(urlOrDataUrl);
  if (!res.ok) {
    throw new Error('تعذر تحميل الصفحة للطباعة من الأرشيف المركزي');
  }
  const blob = await res.blob();
  return await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('فشل تحويل الصفحة إلى صيغة الطباعة'));
    reader.readAsDataURL(blob);
  });
}

export class ScannerBridgeService {
  public static isRunningInIframe(): boolean {
    try {
      return window.self !== window.top;
    } catch {
      return true;
    }
  }

  public static async queryLocalNetworkPermission(): Promise<'granted' | 'denied' | 'prompt' | 'unknown'> {
    try {
      if (!navigator.permissions?.query) return 'unknown';
      const status = await navigator.permissions.query({
        name: 'local-network-access' as PermissionName,
      });
      if (status.state === 'granted' || status.state === 'denied' || status.state === 'prompt') {
        return status.state;
      }
      return 'unknown';
    } catch {
      return 'unknown';
    }
  }

  /**
   * فحص تلقائي لجميع السكنرات (WIA + TWAIN) والطابعات (USB + شبكة) من خدمة Windows المحلية على حاسبة المستخدم أولاً
   */
  public static async checkBridgeStatus(timeoutMs: number = 2500): Promise<LocalBridgeStatus> {
    const isInIframe = this.isRunningInIframe();
    let localNetworkPermission = await this.queryLocalNetworkPermission();

    // 1. الاتصال المباشر بخدمة Windows المحلية على حاسبة المستخدم (مبدأ Regula Web Service)
    const probeBridgeUrl = async (baseUrl: string): Promise<LocalBridgeStatus> => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const response = await fetchLocalBridge(`${baseUrl}/status`, {
          method: 'GET',
          signal: controller.signal,
        });
        clearTimeout(timer);

        if (!response.ok) {
          throw new Error('Bridge non-OK');
        }

        const data = await response.json();
        const scanners: LocalScannerDevice[] = Array.isArray(data.scanners)
          ? data.scanners
          : data.scanners
          ? [data.scanners]
          : [];
        const printers: LocalPrinterDevice[] = Array.isArray(data.printers)
          ? data.printers
          : data.printers
          ? [data.printers]
          : [];

        return {
          connected: true,
          version: typeof data.version === 'number' ? data.version : 1,
          bridgeUrl: baseUrl,
          computerName: data.computerName || 'حاسوب المستخدم',
          scanners,
          printers,
          diagnostics: {
            isInIframe,
            localNetworkPermission: 'granted',
            failureKind: 'none',
          },
        };
      } catch (err) {
        clearTimeout(timer);
        throw err;
      }
    };

    // فحص عنوان الخادم/الجسر المعتمد أولاً ثم localhost بالتسلسل لتجنب تعارض نوافذ إذن الشبكة المحلية في Chrome
    for (const baseUrl of getCandidateBridgeUrls()) {
      try {
        return await probeBridgeUrl(baseUrl);
      } catch {
        localNetworkPermission = await this.queryLocalNetworkPermission();
        if (localNetworkPermission === 'denied') {
          break;
        }
      }
    }

    // 2. إذا كان الموقع يعمل محلياً على نفس الحاسبة فقط (localhost/127.0.0.1)، نتحقق من خادم البرنامج المحلي كخيار احتياطي
    const host = typeof window !== 'undefined' ? window.location.hostname : '';
    const isSameMachineHost = host === '127.0.0.1' || host === 'localhost';
    if (isSameMachineHost) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeoutMs);
        const nativeRes = await fetch('/api/hardware/status', {
          method: 'GET',
          signal: controller.signal,
        });
        clearTimeout(timer);
        if (nativeRes.ok) {
          const nativeData = await nativeRes.json();
          const nativeScanners: LocalScannerDevice[] = Array.isArray(nativeData?.scanners)
            ? nativeData.scanners
            : [];
          const nativePrinters: LocalPrinterDevice[] = Array.isArray(nativeData?.printers)
            ? nativeData.printers
            : [];
          if (nativeScanners.length > 0 || nativePrinters.length > 0) {
            return {
              connected: true,
              version: 10,
              bridgeUrl: 'server-native',
              computerName: nativeData.computerName || 'خادم البرنامج المحلي',
              scanners: nativeScanners,
              printers: nativePrinters,
              diagnostics: {
                isInIframe,
                localNetworkPermission: 'granted',
                failureKind: 'none',
              },
            };
          }
        }
      } catch {}
    }

    return {
      connected: false,
      scanners: [],
      printers: [],
      diagnostics: {
        isInIframe,
        localNetworkPermission,
        failureKind:
          localNetworkPermission === 'denied'
            ? 'permission_denied'
            : 'blocked_or_not_running',
      },
    };
  }

  /**
   * استدعاء مباشر بناءً على نقرة المستخدم لتحفيز المتصفح على إظهار نافذة طلب الإذن (Local Network Access)
   * مع مهلة 25 ثانية لإتاحة الوقت للمستخدم لقراءة نافذة المتصفح والضغط على Allow / سماح
   */
  public static async requestPermissionAndConnect(): Promise<LocalBridgeStatus> {
    return await this.checkBridgeStatus(25000);
  }

  /**
   * سحب صفحة أو عدة صفحات (يدعم الوجهين Duplex ووحدة التلقيم ADF) مباشرة من السكنر المدمج أو المثبت على الحاسوب
   */
  public static async scanPagesFromLocalWIA(
    deviceId: string,
    dpi: number = 300,
    colorMode: 'color' | 'grayscale' | 'bw' = 'color',
    status?: LocalBridgeStatus,
    options?: { duplex?: boolean; feeder?: boolean }
  ): Promise<string[]> {
    const params = new URLSearchParams({
      deviceId: deviceId || '',
      dpi: String(dpi),
      mode: colorMode,
      duplex: options?.duplex ? '1' : '0',
      feeder: options?.feeder ? '1' : '0',
    });

    const isServerNative = status?.bridgeUrl === 'server-native';
    const scanUrl = isServerNative
      ? `/api/hardware/scan?${params.toString()}`
      : `${status?.bridgeUrl || getCandidateBridgeUrls()[0]}/scan?${params.toString()}`;

    const response = isServerNative
      ? await fetch(scanUrl, { method: 'GET' })
      : await fetchLocalBridge(scanUrl, { method: 'GET' });
    const data = await response.json();
    const pages: string[] = Array.isArray(data?.pages)
      ? data.pages.filter((p: unknown): p is string => typeof p === 'string' && p.length > 0)
      : data?.dataUrl
      ? [data.dataUrl]
      : [];

    if (!response.ok || !data?.ok || pages.length === 0) {
      const rawErr = String(data?.error || '');
      const isOldBridge = !isServerNative && (status?.version ?? 1) < 5;
      if (
        isOldBridge &&
        (rawErr.toLowerCase().includes('specified cast is not valid') ||
          deviceId.startsWith('twain:'))
      ) {
        throw new Error(
          'إصدار خدمة السكنر المحلية المثبتة على حاسوبك قديم — أعد تحميل وتشغيل مثبّت خدمة Windows المحلية للتحديث.'
        );
      }
      throw new Error(rawErr || 'تعذر سحب الصفحة من السكنر. تأكد من وضع الورقة وتشغيل الجهاز.');
    }

    return pages;
  }

  /**
   * غلاف متوافق لإرجاع صفحة واحدة عند السحب السريع
   */
  public static async scanPageFromLocalWIA(
    deviceId: string,
    dpi: number = 300,
    colorMode: 'color' | 'grayscale' | 'bw' = 'color',
    status?: LocalBridgeStatus,
    options?: { duplex?: boolean; feeder?: boolean }
  ): Promise<string> {
    const pages = await this.scanPagesFromLocalWIA(deviceId, dpi, colorMode, status, options);
    return pages[0];
  }

  /**
   * طباعة الصفحات مباشرة عبر الطابعة المعرّفة تلقائياً (مدمجة في البرنامج أو عبر حاسوب المستخدم)
   */
  public static async printPagesToLocalPrinter(
    pages: string[],
    printerName?: string,
    status?: LocalBridgeStatus,
    options?: { showDialog?: boolean; copies?: number }
  ): Promise<{ ok: boolean; printer?: string; cancelled?: boolean }> {
    const activeStatus = status?.connected ? status : await this.checkBridgeStatus();
    if (!activeStatus.connected) {
      throw new Error('لم يتم الاتصال بالطابعة المحلية تلقائياً بعد');
    }

    const preparedPages = await Promise.all(pages.map((p) => toDataUrlIfRemote(p)));
    const isServerNative = activeStatus.bridgeUrl === 'server-native';
    const printUrl = isServerNative
      ? '/api/hardware/print'
      : `${activeStatus.bridgeUrl || getCandidateBridgeUrls()[0]}/print`;

    const printFetchInit: RequestInit = {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        printerName: printerName || '',
        pages: preparedPages,
        showDialog: isServerNative ? false : Boolean(options?.showDialog),
        copies: options?.copies && options.copies > 1 ? options.copies : 1,
      }),
    };
    const response = isServerNative
      ? await fetch(printUrl, printFetchInit)
      : await fetchLocalBridge(printUrl, printFetchInit);

    const data = await response.json().catch(() => null);
    if (data?.cancelled) {
      return { ok: false, cancelled: true };
    }
    if (!response.ok || !data?.ok) {
      throw new Error(data?.error || 'تعذر الطباعة المباشرة عبر الطابعة المختارة');
    }

    return { ok: true, printer: data.printer || printerName };
  }

  public static getInstallerDownloadUrl(): string {
    return '/api/hardware/bridge-installer.bat';
  }

  public static getQuickInstallCommand(): string {
    const origin =
      typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin
        : '';
    return `irm "${origin}/api/hardware/bridge-setup.ps1" | iex`;
  }

  /**
   * تحميل مثبّت خدمة Windows المحلية (WIA / TWAIN) مباشرة من الخادم مع بديل Blob محلي
   */
  public static downloadWindowsBridgeScript(): void {
    try {
      const link = document.createElement('a');
      link.href = this.getInstallerDownloadUrl();
      link.download = 'AtaaScannerBridge_Setup.bat';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch {
      const batContent = getWindowsBridgeBat();
      const blob = new Blob([batContent], { type: 'application/x-msdos-program' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'AtaaScannerBridge_Setup.bat';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    }
  }
}
