import { GlobalBranch, GlobalSystemSettings } from '../types';
import { AuthArchiveService } from './authArchive';

const DEFAULT_SETTINGS: GlobalSystemSettings = {
  primaryDomain: 'localhost',
  serverHost: '0.0.0.0',
  serverPort: 3000,
  protocol: 'http',
  apiBaseUrl: '',
  networkMode: 'local_lan',
  corsAllowedOrigins: [],
  syncIntervalMs: 15000,
  sslEnabled: false,
  sslCertPath: '',
  sslKeyPath: '',
  enforceHttps: false,
  regulaServiceUrl: 'http://localhost:8080',
  scannerBridgeUrl: 'http://127.0.0.1:18624',
  aiOcrEndpoint: '/api/id-archive/extract-id-info',
  branches: [
    {
      id: 'branch_main',
      name: 'الفرع الرئيسي',
      address: '',
      phone: '',
      isDefault: true,
    },
  ],
  companyName: '',
  companyPhone: '',
  companyAddress: '',
  companyLogo: '',
  updatedAt: '',
};

type SettingsListener = (settings: GlobalSystemSettings) => void;

export class GlobalSystemSettingsService {
  private static current: GlobalSystemSettings = DEFAULT_SETTINGS;
  private static loadedOnce = false;
  private static listeners = new Set<SettingsListener>();

  public static getSettings(): GlobalSystemSettings {
    return this.current;
  }

  public static subscribe(listener: SettingsListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private static notify() {
    this.listeners.forEach((fn) => {
      try {
        fn(this.current);
      } catch {}
    });
  }

  public static async load(force = false): Promise<GlobalSystemSettings> {
    if (this.loadedOnce && !force) return this.current;
    try {
      const res = await fetch('/api/system/global-settings', {
        headers: AuthArchiveService.getAuthHeaders(),
      });
      if (res.ok) {
        const data = await res.json().catch(() => null);
        if (data?.ok && data?.settings) {
          this.current = { ...DEFAULT_SETTINGS, ...data.settings };
          this.loadedOnce = true;
          this.applyDocumentBranding(this.current);
          this.notify();
          return this.current;
        }
      }
    } catch {}
    return this.current;
  }

  public static async saveSettings(
    partial: Partial<GlobalSystemSettings>
  ): Promise<GlobalSystemSettings> {
    const res = await fetch('/api/system/global-settings', {
      method: 'PUT',
      headers: AuthArchiveService.getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(partial),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.ok || !data?.settings) {
      throw new Error(data?.error || 'تعذر حفظ الإعدادات العامة للنظام');
    }
    this.current = { ...DEFAULT_SETTINGS, ...data.settings };
    this.loadedOnce = true;
    this.applyDocumentBranding(this.current);
    this.notify();
    return this.current;
  }

  private static applyDocumentBranding(settings: GlobalSystemSettings) {
    try {
      if (settings.companyName && typeof document !== 'undefined') {
        document.title = `${settings.companyName} | منظومة الصيرفة والأرشفة الموحدة`;
      }
    } catch {}
  }

  public static resolveApiUrl(path: string): string {
    const cleanPath = path.startsWith('/') ? path : `/${path}`;
    const base = String(this.current.apiBaseUrl || '').trim().replace(/\/+$/, '');
    if (!base || base === '/') return cleanPath;
    if (/^https?:\/\//i.test(base)) {
      return `${base}${cleanPath}`;
    }
    return cleanPath;
  }

  public static getRegulaUrl(): string {
    return String(this.current.regulaServiceUrl || '').trim() || 'http://localhost:8080';
  }

  public static getScannerBridgeUrl(): string {
    return String(this.current.scannerBridgeUrl || '').trim() || 'http://127.0.0.1:18624';
  }

  public static getAiOcrEndpoint(): string {
    return String(this.current.aiOcrEndpoint || '').trim() || '/api/id-archive/extract-id-info';
  }

  public static getBranches(): GlobalBranch[] {
    return Array.isArray(this.current.branches) && this.current.branches.length > 0
      ? this.current.branches
      : DEFAULT_SETTINGS.branches;
  }
}
