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
  IdCard,
  DatabaseBackup,
  Globe,
  Server,
  Lock,
  Building2,
  Plus,
  Star,
  Upload,
  Coins,
  Link2,
  Copy,
  Tv,
  Smartphone,
} from 'lucide-react';
import {
  AppThemeId,
  DeviceSettings,
  GlobalBranch,
  GlobalSystemSettings,
  ScanSizeMode,
  ScanSourceMode,
  SystemUser,
} from '../types';
import { ArchiveStorage } from '../services/storage';
import { AuthArchiveService } from '../services/authArchive';
import { GlobalSystemSettingsService } from '../services/globalSystemSettings';
import { hasUnifiedPermission } from '../services/unifiedPermissions';
import { MobileLinkSettingsPanel } from './MobileLinkSettingsPanel';
import { RegulaService } from '../services/regulaService';
import { ScannerBridgeService } from '../services/scannerBridge';
import { BrowserScannerService } from '../services/browserScanner';
import { DeviceAutoManager, useAutoDevices } from '../services/deviceAutoManager';
import { SCAN_SIZE_OPTIONS } from '../services/scanCropper';
import { PrintDialogModal } from './PrintDialogModal';
import { ScanProgressBanner } from './ScanProgressBanner';
import { WindowsBridgeSetupModal } from './WindowsBridgeSetupModal';
import {
  SettingsTabId as LedgerSettingsSubTab,
  WebSettingsScreen,
} from '../modules/smart-ledger/components/web/screens/WebSettingsScreen';
import { AccountItem, ClientEditionInfo, CurrencyRate, TransactionRecord } from '../modules/smart-ledger/types';
import { NetworkSettingsTab } from '../modules/rate-display/components/NetworkSettingsTab';
import { SystemUpdateTab } from '../modules/rate-display/components/SystemUpdateTab';
import { RateTickerSettingsPanel } from '../modules/rate-display/components/RateTickerSettingsPanel';
import { RateAppearanceFontsPanel } from '../modules/rate-display/components/RateAppearanceFontsPanel';
import { initialShopInfo } from '../modules/rate-display/data/defaultData';
import { AppUser as RateAppUser, PriceHistoryLog as RateHistoryLog, ShopInfo as RateShopInfo } from '../modules/rate-display/types';
import {
  applySettingsToAllBranches,
  fetchServerState as fetchRateServerState,
  getActiveBranch,
  saveServerState as saveRateServerState,
  setActiveBranchStorage,
} from '../modules/rate-display/utils/api';

interface SettingsViewProps {
  currentTheme: AppThemeId;
  onThemeChange: (theme: AppThemeId) => void;
  currentUser?: SystemUser | null;
}

type UnifiedSettingsTab = 'company' | 'network' | 'publishing_export' | 'devices' | 'ledger_backup' | 'mobile_link';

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
  currentUser,
}) => {
  const canEditSettings = currentUser
    ? hasUnifiedPermission(currentUser, 'settings', 'edit')
    : true;

  const [activeSettingsTab, setActiveSettingsTab] = useState<UnifiedSettingsTab>('company');
  const [globalSettings, setGlobalSettings] = useState<GlobalSystemSettings>(() =>
    GlobalSystemSettingsService.getSettings()
  );
  const [corsOriginsText, setCorsOriginsText] = useState<string>(() =>
    (GlobalSystemSettingsService.getSettings().corsAllowedOrigins || []).join('\n')
  );
  const [isSavingGlobal, setIsSavingGlobal] = useState(false);

  // Branch creation inputs
  const [newBranchName, setNewBranchName] = useState('');
  const [newBranchSlug, setNewBranchSlug] = useState('');
  const [newBranchAddress, setNewBranchAddress] = useState('');
  const [newBranchPhone, setNewBranchPhone] = useState('');
  const [activeRateBranch, setActiveRateBranch] = useState<string>(() => getActiveBranch());
  const [copiedBranchSlug, setCopiedBranchSlug] = useState<string | null>(null);
  const [isSavingRateAppearance, setIsSavingRateAppearance] = useState(false);
  const [rateOfficialRate100, setRateOfficialRate100] = useState<number>(132000);

  // Embedded Smart Ledger settings state
  const [ledgerSubTab, setLedgerSubTab] = useState<LedgerSettingsSubTab>('currencies');
  const [ledgerDb, setLedgerDb] = useState<{
    accounts: AccountItem[];
    transactions: TransactionRecord[];
    currencies: CurrencyRate[];
  }>({ accounts: [], transactions: [], currencies: [] });
  const [editionInfo, setEditionInfo] = useState<ClientEditionInfo | null>(null);

  // Rate Display network & publishing state synced with unified GlobalSystemSettings
  const [rateShopInfo, setRateShopInfo] = useState<RateShopInfo>(() => {
    const gs = GlobalSystemSettingsService.getSettings();
    return {
      ...initialShopInfo,
      name: gs.companyName || initialShopInfo.name,
      phone: gs.companyPhone || '',
      location: gs.companyAddress || '',
      logoImageUrl: gs.companyLogo || '',
      customDomain: gs.primaryDomain && gs.primaryDomain !== 'localhost' ? gs.primaryDomain : '',
      serverPort: gs.serverPort || 3000,
      enableHttps: Boolean(gs.sslEnabled || gs.enforceHttps),
    };
  });
  const [rateLogs, setRateLogs] = useState<RateHistoryLog[]>([]);
  const [rateSavedCounter, setRateSavedCounter] = useState<number>(0);

  const mappedRateUser: RateAppUser = {
    id: currentUser?.id || 'unified-admin',
    username: currentUser?.username || 'admin',
    fullName: currentUser?.displayName || 'المدير العام',
    password: '',
    role: !currentUser || currentUser.role === 'admin' ? 'admin' : 'custom',
    createdAt: new Date().toISOString(),
    permissions: {
      canEditUsd: true,
      canEditCurrencies: true,
      canEditShopInfo: !currentUser || currentUser.role === 'admin',
      canEditTypography: !currentUser || currentUser.role === 'admin',
      canManageUsers: !currentUser || currentUser.role === 'admin',
      canViewLogs: true,
    },
  };

  const logoInputRef = useRef<HTMLInputElement>(null);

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
  const [isProbingRegula, setIsProbingRegula] = useState(false);
  const [regulaProbeMsg, setRegulaProbeMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [isDownloadingBackup, setIsDownloadingBackup] = useState(false);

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
    void GlobalSystemSettingsService.load(true).then((loaded) => {
      setGlobalSettings(loaded);
      setCorsOriginsText((loaded.corsAllowedOrigins || []).join('\n'));
    });
    const unsub = GlobalSystemSettingsService.subscribe((next) => {
      setGlobalSettings(next);
      setCorsOriginsText((next.corsAllowedOrigins || []).join('\n'));
    });
    fetch('/api/database', { headers: AuthArchiveService.getAuthHeaders() })
      .then((r) => (r.ok ? r.json() : null))
      .then((res) => {
        if (res?.success && res?.data) {
          setLedgerDb({
            accounts: Array.isArray(res.data.accounts) ? res.data.accounts : [],
            transactions: Array.isArray(res.data.transactions) ? res.data.transactions : [],
            currencies: Array.isArray(res.data.currencies) ? res.data.currencies : [],
          });
        }
      })
      .catch(() => {});
    fetch('/api/system/edition-info')
      .then((r) => (r.ok ? r.json() : null))
      .then((info) => {
        if (info) setEditionInfo(info);
      })
      .catch(() => {});
    void fetchRateServerState(activeRateBranch || 'main')
      .then((st) => {
        if (st?.shopInfo) {
          const gs = GlobalSystemSettingsService.getSettings();
          setRateShopInfo((prev) => ({
            ...prev,
            ...st.shopInfo,
            name: gs.companyName || st.shopInfo.name || prev.name,
            phone: gs.companyPhone || st.shopInfo.phone || prev.phone,
            location: gs.companyAddress || st.shopInfo.location || prev.location,
            logoImageUrl: gs.companyLogo || st.shopInfo.logoImageUrl || prev.logoImageUrl,
          }));
        }
        if (typeof st?.usdData?.officialRate100 === 'number') {
          setRateOfficialRate100(st.usdData.officialRate100);
        }
        if (Array.isArray(st?.historyLogs)) {
          setRateLogs(st.historyLogs);
        }
      })
      .catch(() => {});
    return unsub;
  }, [activeRateBranch]);

  useEffect(() => {
    setSettings(ArchiveStorage.getDeviceSettings());
  }, [hasCompletedFirstScan, bridgeStatus.connected, usbDevices.length, cameras.length, activeScannerLabel, activePrinterLabel]);

  useEffect(() => {
    void refreshDevices(false);
    return () => stopCamera();
  }, [refreshDevices]);

  const handleSaveGlobalSettings = async (overridePartial?: Partial<GlobalSystemSettings>) => {
    if (!canEditSettings) {
      setDeviceError('حسابك يمتلك صلاحية عرض الإعدادات فقط دون صلاحية التعديل.');
      return;
    }
    setIsSavingGlobal(true);
    setDeviceError('');
    setSaveMessage('');
    try {
      const parsedOrigins = corsOriginsText
        .split(/[\n,]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      const payload: Partial<GlobalSystemSettings> = {
        ...globalSettings,
        corsAllowedOrigins: parsedOrigins,
        ...overridePartial,
      };
      const saved = await GlobalSystemSettingsService.saveSettings(payload);
      setGlobalSettings(saved);
      setCorsOriginsText((saved.corsAllowedOrigins || []).join('\n'));
      // مزامنة رابط Regula مع إعدادات الأجهزة المحلية أيضاً
      if (saved.regulaServiceUrl) {
        const nextDev = { ...settings, regulaServiceUrl: saved.regulaServiceUrl };
        setSettings(nextDev);
        ArchiveStorage.saveDeviceSettings(nextDev);
      }
      // مزامنة بيانات الشركة الوحيدة وتعميمها تلقائياً على شاشات نشرة الأسعار وكافة الفروع
      const syncedShop: RateShopInfo = {
        ...rateShopInfo,
        name: saved.companyName || rateShopInfo.name || initialShopInfo.name,
        phone: saved.companyPhone ?? rateShopInfo.phone,
        location: saved.companyAddress ?? rateShopInfo.location,
        logoImageUrl: saved.companyLogo ?? rateShopInfo.logoImageUrl,
        customDomain:
          saved.primaryDomain && saved.primaryDomain !== 'localhost'
            ? saved.primaryDomain
            : rateShopInfo.customDomain,
        serverPort: saved.serverPort || rateShopInfo.serverPort,
        enableHttps: Boolean(saved.sslEnabled || saved.enforceHttps),
      };
      setRateShopInfo(syncedShop);
      try {
        await applySettingsToAllBranches(syncedShop);
      } catch {}
      setSaveMessage('تم حفظ الإعدادات العامة للنظام وتعميمها على كافة الأقسام بنجاح.');
      setTimeout(() => setSaveMessage(''), 4000);
    } catch (err: any) {
      setDeviceError(err?.message || 'تعذر حفظ الإعدادات العامة للنظام');
    } finally {
      setIsSavingGlobal(false);
    }
  };

  const resolveBranchSlug = (br: GlobalBranch): string => {
    if (br.slug && br.slug.trim()) return br.slug.trim();
    if (br.isDefault || br.id === 'branch_main') return 'main';
    const raw = br.id.replace(/^branch_/, '').toLowerCase().replace(/[^a-z0-9_-]/g, '');
    return raw || 'main';
  };

  const handleSaveRateDisplaySettings = async (
    patch?: Partial<RateShopInfo>,
    customSuccessMsg?: string
  ) => {
    if (!canEditSettings) {
      setDeviceError('حسابك يمتلك صلاحية عرض الإعدادات فقط دون صلاحية التعديل.');
      return;
    }
    setIsSavingRateAppearance(true);
    setDeviceError('');
    setSaveMessage('');
    try {
      const nextShop: RateShopInfo = {
        ...rateShopInfo,
        ...patch,
        name: globalSettings.companyName || rateShopInfo.name || initialShopInfo.name,
        phone: globalSettings.companyPhone || rateShopInfo.phone || '',
        location: globalSettings.companyAddress || rateShopInfo.location || '',
        logoImageUrl: globalSettings.companyLogo || rateShopInfo.logoImageUrl || '',
      };
      setRateShopInfo(nextShop);
      const targetBranch = activeRateBranch || 'main';
      const current = await fetchRateServerState(targetBranch);
      await saveRateServerState(
        {
          usdData: current?.usdData
            ? { ...current.usdData, officialRate100: rateOfficialRate100 }
            : current?.usdData,
          currencies: current?.currencies,
          shopInfo: nextShop,
          historyLogs: current?.historyLogs,
        },
        targetBranch
      );
      await applySettingsToAllBranches(nextShop);
      setRateSavedCounter((c) => c + 1);
      setSaveMessage(customSuccessMsg || 'تم حفظ وتعميم إعدادات النشرة والمظهر والخطوط على كافة الفروع بنجاح.');
      setTimeout(() => setSaveMessage(''), 4000);
    } catch (err: any) {
      setDeviceError(err?.message || 'تعذر حفظ إعدادات شاشة النشرة والمظهر');
    } finally {
      setIsSavingRateAppearance(false);
    }
  };

  const handleSwitchRateBranch = (slug: string) => {
    const clean = setActiveBranchStorage(slug);
    setActiveRateBranch(clean);
    window.dispatchEvent(new CustomEvent('ataa-branch-change', { detail: { branch: clean } }));
    setSaveMessage(`تم تعيين الفرع (${clean}) كفرع نشط لشاشة النشرة.`);
    setTimeout(() => setSaveMessage(''), 3000);
  };

  const handleGlobalLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setDeviceError('حجم شعار الشركة يجب أن لا يتجاوز 2 ميجابايت');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setGlobalSettings((prev) => ({ ...prev, companyLogo: reader.result as string }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleAddBranch = async () => {
    const name = newBranchName.trim();
    if (!name) return;
    if (globalSettings.branches.some((b) => b.name === name)) {
      setDeviceError('يوجد فرع مسجل بهذا الاسم مسبقاً');
      return;
    }
    const cleanCustomSlug = newBranchSlug
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '');
    let effectiveSlug = cleanCustomSlug || `br-${Date.now().toString(36)}`;
    let effectiveName = name;

    // إنشاء فرع شاشة عرض مستقل في السيرفر متزامن مع نفس الشركة الواحدة
    try {
      const res = await fetch('/api/branches', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          slug: cleanCustomSlug,
          subtitle: rateShopInfo.subTitle || 'أسعار الصرف والعملات الأجنبية المباشرة',
          location: newBranchAddress.trim() || globalSettings.companyAddress || '',
          phone: newBranchPhone.trim() || globalSettings.companyPhone || '',
          preserveCompanyName: true,
          shopInfo: {
            ...rateShopInfo,
            name: globalSettings.companyName || rateShopInfo.name || name,
            location: newBranchAddress.trim() || globalSettings.companyAddress || '',
            phone: newBranchPhone.trim() || globalSettings.companyPhone || '',
            logoImageUrl: globalSettings.companyLogo || rateShopInfo.logoImageUrl || '',
          },
        }),
      });
      if (res.ok) {
        const data = await res.json().catch(() => null);
        if (data?.branch?.slug) effectiveSlug = data.branch.slug;
        if (data?.branch?.name) effectiveName = data.branch.name;
      }
    } catch {}

    const branch: GlobalBranch = {
      id: `branch_${Date.now()}`,
      name: effectiveName,
      slug: effectiveSlug,
      address: newBranchAddress.trim(),
      phone: newBranchPhone.trim(),
      isDefault: globalSettings.branches.length === 0,
    };
    const nextBranches = [...globalSettings.branches, branch];
    setGlobalSettings((prev) => ({ ...prev, branches: nextBranches }));
    setNewBranchName('');
    setNewBranchSlug('');
    setNewBranchAddress('');
    setNewBranchPhone('');
    void handleSaveGlobalSettings({ branches: nextBranches });
  };

  const handleSetDefaultBranch = (branchId: string) => {
    const nextBranches = globalSettings.branches.map((b) => ({
      ...b,
      isDefault: b.id === branchId,
    }));
    setGlobalSettings((prev) => ({ ...prev, branches: nextBranches }));
    void handleSaveGlobalSettings({ branches: nextBranches });
  };

  const handleDeleteBranch = async (branchId: string) => {
    if (globalSettings.branches.length <= 1) {
      setDeviceError('يجب الإبقاء على فرع واحد على الأقل في النظام');
      return;
    }
    const targetBranch = globalSettings.branches.find((b) => b.id === branchId);
    let nextBranches = globalSettings.branches.filter((b) => b.id !== branchId);
    if (!nextBranches.some((b) => b.isDefault) && nextBranches.length > 0) {
      nextBranches[0] = { ...nextBranches[0], isDefault: true };
    }
    if (targetBranch) {
      const slug = resolveBranchSlug(targetBranch);
      if (slug && slug !== 'main') {
        try {
          await fetch('/api/branches/' + encodeURIComponent(slug), { method: 'DELETE' });
          if (activeRateBranch === slug) {
            setActiveBranchStorage('main');
            setActiveRateBranch('main');
          }
        } catch {}
      }
    }
    setGlobalSettings((prev) => ({ ...prev, branches: nextBranches }));
    void handleSaveGlobalSettings({ branches: nextBranches });
  };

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
    <div className="space-y-5 w-full max-w-[1220px] mx-auto text-right">
      {/* Header + Unified Tabs */}
      <div className="no-print p-5 rounded-2xl bg-[#142238] border border-slate-800 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <Settings className="w-5 h-5 text-amber-400" />
              <span>الإعدادات العامة للنظام والشبكة والأجهزة</span>
            </h2>
          </div>
          {!canEditSettings && (
            <span className="px-3 py-1.5 rounded-xl bg-amber-500/15 border border-amber-500/35 text-amber-200 text-xs font-bold flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5" />
              <span>وضع العرض فقط</span>
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-800">
          {[
            { id: 'company' as UnifiedSettingsTab, label: 'الشركة والفروع والمظهر', icon: Building2 },
            { id: 'network' as UnifiedSettingsTab, label: 'الدومين والشبكة و SSL و API', icon: Globe },
            { id: 'publishing_export' as UnifiedSettingsTab, label: 'النشر والتصدير والتحديثات', icon: Upload },
            { id: 'devices' as UnifiedSettingsTab, label: 'الأجهزة والسكنر والطابعة و Regula', icon: Monitor },
            { id: 'ledger_backup' as UnifiedSettingsTab, label: 'الصيرفة والعملات والنسخ الاحتياطي', icon: Coins },
            { id: 'mobile_link' as UnifiedSettingsTab, label: 'ربط تطبيق الموبايل', icon: Smartphone },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeSettingsTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveSettingsTab(tab.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-black flex items-center gap-2 transition cursor-pointer ${
                  active
                    ? 'bg-amber-500 text-slate-950 shadow-sm'
                    : 'bg-[#0a121e] hover:bg-slate-800 text-slate-200 border border-slate-800'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {deviceError && (
        <div className="no-print p-3.5 rounded-xl bg-amber-950/70 border border-amber-500/40 text-amber-100 text-xs flex items-start gap-2 leading-relaxed">
          <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <span>{deviceError}</span>
        </div>
      )}

      {saveMessage && (
        <div className="no-print p-3 rounded-xl bg-emerald-950/80 border border-emerald-500/40 text-emerald-300 text-xs flex items-center gap-2">
          <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{saveMessage}</span>
        </div>
      )}

      {/* TAB 1: الشركة والفروع والمظهر */}
      {activeSettingsTab === 'company' && (
        <div className="no-print space-y-6">
          {/* بيانات المؤسسة الموحدة */}
          <div className="p-6 rounded-2xl bg-[#142238] border border-slate-800 space-y-5">
            <div className="border-b border-slate-800 pb-3 flex items-center justify-between">
              <h3 className="text-xs font-bold text-amber-400 flex items-center gap-2">
                <Building2 className="w-4 h-4" />
                <span>1. بيانات الشركة والهوية المؤسسية (تنعكس على كافة الشاشات والفواتير):</span>
              </h3>
            </div>

            <div className="flex flex-col sm:flex-row items-center gap-4 p-4 rounded-xl bg-[#0a121e] border border-slate-800">
              <div className="w-20 h-20 rounded-xl border border-dashed border-slate-600 bg-[#142238] flex items-center justify-center overflow-hidden shrink-0">
                {globalSettings.companyLogo ? (
                  <img
                    src={globalSettings.companyLogo}
                    alt="شعار الشركة"
                    className="w-full h-full object-contain p-1"
                  />
                ) : (
                  <Building2 className="w-8 h-8 text-slate-500" />
                )}
              </div>
              <div className="flex-1 space-y-2 text-xs">
                <input
                  ref={logoInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleGlobalLogoUpload}
                  className="hidden"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={!canEditSettings}
                    onClick={() => logoInputRef.current?.click()}
                    className="px-3.5 py-2 rounded-xl bg-[#1b3a4b] hover:bg-[#234b60] disabled:opacity-50 text-white font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5 text-amber-300" />
                    <span>رفع شعار الشركة</span>
                  </button>
                  {globalSettings.companyLogo && canEditSettings && (
                    <button
                      type="button"
                      onClick={() =>
                        setGlobalSettings((prev) => ({ ...prev, companyLogo: '' }))
                      }
                      className="px-3 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/35 font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>إزالة الشعار</span>
                    </button>
                  )}
                </div>
                <p className="text-[11px] text-slate-400">
                  يظهر الشعار والاسم في الشريط العلوي الموحد وبطاقة الرئيسية وإيصالات الحوالات وكشوف الحسابات.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              <div>
                <label className="block text-[11px] font-bold text-slate-300 mb-1">
                  اسم الشركة / المؤسسة
                </label>
                <input
                  type="text"
                  disabled={!canEditSettings}
                  value={globalSettings.companyName}
                  onChange={(e) =>
                    setGlobalSettings((prev) => ({ ...prev, companyName: e.target.value }))
                  }
                  placeholder="شركة الصرافة والتحويل..."
                  className="w-full px-3 py-2 rounded-xl bg-[#0a121e] border border-slate-700 text-white focus:outline-none focus:border-amber-500 disabled:opacity-60"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-300 mb-1">
                  هاتف المؤسسة
                </label>
                <input
                  type="text"
                  dir="ltr"
                  disabled={!canEditSettings}
                  value={globalSettings.companyPhone}
                  onChange={(e) =>
                    setGlobalSettings((prev) => ({ ...prev, companyPhone: e.target.value }))
                  }
                  placeholder="0770xxxxxxx"
                  className="w-full px-3 py-2 rounded-xl bg-[#0a121e] border border-slate-700 text-white font-mono text-right focus:outline-none focus:border-amber-500 disabled:opacity-60"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-300 mb-1">
                  العنوان الرئيسي
                </label>
                <input
                  type="text"
                  disabled={!canEditSettings}
                  value={globalSettings.companyAddress}
                  onChange={(e) =>
                    setGlobalSettings((prev) => ({ ...prev, companyAddress: e.target.value }))
                  }
                  placeholder="بغداد - الكرادة..."
                  className="w-full px-3 py-2 rounded-xl bg-[#0a121e] border border-slate-700 text-white focus:outline-none focus:border-amber-500 disabled:opacity-60"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                disabled={!canEditSettings || isSavingGlobal}
                onClick={() => void handleSaveGlobalSettings()}
                className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-black text-xs flex items-center gap-2 cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>{isSavingGlobal ? 'جاري الحفظ...' : 'حفظ بيانات الشركة وتعميمها'}</span>
              </button>
            </div>

            <div className="rate-light-surface rounded-2xl bg-white text-slate-900 border border-slate-200 p-4 sm:p-5">
              <RateTickerSettingsPanel
                shopInfo={rateShopInfo}
                canEdit={canEditSettings}
                isSaving={isSavingRateAppearance}
                onChange={(patch) => setRateShopInfo((prev) => ({ ...prev, ...patch }))}
                onSaveAndBroadcast={(patch) =>
                  handleSaveRateDisplaySettings(patch, 'تم حفظ خيارات الشركة والشريط الإخباري وتعميمها على الشاشات بنجاح.')
                }
              />
            </div>
          </div>

          {/* إدارة الشركات والفروع المدمجة */}
          <div className="p-6 rounded-2xl bg-[#142238] border border-slate-800 space-y-4">
            <div className="border-b border-slate-800 pb-3 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-bold text-amber-400 flex items-center gap-2">
                <Building2 className="w-4 h-4" />
                <span>2. إدارة الشركات والفروع المعتمدة (مدمجة مع شاشات نشرة الأسعار والحوالات):</span>
              </h3>
              <span className="text-[11px] font-bold text-slate-400">
                الفرع النشط للنشرة: <strong className="text-amber-300 font-mono">{activeRateBranch}</strong>
              </span>
            </div>

            {canEditSettings && (
              <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5 items-end text-xs">
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1 font-bold">اسم الفرع / الشركة</label>
                  <input
                    type="text"
                    value={newBranchName}
                    onChange={(e) => setNewBranchName(e.target.value)}
                    placeholder="مثال: فرع المنصور"
                    className="w-full px-3 py-2 rounded-xl bg-[#0a121e] border border-slate-700 text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1 font-bold">معرف الشاشة (Slug اختياري)</label>
                  <input
                    type="text"
                    dir="ltr"
                    value={newBranchSlug}
                    onChange={(e) => setNewBranchSlug(e.target.value)}
                    placeholder="mansour"
                    className="w-full px-3 py-2 rounded-xl bg-[#0a121e] border border-slate-700 text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1 font-bold">العنوان</label>
                  <input
                    type="text"
                    value={newBranchAddress}
                    onChange={(e) => setNewBranchAddress(e.target.value)}
                    placeholder="المنصور - 14 رمضان"
                    className="w-full px-3 py-2 rounded-xl bg-[#0a121e] border border-slate-700 text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1 font-bold">هاتف الفرع</label>
                  <input
                    type="text"
                    value={newBranchPhone}
                    onChange={(e) => setNewBranchPhone(e.target.value)}
                    placeholder="0770..."
                    className="w-full px-3 py-2 rounded-xl bg-[#0a121e] border border-slate-700 text-white font-mono"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => void handleAddBranch()}
                  className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>إضافة فرع</span>
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              {globalSettings.branches.map((br) => {
                const slug = resolveBranchSlug(br);
                const isActiveDisplay = activeRateBranch === slug;
                const displayUrl =
                  typeof window !== 'undefined'
                    ? `${window.location.origin}/display?branch=${encodeURIComponent(slug)}`
                    : `/display?branch=${encodeURIComponent(slug)}`;
                return (
                  <div
                    key={br.id}
                    className={`p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      br.isDefault || isActiveDisplay
                        ? 'bg-[#0a121e] border-amber-500/45'
                        : 'bg-[#0a121e]/70 border-slate-800'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-white flex flex-wrap items-center gap-2">
                        <span>{br.name}</span>
                        {br.isDefault && (
                          <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[10px] font-black">
                            الافتراضي
                          </span>
                        )}
                        {isActiveDisplay && (
                          <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-black">
                            نشط بالنشرة
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-1 flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sky-300/90">slug: {slug}</span>
                        {(br.address || br.phone) && (
                          <span className="truncate">
                            · {[br.address, br.phone].filter(Boolean).join(' · ')}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {!isActiveDisplay && (
                        <button
                          type="button"
                          onClick={() => handleSwitchRateBranch(slug)}
                          title="تفعيل هذا الفرع في نشرة الأسعار"
                          className="px-2.5 py-1.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/35 text-emerald-300 border border-emerald-500/30 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <Tv className="w-3.5 h-3.5" />
                          <span>تنشيط</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard.writeText(displayUrl);
                          setCopiedBranchSlug(slug);
                          setTimeout(() => setCopiedBranchSlug(null), 2000);
                        }}
                        title="نسخ رابط شاشة التلفزيون لهذا الفرع"
                        className="px-2 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                      >
                        {copiedBranchSlug === slug ? (
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>الرابط</span>
                      </button>
                      {canEditSettings && !br.isDefault && (
                        <button
                          type="button"
                          onClick={() => handleSetDefaultBranch(br.id)}
                          title="تعيين كفرع افتراضي"
                          className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-amber-500/20 text-amber-300 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <Star className="w-3.5 h-3.5" />
                          <span>افتراضي</span>
                        </button>
                      )}
                      {canEditSettings && globalSettings.branches.length > 1 && (
                        <button
                          type="button"
                          onClick={() => void handleDeleteBranch(br.id)}
                          className="p-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/30 text-rose-300 border border-rose-500/30 cursor-pointer"
                          title="حذف الفرع"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 3. المظهر والخطوط المدمجة (البرنامج وشاشة العرض) */}
          <div className="p-6 rounded-2xl bg-[#142238] border border-slate-800 space-y-5">
            <div className="border-b border-slate-800 pb-3">
              <h3 className="text-xs font-bold text-amber-400 flex items-center gap-2">
                <Palette className="w-4 h-4" />
                <span>3. المظهر والخطوط المدمجة (ثيم البرنامج + خطوط ومظهر شاشة العرض):</span>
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
                    className={`p-4 rounded-xl border text-right transition flex flex-col justify-between gap-3 cursor-pointer ${
                      isSelected
                        ? 'border-amber-500 ring-2 ring-amber-500/30 bg-[#0a121e]'
                        : 'border-slate-800 bg-[#0a121e]/60 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 w-full">
                      <div className="flex items-center gap-1.5">
                        <span className={`theme-swatch-chip w-5 h-5 rounded-md border border-slate-600/40 ${theme.bgClass}`} />
                        <span className={`theme-swatch-chip w-5 h-5 rounded-md border border-slate-600/40 ${theme.cardClass}`} />
                        <span className={`theme-swatch-chip w-5 h-5 rounded-md ${theme.accentClass}`} />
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

            <div className="rate-light-surface rounded-2xl bg-white text-slate-900 border border-slate-200 p-4 sm:p-5">
              <RateAppearanceFontsPanel
                shopInfo={rateShopInfo}
                canEdit={canEditSettings}
                isSaving={isSavingRateAppearance}
                officialRate100={rateOfficialRate100}
                onOfficialRateChange={setRateOfficialRate100}
                onChange={(patch) => setRateShopInfo((prev) => ({ ...prev, ...patch }))}
                onSaveAndPropagate={(patch) =>
                  handleSaveRateDisplaySettings(patch, 'تم حفظ وتعميم المظهر والخطوط وإعدادات الجرس والبنك المركزي على كافة الفروع بنجاح.')
                }
              />
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: الدومين والشبكة و SSL و API (مدمج مع إعدادات نشرة الأسعار) */}
      {activeSettingsTab === 'network' && (
        <div className="no-print space-y-6">
          <div className="rate-light-surface rounded-2xl bg-white text-slate-900 border border-slate-200 overflow-hidden shadow-lg p-3 sm:p-5">
            <NetworkSettingsTab
              shopInfo={rateShopInfo}
              currentUser={mappedRateUser}
              savedCounter={rateSavedCounter}
              onDraftChange={(draft) => {
                setRateShopInfo((prev) => ({ ...prev, ...draft }));
              }}
              onUpdateShopInfo={async (updated) => {
                const nextShop: RateShopInfo = { ...rateShopInfo, ...updated };
                setRateShopInfo(nextShop);
                setRateSavedCounter((c) => c + 1);
                try {
                  const current = await fetchRateServerState('main');
                  await saveRateServerState(
                    {
                      usdData: current?.usdData,
                      currencies: current?.currencies,
                      shopInfo: nextShop,
                      historyLogs: current?.historyLogs,
                    },
                    'main'
                  );
                } catch {}
                if (
                  updated.customDomain !== undefined ||
                  updated.serverPort !== undefined ||
                  updated.enableHttps !== undefined
                ) {
                  await handleSaveGlobalSettings({
                    primaryDomain:
                      updated.customDomain !== undefined
                        ? updated.customDomain || 'localhost'
                        : globalSettings.primaryDomain,
                    serverPort: updated.serverPort ?? globalSettings.serverPort,
                    sslEnabled: updated.enableHttps ?? globalSettings.sslEnabled,
                    enforceHttps: updated.enableHttps ?? globalSettings.enforceHttps,
                    protocol: (updated.enableHttps ?? globalSettings.sslEnabled) ? 'https' : 'http',
                  });
                }
                return true;
              }}
            />
          </div>

          <div className="p-6 rounded-2xl bg-[#142238] border border-slate-800 space-y-5">
            <div className="border-b border-slate-800 pb-3">
              <h3 className="text-xs font-bold text-amber-400 flex items-center gap-2">
                <Globe className="w-4 h-4" />
                <span>إعدادات الشبكة العامة و CORS وخدمات الأرشفة (API Bridges):</span>
              </h3>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              <div>
                <label className="block text-[11px] font-bold text-slate-300 mb-1">
                  الدومين الرئيسي (Primary Domain)
                </label>
                <input
                  type="text"
                  dir="ltr"
                  disabled={!canEditSettings}
                  value={globalSettings.primaryDomain}
                  onChange={(e) =>
                    setGlobalSettings((prev) => ({ ...prev, primaryDomain: e.target.value }))
                  }
                  placeholder="exchange.company.iq"
                  className="w-full px-3 py-2 rounded-xl bg-[#0a121e] border border-slate-700 text-white font-mono disabled:opacity-60"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-300 mb-1">
                  عنوان استضافة الخادم (Server Host / IP)
                </label>
                <input
                  type="text"
                  dir="ltr"
                  disabled={!canEditSettings}
                  value={globalSettings.serverHost}
                  onChange={(e) =>
                    setGlobalSettings((prev) => ({ ...prev, serverHost: e.target.value }))
                  }
                  placeholder="0.0.0.0"
                  className="w-full px-3 py-2 rounded-xl bg-[#0a121e] border border-slate-700 text-white font-mono disabled:opacity-60"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-bold text-slate-300 mb-1">
                    المنفذ (Port)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={65535}
                    disabled={!canEditSettings}
                    value={globalSettings.serverPort}
                    onChange={(e) =>
                      setGlobalSettings((prev) => ({
                        ...prev,
                        serverPort: Math.max(1, Math.min(65535, Number(e.target.value) || 3000)),
                      }))
                    }
                    className="w-full px-3 py-2 rounded-xl bg-[#0a121e] border border-slate-700 text-white font-mono disabled:opacity-60"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-300 mb-1">
                    البروتوكول
                  </label>
                  <select
                    disabled={!canEditSettings}
                    value={globalSettings.protocol}
                    onChange={(e) =>
                      setGlobalSettings((prev) => ({
                        ...prev,
                        protocol: e.target.value === 'https' ? 'https' : 'http',
                      }))
                    }
                    className="w-full px-3 py-2 rounded-xl bg-[#0a121e] border border-slate-700 text-white disabled:opacity-60"
                  >
                    <option value="http">HTTP</option>
                    <option value="https">HTTPS</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-300 mb-1">
                  رابط API المركزي (اختياري)
                </label>
                <input
                  type="text"
                  dir="ltr"
                  disabled={!canEditSettings}
                  value={globalSettings.apiBaseUrl}
                  onChange={(e) =>
                    setGlobalSettings((prev) => ({ ...prev, apiBaseUrl: e.target.value }))
                  }
                  placeholder="اتركه فارغاً للنطاق الحالي أو https://api.domain.com"
                  className="w-full px-3 py-2 rounded-xl bg-[#0a121e] border border-slate-700 text-white font-mono disabled:opacity-60"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-300 mb-1">
                  نمط الشبكة والاتصال
                </label>
                <select
                  disabled={!canEditSettings}
                  value={globalSettings.networkMode}
                  onChange={(e) =>
                    setGlobalSettings((prev) => ({
                      ...prev,
                      networkMode: e.target.value as GlobalSystemSettings['networkMode'],
                    }))
                  }
                  className="w-full px-3 py-2 rounded-xl bg-[#0a121e] border border-slate-700 text-white disabled:opacity-60"
                >
                  <option value="local_lan">شبكة داخلية (LAN)</option>
                  <option value="domain_wan">دومين وإنترنت (WAN / Cloud)</option>
                  <option value="hybrid">هجين (LAN + WAN)</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-300 mb-1">
                  فاصل المزامنة الدورية (ملي ثانية)
                </label>
                <input
                  type="number"
                  min={2000}
                  max={300000}
                  step={1000}
                  disabled={!canEditSettings}
                  value={globalSettings.syncIntervalMs}
                  onChange={(e) =>
                    setGlobalSettings((prev) => ({
                      ...prev,
                      syncIntervalMs: Math.max(2000, Number(e.target.value) || 15000),
                    }))
                  }
                  className="w-full px-3 py-2 rounded-xl bg-[#0a121e] border border-slate-700 text-white font-mono disabled:opacity-60"
                />
              </div>
            </div>

            {/* أمان SSL / HTTPS ونطاقات CORS */}
            <div className="p-4 rounded-xl bg-[#0a121e] border border-slate-800 space-y-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-2.5">
                <span className="font-bold text-amber-400 flex items-center gap-2">
                  <Lock className="w-4 h-4" />
                  <span>شهادات الأمان (SSL / HTTPS) ونطاقات السماح (CORS):</span>
                </span>
                <div className="flex flex-wrap items-center gap-4">
                  <label className="flex items-center gap-2 text-slate-200 font-bold cursor-pointer">
                    <input
                      type="checkbox"
                      disabled={!canEditSettings}
                      checked={globalSettings.sslEnabled}
                      onChange={(e) =>
                        setGlobalSettings((prev) => ({ ...prev, sslEnabled: e.target.checked }))
                      }
                      className="w-4 h-4 accent-amber-500"
                    />
                    <span>تفعيل SSL / TLS</span>
                  </label>
                  <label className="flex items-center gap-2 text-slate-200 font-bold cursor-pointer">
                    <input
                      type="checkbox"
                      disabled={!canEditSettings}
                      checked={globalSettings.enforceHttps}
                      onChange={(e) =>
                        setGlobalSettings((prev) => ({ ...prev, enforceHttps: e.target.checked }))
                      }
                      className="w-4 h-4 accent-amber-500"
                    />
                    <span>فرض HTTPS</span>
                  </label>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-400 mb-1">
                    مسار شهادة SSL (Cert Path)
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    disabled={!canEditSettings}
                    value={globalSettings.sslCertPath}
                    onChange={(e) =>
                      setGlobalSettings((prev) => ({ ...prev, sslCertPath: e.target.value }))
                    }
                    placeholder="/etc/letsencrypt/live/domain/fullchain.pem"
                    className="w-full px-3 py-2 rounded-xl bg-[#142238] border border-slate-700 text-white font-mono disabled:opacity-60"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-400 mb-1">
                    مسار المفتاح الخاص (Private Key Path)
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    disabled={!canEditSettings}
                    value={globalSettings.sslKeyPath}
                    onChange={(e) =>
                      setGlobalSettings((prev) => ({ ...prev, sslKeyPath: e.target.value }))
                    }
                    placeholder="/etc/letsencrypt/live/domain/privkey.pem"
                    className="w-full px-3 py-2 rounded-xl bg-[#142238] border border-slate-700 text-white font-mono disabled:opacity-60"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-400 mb-1">
                  نطاقات CORS المسموحة (سطر لكل نطاق، مثال: https://branch2.company.iq)
                </label>
                <textarea
                  rows={3}
                  dir="ltr"
                  disabled={!canEditSettings}
                  value={corsOriginsText}
                  onChange={(e) => setCorsOriginsText(e.target.value)}
                  placeholder="https://app.company.iq&#10;http://192.168.1.10:3000"
                  className="w-full px-3 py-2 rounded-xl bg-[#142238] border border-slate-700 text-white font-mono disabled:opacity-60"
                />
              </div>
            </div>

            {/* روابط الخدمات المحلية والذكاء الاصطناعي */}
            <div className="p-4 rounded-xl bg-[#0a121e] border border-slate-800 space-y-3 text-xs">
              <div className="font-bold text-amber-400 flex items-center gap-2 border-b border-slate-800 pb-2">
                <Link2 className="w-4 h-4" />
                <span>روابط الخدمات المتصلة (Regula · Scanner Bridge · AI OCR):</span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-400 mb-1">
                    رابط خدمة Regula Web API
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    disabled={!canEditSettings}
                    value={globalSettings.regulaServiceUrl}
                    onChange={(e) =>
                      setGlobalSettings((prev) => ({ ...prev, regulaServiceUrl: e.target.value }))
                    }
                    placeholder="http://localhost:8080"
                    className="w-full px-3 py-2 rounded-xl bg-[#142238] border border-slate-700 text-white font-mono disabled:opacity-60"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-400 mb-1">
                    رابط خدمة السكنر المحلية (Bridge)
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    disabled={!canEditSettings}
                    value={globalSettings.scannerBridgeUrl}
                    onChange={(e) =>
                      setGlobalSettings((prev) => ({ ...prev, scannerBridgeUrl: e.target.value }))
                    }
                    placeholder="http://127.0.0.1:18624"
                    className="w-full px-3 py-2 rounded-xl bg-[#142238] border border-slate-700 text-white font-mono disabled:opacity-60"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-400 mb-1">
                    مسار القراءة الذكية للوثائق (AI OCR)
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    disabled={!canEditSettings}
                    value={globalSettings.aiOcrEndpoint}
                    onChange={(e) =>
                      setGlobalSettings((prev) => ({ ...prev, aiOcrEndpoint: e.target.value }))
                    }
                    placeholder="/api/id-archive/extract-id-info"
                    className="w-full px-3 py-2 rounded-xl bg-[#142238] border border-slate-700 text-white font-mono disabled:opacity-60"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                disabled={!canEditSettings || isSavingGlobal}
                onClick={() => void handleSaveGlobalSettings()}
                className="px-6 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-black text-xs flex items-center gap-2 cursor-pointer"
              >
                <Server className="w-4 h-4" />
                <span>{isSavingGlobal ? 'جاري حفظ إعدادات الخادم والشبكة...' : 'حفظ إعدادات الدومين والشبكة للنظام'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB: النشر والتصدير والتحديثات (إدارة التراخيص، تصدير الحزم، وتطبيق التلفزيون Android TV APK) */}
      {activeSettingsTab === 'publishing_export' && (
        <div className="no-print space-y-6">
          <div className="rate-light-surface rounded-2xl bg-white text-slate-900 border border-slate-200 overflow-hidden shadow-lg p-3 sm:p-5">
            <SystemUpdateTab
              historyLogs={rateLogs}
              onUpdateSuccess={() => {
                setSaveMessage('تم تحديث ومزامنة حزم النشر والتصدير بنجاح.');
                setTimeout(() => setSaveMessage(''), 4000);
              }}
            />
          </div>
        </div>
      )}

      {/* TAB 3: الأجهزة والسكنر والطابعة و Regula */}
      {activeSettingsTab === 'devices' && (
        <div className="no-print space-y-6">
          <div className="p-6 rounded-2xl bg-[#142238] border border-slate-800 space-y-6">
            <div className="border-b border-slate-800 pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h3 className="text-xs font-bold text-amber-400 flex items-center gap-2">
                <Monitor className="w-4 h-4" />
                <span>تعريف وحذف الأجهزة (السكنر · الطابعات · الكاميرا):</span>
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
                className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-[11px] inline-flex items-center gap-1.5"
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
                      className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-amber-300 font-bold"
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
            <div className="flex items-center gap-2 text-amber-200 font-bold">
              <ShieldCheck className="w-4 h-4 shrink-0 text-amber-400" />
              <span>
                خدمة Windows المحلية (WIA / TWAIN) غير متصلة على هذا الحاسوب بعد — ثبّت الخدمة المحلية مرة واحدة ثم اضغط «طلب إذن الشبكة المحلية وفحص الأجهزة» ({activeScannerLabel ? `السكنر المكتشف: ${activeScannerLabel}` : 'جاهز للربط من أي حاسوب'}).
              </span>
            </div>
          )}
        </div>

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
                    className="px-3 py-2 rounded-lg bg-[#1b3a4b] hover:bg-[#244c62] border border-amber-400/30 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Wifi className="w-3.5 h-3.5 text-amber-300" />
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
                      className="px-2 py-1 rounded bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 text-[10px] font-bold flex items-center gap-1 transition cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>إعادة سحب</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setTestScannerPreview(null)}
                      className="px-2 py-1 rounded bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 text-[10px] font-bold flex items-center gap-1 transition cursor-pointer"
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
                  <Printer className="w-4 h-4 text-amber-400" />
                  <span>إعدادات الطابعة (Printer)</span>
                </span>
                {bridgeStatus.connected && bridgeStatus.printers.length > 0 ? (
                  <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">
                    {bridgeStatus.printers.length} طابعة
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[10px] font-bold">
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
                className="flex-1 py-2.5 rounded-xl bg-[#1b3a4b] hover:bg-[#234b60] border border-amber-400/30 text-white font-bold text-xs transition flex items-center justify-center gap-2 cursor-pointer"
              >
                <Printer className="w-4 h-4 text-amber-300" />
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

          {/* قارئ الجوازات والهويات (Regula Document Reader) */}
          <div className="p-6 rounded-2xl bg-[#142238] border border-slate-800 space-y-4">
            <div className="border-b border-slate-800 pb-3 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-bold text-amber-400 flex items-center gap-2">
                <IdCard className="w-4 h-4" />
                <span>قارئ الجوازات والهويات (Regula Document Reader):</span>
              </h3>
              <label className="flex items-center gap-2 text-xs text-slate-200 font-bold cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.regulaEnabled !== false}
                  onChange={(e) => {
                    const next: DeviceSettings = { ...settings, regulaEnabled: e.target.checked };
                    setSettings(next);
                    ArchiveStorage.saveDeviceSettings(next);
                  }}
                  className="w-4 h-4 accent-amber-500"
                />
                <span>تفعيل القراءة عبر Regula أولاً (مع بديل القراءة الذكية بالذكاء الاصطناعي)</span>
              </label>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
              <div className="md:col-span-2">
                <label className="block text-[11px] font-bold text-slate-400 mb-1">
                  عنوان خدمة Regula Web API المحلية:
                </label>
                <input
                  type="text"
                  value={settings.regulaServiceUrl || globalSettings.regulaServiceUrl || 'http://localhost:8080'}
                  onChange={(e) => {
                    const next: DeviceSettings = { ...settings, regulaServiceUrl: e.target.value };
                    setSettings(next);
                    ArchiveStorage.saveDeviceSettings(next);
                    setGlobalSettings((prev) => ({ ...prev, regulaServiceUrl: e.target.value }));
                  }}
                  placeholder="http://localhost:8080"
                  className="w-full px-3 py-2 rounded-xl bg-[#0a121e] border border-slate-700 text-xs text-white font-mono focus:outline-none focus:border-amber-500"
                />
              </div>
              <button
                type="button"
                disabled={isProbingRegula}
                onClick={async () => {
                  setIsProbingRegula(true);
                  setRegulaProbeMsg(null);
                  try {
                    const status = await RegulaService.probeRegulaStatus(
                      settings.regulaServiceUrl || globalSettings.regulaServiceUrl
                    );
                    if (status.online) {
                      setRegulaProbeMsg({
                        ok: true,
                        text: `خدمة Regula متصلة ونشطة${status.version ? ` (الإصدار: ${status.version})` : ''}.`,
                      });
                    } else {
                      setRegulaProbeMsg({
                        ok: false,
                        text: 'خدمة Regula المحلية غير متاحة حالياً — سيعمل النظام تلقائياً بالقراءة الذكية للوثائق عند المسح.',
                      });
                    }
                  } finally {
                    setIsProbingRegula(false);
                  }
                }}
                className="px-4 py-2 rounded-xl bg-[#1b3a4b] hover:bg-[#244c62] border border-amber-400/35 text-white text-xs font-bold flex items-center justify-center gap-2 transition disabled:opacity-60 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-amber-300 ${isProbingRegula ? 'animate-spin' : ''}`} />
                <span>{isProbingRegula ? 'جاري الفحص...' : 'اختبار اتصال Regula'}</span>
              </button>
            </div>

            {regulaProbeMsg && (
              <div
                className={`p-3 rounded-xl text-xs font-bold border ${
                  regulaProbeMsg.ok
                    ? 'bg-emerald-950/70 border-emerald-500/40 text-emerald-300'
                    : 'bg-amber-950/60 border-amber-500/40 text-amber-200'
                }`}
              >
                {regulaProbeMsg.text}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: الصيرفة والعملات والنسخ الاحتياطي الشامل */}
      {activeSettingsTab === 'ledger_backup' && (
        <div className="no-print space-y-6">
          <div className="p-6 rounded-2xl bg-[#142238] border border-slate-800 space-y-4">
            <div className="border-b border-slate-800 pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-xs font-bold text-amber-400 flex items-center gap-2">
                  <DatabaseBackup className="w-4 h-4" />
                  <span>النسخ الاحتياطي الشامل للنظام الموحد (ZIP):</span>
                </h3>
                <p className="text-[11px] text-slate-400 mt-1">
                  تنزيل نسخة احتياطية كاملة تشمل قاعدة بيانات الصيرفة والحوالات، الإعدادات العامة، سجلات الأرشيف، بيانات المستخدمين والصلاحيات (SQLite)، وكافة الهويات والمستندات المؤرشفة.
                </p>
              </div>
              <button
                type="button"
                disabled={isDownloadingBackup}
                onClick={async () => {
                  setIsDownloadingBackup(true);
                  setDeviceError('');
                  try {
                    await AuthArchiveService.downloadUnifiedBackupZip();
                    setSaveMessage('تم تجهيز وتنزيل النسخة الاحتياطية الشاملة (ZIP) بنجاح.');
                    setTimeout(() => setSaveMessage(''), 4000);
                  } catch (err: any) {
                    setDeviceError(err?.message || 'تعذر تنزيل النسخة الاحتياطية الشاملة');
                  } finally {
                    setIsDownloadingBackup(false);
                  }
                }}
                className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white font-black text-xs flex items-center gap-2 shrink-0 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>{isDownloadingBackup ? 'جاري التجهيز...' : 'تحميل نسخة احتياطية شاملة (ZIP)'}</span>
              </button>
            </div>
          </div>

          {/* شريط التنقل لإعدادات الصيرفة المتخصصة */}
          <div className="p-4 rounded-2xl bg-[#142238] border border-slate-800 space-y-4">
            <div className="flex flex-wrap items-center gap-2 border-b border-slate-800 pb-3">
              {[
                { id: 'currencies' as LedgerSettingsSubTab, label: 'العملات وأسعار الصرف' },
                { id: 'countries' as LedgerSettingsSubTab, label: 'البلدان والمدن' },
                { id: 'license' as LedgerSettingsSubTab, label: 'الترخيص والتفعيل' },
                { id: 'backup' as LedgerSettingsSubTab, label: 'نسخ واستعادة JSON' },
                { id: 'updates' as LedgerSettingsSubTab, label: 'بيانات الخادم والتطبيق' },
              ].map((sub) => (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => setLedgerSubTab(sub.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                    ledgerSubTab === sub.id
                      ? 'bg-amber-500 text-slate-950 font-black'
                      : 'bg-[#0a121e] text-slate-200 border border-slate-800 hover:bg-slate-800'
                  }`}
                >
                  {sub.label}
                </button>
              ))}
            </div>

            <WebSettingsScreen
              activeTab={ledgerSubTab}
              onSelectTab={(sub) => setLedgerSubTab(sub)}
              companyInfo={{
                name: globalSettings.companyName,
                phone: globalSettings.companyPhone,
                address: globalSettings.companyAddress,
                logo: globalSettings.companyLogo,
              }}
              onUpdateCompanyInfo={(info) => {
                void handleSaveGlobalSettings({
                  companyName: info.name,
                  companyPhone: info.phone,
                  companyAddress: info.address,
                  companyLogo: info.logo || '',
                });
              }}
              editionInfo={editionInfo}
              onRefreshEditionInfo={() => {
                fetch('/api/system/edition-info')
                  .then((r) => (r.ok ? r.json() : null))
                  .then((info) => {
                    if (info) setEditionInfo(info);
                  })
                  .catch(() => {});
              }}
              currentUser={{
                name: currentUser?.displayName || 'مدير النظام',
                role: currentUser?.role === 'admin' ? 'مدير' : 'موظف',
                email: currentUser?.username ? `${currentUser.username}@system.local` : 'admin@system.local',
              }}
              accounts={ledgerDb.accounts}
              transactions={ledgerDb.transactions}
              currencies={ledgerDb.currencies}
              onRestoreData={(restored) => {
                const merged = {
                  accounts: restored.accounts || ledgerDb.accounts,
                  transactions: restored.transactions || ledgerDb.transactions,
                  currencies: restored.currencies || ledgerDb.currencies,
                };
                setLedgerDb(merged);
                if (canEditSettings) {
                  void fetch('/api/database', {
                    method: 'POST',
                    headers: AuthArchiveService.getAuthHeaders({ 'Content-Type': 'application/json' }),
                    body: JSON.stringify(merged),
                  }).catch(() => {});
                }
              }}
            />
          </div>
        </div>
      )}

      {activeSettingsTab === 'mobile_link' && (
        <div className="mt-2">
          <MobileLinkSettingsPanel />
        </div>
      )}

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
