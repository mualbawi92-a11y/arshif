import React, { useState, useEffect, useRef } from 'react';
import { 
  Save, 
  RotateCcw, 
  DollarSign, 
  Globe, 
  Store, 
  Plus, 
  Trash2, 
  Search,
  ArrowUp,
  ArrowDown,
  Eye,
  EyeOff,
  History,
  TrendingUp,
  ArrowRight,
  Calculator,
  Share2,
  Printer,
  Link2,
  Copy,
  Check,
  ExternalLink,
  Tv,
  Radio,
  Type,
  Sparkles,
  Sliders,
  CheckCircle2,
  AlertCircle,
  Megaphone,
  Users,
  LogOut,
  User,
  ShieldCheck,
  X,
  Power,
  Volume2,
  UploadCloud,
  ChevronDown,
  Building2,
  Coins,
  ArrowUpDown,
  MoreVertical,
  Edit3,
  ChevronLeft,
  ListFilter,
  Sun,
  Moon,
  Palette
} from 'lucide-react';
import { UsdRateData, CurrencyItem, ShopInfo, PriceHistoryLog, AppUser, ThemeMode } from '../types';
import { formatNumber, formatPreciseNumber, formatIQD, getCurrentTimeArabic } from '../utils/formatters';
import { formatAmountWithCommas, parseFormattedNumber } from '../../../utils/numberFormat';
import { saveServerState, applySettingsToAllBranches } from '../utils/api';
import { useDeviceDetector } from '../utils/deviceDetector';
import { playUsdRateChangeAlert, getAirportChimeStyle, setAirportChimeStyle, AirportChimeStyle, isAudioAlertEnabled, setAudioAlertEnabled } from '../utils/audioAlert';
import { AddCurrencyModal } from './AddCurrencyModal';
import { EditCurrencyModal } from './EditCurrencyModal';
import { FlagIcon } from './Flags';
import { ExternalLinksModal } from './ExternalLinksModal';
import { UsersManagementTab } from './UsersManagementTab';
import { CurrencyPriceCalculator } from './CurrencyPriceCalculator';
import { SystemUpdateTab } from './SystemUpdateTab';
import { NetworkSettingsTab } from './NetworkSettingsTab';
import { ClientActivationBanner } from './ClientActivationBanner';
import { CommercialAdsTab } from './CommercialAdsTab';
import { CommercialAdItem } from '../types';
import { getEnglishName, getArabicName, getUnitSubtitle } from '../utils/currencyNames';
import { SettingsHubView, SettingsHubDestination } from './SettingsHubView';

class NetworkTabErrorBoundary extends React.Component<
  { children: React.ReactNode; onBack: () => void },
  { hasError: boolean; errorMsg: string }
> {
  declare props: { children: React.ReactNode; onBack: () => void };
  declare state: { hasError: boolean; errorMsg: string };

  constructor(props: { children: React.ReactNode; onBack: () => void }) {
    super(props);
    this.state = { hasError: false, errorMsg: '' };
  }
  static getDerivedStateFromError(err: any) {
    return { hasError: true, errorMsg: err?.message || String(err) };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="max-w-2xl mx-auto p-6 bg-white rounded-2xl border border-rose-200 shadow-sm space-y-3 text-right" dir="rtl">
          <div className="text-sm font-black text-rose-800">تعذر عرض إعدادات الشبكة والدومين</div>
          <p className="text-xs text-slate-600 font-mono" dir="ltr">{this.state.errorMsg}</p>
          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 bg-[#004d2e] text-white rounded-xl text-xs font-bold cursor-pointer"
            >
              إعادة تحميل الصفحة
            </button>
            <button
              type="button"
              onClick={this.props.onBack}
              className="px-4 py-2 bg-slate-100 text-slate-800 rounded-xl text-xs font-bold cursor-pointer"
            >
              العودة إلى الإعدادات
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export type ControlPanelTabId =
  | 'settings'
  | 'currencies'
  | 'usd'
  | 'typography'
  | 'shop'
  | 'logs'
  | 'users'
  | 'system-update'
  | 'network'
  | 'ads'
  | 'companies'
  | 'links';

interface ControlPanelProps {
  usdData: UsdRateData;
  setUsdData: React.Dispatch<React.SetStateAction<UsdRateData>>;
  currencies: CurrencyItem[];
  setCurrencies: React.Dispatch<React.SetStateAction<CurrencyItem[]>>;
  shopInfo: ShopInfo;
  setShopInfo: React.Dispatch<React.SetStateAction<ShopInfo>>;
  onSaveSuccess: (
    msg?: string,
    dataOverride?: {
      usdData?: UsdRateData;
      currencies?: CurrencyItem[];
      shopInfo?: ShopInfo;
      historyLogs?: PriceHistoryLog[];
      users?: AppUser[];
    }
  ) => Promise<any> | void;
  onResetDefaults: () => void;
  addHistoryLog: (title: string, detail: string) => void;
  onBackToDisplay: () => void;
  historyLogs?: PriceHistoryLog[];
  onOpenCalculator?: () => void;
  onOpenPoster?: () => void;
  currentUser?: AppUser;
  onLogout?: () => void;
  users?: AppUser[];
  setUsers?: (users: AppUser[]) => void;
  themeMode?: ThemeMode;
  setThemeMode?: React.Dispatch<React.SetStateAction<ThemeMode>>;
  activeBranch?: string;
  onSwitchBranch?: (slug: string) => void;
  onPreviewAd?: (ad: CommercialAdItem) => void;
  onDirtyStateChange?: (isDirty: boolean) => void;
  initialTab?: ControlPanelTabId;
  hideTopHeader?: boolean;
  onBackToUnifiedHome?: () => void;
}

export const ControlPanel: React.FC<ControlPanelProps> = ({
  usdData,
  setUsdData,
  currencies,
  setCurrencies,
  shopInfo,
  setShopInfo,
  onSaveSuccess,
  onResetDefaults,
  addHistoryLog,
  onBackToDisplay,
  historyLogs = [],
  onOpenCalculator,
  onOpenPoster,
  currentUser,
  onLogout,
  users = [],
  setUsers,
  themeMode,
  setThemeMode,
  activeBranch,
  onSwitchBranch,
  onPreviewAd,
  onDirtyStateChange,
  initialTab,
  hideTopHeader = false,
  onBackToUnifiedHome,
}) => {
  const [localUsd, setLocalUsd] = useState<UsdRateData>(usdData);
  const [localCurrencies, setLocalCurrencies] = useState<CurrencyItem[]>(currencies);
  const [localShop, setLocalShop] = useState<ShopInfo>(shopInfo);
  const [activeTab, setActiveTab] = useState<ControlPanelTabId>(
    initialTab === 'usd' ? 'currencies' : (initialTab || 'settings')
  );
  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab === 'usd' ? 'currencies' : initialTab);
    }
  }, [initialTab]);
  const [searchFilter, setSearchFilter] = useState<string>('');
  const [filterMode, setFilterMode] = useState<'all' | 'enabled' | 'disabled'>('all');
  const [isAddModalOpen, setIsAddModalOpen] = useState<boolean>(false);
  const [isLinksModalOpen, setIsLinksModalOpen] = useState<boolean>(false);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [editingCurrency, setEditingCurrency] = useState<CurrencyItem | null>(null);
  const [activeMenuCurrencyId, setActiveMenuCurrencyId] = useState<string | null>(null);
  const [isFilterDropdownOpen, setIsFilterDropdownOpen] = useState<boolean>(false);
  const [isReorderMode, setIsReorderMode] = useState<boolean>(false);
  const [activeCalcCurrencyId, setActiveCalcCurrencyId] = useState<string | null>(null);
  const [calcTargetField, setCalcTargetField] = useState<'buy' | 'sell' | 'both'>('both');
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState<boolean>(false);
  const [networkSaveTick, setNetworkSaveTick] = useState<number>(0);
  const [displayCopied, setDisplayCopied] = useState<boolean>(false);
  const [lastSavedNotice, setLastSavedNotice] = useState<string | null>(null);
  const [confirmClearStep, setConfirmClearStep] = useState<boolean>(false);
  const [confirmRestoreStep, setConfirmRestoreStep] = useState<boolean>(false);
  const [selectedChimeStyle, setSelectedChimeStyle] = useState<AirportChimeStyle>(() => getAirportChimeStyle());
  const [audioAlertEnabled, setAudioAlertEnabledState] = useState<boolean>(() => isAudioAlertEnabled());
  const [priceDrafts, setPriceDrafts] = useState<Record<string, string>>({});
  const [usdDrafts, setUsdDrafts] = useState<{ buy100?: string; sell100?: string; officialRate100?: string }>({});
  const deviceInfo = useDeviceDetector();

  const isLocallyModifiedRef = useRef<boolean>(false);
  const localEditSeqRef = useRef<number>(0);
  const activeSaveRequestsRef = useRef<number>(0);

  const markLocalModified = (markUnsaved: boolean = true) => {
    localEditSeqRef.current += 1;
    isLocallyModifiedRef.current = true;
    onDirtyStateChange?.(true);
    if (markUnsaved) {
      setHasUnsavedChanges(true);
    }
    return localEditSeqRef.current;
  };

  const clearLocalModified = (expectedSeq?: number) => {
    if (expectedSeq !== undefined && localEditSeqRef.current !== expectedSeq) {
      // User made newer edits while the save was in flight — keep dirty lock active
      setHasUnsavedChanges(true);
      onDirtyStateChange?.(true);
      return false;
    }
    isLocallyModifiedRef.current = false;
    setHasUnsavedChanges(false);
    onDirtyStateChange?.(false);
    setNetworkSaveTick((prev) => prev + 1);
    return true;
  };

  // Live ref mirrors prevent stale closures when saving immediately after state updates
  const localUsdRef = useRef<UsdRateData>(localUsd);
  const localCurrenciesRef = useRef<CurrencyItem[]>(localCurrencies);
  const localShopRef = useRef<ShopInfo>(localShop);
  const usersRef = useRef<AppUser[]>(users);
  const historyLogsRef = useRef<PriceHistoryLog[]>(historyLogs);

  useEffect(() => { localUsdRef.current = localUsd; }, [localUsd]);
  useEffect(() => { localCurrenciesRef.current = localCurrencies; }, [localCurrencies]);
  useEffect(() => { localShopRef.current = localShop; }, [localShop]);
  useEffect(() => { usersRef.current = users; }, [users]);
  useEffect(() => { historyLogsRef.current = historyLogs; }, [historyLogs]);
  useEffect(() => {
    return () => { onDirtyStateChange?.(false); };
  }, [onDirtyStateChange]);

  // Multi-branch state and management
  const [branchesList, setBranchesList] = useState<Array<{ name: string; slug: string }>>([
    { name: 'الفرع الرئيسي', slug: 'main' }
  ]);
  const [activeBranchSlug, setActiveBranchSlug] = useState<string>(() => {
    return activeBranch || localStorage.getItem('ataa_active_branch_v62') || localStorage.getItem('ataa_active_branch') || 'main';
  });

  const lastActiveBranchRef = useRef<string>(activeBranchSlug);

  useEffect(() => {
    if (activeBranch && activeBranch !== lastActiveBranchRef.current) {
      lastActiveBranchRef.current = activeBranch;
      setActiveBranchSlug(activeBranch);
      isLocallyModifiedRef.current = false;
      setHasUnsavedChanges(false);
      onDirtyStateChange?.(false);
      setPriceDrafts({});
      setUsdDrafts({});
      localUsdRef.current = usdData;
      localCurrenciesRef.current = currencies;
      localShopRef.current = shopInfo;
      setLocalUsd(usdData);
      setLocalCurrencies(currencies);
      setLocalShop(shopInfo);
    }
  }, [activeBranch, usdData, currencies, shopInfo, onDirtyStateChange]);
  const [isBranchDropdownOpen, setIsBranchDropdownOpen] = useState(false);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);

  const handleSelectTab = (tab: ControlPanelTabId) => {
    setActiveTab(tab === 'usd' ? 'currencies' : tab);
  };
  const [isBranchManagerModalOpen, setIsBranchManagerModalOpen] = useState(false);
  const [newBranchName, setNewBranchName] = useState('');
  const [newBranchSlug, setNewBranchSlug] = useState('');
  const [branchToDelete, setBranchToDelete] = useState<{ slug: string; name: string } | null>(null);
  const [isDeletingBranch, setIsDeletingBranch] = useState(false);
  const [copiedBranchSlug, setCopiedBranchSlug] = useState<string | null>(null);

  const branchMenuRef = useRef<HTMLDivElement>(null);
  const userMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const fetchBranches = async () => {
      try {
        const res = await fetch('/api/branches?t=' + Date.now());
        if (res.ok) {
          const data = await res.json();
          if (data && Array.isArray(data.branches) && data.branches.length > 0) {
            setBranchesList(data.branches);
          }
        }
      } catch (err) {
        console.warn('Could not fetch branches:', err);
      }
    };
    fetchBranches();

    const handleOutsideClick = (e: MouseEvent) => {
      if (branchMenuRef.current && !branchMenuRef.current.contains(e.target as Node)) {
        setIsBranchDropdownOpen(false);
      }
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setIsUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const activeBranchName = branchesList.find(b => b.slug === activeBranchSlug)?.name || (activeBranchSlug === 'main' ? 'الفرع الرئيسي' : activeBranchSlug);

  const handleSwitchBranch = (slug: string) => {
    let cleanSlug = slug.toLowerCase().replace(/[^a-z0-9_-]/g, '') || 'main';
    if (cleanSlug.replace(/[-_]/g, '').length === 0) cleanSlug = 'main';
    if (cleanSlug === '-----') cleanSlug = 'muthanna';
    try {
      localStorage.setItem('ataa_active_branch_v62', cleanSlug);
      localStorage.setItem('ataa_active_branch', cleanSlug);
    } catch {}
    setActiveBranchSlug(cleanSlug);
    setIsBranchDropdownOpen(false);
    isLocallyModifiedRef.current = false;
    setHasUnsavedChanges(false);
    onDirtyStateChange?.(false);
    setPriceDrafts({});
    setUsdDrafts({});
    window.dispatchEvent(new CustomEvent('ataa-branch-change', { detail: { branch: cleanSlug } }));
    if (onSwitchBranch) {
      onSwitchBranch(cleanSlug);
    } else {
      window.location.reload();
    }
  };

  const handleOpenDisplayScreen = () => {
    onBackToDisplay();
  };

  const handleCreateBranch = async () => {
    if (!newBranchName.trim()) return;
    const cleanName = newBranchName.trim();
    const customSlug = newBranchSlug.trim();
    try {
      const res = await fetch('/api/branches', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: cleanName,
          slug: customSlug,
          shopInfo: {
            ...localShop,
            name: cleanName,
            subTitle: 'أسعار الصرف والعملات الأجنبية المباشرة'
          }
        })
      });
      if (res.ok) {
        const data = await res.json();
        if (data && data.branches) {
          setBranchesList(data.branches);
        }
        setNewBranchName('');
        setNewBranchSlug('');
        setIsBranchManagerModalOpen(false);
        const finalSlug = data.branch?.slug || 'main';
        handleSwitchBranch(finalSlug);
      }
    } catch (err) {
      console.error('Error creating branch:', err);
    }
  };

  const handleDeleteBranch = (slug: string, name: string) => {
    if (slug === 'main') {
      showSavedFeedback('لا يمكن حذف الفرع الرئيسي');
      return;
    }
    setBranchToDelete({ slug, name });
  };

  const handleConfirmDeleteBranch = async () => {
    if (!branchToDelete) return;
    const { slug, name } = branchToDelete;
    setIsDeletingBranch(true);
    try {
      const res = await fetch('/api/branches/' + encodeURIComponent(slug), {
        method: 'DELETE'
      });
      if (res.ok) {
        const data = await res.json();
        if (data && data.branches) {
          setBranchesList(data.branches);
        }
        if (activeBranchSlug === slug) {
          handleSwitchBranch('main');
        }
        showSavedFeedback(`تم حذف فرع "${name}" بنجاح ✅`);
      } else {
        const errData = await res.json().catch(() => ({}));
        showSavedFeedback(errData.error || 'تعذر حذف الفرع');
      }
    } catch (err) {
      console.error('Error deleting branch:', err);
      showSavedFeedback('حدث خطأ أثناء الاتصال بالسيرفر لحذف الفرع');
    } finally {
      setIsDeletingBranch(false);
      setBranchToDelete(null);
    }
  };

  const [isApplyingToAll, setIsApplyingToAll] = useState<boolean>(false);

  // Apply typography, row spacing, and display settings to all companies / branches
  const handleApplySettingsToAllCompanies = async () => {
    if (isApplyingToAll) return;
    setIsApplyingToAll(true);
    const snapshotShop = localShopRef.current;
    const snapshotUsd = localUsdRef.current;
    const snapshotCurrencies = localCurrenciesRef.current;
    const snapshotUsers = usersRef.current;
    const snapshotLogs = historyLogsRef.current || [];
    isLocallyModifiedRef.current = true;
    try {
      // 1. Immediately persist current local shopInfo to the active branch
      const saved = await onSaveSuccess('جاري تعميم الإعدادات على جميع الشركات...', {
        usdData: snapshotUsd,
        currencies: snapshotCurrencies,
        shopInfo: snapshotShop,
        historyLogs: snapshotLogs,
        users: snapshotUsers,
      });

      if (saved !== false) {
        isLocallyModifiedRef.current = false;
        setHasUnsavedChanges(false);
      }

      // 2. Call central server to propagate typography, theme, row spacing, and appearance to all branches
      const res = await applySettingsToAllBranches(snapshotShop);
      if (res.success) {
        addHistoryLog(
          'تعميم الإعدادات على كل الشركات',
          `تم تطبيق إعدادات الخط (${snapshotShop.fontFamily || 'cairo'}) وتباعد الأسطر (${snapshotShop.tableRowHeightPx || 42}px) والمظهر على جميع الشركات والفروع بنجاح`
        );
        showSavedFeedback('تم تطبيق جميع إعدادات الخط والمظهر وتباعد الأسطر على كل الشركات بنجاح ✅');
      } else {
        showSavedFeedback(res.error || 'تعذر تطبيق الإعدادات على جميع الشركات');
      }
    } catch (err) {
      console.error('Error applying settings to all companies:', err);
      showSavedFeedback('حدث خطأ أثناء تطبيق الإعدادات على جميع الشركات');
    } finally {
      setIsApplyingToAll(false);
    }
  };

  // Sync from props only when parent updates from remote server and user isn't editing
  useEffect(() => {
    if (!isLocallyModifiedRef.current) {
      localUsdRef.current = usdData;
      localCurrenciesRef.current = currencies;
      localShopRef.current = shopInfo;
      setLocalUsd(usdData);
      setLocalCurrencies(currencies);
      setLocalShop(shopInfo);
      setUsdDrafts({});
    }
  }, [usdData, currencies, shopInfo]);

  // Permission Verification for Tabs
  const canAccess = (tab: ControlPanelTabId): boolean => {
    if (tab === 'settings' || tab === 'links' || tab === 'companies') return true;
    if (!currentUser) return true;
    if (currentUser.role === 'admin') return true;
    switch (tab) {
      case 'usd':
        return !!currentUser.permissions?.canEditUsd;
      case 'currencies':
        return !!currentUser.permissions?.canEditCurrencies;
      case 'shop':
      case 'ads':
        return !!currentUser.permissions?.canEditShopInfo;
      case 'typography':
        return !!currentUser.permissions?.canEditTypography;
      case 'logs':
        return !!currentUser.permissions?.canViewLogs;
      case 'users':
        return !!currentUser.permissions?.canManageUsers;
      case 'system-update':
      case 'network':
        return false;
      default:
        return false;
    }
  };

  // Ensure activeTab is accessible to the logged-in user
  useEffect(() => {
    if (currentUser && !canAccess(activeTab)) {
      const tabOrder: ControlPanelTabId[] = [
        'settings',
        'usd',
        'currencies',
        'shop',
        'typography',
        'ads',
        'companies',
        'logs',
        'links',
        'users',
        'system-update',
        'network'
      ];
      const firstAccessible = tabOrder.find((t) => canAccess(t));
      if (firstAccessible) {
        setActiveTab(firstAccessible);
      }
    }
  }, [currentUser, activeTab]);

  const currentAdminUrl = typeof window !== 'undefined' ? `${window.location.origin}/admin` : '';
  const getBranchDisplayUrl = (slug?: string) => {
    if (typeof window === 'undefined') return '';
    const targetSlug = slug || activeBranchSlug || 'main';
    return `${window.location.origin}/display?branch=${encodeURIComponent(targetSlug)}`;
  };
  const currentDisplayUrl = getBranchDisplayUrl(activeBranchSlug);

  const copyDisplayUrl = () => {
    navigator.clipboard.writeText(currentDisplayUrl).then(() => {
      setDisplayCopied(true);
      setTimeout(() => setDisplayCopied(false), 2500);
    });
  };

  const [isSaving, setIsSaving] = useState<boolean>(false);

  const showSavedFeedback = (msg: string) => {
    setLastSavedNotice(msg);
    setTimeout(() => setLastSavedNotice(null), 3500);
  };

  // Update shop draft locally without closing the modification lock
  const updateShopDraft = (patch: Partial<ShopInfo>, markUnsaved: boolean = true) => {
    const nextShop: ShopInfo = { ...localShopRef.current, ...patch };
    localShopRef.current = nextShop;
    markLocalModified(markUnsaved);
    setLocalShop(nextShop);
    setShopInfo(nextShop);
    return nextShop;
  };

  // Persist a shop setting immediately, keeping isLocallyModifiedRef true until server save settles
  const saveInstantShopPatch = async (
    patch: Partial<ShopInfo>,
    toastMsg: string,
    feedbackMsg?: string
  ): Promise<boolean> => {
    const nextShop: ShopInfo = { ...localShopRef.current, ...patch };
    localShopRef.current = nextShop;
    const saveSeq = markLocalModified(false);
    setLocalShop(nextShop);
    try {
      const result = await onSaveSuccess(toastMsg, {
        usdData: localUsdRef.current,
        currencies: localCurrenciesRef.current,
        shopInfo: nextShop,
        historyLogs: historyLogsRef.current || [],
        users: usersRef.current,
      });
      if (result !== false) {
        clearLocalModified(saveSeq);
        showSavedFeedback(feedbackMsg || toastMsg);
        return true;
      }
      setHasUnsavedChanges(true);
      onDirtyStateChange?.(true);
      showSavedFeedback('تعذر حفظ التعديل على السيرفر المركزي ❌');
      return false;
    } catch (err) {
      console.error('Instant shop save failed:', err);
      setHasUnsavedChanges(true);
      onDirtyStateChange?.(true);
      showSavedFeedback('تعذر حفظ التعديل على السيرفر المركزي ❌');
      return false;
    }
  };

  const handleSaveAll = async (
    customMsg?: string,
    shopOverride?: ShopInfo,
    usersOverride?: AppUser[]
  ): Promise<boolean> => {
    activeSaveRequestsRef.current += 1;
    setIsSaving(true);
    const saveSeq = markLocalModified(false);

    const currentUsd = localUsdRef.current;
    const currentCurrencies = localCurrenciesRef.current;
    const currentUsers = usersOverride || usersRef.current;

    let targetShop = shopOverride ? { ...localShopRef.current, ...shopOverride } : localShopRef.current;
    if (!shopOverride && activeTab === 'ads' && targetShop.adsConfig) {
      targetShop = {
        ...targetShop,
        adsConfig: {
          ...targetShop.adsConfig,
          adsUpdatedAt: Date.now(),
        },
      };
    }

    const bRate = (currentUsd.buy100 || 0) / 100;
    const sRate = (currentUsd.sell100 || 0) / 100;

    const synchronizedCurrencies = currentCurrencies.map((c) => {
      if (c.priceCalculationMode !== 'manual_iqd') {
        const bUsd = (c.buyPriceUsd !== undefined && c.buyPriceUsd > 0)
          ? c.buyPriceUsd
          : (bRate > 0 && c.buyPrice
              ? ((c.buyPrice / bRate) >= 1 ? Number((c.buyPrice / bRate).toFixed(4)) : Number((c.buyPrice / bRate).toFixed(12)))
              : 0);
        const sUsd = (c.sellPriceUsd !== undefined && c.sellPriceUsd > 0)
          ? c.sellPriceUsd
          : (sRate > 0 && c.sellPrice
              ? ((c.sellPrice / sRate) >= 1 ? Number((c.sellPrice / sRate).toFixed(4)) : Number((c.sellPrice / sRate).toFixed(12)))
              : 0);

        const calculatedBuyIqd = (bUsd > 0 && bRate > 0)
          ? (bUsd >= 1 ? Math.round(bUsd * bRate) : Number((bUsd * bRate).toFixed(12)))
          : c.buyPrice;
        const calculatedSellIqd = (sUsd > 0 && sRate > 0)
          ? (sUsd >= 1 ? Math.round(sUsd * sRate) : Number((sUsd * sRate).toFixed(12)))
          : c.sellPrice;

        return {
          ...c,
          buyPriceUsd: bUsd,
          sellPriceUsd: sUsd,
          buyPrice: calculatedBuyIqd,
          sellPrice: calculatedSellIqd,
        };
      }
      return c;
    });

    // Update local refs/drafts immediately while App.tsx handles single optimistic batch
    localCurrenciesRef.current = synchronizedCurrencies;
    localShopRef.current = targetShop;
    if (usersOverride) {
      usersRef.current = usersOverride;
    }
    setLocalCurrencies(synchronizedCurrencies);
    setLocalShop(targetShop);
    setPriceDrafts({});
    setUsdDrafts({});

    const logTitle = 'حفظ وتطبيق التغييرات';
    const logDetail = `تحديث أسعار الدولار (${currentUsd.buy100 || 0} / ${currentUsd.sell100 || 0}) وإعدادات العملات والشركة`;
    const newLog: PriceHistoryLog = {
      id: Date.now().toString(),
      timestamp: getCurrentTimeArabic(),
      title: logTitle,
      detail: logDetail,
    };
    const updatedLogs = [newLog, ...(historyLogsRef.current || []).slice(0, 49)];
    historyLogsRef.current = updatedLogs;

    const msgText = customMsg || 'تم حفظ وتطبيق التغييرات وتحديث قاعدة البيانات وشاشات العرض بنجاح ✅';

    try {
      const saved = await onSaveSuccess(msgText, {
        usdData: currentUsd,
        currencies: synchronizedCurrencies,
        shopInfo: targetShop,
        historyLogs: updatedLogs,
        users: currentUsers,
      });
      if (saved !== false) {
        clearLocalModified(saveSeq);
        showSavedFeedback(msgText);
        return true;
      }
      setHasUnsavedChanges(true);
      onDirtyStateChange?.(true);
      showSavedFeedback('تعذر الاتصال بالسيرفر المركزي لحفظ التعديلات ❌');
      return false;
    } catch (err) {
      console.error('Error in save:', err);
      setHasUnsavedChanges(true);
      onDirtyStateChange?.(true);
      showSavedFeedback('تعذر الاتصال بالسيرفر المركزي لحفظ التعديلات ❌');
      return false;
    } finally {
      activeSaveRequestsRef.current = Math.max(0, activeSaveRequestsRef.current - 1);
      if (activeSaveRequestsRef.current === 0) {
        setIsSaving(false);
      }
    }
  };

  const handleCurrencyChange = async (id: string, field: keyof CurrencyItem, value: any) => {
    const currentList = localCurrenciesRef.current;
    const updated = currentList.map((c) => (c.id === id ? { ...c, [field]: value } : c));
    localCurrenciesRef.current = updated;
    const saveSeq = markLocalModified(field !== 'enabled');
    setLocalCurrencies(updated);
    if (field === 'enabled') {
      const target = currentList.find((c) => c.id === id);
      const stateText = value ? 'تفعيل' : 'إخفاء';
      addHistoryLog('تغيير حالة ظهور العملة', `${stateText} عملة ${target?.nameAr || ''}`);
      const saved = await onSaveSuccess(`تم ${stateText} عملة ${target?.nameAr || ''} وحفظ التغييرات بنجاح!`, {
        usdData: localUsdRef.current,
        currencies: updated,
        shopInfo: localShopRef.current,
        historyLogs: historyLogsRef.current || [],
        users: usersRef.current,
      });
      if (saved !== false) {
        clearLocalModified(saveSeq);
      }
    }
  };

  const handleShopFieldChange = (field: keyof ShopInfo, value: any) => {
    updateShopDraft({ [field]: value }, true);
  };

  const handleAddNewCurrency = async (newCurrency: CurrencyItem) => {
    const updated = [newCurrency, ...localCurrenciesRef.current];
    localCurrenciesRef.current = updated;
    const saveSeq = markLocalModified(false);
    setLocalCurrencies(updated);
    setPriceDrafts({});
    addHistoryLog('إضافة عملة جديدة', `تمت إضافة ${newCurrency.nameAr} (${newCurrency.code})`);
    const saved = await onSaveSuccess(`تمت إضافة عملة ${newCurrency.nameAr} وبثها لشاشة العرض بنجاح!`, {
      usdData: localUsdRef.current,
      currencies: updated,
      shopInfo: localShopRef.current,
      historyLogs: historyLogsRef.current || [],
      users: usersRef.current,
    });
    if (saved !== false) {
      clearLocalModified(saveSeq);
    }
  };

  const handleDeleteCurrency = async (id: string) => {
    const currentList = localCurrenciesRef.current;
    const target = currentList.find((c) => c.id === id);
    const updated = currentList.filter((c) => c.id !== id);
    localCurrenciesRef.current = updated;
    const saveSeq = markLocalModified(false);
    setLocalCurrencies(updated);
    setDeleteConfirmId(null);
    setPriceDrafts({});
    if (target) {
      addHistoryLog('حذف عملة', `تم حذف عملة ${target.nameAr} (${target.code})`);
      const saved = await onSaveSuccess(`تم حذف عملة ${target.nameAr} من شاشة العرض بنجاح`, {
        usdData: localUsdRef.current,
        currencies: updated,
        shopInfo: localShopRef.current,
        historyLogs: historyLogsRef.current || [],
        users: usersRef.current,
      });
      if (saved !== false) {
        clearLocalModified(saveSeq);
        showSavedFeedback(`تم حذف ${target.nameAr} وحفظ التغييرات بنجاح`);
      }
    }
  };

  const moveCurrency = async (index: number, direction: 'up' | 'down') => {
    const currentList = localCurrenciesRef.current;
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= currentList.length) return;

    const updated = [...currentList];
    const temp = updated[index];
    updated[index] = updated[targetIndex];
    updated[targetIndex] = temp;
    localCurrenciesRef.current = updated;
    const saveSeq = markLocalModified(false);
    setLocalCurrencies(updated);
    const saved = await onSaveSuccess('تم تغيير ترتيب العملات وبثه لشاشة العرض بنجاح!', {
      usdData: localUsdRef.current,
      currencies: updated,
      shopInfo: localShopRef.current,
      historyLogs: historyLogsRef.current || [],
      users: usersRef.current,
    });
    if (saved !== false) {
      clearLocalModified(saveSeq);
    }
  };

  const usdBuySingle = (localUsd.buy100 || 154000) / 100;
  const usdSellSingle = (localUsd.sell100 || 154500) / 100;
  const usdSpread = (localUsd.sell100 || 0) - (localUsd.buy100 || 0);

  // Filtered currencies for view
  const filteredCurrencies = localCurrencies.filter((c) => {
    if (filterMode === 'enabled' && !c.enabled) return false;
    if (filterMode === 'disabled' && c.enabled) return false;
    const q = searchFilter.toLowerCase().trim();
    if (!q) return true;
    return (
      c.nameAr.includes(q) ||
      (c.nameEn && c.nameEn.toLowerCase().includes(q)) ||
      c.code.toLowerCase().includes(q)
    );
  });

  // When user edits USD Price ($ USD):
  const handleCurrencyUsdChange = (id: string, field: 'buyPriceUsd' | 'sellPriceUsd', usdValue: number) => {
    markLocalModified(true);
    const currentUsd = localUsdRef.current;
    const bSingle = (currentUsd.buy100 || 154000) / 100;
    const sSingle = (currentUsd.sell100 || 154500) / 100;

    const updated = localCurrenciesRef.current.map((c) => {
      if (c.id !== id) return c;
      const bUsd = field === 'buyPriceUsd' ? usdValue : (c.buyPriceUsd ?? (bSingle > 0 ? (c.buyPrice >= 1 ? Number((c.buyPrice / bSingle).toFixed(4)) : Number((c.buyPrice / bSingle).toFixed(12))) : 0));
      const sUsd = field === 'sellPriceUsd' ? usdValue : (c.sellPriceUsd ?? (sSingle > 0 ? (c.sellPrice >= 1 ? Number((c.sellPrice / sSingle).toFixed(4)) : Number((c.sellPrice / sSingle).toFixed(12))) : 0));

      const newBuyIqd = bUsd >= 1 ? Math.round(bUsd * bSingle) : Number((bUsd * bSingle).toFixed(12));
      const newSellIqd = sUsd >= 1 ? Math.round(sUsd * sSingle) : Number((sUsd * sSingle).toFixed(12));

      return {
        ...c,
        [field]: usdValue,
        buyPrice: field === 'buyPriceUsd' ? newBuyIqd : c.buyPrice,
        sellPrice: field === 'sellPriceUsd' ? newSellIqd : c.sellPrice,
        priceCalculationMode: 'usd_rate' as const,
      };
    });
    localCurrenciesRef.current = updated;
    setLocalCurrencies(updated);
  };

  // Recalculate all currencies based on the USD exchange rate
  const recalculateAllFromUsd = async (customBuy100?: number, customSell100?: number) => {
    const currentUsd = localUsdRef.current;
    const bRate = (customBuy100 ?? currentUsd.buy100) / 100;
    const sRate = (customSell100 ?? currentUsd.sell100) / 100;

    const saveSeq = markLocalModified(false);
    const updated = localCurrenciesRef.current.map((c) => {
      let bUsd = c.buyPriceUsd;
      let sUsd = c.sellPriceUsd;

      if (bUsd === undefined || bUsd === 0) {
        bUsd = bRate > 0 ? ((c.buyPrice / bRate) >= 1 ? Number((c.buyPrice / bRate).toFixed(4)) : Number((c.buyPrice / bRate).toFixed(12))) : 0;
      }
      if (sUsd === undefined || sUsd === 0) {
        sUsd = sRate > 0 ? ((c.sellPrice / sRate) >= 1 ? Number((c.sellPrice / sRate).toFixed(4)) : Number((c.sellPrice / sRate).toFixed(12))) : 0;
      }

      const calculatedBuyIqd = bUsd >= 1 ? Math.round(bUsd * bRate) : Number((bUsd * bRate).toFixed(12));
      const calculatedSellIqd = sUsd >= 1 ? Math.round(sUsd * sRate) : Number((sUsd * sRate).toFixed(12));

      return {
        ...c,
        buyPriceUsd: bUsd,
        sellPriceUsd: sUsd,
        buyPrice: calculatedBuyIqd > 0 ? calculatedBuyIqd : c.buyPrice,
        sellPrice: calculatedSellIqd > 0 ? calculatedSellIqd : c.sellPrice,
        priceCalculationMode: 'usd_rate' as const,
      };
    });

    localCurrenciesRef.current = updated;
    setLocalCurrencies(updated);
    setPriceDrafts({});
    addHistoryLog('إعادة احتساب الأسعار بالدولار', `تمت مطابقة أسعار العملات مع سعر الدولار (${currentUsd.buy100} / ${currentUsd.sell100})`);
    const saved = await onSaveSuccess('تمت إعادة احتساب كافة أسعار العملات بالدينار بحسب سعر الدولار وبثها لشاشة العرض بنجاح!', {
      usdData: currentUsd,
      currencies: updated,
      shopInfo: localShopRef.current,
      historyLogs: historyLogsRef.current || [],
      users: usersRef.current,
    });
    if (saved !== false) {
      clearLocalModified(saveSeq);
    }
  };

  // Clear / Empty all rates and data for testing
  const handleClearAllData = async () => {
    if (!confirmClearStep) {
      setConfirmClearStep(true);
      setTimeout(() => setConfirmClearStep(false), 4500);
      return;
    }
    setConfirmClearStep(false);
    const emptyUsd: UsdRateData = {
      buy100: 0,
      sell100: 0,
      officialRate100: 0,
      trend: 'stable',
      lastUpdated: '',
      notes: '',
      unitMode: '100usd'
    };
    const emptyCurrencies: CurrencyItem[] = [];
    const emptyLogs: PriceHistoryLog[] = [];

    isLocallyModifiedRef.current = true;
    localUsdRef.current = emptyUsd;
    localCurrenciesRef.current = emptyCurrencies;
    setLocalUsd(emptyUsd);
    setLocalCurrencies(emptyCurrencies);
    setPriceDrafts({});
    setUsdDrafts({});

    try {
      await fetch('/api/clear', { method: 'POST' });
    } catch (e) {
      console.warn(e);
    }

    try {
      const saved = await onSaveSuccess('تم تفريغ كافة البيانات والأسعار بنجاح للاختبار ✅', {
        usdData: emptyUsd,
        currencies: emptyCurrencies,
        shopInfo: localShopRef.current,
        historyLogs: emptyLogs,
        users: usersRef.current,
      });
      if (saved !== false) {
        isLocallyModifiedRef.current = false;
        setHasUnsavedChanges(false);
      }
    } catch (e) {
      console.error(e);
    }
    showSavedFeedback('تم تفريغ كافة البيانات والأسعار بنجاح للاختبار ✅');
  };

  // Restore factory demo currencies
  const handleRestoreDefaultCurrencies = async () => {
    if (!confirmRestoreStep) {
      setConfirmRestoreStep(true);
      setTimeout(() => setConfirmRestoreStep(false), 4500);
      return;
    }
    setConfirmRestoreStep(false);
    try {
      const res = await fetch('/api/restore-defaults', { method: 'POST' });
      if (res.ok) {
        const data = await res.json();
        if (data && data.state) {
          isLocallyModifiedRef.current = false;
          setHasUnsavedChanges(false);
          setPriceDrafts({});
          if (data.state.usdData) {
            localUsdRef.current = data.state.usdData;
            setLocalUsd(data.state.usdData);
            setUsdData(data.state.usdData);
          }
          if (Array.isArray(data.state.currencies)) {
            localCurrenciesRef.current = data.state.currencies;
            setLocalCurrencies(data.state.currencies);
            setCurrencies(data.state.currencies);
          }
          showSavedFeedback('تمت استعادة العملات النموذجية بنجاح ✅');
          return;
        }
      }
    } catch (e) {
      console.error(e);
    }
  };

  return (
    <div className="w-full h-full max-h-full overflow-hidden bg-transparent flex flex-col dir-rtl text-[#071115] font-fam-cairo">
      
      {/* 1. TOP HEADER - HIDDEN WHEN EMBEDDED IN UNIFIED OPTIONS SHELL */}
      {!hideTopHeader && (
      <header className="fin-window-header sticky top-0 z-40 h-16 px-3 sm:px-6 flex items-center justify-between gap-2 shrink-0 select-none">
        
        {/* Right side (RTL start): Back Button (inside sub-pages) + Title + Subtitle */}
        <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0">
          {activeTab !== 'settings' && (
            <button
              type="button"
              onClick={() => handleSelectTab('settings')}
              title="الرجوع إلى القائمة الرئيسية"
              className="h-9 sm:h-10 px-2.5 sm:px-3 rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 flex items-center justify-center gap-1.5 text-white text-xs font-black transition active:scale-95 cursor-pointer shrink-0"
            >
              <ArrowRight className="w-4 h-4 text-white" />
              <span className="hidden sm:inline">رجوع</span>
            </button>
          )}

          <div className="flex flex-col text-right min-w-0">
            <h1 className="text-sm sm:text-lg font-bold text-white leading-tight truncate">
              لوحة التحكم
            </h1>
            <span className="hidden sm:block text-xs text-[#a7f3d0] font-normal leading-tight mt-0.5 truncate">
              إدارة شاملة وسهلة لعملك
            </span>
          </div>
        </div>

        {/* Left side (RTL end): Display Screen shortcut + Company Badge + User Profile */}
        <div className="flex items-center gap-2 sm:gap-3.5 shrink-0">
          <button
            type="button"
            onClick={handleOpenDisplayScreen}
            title={`معاينة شاشة العرض بث المباشر لـ (${activeBranchName})`}
            className="hidden sm:flex bg-white/12 hover:bg-white/22 text-white border border-white/20 rounded-xl px-3 py-2 items-center gap-2 text-xs font-black transition active:scale-95 cursor-pointer shadow-2xs"
          >
            <Tv className="w-4 h-4 text-[#a7f3d0]" />
            <span>شاشة العرض</span>
          </button>

          {/* Company Name Badge (اسم الشركة فقط - نص عادي وليس زر) */}
          <div className="hidden md:flex bg-white/10 text-white border border-white/20 rounded-2xl px-3 sm:px-4 py-1.5 sm:py-2 items-center gap-2 sm:gap-2.5 select-none shadow-2xs">
            <div className="w-8 h-8 rounded-xl bg-white/20 flex items-center justify-center text-white shrink-0 shadow-2xs">
              <Building2 className="w-4.5 h-4.5 text-[#a7f3d0]" />
            </div>

            <div className="flex flex-col text-right min-w-0">
              <span className="text-[10px] text-[#a7f3d0] font-bold leading-tight">
                اسم الشركة:
              </span>
              <span className="text-xs sm:text-sm font-black text-white leading-tight truncate max-w-[150px] sm:max-w-[240px]">
                {activeBranchName}
              </span>
            </div>
          </div>

          {/* Vertical subtle divider */}
          <div className="w-px h-7 bg-white/20 hidden md:block"></div>

          {/* User Profile Info & Avatar */}
          <div className="flex items-center gap-2 sm:gap-3 relative" ref={userMenuRef}>
            <div className="hidden sm:flex flex-col text-right">
              <span className="text-xs sm:text-sm font-bold text-white leading-tight">
                {currentUser?.fullName || 'مصطفى العباوي'}
              </span>
              <span className="text-[10px] sm:text-xs text-[#a7f3d0] font-normal leading-tight mt-0.5">
                {currentUser?.role === 'admin' ? 'مدير النظام' : 'مشرف'}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setIsUserMenuOpen(prev => !prev)}
              title="الملف الشخصي والخيارات"
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-white text-[#007a55] flex items-center justify-center shadow-xs cursor-pointer hover:ring-2 hover:ring-white/40 transition shrink-0"
            >
              <User className="w-5 h-5 text-[#007a55]" />
            </button>

            {/* User Menu Dropdown */}
            {isUserMenuOpen && (
              <div className="absolute left-0 top-12 mt-1 w-56 bg-white rounded-2xl shadow-xl border border-slate-100 py-2 z-50 animate-in fade-in zoom-in-95 duration-100 text-right">
                <div className="px-3.5 py-2 border-b border-slate-100">
                  <div className="font-bold text-xs text-slate-800">
                    {currentUser?.fullName || 'مصطفى العباوي'}
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5">
                    @{currentUser?.username || 'admin'} · {currentUser?.role === 'admin' ? 'مدير عام' : 'مستخدم'}
                  </div>
                </div>

                <div className="py-1">
                  <button
                    type="button"
                    onClick={() => {
                      setIsUserMenuOpen(false);
                      onBackToDisplay();
                    }}
                    className="w-full px-3.5 py-2 flex items-center gap-2.5 text-xs text-slate-700 hover:bg-slate-50 transition cursor-pointer text-right"
                  >
                    <Tv className="w-4 h-4 text-emerald-600" />
                    <span>الرجوع لشاشة العرض (TV)</span>
                  </button>

                  {onOpenCalculator && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsUserMenuOpen(false);
                        onOpenCalculator();
                      }}
                      className="w-full px-3.5 py-2 flex items-center gap-2.5 text-xs text-slate-700 hover:bg-slate-50 transition cursor-pointer text-right"
                    >
                      <Calculator className="w-4 h-4 text-emerald-600" />
                      <span>حاسبة العملات السريعة</span>
                    </button>
                  )}

                  {onOpenPoster && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsUserMenuOpen(false);
                        onOpenPoster();
                      }}
                      className="w-full px-3.5 py-2 flex items-center gap-2.5 text-xs text-slate-700 hover:bg-slate-50 transition cursor-pointer text-right"
                    >
                      <Share2 className="w-4 h-4 text-sky-600" />
                      <span>نشر وطباعة النشرة</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setIsUserMenuOpen(false);
                      setIsLinksModalOpen(true);
                    }}
                    className="w-full px-3.5 py-2 flex items-center gap-2.5 text-xs text-slate-700 hover:bg-slate-50 transition cursor-pointer text-right"
                  >
                    <Link2 className="w-4 h-4 text-blue-600" />
                    <span>روابط الشاشة و QR</span>
                  </button>

                  {onLogout && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsUserMenuOpen(false);
                        onLogout();
                      }}
                      className="w-full px-3.5 py-2 flex items-center gap-2.5 text-xs text-red-600 hover:bg-red-50 transition cursor-pointer text-right font-bold mt-1 border-t border-slate-100"
                    >
                      <LogOut className="w-4 h-4 text-red-500" />
                      <span>تسجيل الخروج</span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

        </div>
      </header>
      )}

      {/* 2. FULL-WIDTH WORKSPACE BODY (NO SIDEBAR) */}
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden relative">
        {/* MAIN WORKSPACE CANVAS (Fixed top and bottom bars, only main scrolls) */}
        <div className="flex-1 min-w-0 min-h-0 bg-transparent flex flex-col h-full overflow-hidden relative">
          
          {/* WORKSPACE TOP ACTION BAR */}
          {activeTab === 'settings' ? null : activeTab === 'currencies' ? (
            <div className="fin-window-header px-4 sm:px-6 py-3.5 shrink-0 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3.5">
                <div className="fin-header-badge w-11 h-11 rounded-2xl flex items-center justify-center shrink-0">
                  <Coins className="w-6 h-6" />
                </div>
                <div>
                  <h2 className="text-base sm:text-lg font-black text-white tracking-tight">
                    إدارة سعر الدولار وأسعار العملات
                  </h2>
                  <p className="text-xs text-[#2ee6d5] mt-0.5 font-bold">
                    تحديث سعر الدولار الرئيسي وأسعار العملات الأجنبية وعرضها وإخفائها وترتيبها في نافذة واحدة
                  </p>
                </div>
              </div>

              {/* Top Action Buttons */}
              <div className="flex flex-wrap items-center gap-2 shrink-0 w-full sm:w-auto justify-end">
                {hideTopHeader && branchesList.length > 0 && (
                  <div className="relative" ref={branchMenuRef}>
                    <button
                      type="button"
                      onClick={() => setIsBranchDropdownOpen(prev => !prev)}
                      className="fin-btn-dark px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
                      title="تبديل الفرع أو الشركة"
                    >
                      <Building2 className="w-4 h-4 text-[#2ee6d5]" />
                      <span>{activeBranchName}</span>
                      <ChevronDown className="w-3.5 h-3.5 text-[#2ee6d5]" />
                    </button>
                    {isBranchDropdownOpen && (
                      <div className="absolute left-0 top-11 w-60 bg-white rounded-2xl shadow-xl border border-[#adb9c2] py-1.5 z-50 text-right">
                        {branchesList.map((b) => (
                          <button
                            key={b.slug}
                            type="button"
                            onClick={() => handleSwitchBranch(b.slug)}
                            className={`w-full px-3.5 py-2 text-xs font-bold flex items-center justify-between hover:bg-slate-50 cursor-pointer ${
                              b.slug === activeBranchSlug ? 'text-[#006967] bg-[#e6faf7]' : 'text-slate-700'
                            }`}
                          >
                            <span>{b.name}</span>
                            {b.slug === activeBranchSlug && <Check className="w-3.5 h-3.5 text-[#00d2be]" />}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {!hideTopHeader && (
                  <button
                    type="button"
                    onClick={() => handleSelectTab('settings')}
                    className="fin-btn-silver px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
                  >
                    <ArrowRight className="w-4 h-4" />
                    <span>رجوع للخيارات</span>
                  </button>
                )}

                {onOpenCalculator && (
                  <button
                    type="button"
                    onClick={onOpenCalculator}
                    className="fin-btn-silver px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
                  >
                    <Calculator className="w-4 h-4 text-[#006967]" />
                    <span>حاسبة</span>
                  </button>
                )}

                {onOpenPoster && (
                  <button
                    type="button"
                    onClick={onOpenPoster}
                    className="fin-btn-silver px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
                  >
                    <Share2 className="w-4 h-4 text-[#13212a]" />
                    <span>ملصق النشرة</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={onBackToDisplay}
                  className="fin-btn-dark px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
                  title="العودة لشاشة العرض المباشرة"
                >
                  <ChevronLeft className="w-4 h-4 text-[#2ee6d5]" />
                  <span>شاشة العرض</span>
                </button>

                {canAccess('currencies') && (
                  <button
                    type="button"
                    onClick={() => setIsAddModalOpen(true)}
                    className="fin-btn-gold px-4 py-2 rounded-xl text-xs flex items-center gap-1.5 transition cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>إضافة عملة جديدة</span>
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="fin-window-header px-4 sm:px-6 py-3 shrink-0 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-sm sm:text-base font-black text-white flex items-center gap-2">
                  {activeTab === 'shop' && 'بيانات الشركة وشريط الأخبار'}
                  {activeTab === 'typography' && 'الخط ونمط العرض وتنبيهات الصوت'}
                  {activeTab === 'ads' && 'نظام إعلانات الشاشة الكاملة (100% Takeover - APK TV)'}
                  {activeTab === 'companies' && 'إدارة شركات وفروع نشرة الأسعار'}
                  {activeTab === 'links' && 'روابط شاشات العرض ورموز QR'}
                  {activeTab === 'users' && 'المستخدمين والصلاحيات'}
                  {activeTab === 'logs' && 'سجل تدقيق وتعديلات الأسعار'}
                  {activeTab === 'system-update' && 'ترقية وتحديث ملفات البرنامج'}
                  {activeTab === 'network' && 'إعدادات الشبكة والدومين والربط المباشر أونلاين'}
                </h2>
                <p className="text-[11px] text-[#2ee6d5] font-bold mt-0.5">
                  {activeTab === 'shop' && 'التحكم باسم المحل وأرقام الهاتف وشريط الأخبار التفاعلي أسفل الشاشة'}
                  {activeTab === 'typography' && 'تخصيص الخط وحجم العرض وصوت جرس نداء المطار والسعر الرسمي للبنك المركزي'}
                  {activeTab === 'ads' && 'استبدال شاشة الأسعار بالكامل بإعلانات مؤقتة تملأ الشاشة 100% لتطبيق التلفزيون ثم العودة للأسعار تلقائياً'}
                  {activeTab === 'companies' && 'إضافة وتبديل الفروع والشركات ومنح كل فرع شاشة عرض ورابطاً مستقلاً'}
                  {activeTab === 'links' && 'نسخ الروابط المباشرة لشاشات الفروع وتنزيل تطبيق التلفزيون Android TV APK'}
                  {activeTab === 'users' && 'إدارة حسابات المستخدمين وتعيين صلاحيات الوصول للكاشير والمدير'}
                  {activeTab === 'logs' && 'متابعة سجل وتاريخ جميع التعديلات السعرية السابقة بالتوقيت والتفاصيل'}
                  {activeTab === 'system-update' && 'رفع حزمة التحديثات المحدثة (.zip / .json) وتطبيقها على السيرفر مباشرة دون استبدال يدوي للملفات'}
                  {activeTab === 'network' && 'ربط السيرفر بالدومين والـ Public IP وإدارة شهادات SSL وتشغيل HTTPS مباشرة عبر Node.js بدون IIS'}
                </p>
              </div>

              {/* Top Quick Actions */}
              <div className="flex flex-wrap items-center gap-2 shrink-0 w-full sm:w-auto justify-end">
                {hideTopHeader && branchesList.length > 0 && activeTab !== 'companies' && (
                  <div className="relative" ref={branchMenuRef}>
                    <button
                      type="button"
                      onClick={() => setIsBranchDropdownOpen(prev => !prev)}
                      className="fin-btn-dark px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
                      title="تبديل الفرع أو الشركة"
                    >
                      <Building2 className="w-4 h-4 text-[#2ee6d5]" />
                      <span>{activeBranchName}</span>
                      <ChevronDown className="w-3.5 h-3.5 text-emerald-700" />
                    </button>
                    {isBranchDropdownOpen && (
                      <div className="absolute left-0 top-11 w-60 bg-white rounded-2xl shadow-xl border border-slate-200 py-1.5 z-50 text-right">
                        {branchesList.map((b) => (
                          <button
                            key={b.slug}
                            type="button"
                            onClick={() => handleSwitchBranch(b.slug)}
                            className={`w-full px-3.5 py-2 text-xs font-bold flex items-center justify-between hover:bg-slate-50 cursor-pointer ${
                              b.slug === activeBranchSlug ? 'text-emerald-700 bg-emerald-50/70' : 'text-slate-700'
                            }`}
                          >
                            <span>{b.name}</span>
                            {b.slug === activeBranchSlug && <Check className="w-3.5 h-3.5 text-emerald-600" />}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {!hideTopHeader && (
                  <button
                    type="button"
                    onClick={() => handleSelectTab('settings')}
                    className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold flex items-center gap-1.5 transition active:scale-95 cursor-pointer"
                  >
                    <ArrowRight className="w-4 h-4 text-slate-600" />
                    <span>رجوع للخيارات</span>
                  </button>
                )}

                {onOpenCalculator && (
                  <button
                    type="button"
                    onClick={onOpenCalculator}
                    className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold flex items-center gap-1.5 transition active:scale-95 cursor-pointer"
                  >
                    <Calculator className="w-4 h-4 text-emerald-600" />
                    <span>حاسبة</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={onBackToDisplay}
                  className="px-4 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-xl text-xs font-bold flex items-center gap-1.5 transition active:scale-95 shadow-2xs cursor-pointer"
                  title="العودة لشاشة العرض المباشرة"
                >
                  <ChevronLeft className="w-4 h-4 text-slate-600" />
                  <span>شاشة العرض</span>
                </button>
              </div>
            </div>
          )}

          {/* TAB CONTENTS CONTAINER (Only this scrolls) */}
          <main
            className="flex-1 min-h-0 p-4 sm:p-6 overflow-y-auto overscroll-y-contain"
            style={{ WebkitOverflowScrolling: 'touch', touchAction: 'pan-y' }}
          >
            
            {/* 30-Day Trial and Activation Banner / Lock Modal */}
            <ClientActivationBanner />

        {/* ========================================================================= */}
        {/* TAB 0: SQUARE-TILE OPTIONS HUB (TABLET & DESKTOP WEB)                    */}
        {/* ========================================================================= */}
        {activeTab === 'settings' && (
          <SettingsHubView
            usdData={localUsd}
            currenciesCount={localCurrencies.length}
            usersCount={users.length}
            logsCount={historyLogs.length}
            branchesCount={branchesList.length}
            shopInfo={localShop}
            activeBranchName={activeBranchName}
            permissions={{
              canEditUsd: canAccess('usd'),
              canEditCurrencies: canAccess('currencies'),
              canEditShopInfo: canAccess('shop'),
              canEditTypography: canAccess('typography'),
              canManageUsers: canAccess('users'),
              canViewLogs: canAccess('logs'),
              isAdmin: !currentUser || currentUser.role === 'admin',
            }}
            showNetworkOption={true}
            onOpenDisplay={handleOpenDisplayScreen}
            onUpdateCompanyLogo={async (logoDataUrl) => {
              const nextShop: ShopInfo = { ...localShopRef.current, logoImageUrl: logoDataUrl };
              localShopRef.current = nextShop;
              setLocalShop(nextShop);
              setShopInfo(nextShop);
              addHistoryLog('تحديث شعار الشركة', 'تم رفع وتحديث شعار الشركة من صفحة الإعدادات');
              await handleSaveAll('تم حفظ شعار الشركة الجديد بنجاح ✅', nextShop);
            }}
            onSelectDestination={(dest: SettingsHubDestination) => {
              if (dest === 'companies') {
                setIsBranchManagerModalOpen(true);
              } else if (dest === 'update') {
                handleSelectTab('system-update');
              } else if (dest === 'links') {
                setIsLinksModalOpen(true);
              } else {
                handleSelectTab(dest);
              }
            }}
          />
        )}

        {/* ========================================================================= */}
        {/* TAB 1: CURRENCIES MANAGEMENT (CLEAN, SPACIOUS, DIRECT PRICING)           */}
        {/* ========================================================================= */}
        {activeTab === 'currencies' && (
          <div className="space-y-4">
            
            {/* 1. Unified Main USD Rate Card & Currency Statistics */}
            <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/90 shadow-2xs space-y-4">
              <div className="flex flex-col xl:flex-row items-start xl:items-center justify-between gap-3 border-b border-slate-200 pb-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-[#13212a] text-[#2ee6d5] border border-[#00d2be]/45 flex items-center justify-center shrink-0">
                    <DollarSign className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-sm sm:text-base font-black text-slate-900">
                      سعر الدولار الأمريكي الرئيسي (USD / IQD)
                    </h3>
                    <p className="text-[11px] font-bold text-slate-500">
                      عند تعديل سعر الدولار يتم احتساب أسعار العملات المرتبطة تلقائياً
                    </p>
                  </div>
                </div>

                {/* Quick Stats & Spread */}
                <div className="flex items-center gap-2 flex-wrap w-full xl:w-auto justify-start xl:justify-end">
                  <div className="bg-[#e6faf7] text-[#005250] border border-[#7ee3d7] px-3 py-1.5 rounded-xl text-xs font-mono font-black">
                    فارق السعر: {formatIQD(usdSpread)}
                  </div>
                  <div className="bg-slate-50 border border-slate-200/80 rounded-xl px-3 py-1.5 flex items-center gap-1.5 text-xs">
                    <EyeOff className="w-3.5 h-3.5 text-slate-400" />
                    <span className="font-bold text-slate-600">المخفية:</span>
                    <span className="font-black text-slate-800 font-mono">
                      {localCurrencies.filter(c => !c.enabled).length}
                    </span>
                  </div>
                  <div className="bg-slate-50 border border-slate-200/80 rounded-xl px-3 py-1.5 flex items-center gap-1.5 text-xs">
                    <Eye className="w-3.5 h-3.5 text-emerald-600" />
                    <span className="font-bold text-slate-600">المعروضة:</span>
                    <span className="font-black text-emerald-700 font-mono">
                      {localCurrencies.filter(c => c.enabled).length}
                    </span>
                  </div>
                  <div className="bg-slate-50 border border-slate-200/80 rounded-xl px-3 py-1.5 flex items-center gap-1.5 text-xs">
                    <ListFilter className="w-3.5 h-3.5 text-blue-600" />
                    <span className="font-bold text-slate-600">المجموع:</span>
                    <span className="font-black text-slate-800 font-mono">
                      {localCurrencies.length}
                    </span>
                  </div>
                </div>
              </div>

              {/* Main USD Buy & Sell 100$ Inputs */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* BUY 100 USD */}
                <div className="bg-emerald-50/45 p-3.5 sm:p-4 rounded-xl border border-emerald-300/80 space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs sm:text-sm font-black text-[#007a55]">
                      سعر الشراء (دينار / لكل 100$)
                    </label>
                    <span className="text-[11px] font-black bg-emerald-100 text-[#007a55] px-2 py-0.5 rounded">
                      نشتري منك
                    </span>
                  </div>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={usdDrafts.buy100 !== undefined ? usdDrafts.buy100 : (localUsd.buy100 ? formatAmountWithCommas(localUsd.buy100) : '')}
                    onChange={(e) => {
                      markLocalModified(true);
                      const formatted = formatAmountWithCommas(e.target.value);
                      setUsdDrafts(prev => ({ ...prev, buy100: formatted }));
                      const val = parseFormattedNumber(formatted);
                      const prevUsd = localUsdRef.current;
                      const newUsd = { ...prevUsd, buy100: val };
                      localUsdRef.current = newUsd;
                      setLocalUsd(newUsd);

                      const newBuySingle = val / 100;
                      if (newBuySingle > 0) {
                        const prevBuySingle = (prevUsd.buy100 || 0) / 100;
                        const updatedList = localCurrenciesRef.current.map((c) => {
                          if (c.priceCalculationMode !== 'manual_iqd') {
                            const bUsd = (c.buyPriceUsd !== undefined && c.buyPriceUsd > 0)
                              ? c.buyPriceUsd
                              : (prevBuySingle > 0 && c.buyPrice ? ((c.buyPrice / prevBuySingle) >= 1 ? Number((c.buyPrice / prevBuySingle).toFixed(4)) : Number((c.buyPrice / prevBuySingle).toFixed(12))) : 0);
                            return {
                              ...c,
                              buyPriceUsd: bUsd,
                              buyPrice: bUsd > 0 ? (bUsd >= 1 ? Math.round(bUsd * newBuySingle) : Number((bUsd * newBuySingle).toFixed(12))) : c.buyPrice,
                            };
                          }
                          return c;
                        });
                        localCurrenciesRef.current = updatedList;
                        setLocalCurrencies(updatedList);
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleSaveAll('تم حفظ وتحديث سعر الدولار والعملات وبثها لشاشة العرض بنجاح!');
                    }}
                    className="w-full px-3.5 py-2.5 bg-white border border-emerald-300 rounded-xl font-black font-mono text-2xl text-[#007a55] focus:ring-2 focus:ring-emerald-500 text-left dir-ltr shadow-2xs outline-none"
                    placeholder="154,000"
                  />
                  <p className="text-[11px] text-slate-600 font-mono font-bold">
                    سعر الدولار الواحد ($1): <span className="text-[#007a55] font-black">{formatNumber((localUsd.buy100 || 0) / 100)}</span> د.ع
                  </p>
                </div>

                {/* SELL 100 USD */}
                <div className="bg-red-50/45 p-3.5 sm:p-4 rounded-xl border border-red-300/80 space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs sm:text-sm font-black text-[#dc2626]">
                      سعر البيع (دينار / لكل 100$)
                    </label>
                    <span className="text-[11px] font-black bg-red-100 text-[#dc2626] px-2 py-0.5 rounded">
                      نبيع لك
                    </span>
                  </div>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={usdDrafts.sell100 !== undefined ? usdDrafts.sell100 : (localUsd.sell100 ? formatAmountWithCommas(localUsd.sell100) : '')}
                    onChange={(e) => {
                      markLocalModified(true);
                      const formatted = formatAmountWithCommas(e.target.value);
                      setUsdDrafts(prev => ({ ...prev, sell100: formatted }));
                      const val = parseFormattedNumber(formatted);
                      const prevUsd = localUsdRef.current;
                      const newUsd = { ...prevUsd, sell100: val };
                      localUsdRef.current = newUsd;
                      setLocalUsd(newUsd);

                      const newSellSingle = val / 100;
                      if (newSellSingle > 0) {
                        const prevSellSingle = (prevUsd.sell100 || 0) / 100;
                        const updatedList = localCurrenciesRef.current.map((c) => {
                          if (c.priceCalculationMode !== 'manual_iqd') {
                            const sUsd = (c.sellPriceUsd !== undefined && c.sellPriceUsd > 0)
                              ? c.sellPriceUsd
                              : (prevSellSingle > 0 && c.sellPrice ? ((c.sellPrice / prevSellSingle) >= 1 ? Number((c.sellPrice / prevSellSingle).toFixed(4)) : Number((c.sellPrice / prevSellSingle).toFixed(12))) : 0);
                            return {
                              ...c,
                              sellPriceUsd: sUsd,
                              sellPrice: sUsd > 0 ? (sUsd >= 1 ? Math.round(sUsd * newSellSingle) : Number((sUsd * newSellSingle).toFixed(12))) : c.sellPrice,
                            };
                          }
                          return c;
                        });
                        localCurrenciesRef.current = updatedList;
                        setLocalCurrencies(updatedList);
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleSaveAll('تم حفظ وتحديث سعر الدولار والعملات وبثها لشاشة العرض بنجاح!');
                    }}
                    className="w-full px-3.5 py-2.5 bg-white border border-red-300 rounded-xl font-black font-mono text-2xl text-[#dc2626] focus:ring-2 focus:ring-red-500 text-left dir-ltr shadow-2xs outline-none"
                    placeholder="154,500"
                  />
                  <p className="text-[11px] text-slate-600 font-mono font-bold">
                    سعر الدولار الواحد ($1): <span className="text-[#dc2626] font-black">{formatNumber((localUsd.sell100 || 0) / 100)}</span> د.ع
                  </p>
                </div>
              </div>
            </div>

            {/* 2. Action & Filter Toolbar (Matching Screenshot) */}
            <div className="bg-white p-3 sm:p-3.5 rounded-2xl border border-slate-200/90 shadow-2xs flex flex-col md:flex-row items-center justify-between gap-3">
              {/* Right: Actions */}
              <div className="flex items-center gap-2 flex-wrap w-full md:w-auto justify-start">
                {/* Recalculate all from USD button */}
                <button
                  type="button"
                  onClick={() => recalculateAllFromUsd()}
                  className="px-3.5 py-2 bg-[#ecfdf5] hover:bg-emerald-100 text-[#007a55] border border-emerald-200/90 rounded-xl text-xs font-bold flex items-center gap-1.5 transition active:scale-95 shadow-2xs cursor-pointer"
                  title="إعادة احتساب كافة العملات بسعر الدولار الحالي"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>تحديث وحساب كافة العملات بالدولار</span>
                </button>

                {/* Reorder Currencies button */}
                <button
                  type="button"
                  onClick={() => setIsReorderMode(!isReorderMode)}
                  className={`px-3.5 py-2 border rounded-xl text-xs font-bold flex items-center gap-1.5 transition active:scale-95 shadow-2xs cursor-pointer ${
                    isReorderMode
                      ? 'bg-emerald-50 border-emerald-300 text-[#007a55] font-black'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                  title="تفعيل نمط تغيير ترتيب العملات"
                >
                  <ArrowUpDown className="w-4 h-4" />
                  <span>{isReorderMode ? 'إغلاق نمط الترتيب' : 'ترتيب العملات'}</span>
                </button>

                {/* Filter Dropdown */}
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setIsFilterDropdownOpen(!isFilterDropdownOpen)}
                    className="px-3.5 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-xl text-xs font-bold flex items-center gap-2 transition shadow-2xs cursor-pointer"
                  >
                    <span>
                      {filterMode === 'all' && 'جميع العملات'}
                      {filterMode === 'enabled' && 'المعروضة على الشاشة'}
                      {filterMode === 'disabled' && 'العملات المخفية'}
                    </span>
                    <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
                  </button>

                  {isFilterDropdownOpen && (
                    <>
                      <div
                        className="fixed inset-0 z-20"
                        onClick={() => setIsFilterDropdownOpen(false)}
                      />
                      <div className="absolute right-0 top-11 z-30 bg-white rounded-2xl shadow-xl border border-slate-200 py-1.5 w-44 animate-in fade-in zoom-in-95">
                        <button
                          onClick={() => {
                            setFilterMode('all');
                            setIsFilterDropdownOpen(false);
                          }}
                          className={`w-full px-3 py-2 text-right text-xs font-bold flex items-center justify-between cursor-pointer ${
                            filterMode === 'all' ? 'bg-emerald-50 text-[#007a55]' : 'text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <span>جميع العملات</span>
                          <span className="font-mono font-bold text-slate-400">({localCurrencies.length})</span>
                        </button>
                        <button
                          onClick={() => {
                            setFilterMode('enabled');
                            setIsFilterDropdownOpen(false);
                          }}
                          className={`w-full px-3 py-2 text-right text-xs font-bold flex items-center justify-between cursor-pointer ${
                            filterMode === 'enabled' ? 'bg-emerald-50 text-[#007a55]' : 'text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <span>المعروضة على الشاشة</span>
                          <span className="font-mono font-bold text-emerald-600">({localCurrencies.filter(c => c.enabled).length})</span>
                        </button>
                        <button
                          onClick={() => {
                            setFilterMode('disabled');
                            setIsFilterDropdownOpen(false);
                          }}
                          className={`w-full px-3 py-2 text-right text-xs font-bold flex items-center justify-between cursor-pointer ${
                            filterMode === 'disabled' ? 'bg-emerald-50 text-[#007a55]' : 'text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <span>العملات المخفية</span>
                          <span className="font-mono font-bold text-slate-400">({localCurrencies.filter(c => !c.enabled).length})</span>
                        </button>
                      </div>
                    </>
                  )}
                </div>
                {/* Test Actions: Clear Data & Restore */}
                <div className="flex items-center gap-1.5 border-r border-slate-200 pr-2 mr-1">
                  <button
                    type="button"
                    onClick={handleClearAllData}
                    className={`px-2.5 py-1.5 border rounded-xl text-[11px] font-bold flex items-center gap-1 transition shadow-2xs cursor-pointer ${
                      confirmClearStep
                        ? 'bg-red-600 text-white border-red-700'
                        : 'bg-red-50 hover:bg-red-100 text-red-700 border-red-200'
                    }`}
                    title="تفريغ كافة أسعار العملات وسعر الدولار لاختبار النظام"
                  >
                    <Trash2 className={`w-3.5 h-3.5 ${confirmClearStep ? 'text-white' : 'text-red-600'}`} />
                    <span>{confirmClearStep ? 'تأكيد التفريغ؟' : 'تفريغ للاختبار'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleRestoreDefaultCurrencies}
                    className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold flex items-center gap-1 transition cursor-pointer ${
                      confirmRestoreStep
                        ? 'bg-amber-500 text-slate-950'
                        : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                    }`}
                    title="استعادة العملات والأسعار النموذجية"
                  >
                    <RotateCcw className={`w-3.5 h-3.5 ${confirmRestoreStep ? 'text-slate-950' : 'text-slate-500'}`} />
                    <span className="hidden sm:inline">{confirmRestoreStep ? 'تأكيد الاستعادة؟' : 'استعادة النموذج'}</span>
                  </button>
                </div>
              </div>

              {/* Left: Search Input */}
              <div className="relative w-full md:w-80">
                <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchFilter}
                  onChange={(e) => setSearchFilter(e.target.value)}
                  placeholder="بحث سريع باسم أو رمز العملة..."
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl pr-10 pl-4 py-2 text-xs font-bold text-slate-900 placeholder:text-slate-400 focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-none transition shadow-2xs"
                />
              </div>

            </div>

            {/* 3. Currencies Table */}
            {localCurrencies.length === 0 ? (
              <div className="text-center py-14 px-4 bg-white rounded-2xl border-2 border-dashed border-emerald-200/80 space-y-4 max-w-xl mx-auto my-6 shadow-xs">
                <div className="w-16 h-16 rounded-3xl bg-emerald-50 border border-emerald-100 flex items-center justify-center text-[#007a55] mx-auto shadow-2xs">
                  <Globe className="w-8 h-8" />
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-black text-slate-800">
                    قاعدة بيانات العملات مفرغة تماماً (جاهزة للاختبار)
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-500 font-medium mt-1">
                    تم تفريغ كافة الأسعار والعملات لتتمكن من فحص وتجربة إضافة وتعديل الأسعار والشاشات.
                  </p>
                </div>
                <div className="flex items-center justify-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsAddModalOpen(true)}
                    className="px-5 py-2.5 bg-[#007a55] hover:bg-[#006644] text-white text-xs font-black rounded-xl shadow-xs transition active:scale-95 cursor-pointer flex items-center gap-1.5"
                  >
                    <Plus className="w-4 h-4" />
                    <span>إضافة أول عملة جديدة</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleRestoreDefaultCurrencies}
                    className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition active:scale-95 cursor-pointer flex items-center gap-1.5"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>استعادة العملات النموذجية</span>
                  </button>
                </div>
              </div>
            ) : filteredCurrencies.length === 0 ? (
              <div className="text-center py-16 bg-white rounded-2xl border border-dashed border-slate-300 space-y-3">
                <Globe className="w-12 h-12 text-slate-300 mx-auto" />
                <p className="text-sm font-bold text-slate-600">لا توجد عملات مطابقة لبحثك</p>
                <button
                  type="button"
                  onClick={() => setSearchFilter('')}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl shadow-xs cursor-pointer"
                >
                  إلغاء تصفية البحث
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto pb-4">
                <div className="min-w-[960px] space-y-2.5">
                  {/* Table Column Headers */}
                  <div className="px-4 py-2 flex items-center justify-between gap-3 text-xs font-bold text-slate-500">
                    <div className="w-8 text-center text-slate-400">#</div>
                    <div className="flex-1 min-w-[200px] text-right pr-2">العملة</div>
                    <div className="w-44 text-center font-black text-[#059669]">سعر الشراء (بالدولار $)</div>
                    <div className="w-44 text-center font-black text-[#dc2626]">سعر البيع (بالدولار $)</div>
                    <div className="w-36 text-center">القيمة بالدينار العراقي</div>
                    <div className="w-28 text-center">الحالة</div>
                    <div className="w-28 text-center">الإجراءات</div>
                  </div>

                  {/* Table Currency Rows */}
                  {filteredCurrencies.map((c, index) => {
                    const originalIndex = localCurrencies.findIndex((item) => item.id === c.id);
                    const buyUsdDisplay = c.buyPriceUsd ?? (usdBuySingle > 0 ? (c.buyPrice >= 1 ? Number(((c.buyPrice || 0) / usdBuySingle).toFixed(2)) : Number(((c.buyPrice || 0) / usdBuySingle).toFixed(12))) : 0);
                    const sellUsdDisplay = c.sellPriceUsd ?? (usdSellSingle > 0 ? (c.sellPrice >= 1 ? Number(((c.sellPrice || 0) / usdSellSingle).toFixed(2)) : Number(((c.sellPrice || 0) / usdSellSingle).toFixed(12))) : 0);

                    return (
                      <div
                        key={c.id}
                        className={`bg-white border rounded-2xl p-3 sm:px-4 py-3 transition-all shadow-2xs flex items-center justify-between gap-3 hover:border-slate-300 ${
                          c.enabled ? 'border-slate-200/90' : 'border-slate-200/70 bg-slate-50/60 opacity-75'
                        }`}
                      >
                        {/* 1. Number / Reorder handle */}
                        <div className="w-8 flex items-center justify-center shrink-0">
                          {isReorderMode ? (
                            <div className="flex flex-col gap-0.5">
                              <button
                                type="button"
                                onClick={() => moveCurrency(originalIndex, 'up')}
                                disabled={originalIndex === 0}
                                className="p-1 text-slate-400 hover:text-emerald-700 hover:bg-emerald-50 rounded disabled:opacity-20 transition cursor-pointer"
                                title="تحريك للأعلى"
                              >
                                <ArrowUp className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => moveCurrency(originalIndex, 'down')}
                                disabled={originalIndex === localCurrencies.length - 1}
                                className="p-1 text-slate-400 hover:text-emerald-700 hover:bg-emerald-50 rounded disabled:opacity-20 transition cursor-pointer"
                                title="تحريك للأسفل"
                              >
                                <ArrowDown className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <span className="text-xs sm:text-sm font-black text-slate-400 font-mono">
                              {index + 1}
                            </span>
                          )}
                        </div>

                        {/* 2. Flag, Currency Name (Arabic & English), and Code badge */}
                        <div className="flex-1 min-w-[200px] flex items-center gap-3">
                          <FlagIcon code={c.code} flagEmoji={c.flag} className="w-10 h-7 rounded-lg object-cover shadow-2xs shrink-0" />
                          <div className="flex flex-col justify-center">
                            <div className="flex items-center gap-2">
                              <span className="font-black text-sm text-slate-900">
                                {getArabicName(c)}
                              </span>
                              <span className="text-[11px] font-mono font-black bg-slate-100 text-slate-700 px-2 py-0.5 rounded-lg border border-slate-200/70 uppercase">
                                {c.code}
                              </span>
                            </div>
                            <span className="text-[11px] text-slate-400 font-medium mt-0.5">
                              {getEnglishName(c)}
                            </span>
                          </div>
                        </div>

                        {/* 3. Buy Price ($ USD) */}
                        <div className="w-44 shrink-0">
                          <div className="bg-[#f0fdf4] border border-emerald-200/90 rounded-xl px-3 py-2 flex items-center justify-between shadow-2xs">
                            <button
                              type="button"
                              onClick={() => {
                                setActiveCalcCurrencyId(c.id);
                                setCalcTargetField('buy');
                              }}
                              className="text-[#059669] hover:text-emerald-800 transition cursor-pointer p-0.5"
                              title="حاسبة تسعير الشراء"
                            >
                              <Calculator className="w-4 h-4" />
                            </button>

                            <input
                              type="text"
                              inputMode="decimal"
                              value={priceDrafts[`${c.id}_buy`] !== undefined ? priceDrafts[`${c.id}_buy`] : (buyUsdDisplay ? formatPreciseNumber(buyUsdDisplay) : '')}
                              onChange={(e) => {
                                const formatted = formatAmountWithCommas(e.target.value);
                                setPriceDrafts(prev => ({ ...prev, [`${c.id}_buy`]: formatted }));
                                handleCurrencyUsdChange(c.id, 'buyPriceUsd', parseFormattedNumber(formatted));
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') handleSaveAll();
                              }}
                              placeholder="100"
                              className="w-full text-center bg-transparent font-mono font-black text-sm text-[#059669] focus:outline-none"
                            />

                            <span className="font-black text-sm text-[#059669] shrink-0">$</span>
                          </div>
                        </div>

                        {/* 4. Sell Price ($ USD) */}
                        <div className="w-44 shrink-0">
                          <div className="bg-[#fef2f2] border border-red-200/90 rounded-xl px-3 py-2 flex items-center justify-between shadow-2xs">
                            <button
                              type="button"
                              onClick={() => {
                                setActiveCalcCurrencyId(c.id);
                                setCalcTargetField('sell');
                              }}
                              className="text-[#dc2626] hover:text-red-800 transition cursor-pointer p-0.5"
                              title="حاسبة تسعير البيع"
                            >
                              <Calculator className="w-4 h-4" />
                            </button>

                            <input
                              type="text"
                              inputMode="decimal"
                              value={priceDrafts[`${c.id}_sell`] !== undefined ? priceDrafts[`${c.id}_sell`] : (sellUsdDisplay ? formatPreciseNumber(sellUsdDisplay) : '')}
                              onChange={(e) => {
                                const formatted = formatAmountWithCommas(e.target.value);
                                setPriceDrafts(prev => ({ ...prev, [`${c.id}_sell`]: formatted }));
                                handleCurrencyUsdChange(c.id, 'sellPriceUsd', parseFormattedNumber(formatted));
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') handleSaveAll();
                              }}
                              placeholder="100"
                              className="w-full text-center bg-transparent font-mono font-black text-sm text-[#dc2626] focus:outline-none"
                            />

                            <span className="font-black text-sm text-[#dc2626] shrink-0">$</span>
                          </div>
                        </div>

                        {/* 5. Value in IQD (Red bold + Unit label) */}
                        <div className="w-36 flex flex-col items-center justify-center text-center shrink-0">
                          <span className="font-mono font-black text-sm text-[#dc2626] tracking-tight">
                            {formatNumber(c.sellPrice)} د.ع
                          </span>
                          <span className="text-[11px] text-slate-500 font-bold mt-0.5 whitespace-nowrap">
                            {getUnitSubtitle(c)}
                          </span>
                        </div>

                        {/* 6. Status (Toggle switch + معروضة / مخفية label) */}
                        <div className="w-28 flex items-center justify-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleCurrencyChange(c.id, 'enabled', !c.enabled)}
                            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                              c.enabled ? 'bg-[#00d2be]' : 'bg-slate-300'
                            }`}
                            title={c.enabled ? 'إخفاء العملة من الشاشة' : 'عرض العملة على الشاشة'}
                          >
                            <span
                              className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
                                c.enabled ? 'translate-x-5' : 'translate-x-0'
                              }`}
                            />
                          </button>
                          <span className={`text-xs font-bold whitespace-nowrap ${c.enabled ? 'text-[#006967]' : 'text-slate-400'}`}>
                            {c.enabled ? 'معروضة' : 'مخفية'}
                          </span>
                        </div>

                        {/* 7. Actions (Edit pencil, Eye visibility, 3-dots More options) */}
                        <div className="w-28 flex items-center justify-center gap-1.5 shrink-0 relative">
                          {/* Edit Button */}
                          <button
                            type="button"
                            onClick={() => setEditingCurrency(c)}
                            className="w-8 h-8 rounded-xl border border-slate-200 bg-white text-blue-600 hover:bg-blue-50 hover:border-blue-300 flex items-center justify-center transition shadow-2xs cursor-pointer"
                            title="تعديل تفاصيل وبيانات العملة"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>

                          {/* Eye / Visibility Button */}
                          <button
                            type="button"
                            onClick={() => handleCurrencyChange(c.id, 'enabled', !c.enabled)}
                            className={`w-8 h-8 rounded-xl border flex items-center justify-center transition shadow-2xs cursor-pointer ${
                              c.enabled
                                ? 'border-slate-200 bg-white text-blue-600 hover:bg-blue-50 hover:border-blue-300'
                                : 'border-slate-200 bg-slate-100 text-slate-400 hover:bg-slate-200'
                            }`}
                            title={c.enabled ? 'إخفاء العملة من الشاشة' : 'عرض العملة على الشاشة'}
                          >
                            <Eye className="w-4 h-4" />
                          </button>

                          {/* 3-dots Menu Button */}
                          <div className="relative">
                            <button
                              type="button"
                              onClick={() => setActiveMenuCurrencyId(activeMenuCurrencyId === c.id ? null : c.id)}
                              className="w-8 h-8 rounded-xl border border-slate-200 bg-white text-slate-500 hover:bg-slate-50 hover:text-slate-800 flex items-center justify-center transition shadow-2xs cursor-pointer"
                              title="خيارات إضافية"
                            >
                              <MoreVertical className="w-4 h-4" />
                            </button>

                            {activeMenuCurrencyId === c.id && (
                              <>
                                <div
                                  className="fixed inset-0 z-20"
                                  onClick={() => setActiveMenuCurrencyId(null)}
                                />
                                <div className="absolute left-0 top-10 z-30 bg-white rounded-2xl shadow-xl border border-slate-200 py-1.5 w-44 animate-in fade-in zoom-in-95">
                                  <button
                                    onClick={() => {
                                      moveCurrency(originalIndex, 'up');
                                      setActiveMenuCurrencyId(null);
                                    }}
                                    disabled={originalIndex === 0}
                                    className="w-full px-3 py-2 text-right text-xs font-bold text-slate-700 hover:bg-slate-50 flex items-center gap-2 disabled:opacity-30 cursor-pointer"
                                  >
                                    <ArrowUp className="w-3.5 h-3.5 text-slate-500" />
                                    <span>تحريك للأعلى</span>
                                  </button>
                                  <button
                                    onClick={() => {
                                      moveCurrency(originalIndex, 'down');
                                      setActiveMenuCurrencyId(null);
                                    }}
                                    disabled={originalIndex === localCurrencies.length - 1}
                                    className="w-full px-3 py-2 text-right text-xs font-bold text-slate-700 hover:bg-slate-50 flex items-center gap-2 disabled:opacity-30 cursor-pointer"
                                  >
                                    <ArrowDown className="w-3.5 h-3.5 text-slate-500" />
                                    <span>تحريك للأسفل</span>
                                  </button>
                                  <button
                                    onClick={() => {
                                      setActiveCalcCurrencyId(c.id);
                                      setCalcTargetField('both');
                                      setActiveMenuCurrencyId(null);
                                    }}
                                    className="w-full px-3 py-2 text-right text-xs font-bold text-emerald-700 hover:bg-emerald-50 flex items-center gap-2 cursor-pointer"
                                  >
                                    <Calculator className="w-3.5 h-3.5 text-emerald-600" />
                                    <span>حاسبة التحويل</span>
                                  </button>
                                  <div className="my-1 border-t border-slate-100" />
                                  <button
                                    onClick={() => {
                                      setDeleteConfirmId(c.id);
                                      setActiveMenuCurrencyId(null);
                                    }}
                                    className="w-full px-3 py-2 text-right text-xs font-bold text-red-600 hover:bg-red-50 flex items-center gap-2 cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5 text-red-500" />
                                    <span>حذف العملة</span>
                                  </button>
                                </div>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Delete Currency Confirmation Modal */}
            {deleteConfirmId && (() => {
              const target = localCurrencies.find(c => c.id === deleteConfirmId);
              if (!target) return null;
              return (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in">
                  <div className="bg-white rounded-3xl p-6 max-w-sm w-full shadow-2xl border border-slate-200 text-center space-y-4">
                    <div className="w-12 h-12 rounded-2xl bg-red-50 border border-red-200 text-red-600 flex items-center justify-center mx-auto">
                      <Trash2 className="w-6 h-6" />
                    </div>
                    <div>
                      <h3 className="text-base font-black text-slate-900">حذف عملة {target.nameAr}؟</h3>
                      <p className="text-xs text-slate-500 mt-1">هل أنت متأكد من رغبتك في حذف عملة ({target.code}) من قائمة أسعار العملات والشاشة؟</p>
                    </div>
                    <div className="flex items-center gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => setDeleteConfirmId(null)}
                        className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl transition cursor-pointer"
                      >
                        إلغاء
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteCurrency(target.id)}
                        className="flex-1 py-2.5 bg-red-600 hover:bg-red-700 text-white font-black text-xs rounded-xl shadow-xs transition cursor-pointer"
                      >
                        تأكيد الحذف
                      </button>
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* Edit Currency Modal */}
            <EditCurrencyModal
              isOpen={!!editingCurrency}
              currency={editingCurrency}
              usdBuySingle={usdBuySingle}
              usdSellSingle={usdSellSingle}
              onClose={() => setEditingCurrency(null)}
              onSave={async (updated) => {
                const updatedList = localCurrenciesRef.current.map(c => c.id === updated.id ? updated : c);
                localCurrenciesRef.current = updatedList;
                const saveSeq = markLocalModified(false);
                setLocalCurrencies(updatedList);
                setPriceDrafts({});
                const saved = await onSaveSuccess(`تم تحديث بيانات عملة ${updated.nameAr} بنجاح!`, {
                  usdData: localUsdRef.current,
                  currencies: updatedList,
                  shopInfo: localShopRef.current,
                  historyLogs: historyLogsRef.current || [],
                  users: usersRef.current,
                });
                if (saved !== false) {
                  clearLocalModified(saveSeq);
                }
              }}
            />

            {/* MODAL POPUP: CURRENCY PRICING CALCULATOR */}
            {(() => {
              const activeCalcCurrency = activeCalcCurrencyId ? localCurrencies.find(c => c.id === activeCalcCurrencyId) : null;
              if (!activeCalcCurrency) return null;

              const currentBuyUsd = activeCalcCurrency.buyPriceUsd ?? (usdBuySingle > 0 ? ((activeCalcCurrency.buyPrice / usdBuySingle) >= 1 ? Number((activeCalcCurrency.buyPrice / usdBuySingle).toFixed(4)) : Number((activeCalcCurrency.buyPrice / usdBuySingle).toFixed(12))) : 0);
              const currentSellUsd = activeCalcCurrency.sellPriceUsd ?? (usdSellSingle > 0 ? ((activeCalcCurrency.sellPrice / usdSellSingle) >= 1 ? Number((activeCalcCurrency.sellPrice / usdSellSingle).toFixed(4)) : Number((activeCalcCurrency.sellPrice / usdSellSingle).toFixed(12))) : 0);

              return (
                <CurrencyPriceCalculator
                  currency={activeCalcCurrency}
                  usdBuySingle={usdBuySingle}
                  usdSellSingle={usdSellSingle}
                  currentBuyUsd={currentBuyUsd}
                  currentSellUsd={currentSellUsd}
                  initialTarget={calcTargetField}
                  onApplyPrice={async (target, buyVal, sellVal) => {
                    const bVal = buyVal;
                    const sVal = sellVal !== undefined ? sellVal : buyVal;
                    const currentUsd = localUsdRef.current;
                    const bSingle = (currentUsd.buy100 || 154000) / 100;
                    const sSingle = (currentUsd.sell100 || 154500) / 100;

                    const updatedCurrencies = localCurrenciesRef.current.map((c) => {
                      if (c.id !== activeCalcCurrency.id) return c;

                      const newBUsd = target === 'buy' || target === 'both' ? bVal : (c.buyPriceUsd ?? (bSingle > 0 ? ((c.buyPrice / bSingle) >= 1 ? Number((c.buyPrice / bSingle).toFixed(4)) : Number((c.buyPrice / bSingle).toFixed(12))) : 0));
                      const newSUsd = target === 'sell' || target === 'both' ? sVal : (c.sellPriceUsd ?? (sSingle > 0 ? ((c.sellPrice / sSingle) >= 1 ? Number((c.sellPrice / sSingle).toFixed(4)) : Number((c.sellPrice / sSingle).toFixed(12))) : 0));

                      const newBuyIqd = newBUsd >= 1 ? Math.round(newBUsd * bSingle) : Number((newBUsd * bSingle).toFixed(12));
                      const newSellIqd = newSUsd >= 1 ? Math.round(newSUsd * sSingle) : Number((newSUsd * sSingle).toFixed(12));

                      return {
                        ...c,
                        buyPriceUsd: newBUsd,
                        sellPriceUsd: newSUsd,
                        buyPrice: newBuyIqd,
                        sellPrice: newSellIqd,
                        priceCalculationMode: 'usd_rate' as const,
                      };
                    });

                    localCurrenciesRef.current = updatedCurrencies;
                    const saveSeq = markLocalModified(false);
                    setLocalCurrencies(updatedCurrencies);
                    setPriceDrafts({});

                    // Save immediately to server and broadcast to phone/TV screens!
                    const targetName = target === 'buy' ? 'سعر الشراء' : (target === 'sell' ? 'سعر البيع' : 'سعر الشراء والبيع');
                    const msg = `تم تطبيق ${bVal}$ في ${targetName} لعملة ${activeCalcCurrency.nameAr} وبثها لجميع الأجهزة فوراً!`;
                    
                    const saved = await onSaveSuccess(msg, {
                      usdData: localUsdRef.current,
                      currencies: updatedCurrencies,
                      shopInfo: localShopRef.current,
                      historyLogs: historyLogsRef.current || [],
                      users: usersRef.current
                    });
                    if (saved !== false) {
                      clearLocalModified(saveSeq);
                      showSavedFeedback(msg);
                    } else {
                      setHasUnsavedChanges(true);
                      onDirtyStateChange?.(true);
                    }
                  }}
                  onClose={() => setActiveCalcCurrencyId(null)}
                />
              );
            })()}

          </div>
        )}

        {/* ========================================================================= */}
        {/* TAB 3: TYPOGRAPHY & DISPLAY SETTINGS                                      */}
        {/* ========================================================================= */}
        {activeTab === 'typography' && (
          <div className="space-y-6 max-w-5xl">
            
            {/* Header Banner */}
            <div className="bg-white border border-slate-200 p-6 rounded-2xl shadow-xs flex items-center justify-between flex-wrap gap-4">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-xl bg-[#13212a] text-[#2ee6d5] border border-[#00d2be]/40 flex items-center justify-center font-black">
                  <Type className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-black text-slate-900">
                    التحكم بنوع الخط العربي وحجمه وتباعد الأسطر والمظهر
                  </h3>
                  <p className="text-xs text-slate-500 font-bold mt-0.5">
                    خصّص مظهر شاشة العرض وتباعد الأسطر بما يتناسب مع حجم شاشة التلفزيون ومسافة الرؤية
                  </p>
                </div>
              </div>

              {/* Top "Apply to All Companies" Action Button */}
              <button
                type="button"
                onClick={handleApplySettingsToAllCompanies}
                disabled={isApplyingToAll}
                className="fin-btn-gold px-5 py-2.5 rounded-xl text-xs transition flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {isApplyingToAll ? (
                  <>
                    <div className="w-3.5 h-3.5 border-2 border-[#071115] border-t-transparent rounded-full animate-spin" />
                    <span>جاري التطبيق...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    <span>تطبيق على كل الشركات</span>
                  </>
                )}
              </button>
            </div>

            {/* Apply Settings to All Companies Banner Card */}
            <div className="fin-total-dark rounded-2xl p-5 flex items-center justify-between flex-wrap gap-4">
              <div className="flex items-center gap-3.5">
                <div className="fin-header-badge w-11 h-11 rounded-xl flex items-center justify-center shrink-0">
                  <Building2 className="w-6 h-6" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h4 className="text-sm sm:text-base font-black text-white">تطبيق الإعدادات على جميع الشركات والفروع</h4>
                    <span className="text-[10px] font-black bg-[#2ee6d5] text-[#071115] px-2 py-0.5 rounded-full">
                      تعميم شامل
                    </span>
                  </div>
                  <p className="text-xs text-slate-300 mt-0.5">
                    بضغطة واحدة، يمكنك تعميم نوع الخط، تباعد الأسطر ({localShop.tableRowHeightPx || 42}px)، الثيم، وأحجام الأرقام والأعلام على كل الشركات
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleApplySettingsToAllCompanies}
                disabled={isApplyingToAll}
                className="fin-btn-gold w-full sm:w-auto px-6 py-3 rounded-xl text-xs transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {isApplyingToAll ? (
                  <>
                    <div className="w-4 h-4 border-2 border-[#071115] border-t-transparent rounded-full animate-spin" />
                    <span>جاري تطبيق الإعدادات على الكل...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    <span>تطبيق الإعدادات على كل الشركات</span>
                  </>
                )}
              </button>
            </div>

            {/* Font Family Selection */}
            <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-4">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <h4 className="font-extrabold text-sm text-slate-900">
                  1. اختيار نوع الخط العربي (Font Family)
                </h4>
                <span className="text-xs font-mono font-bold bg-[#132028] text-[#2ee6d5] px-3 py-1 rounded-lg border border-[#00d2be]/50">
                  الخط المعتمد: {localShop.fontFamily || 'cairo'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {[
                  { id: 'cairo', name: 'خط كايرو (Cairo)', desc: 'الخط القياسي المالي المعتمد للشاشات', sample: 'شركة صرافة • 154,000 د.ع' },
                  { id: 'tajawal', name: 'خط تجوال (Tajawal)', desc: 'خط حديث ذو انحناءات ناعمة وأنيقة', sample: 'شركة صرافة • 154,000 د.ع' },
                  { id: 'alexandria', name: 'خط الإسكندرية (Alexandria)', desc: 'خط عصري فاخر بدقة حروف ممتازة', sample: 'شركة صرافة • 154,000 د.ع' },
                  { id: 'ibm-plex', name: 'خط آي بي إم (IBM Plex)', desc: 'خط رسمي تقني ذو مقروئية عالية جداً', sample: 'شركة صرافة • 154,000 د.ع' },
                  { id: 'almarai', name: 'خط المراعي (Almarai)', desc: 'خط عربي شهير بالوضوح والنقاء', sample: 'شركة صرافة • 154,000 د.ع' },
                  { id: 'noto-sans', name: 'خط نوتو سانس (Noto Sans)', desc: 'خط هندسي متوازن الأبعاد', sample: 'شركة صرافة • 154,000 د.ع' },
                  { id: 'kufi', name: 'خط نوتو كوفي (Noto Kufi)', desc: 'خط كوفي حديث وجريء ممتاز للعناوين', sample: 'شركة صرافة • 154,000 د.ع' },
                ].map((fontItem) => {
                  const isSelected = (localShop.fontFamily || 'cairo') === fontItem.id;
                  return (
                    <div
                      key={fontItem.id}
                      onClick={() => updateShopDraft({ fontFamily: fontItem.id as any })}
                      className={`p-4 rounded-xl border-2 cursor-pointer transition-all duration-200 flex flex-col justify-between gap-3 ${
                        isSelected
                          ? 'border-[#009e94] bg-[#f0fcfa] shadow-xs ring-2 ring-[#00d2be]/25'
                          : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-extrabold text-sm text-slate-900">
                          {fontItem.name}
                        </span>
                        {isSelected ? (
                          <span className="w-5 h-5 rounded-full bg-[#132028] text-[#2ee6d5] flex items-center justify-center text-xs font-black">
                            ✓
                          </span>
                        ) : (
                          <span className="w-5 h-5 rounded-full border border-slate-300"></span>
                        )}
                      </div>

                      <p className="text-xs text-slate-500 leading-relaxed">
                        {fontItem.desc}
                      </p>

                      <div className={`p-2.5 rounded-lg bg-white border border-slate-200 text-center font-fam-${fontItem.id} text-slate-900 font-bold text-sm`}>
                        {fontItem.sample}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Font Size & Weight */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              
              {/* Font Size Selector */}
              <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-4">
                <div className="border-b border-slate-200 pb-3 flex items-center justify-between">
                  <h4 className="font-extrabold text-sm text-slate-900">
                    2. حجم الخط بالأرقام الدقيقة (px)
                  </h4>
                  <span className="text-xs font-mono font-black text-[#071115] bg-[#e6faf7] px-2.5 py-0.5 rounded border border-[#009e94]/60">
                    {localShop.fontSizePx || 16} px
                  </span>
                </div>

                <div className="space-y-3">
                  <input
                    type="range"
                    min="10"
                    max="40"
                    step="1"
                    value={localShop.fontSizePx || 16}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      updateShopDraft({ fontSizePx: val, fontSize: undefined });
                    }}
                    className="w-full h-2.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-[#00d2be]"
                  />

                  <div className="grid grid-cols-4 gap-2 pt-2">
                    {[14, 16, 18, 20, 22, 24, 28, 32].map((num) => (
                      <button
                        key={num}
                        type="button"
                        onClick={() => updateShopDraft({ fontSizePx: num, fontSize: undefined })}
                        className={`py-1.5 px-1 rounded-lg border text-xs font-mono font-bold transition cursor-pointer ${
                          (localShop.fontSizePx || 16) === num
                            ? 'border-[#00d2be] bg-[#132028] text-[#2ee6d5]'
                            : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-800'
                        }`}
                      >
                        {num} px
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Font Weight Selector */}
              <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-4">
                <div className="border-b border-slate-200 pb-3">
                  <h4 className="font-extrabold text-sm text-slate-900">
                    3. سُمك ووزن الخط (Font Weight)
                  </h4>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  {[
                    { id: 'normal', title: 'عادي (Regular 400)' },
                    { id: 'semibold', title: 'شبه عريض (SemiBold 600)' },
                    { id: 'bold', title: 'عريض بارز (Bold 700)' },
                    { id: 'black', title: 'فائق السُمك (Black 900)' },
                  ].map((wt) => {
                    const isSelected = (localShop.fontWeight || 'bold') === wt.id;
                    return (
                      <button
                        key={wt.id}
                        type="button"
                        onClick={() => updateShopDraft({ fontWeight: wt.id as any })}
                        className={`p-3 rounded-xl border-2 text-right transition flex flex-col justify-between gap-1 cursor-pointer ${
                          isSelected
                            ? 'border-[#009e94] bg-[#e6faf7] text-[#071115] font-black'
                            : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-800 font-bold'
                        }`}
                      >
                        <span className="text-xs">{wt.title}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

            </div>

            {/* ========================================================================= */}
            {/* NEW SECTION: CURRENCY PRICES & NAMES TYPOGRAPHY CONTROL (التحكم في خط وأحجام أسعار العملات) */}
            {/* ========================================================================= */}
            <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-6">
              <div className="flex items-center justify-between border-b border-slate-200 pb-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-[#13212a] text-[#2ee6d5] border border-[#00d2be]/40 flex items-center justify-center font-black">
                    <Coins className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="font-black text-base text-slate-900">
                      التحكم في نوع وحجم خط أرقام أسعار العملات في شاشة العرض
                    </h4>
                    <p className="text-xs text-slate-500 font-bold mt-0.5">
                      تكبير وتوضيح أرقام الشراء والبيع لتكون مقروءة وبارزة جداً من مسافات بعيدة
                    </p>
                  </div>
                </div>
                <span className="text-xs font-mono font-black bg-[#132028] text-[#2ee6d5] px-3 py-1 rounded-xl border border-[#00d2be]/50">
                  حجم الأسعار: {localShop.currencyPriceFontSizePx || 30} px
                </span>
              </div>

              {/* 1. Currency Price Numbers Font Size (حجم أرقام أسعار العملات) */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-black text-slate-800">
                    حجم أرقام أسعار الشراء والبيع في الجدول (بالبكسل px)
                  </label>
                  <span className="text-xs font-mono font-bold text-slate-600">
                    المدى: 18px إلى 48px
                  </span>
                </div>

                <input
                  type="range"
                  min="18"
                  max="48"
                  step="1"
                  value={localShop.currencyPriceFontSizePx || 30}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    updateShopDraft({ currencyPriceFontSizePx: val });
                  }}
                  className="w-full h-3 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-[#00d2be]"
                />

                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 pt-1">
                  {[
                    { label: 'عادي (24px)', val: 24 },
                    { label: 'واضح (28px)', val: 28 },
                    { label: 'كبير وموصى به (32px)', val: 32 },
                    { label: 'كبير جداً (36px)', val: 36 },
                    { label: 'ضخم (40px)', val: 40 },
                    { label: 'عملاق (44px)', val: 44 },
                  ].map((preset) => (
                    <button
                      key={preset.val}
                      type="button"
                      onClick={() => {
                        saveInstantShopPatch(
                          { currencyPriceFontSizePx: preset.val },
                          `تم ضبط حجم أرقام العملات إلى ${preset.val}px بنجاح`,
                          `تم ضبط حجم أرقام العملات: ${preset.val}px`
                        );
                      }}
                      className={`py-2 px-2 rounded-xl border text-xs font-bold transition cursor-pointer ${
                        (localShop.currencyPriceFontSizePx || 30) === preset.val
                          ? 'border-[#00d2be] bg-[#132028] text-[#2ee6d5] shadow-2xs'
                          : 'border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* 1.5 USD Price Numbers Font Size (حجم خط أرقام سعر الدولار الأمريكي - شراء وبيع) */}
              <div className="space-y-3 pt-3 border-t border-slate-200">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#00d2be] animate-pulse"></span>
                    <label className="text-xs font-black text-slate-900">
                      حجم خط أرقام سعر الدولار الأمريكي $ (سعر الشراء وسعر البيع في أعلى الشاشة)
                    </label>
                  </div>
                  <span className="text-xs font-mono font-black bg-[#132028] text-[#2ee6d5] border border-[#00d2be]/50 px-3 py-1 rounded-xl">
                    حجم الدولار: {localShop.usdPriceFontSizePx || 72} px
                  </span>
                </div>

                <p className="text-[11px] text-slate-500 font-bold">
                  تحكم بحرية في تكبير أو تصغير أرقام سعر صرف الدولار ($) لتكون عملاقة وواضحة جداً للزبائن في الصالة ومن مسافات بعيدة
                </p>

                <input
                  type="range"
                  min="46"
                  max="84"
                  step="2"
                  value={localShop.usdPriceFontSizePx || 70}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    updateShopDraft({ usdPriceFontSizePx: val });
                  }}
                  className="w-full h-3 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-[#00d2be]"
                />

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-1">
                  {[
                    { label: 'مدمج (52px)', val: 52 },
                    { label: 'متناسق (62px)', val: 62 },
                    { label: 'كبير ومميز (70px) ★', val: 70 },
                    { label: 'بارز للشاشات (78px)', val: 78 },
                    { label: 'أقصى حجم متناسق (84px)', val: 84 },
                  ].map((preset) => (
                    <button
                      key={preset.val}
                      type="button"
                      onClick={() => {
                        saveInstantShopPatch(
                          { usdPriceFontSizePx: preset.val },
                          `تم ضبط حجم أرقام الدولار إلى ${preset.val}px بنجاح`,
                          `تم ضبط حجم أرقام الدولار: ${preset.val}px`
                        );
                      }}
                      className={`py-2 px-2 rounded-xl border text-xs font-bold transition cursor-pointer ${
                        (localShop.usdPriceFontSizePx || 70) === preset.val
                          ? 'border-[#00d2be] bg-[#132028] text-[#2ee6d5] shadow-2xs'
                          : 'border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* 2. Currency Price Numbers Font Family (نوع خط أرقام أسعار العملات) */}
              <div className="space-y-3 pt-2">
                <label className="block text-xs font-black text-slate-800">
                  نوع خط أرقام الأسعار (Font Style للأرقام المالية)
                </label>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {[
                    { id: 'mono', label: 'أرقام مالية حادة (Monospace Tabular)' },
                    { id: 'cairo', label: 'خط كايرو (Cairo Bold)' },
                    { id: 'tajawal', label: 'خط تجوال (Tajawal)' },
                    { id: 'alexandria', label: 'خط الإسكندرية (Alexandria)' },
                    { id: 'ibm-plex', label: 'خط آي بي إم (IBM Plex)' },
                    { id: 'almarai', label: 'خط المراعي (Almarai)' },
                  ].map((fontOption) => (
                    <div
                      key={fontOption.id}
                      onClick={() => {
                        saveInstantShopPatch(
                          { currencyPriceFontFamily: fontOption.id as any },
                          `تم اختيار خط ${fontOption.label} لأرقام العملات`,
                          `تم اختيار نوع خط الأرقام: ${fontOption.label}`
                        );
                      }}
                      className={`p-3 rounded-xl border-2 cursor-pointer transition flex flex-col justify-between gap-1.5 ${
                        (localShop.currencyPriceFontFamily || 'mono') === fontOption.id
                          ? 'border-[#009e94] bg-[#f0fcfa] text-[#071115] shadow-2xs ring-2 ring-[#00d2be]/25'
                          : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50 text-slate-800'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-black text-xs">{fontOption.label}</span>
                        {(localShop.currencyPriceFontFamily || 'mono') === fontOption.id && <span className="text-xs font-black text-[#006967]">✓</span>}
                      </div>
                      <span className={`text-lg font-fam-${fontOption.id} font-black tabular-nums mt-1`} dir="ltr">
                        157,250
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* 3. Currency Price Font Weight (سُمك أرقام العملات) */}
              <div className="space-y-3 pt-2">
                <label className="block text-xs font-black text-slate-800">
                  سُمك ووزن أرقام الأسعار (Font Weight للأرقام)
                </label>

                <div className="grid grid-cols-2 gap-3">
                  {[
                    { id: 'bold', label: 'عريض بارز (Bold 700)' },
                    { id: 'black', label: 'فائق السُمك والوضوح (Black 900 - موصى به)' },
                  ].map((wt) => {
                    const isSelected = (localShop.currencyPriceFontWeight || 'black') === wt.id;
                    return (
                      <button
                        key={wt.id}
                        type="button"
                        onClick={() => {
                          saveInstantShopPatch(
                            { currencyPriceFontWeight: wt.id as any },
                            `تم ضبط سُمك أرقام العملات إلى ${wt.label}`,
                            `تم ضبط سُمك أرقام العملات: ${wt.label}`
                          );
                        }}
                        className={`p-3 rounded-xl border-2 text-right transition flex items-center justify-between cursor-pointer ${
                          isSelected
                            ? 'border-[#009e94] bg-[#e6faf7] text-[#071115] font-black shadow-2xs'
                            : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-800 font-bold'
                        }`}
                      >
                        <span className="text-xs">{wt.label}</span>
                        {isSelected && <span className="text-xs">✓</span>}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 4. Currency Names Font Size (حجم خط أسماء العملات) */}
              <div className="space-y-3 pt-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-black text-slate-800">
                    حجم خط اسم العملة (مثل: يورو، ريال سعودي، دينار كويتي)
                  </label>
                  <span className="text-xs font-mono font-bold text-[#071115] bg-[#e6faf7] px-2.5 py-0.5 rounded border border-[#009e94]/60">
                    {localShop.currencyNameFontSizePx || 20} px
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {[
                    { label: 'ناعم (16px)', val: 16 },
                    { label: 'متوسط (18px)', val: 18 },
                    { label: 'كبير (20px)', val: 20 },
                    { label: 'كبير جداً (22px)', val: 22 },
                    { label: 'بارز (24px)', val: 24 },
                  ].map((preset) => (
                    <button
                      key={preset.val}
                      type="button"
                      onClick={() => {
                        saveInstantShopPatch(
                          { currencyNameFontSizePx: preset.val },
                          `تم ضبط حجم أسماء العملات إلى ${preset.val}px`,
                          `تم ضبط حجم أسماء العملات: ${preset.val}px`
                        );
                      }}
                      className={`py-2 px-2 rounded-xl border text-xs font-bold transition cursor-pointer ${
                        (localShop.currencyNameFontSizePx || 20) === preset.val
                          ? 'border-[#00d2be] bg-[#132028] text-[#2ee6d5] shadow-2xs'
                          : 'border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Live Preview for Currency Table Row */}
              <div className="mt-4 p-4 rounded-xl bg-slate-900 border border-slate-800 text-white space-y-3">
                <div className="flex items-center justify-between text-xs font-black text-slate-300 border-b border-slate-800 pb-2">
                  <span>معاينة حية لشكل سطر العملة في الشاشة بالحجم والخط الحالي:</span>
                  <span className="text-[#2ee6d5] font-mono">
                    أسعار: {localShop.currencyPriceFontSizePx || 30}px • أسماء: {localShop.currencyNameFontSizePx || 20}px
                  </span>
                </div>

                <div className="grid grid-cols-12 items-center bg-[#0c1220] rounded-lg border border-slate-700/80 p-2.5">
                  <div className="col-span-5 flex items-center justify-between px-2 border-l border-slate-700 min-w-0">
                    <span 
                      style={{ fontSize: `${localShop.currencyNameFontSizePx || 20}px` }}
                      className="font-black text-white leading-tight truncate font-fam-cairo"
                    >
                      يورو أوربي
                    </span>
                    <FlagIcon code="EUR" flagEmoji="🇪🇺" className="w-8 h-5.5 rounded shadow-xs border border-white/20 object-cover shrink-0 ml-1" />
                  </div>

                  <div className="col-span-3 px-2 text-center border-l border-slate-700 flex items-center justify-center">
                    <span 
                      style={{ fontSize: `${localShop.currencyPriceFontSizePx || 30}px` }}
                      className={`tracking-tight leading-none tabular-nums font-fam-${localShop.currencyPriceFontFamily || 'mono'} font-black text-[#00e676] drop-shadow-[0_1px_10px_rgba(0,230,118,0.35)]`}
                    >
                      164,780
                    </span>
                  </div>

                  <div className="col-span-4 px-2 text-center flex items-center justify-center">
                    <span 
                      style={{ fontSize: `${localShop.currencyPriceFontSizePx || 30}px` }}
                      className={`tracking-tight leading-none tabular-nums font-fam-${localShop.currencyPriceFontFamily || 'mono'} font-black text-[#ff3b30] drop-shadow-[0_1px_10px_rgba(255,59,48,0.35)]`}
                    >
                      166,860
                    </span>
                  </div>
                </div>
              </div>

            </div>

            {/* ========================================================================= */}
            {/* NEW SECTION: FLAG SIZE CONTROL (التحكم في حجم الأعلام في شاشة العرض)       */}
            {/* ========================================================================= */}
            <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-6">
              <div className="flex items-center justify-between border-b border-slate-200 pb-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-sky-50 text-sky-600 border border-sky-200 flex items-center justify-center font-black">
                    <FlagIcon code="USD" className="w-6 h-4 rounded shadow-2xs border border-sky-300" />
                  </div>
                  <div>
                    <h4 className="font-black text-base text-slate-900">
                      التحكم في حجم أعلام الدول في شاشة العرض
                    </h4>
                    <p className="text-xs text-slate-500 font-bold mt-0.5">
                      ضبط حجم علم كل عملة وعلم الدولار ليكون متناسقاً تماماً وأنيقاً
                    </p>
                  </div>
                </div>
                <span className="text-xs font-mono font-black bg-sky-100 text-sky-800 px-3 py-1 rounded-xl border border-sky-300">
                  عرض العلم: {localShop.flagWidthPx || 38} px
                </span>
              </div>

              {/* 1. Currency Table Flags Width Slider & Presets */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-black text-slate-800">
                    حجم أعلام العملات في الجدول المزدوج (بالبكسل px)
                  </label>
                  <span className="text-xs font-mono font-bold text-slate-600">
                    المدى: 24px إلى 60px
                  </span>
                </div>

                <input
                  type="range"
                  min="24"
                  max="60"
                  step="2"
                  value={localShop.flagWidthPx || 38}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    updateShopDraft({ flagWidthPx: val });
                  }}
                  className="w-full h-3 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-[#00d2be]"
                />

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-1">
                  {[
                    { label: 'صغير ناعم (28px)', val: 28 },
                    { label: 'متوسط وأنيق (34px)', val: 34 },
                    { label: 'متوازن وموصى به (38px)', val: 38 },
                    { label: 'كبير وبارز (46px)', val: 46 },
                    { label: 'ضخم (54px)', val: 54 },
                  ].map((preset) => (
                    <button
                      key={preset.val}
                      type="button"
                      onClick={() => {
                        saveInstantShopPatch(
                          { flagWidthPx: preset.val },
                          `تم ضبط حجم أعلام العملات إلى ${preset.val}px`,
                          `تم ضبط حجم الأعلام: ${preset.val}px`
                        );
                      }}
                      className={`py-2 px-2 rounded-xl border text-xs font-bold transition cursor-pointer flex flex-col items-center gap-1.5 ${
                        (localShop.flagWidthPx || 38) === preset.val
                          ? 'border-[#00d2be] bg-[#132028] text-[#2ee6d5] shadow-2xs'
                          : 'border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800'
                      }`}
                    >
                      <span>{preset.label}</span>
                      <FlagIcon 
                        code="EUR" 
                        flagEmoji="🇪🇺" 
                        style={{ width: `${preset.val}px`, height: `${Math.round(preset.val * 0.65)}px` }} 
                        className="rounded border border-black/10 object-cover shrink-0" 
                      />
                    </button>
                  ))}
                </div>
              </div>

              {/* 2. Top USD Card Flag Size */}
              <div className="space-y-3 pt-3 border-t border-slate-100">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-black text-slate-800">
                    حجم علم الدولار (USD) في بطاقتي الشراء والبيع العلوية
                  </label>
                  <span className="text-xs font-mono font-bold text-[#071115] bg-[#e6faf7] px-2.5 py-0.5 rounded border border-[#009e94]/60">
                    {localShop.usdFlagWidthPx || 40} px
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {[
                    { label: 'صغير متناسق (32px)', val: 32 },
                    { label: 'متوسط وأنيق وموصى به (40px)', val: 40 },
                    { label: 'كبير (48px)', val: 48 },
                    { label: 'بارز جداً (56px)', val: 56 },
                  ].map((preset) => (
                    <button
                      key={preset.val}
                      type="button"
                      onClick={() => {
                        saveInstantShopPatch(
                          { usdFlagWidthPx: preset.val },
                          `تم ضبط حجم علم الدولار إلى ${preset.val}px`,
                          `تم ضبط علم الدولار: ${preset.val}px`
                        );
                      }}
                      className={`py-2 px-3 rounded-xl border text-xs font-bold transition cursor-pointer flex items-center justify-between gap-2 ${
                        (localShop.usdFlagWidthPx || 40) === preset.val
                          ? 'border-[#00d2be] bg-[#132028] text-[#2ee6d5] shadow-2xs'
                          : 'border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800'
                      }`}
                    >
                      <span>{preset.label}</span>
                      <FlagIcon 
                        code="USD" 
                        style={{ width: `${preset.val}px`, height: `${Math.round(preset.val * 0.65)}px` }} 
                        className="rounded border border-black/10 object-cover shrink-0" 
                      />
                    </button>
                  ))}
                </div>
              </div>

              {/* Multi-Flag Preview Strip */}
              <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
                <span className="text-xs font-black text-slate-700 block">
                  معاينة تناسق الأعلام بالحجم المعتمد حالياً ({localShop.flagWidthPx || 38}px):
                </span>
                <div className="flex items-center gap-3 flex-wrap">
                  {['EUR', 'GBP', 'TRY', 'AED', 'SAR', 'KWD', 'JOD', 'CAD', 'CHF', 'SEK'].map((code) => (
                    <div key={code} className="flex flex-col items-center gap-1">
                      <FlagIcon 
                        code={code} 
                        style={{ width: `${localShop.flagWidthPx || 38}px`, height: `${Math.round((localShop.flagWidthPx || 38) * 0.65)}px` }} 
                        className="rounded-md shadow-xs border border-slate-300 object-cover" 
                      />
                      <span className="text-[10px] font-mono font-bold text-slate-500">{code}</span>
                    </div>
                  ))}
                </div>
              </div>

            </div>

            {/* ========================================================================= */}
            {/* ROW SPACING & HEIGHT CONTROL (التحكم في تباعد وارتفاع أسطر العملات)      */}
            {/* ========================================================================= */}
            <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-6">
              <div className="flex items-center justify-between border-b border-slate-200 pb-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 border border-indigo-200 flex items-center justify-center font-black">
                    <ArrowUpDown className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="font-black text-base text-slate-900">
                      التحكم في تباعد الأسطر وارتفاع صفوف العملات
                    </h4>
                    <p className="text-xs text-slate-500 font-bold mt-0.5">
                      حدد المسافة الرأسية بين الأسطر بالأرقام الدقيقة التي تختارها لتفادي التصاق الأسطر وجعلها مريحة ومتناسقة للعين
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono font-black bg-indigo-100 text-indigo-900 px-3.5 py-1.5 rounded-xl border border-indigo-300 shadow-2xs">
                    المسافة الحالية: {localShop.tableRowHeightPx || 42} px
                  </span>
                </div>
              </div>

              {/* Direct Numeric Input + Steppers */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between flex-wrap gap-4">
                <div>
                  <label className="block text-xs font-black text-slate-800">
                    كتابة المسافة أو الارتفاع بالبكسل يدوياً (أنت تحدد المسافة):
                  </label>
                  <p className="text-[11px] text-slate-500 font-medium">
                    اكتب أي رقم تريده أو استخدم أزرار الزيادة والنقصان (+) و (-)
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const current = localShopRef.current.tableRowHeightPx || 42;
                      const next = Math.max(24, current - 2);
                      updateShopDraft({ tableRowHeightPx: next });
                    }}
                    className="w-10 h-10 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 active:scale-95 text-slate-800 font-black text-lg flex items-center justify-center transition shadow-2xs cursor-pointer"
                    title="تقليل المسافة 2px"
                  >
                    -
                  </button>

                  <div className="relative">
                    <input
                      type="number"
                      min="24"
                      max="80"
                      value={localShop.tableRowHeightPx || 42}
                      onChange={(e) => {
                        const val = parseInt(e.target.value, 10);
                        if (!isNaN(val) && val >= 20 && val <= 100) {
                          updateShopDraft({ tableRowHeightPx: val });
                        }
                      }}
                      className="w-24 text-center font-mono font-black text-base py-2 px-2 bg-white border-2 border-indigo-400 rounded-xl text-indigo-950 outline-none shadow-2xs"
                    />
                    <span className="absolute left-2 top-2.5 text-[10px] font-mono text-slate-400 pointer-events-none">
                      px
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      const current = localShopRef.current.tableRowHeightPx || 42;
                      const next = Math.min(80, current + 2);
                      updateShopDraft({ tableRowHeightPx: next });
                    }}
                    className="w-10 h-10 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 active:scale-95 text-slate-800 font-black text-lg flex items-center justify-center transition shadow-2xs cursor-pointer"
                    title="زيادة المسافة 2px"
                  >
                    +
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const rowPx = localShopRef.current.tableRowHeightPx || 42;
                      saveInstantShopPatch(
                        { tableRowHeightPx: rowPx },
                        `تم حفظ تباعد الأسطر إلى ${rowPx}px`,
                        `تم تثبيت تباعد الأسطر: ${rowPx}px`
                      );
                    }}
                    className="mr-2 bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-xl text-xs font-black shadow-xs transition active:scale-95 cursor-pointer"
                  >
                    تثبيت المسافة
                  </button>
                </div>
              </div>

              {/* Slider with expanded range */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-black text-slate-800">
                    شريط التمرير السلس للتباعد (24px إلى 75px):
                  </label>
                  <span className="text-xs font-mono font-bold text-slate-600">
                    {localShop.tableRowHeightPx || 42} بكسل
                  </span>
                </div>
                <input
                  type="range"
                  min="24"
                  max="75"
                  step="1"
                  value={localShop.tableRowHeightPx || 42}
                  onChange={(e) => {
                    const val = parseInt(e.target.value, 10);
                    updateShopDraft({ tableRowHeightPx: val });
                  }}
                  onMouseUp={() => {
                    const rowPx = localShopRef.current.tableRowHeightPx || 42;
                    saveInstantShopPatch(
                      { tableRowHeightPx: rowPx },
                      `تم ضبط ارتفاع أسطر العملات إلى ${rowPx}px`,
                      `تم حفظ ارتفاع أسطر العملات: ${rowPx}px`
                    );
                  }}
                  className="w-full accent-indigo-600 cursor-pointer h-2.5 bg-slate-200 rounded-lg"
                />
              </div>

              {/* Quick Presets */}
              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-700 block">
                  خيارات تباعد سريعة جاهزة:
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                  {[
                    { label: 'ضيق جداً (30px)', val: 30, desc: 'للشاشات الصغيرة' },
                    { label: 'مدمج أنيق (36px)', val: 36, desc: 'فراغات قليلة' },
                    { label: 'متناسق قياسي (44px)', val: 44, desc: 'الموصى به' },
                    { label: 'متباعد مريح (52px)', val: 52, desc: 'مسافات واضحة' },
                    { label: 'عريض وواسع (60px)', val: 60, desc: 'للشاشات الكبيرة' },
                  ].map((preset) => (
                    <button
                      key={preset.val}
                      type="button"
                      onClick={() => {
                        saveInstantShopPatch(
                          { tableRowHeightPx: preset.val },
                          `تم ضبط تباعد الأسطر إلى ${preset.val}px`,
                          `تم تفعيل تباعد الأسطر: ${preset.val}px`
                        );
                      }}
                      className={`p-3 rounded-xl border text-right transition cursor-pointer flex flex-col justify-between gap-1 ${
                        (localShop.tableRowHeightPx || 42) === preset.val
                          ? 'border-indigo-600 bg-indigo-50/80 text-indigo-950 ring-2 ring-indigo-400/30 shadow-xs'
                          : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-800'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-black">{preset.label}</span>
                        {(localShop.tableRowHeightPx || 42) === preset.val && (
                          <Check className="w-3.5 h-3.5 text-indigo-600" />
                        )}
                      </div>
                      <p className="text-[10px] text-slate-500 font-bold">{preset.desc}</p>
                    </button>
                  ))}
                </div>
              </div>

              {/* Live Preview Showing Real Spacing between Rows */}
              <div className="p-4 rounded-xl bg-slate-900 text-white space-y-3 border border-slate-800">
                <div className="flex items-center justify-between text-xs font-black text-slate-300 border-b border-slate-800 pb-2">
                  <span className="flex items-center gap-1.5">
                    <ArrowUpDown className="w-4 h-4 text-indigo-400" />
                    <span>معاينة حية للمسافة والتباعد بين أسطر العملات في الشاشة:</span>
                  </span>
                  <span className="text-indigo-400 font-mono font-black">
                    الارتفاع الفعلي: {localShop.tableRowHeightPx || 42} بكسل لكل سطر
                  </span>
                </div>

                <div className="space-y-1 bg-[#090f1d] p-3 rounded-lg border border-slate-800">
                  {/* Sample Row 1 */}
                  <div 
                    style={{ minHeight: `${localShop.tableRowHeightPx || 42}px`, height: `${localShop.tableRowHeightPx || 42}px` }}
                    className="grid grid-cols-12 items-center bg-[#0c1527] rounded-md px-3 border border-slate-700/60 transition-all duration-150"
                  >
                    <div className="col-span-5 flex items-center justify-between border-l border-slate-700 px-2 min-w-0">
                      <span className="font-black text-white text-sm truncate font-fam-cairo">يورو أوربي (EUR)</span>
                      <FlagIcon code="EUR" flagEmoji="🇪🇺" className="w-7 h-5 rounded shadow-xs border border-white/20 object-cover shrink-0 ml-1" />
                    </div>
                    <div className="col-span-3 text-center border-l border-slate-700 px-2 flex items-center justify-center">
                      <span className="font-black text-[#00e676] font-mono text-base tabular-nums">164,750</span>
                    </div>
                    <div className="col-span-4 text-center px-2 flex items-center justify-center">
                      <span className="font-black text-[#ff3b30] font-mono text-base tabular-nums">166,500</span>
                    </div>
                  </div>

                  {/* Sample Row 2 */}
                  <div 
                    style={{ minHeight: `${localShop.tableRowHeightPx || 42}px`, height: `${localShop.tableRowHeightPx || 42}px` }}
                    className="grid grid-cols-12 items-center bg-[#080e1b] rounded-md px-3 border border-slate-700/60 transition-all duration-150"
                  >
                    <div className="col-span-5 flex items-center justify-between border-l border-slate-700 px-2 min-w-0">
                      <span className="font-black text-white text-sm truncate font-fam-cairo">ريال سعودي (SAR)</span>
                      <FlagIcon code="SAR" flagEmoji="🇸🇦" className="w-7 h-5 rounded shadow-xs border border-white/20 object-cover shrink-0 ml-1" />
                    </div>
                    <div className="col-span-3 text-center border-l border-slate-700 px-2 flex items-center justify-center">
                      <span className="font-black text-[#00e676] font-mono text-base tabular-nums">41,250</span>
                    </div>
                    <div className="col-span-4 text-center px-2 flex items-center justify-center">
                      <span className="font-black text-[#ff3b30] font-mono text-base tabular-nums">41,800</span>
                    </div>
                  </div>
                </div>
              </div>

            </div>

            {/* ========================================================================= */}
            {/* THEME SELECTOR CARD IN TYPOGRAPHY TAB (ثيم ومظهر شاشة العرض)              */}
            {/* ========================================================================= */}
            <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-slate-900 font-black text-base">
                    <Palette className="w-5 h-5 text-sky-600" />
                    <span>مظهر وثيم شاشة العرض للشركة</span>
                  </div>
                  <p className="text-[11px] text-slate-500 font-bold">
                    اختر مظهر شاشتك: سمائي فاتح على بياض بلمعة، أسود ملكي بلمعة فاخرة، أو أبيض كلاسيكي
                  </p>
                </div>
                <span className="text-[11px] font-bold px-3 py-1 rounded-xl border bg-slate-50 text-slate-700 self-start sm:self-auto shrink-0 shadow-2xs">
                  المظهر المعتمد: {
                    localShop.theme === 'black' || localShop.theme === 'dark' 
                      ? '🌙 الأسود الملكي (ليلي بلمعة فاخرة)' 
                      : localShop.theme === 'white' 
                        ? '☀️ الأبيض الكلاسيكي' 
                        : '✨ السمائي الفاتح (سماوي على بياض بلمعة)'
                  }
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                {/* 1. Sky Theme Card */}
                <div 
                  onClick={() => {
                    saveInstantShopPatch(
                      { theme: 'sky' },
                      `تم اعتماد الثيم السمائي الفاتح اللامع لشاشة (${activeBranchName}) وبث التغيير بنجاح`,
                      'تم تفعيل الثيم السمائي الفاتح اللامع للشركة ✨'
                    );
                  }}
                  className={`relative p-4 rounded-2xl border-2 transition-all cursor-pointer overflow-hidden ${
                    (!localShop.theme || localShop.theme === 'sky')
                      ? 'border-[#0284c7] bg-sky-50/60 shadow-md ring-2 ring-sky-400/30'
                      : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/50'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3 mb-2.5">
                    <div className="flex items-center gap-2.5">
                      <div className="w-9 h-9 rounded-xl bg-sky-100 text-sky-600 flex items-center justify-center font-black shadow-xs">
                        <Sparkles className="w-5 h-5 animate-pulse" />
                      </div>
                      <div>
                        <h4 className="text-sm font-black text-slate-900">سمائي فاتح بلمعة ✨</h4>
                        <p className="text-[11px] text-sky-700 font-bold">سماوي على بياض زجاجي لامع</p>
                      </div>
                    </div>
                    {(!localShop.theme || localShop.theme === 'sky') && (
                      <span className="bg-[#0284c7] text-white text-[10px] font-black px-2 py-0.5 rounded-full flex items-center gap-1 shadow-2xs">
                        <Check className="w-3 h-3" />
                        <span>مفعل</span>
                      </span>
                    )}
                  </div>
                  <div className="h-14 rounded-xl border border-sky-300 p-2 flex items-center justify-between text-xs font-bold overflow-hidden shadow-2xs relative"
                       style={{ background: 'linear-gradient(180deg, #38bdf8 0%, #bae6fd 50%, #ffffff 100%)' }}>
                    <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/30 to-transparent pointer-events-none" />
                    <div className="bg-white/95 text-slate-900 px-2 py-1 rounded-lg shadow-xs text-[10px] font-black border border-red-500/40 relative z-10">
                      بيع: <span className="text-red-600 font-mono">157,000</span>
                    </div>
                    <div className="bg-white/95 text-slate-900 px-2 py-1 rounded-lg shadow-xs text-[10px] font-black border border-emerald-500/40 relative z-10">
                      شراء: <span className="text-emerald-700 font-mono">156,000</span>
                    </div>
                  </div>
                </div>

                {/* 2. Black Glossy Theme Card */}
                <div 
                  onClick={() => {
                    saveInstantShopPatch(
                      { theme: 'black' },
                      `تم اعتماد الثيم الأسود الملكي اللامع لشاشة (${activeBranchName}) وبث التغيير بنجاح`,
                      'تم تفعيل الثيم الأسود الملكي اللامع للشركة 🌙'
                    );
                  }}
                  className={`relative p-4 rounded-2xl border-2 transition-all cursor-pointer overflow-hidden ${
                    (localShop.theme === 'black' || localShop.theme === 'dark')
                      ? 'border-[#00e676] bg-slate-950 text-white shadow-md ring-2 ring-emerald-500/30'
                      : 'border-slate-800 bg-[#090e1a] text-white hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3 mb-2.5">
                    <div className="flex items-center gap-2.5">
                      <div className="w-9 h-9 rounded-xl bg-slate-800 text-amber-300 flex items-center justify-center font-black shadow-xs border border-slate-700">
                        <Moon className="w-5 h-5" />
                      </div>
                      <div>
                        <h4 className="text-sm font-black text-white">أسود ملكي بلمعة 🌙</h4>
                        <p className="text-[11px] text-slate-400 font-bold">ليلي كربوني بلمعة نيونية</p>
                      </div>
                    </div>
                    {(localShop.theme === 'black' || localShop.theme === 'dark') && (
                      <span className="bg-[#008751] text-white text-[10px] font-black px-2 py-0.5 rounded-full flex items-center gap-1 shadow-2xs">
                        <Check className="w-3 h-3" />
                        <span>مفعل</span>
                      </span>
                    )}
                  </div>
                  <div className="h-14 rounded-xl border border-sky-500/30 p-2 flex items-center justify-between text-xs font-bold overflow-hidden shadow-2xs relative"
                       style={{ background: 'radial-gradient(ellipse at 50% -20%, #152744 0%, #060a12 100%)' }}>
                    <div className="absolute inset-0 bg-gradient-to-r from-transparent via-cyan-500/10 to-transparent pointer-events-none" />
                    <div className="bg-[#0b1220] text-white px-2 py-1 rounded-lg shadow-xs text-[10px] font-black border border-red-500/60 relative z-10">
                      بيع: <span className="text-[#ff3b30] font-mono">157,000</span>
                    </div>
                    <div className="bg-[#0b1220] text-white px-2 py-1 rounded-lg shadow-xs text-[10px] font-black border border-emerald-500/60 relative z-10">
                      شراء: <span className="text-[#00e676] font-mono">156,000</span>
                    </div>
                  </div>
                </div>

                {/* 3. Classic White Theme Card */}
                <div 
                  onClick={() => {
                    saveInstantShopPatch(
                      { theme: 'white' },
                      `تم اعتماد الثيم الأبيض لشاشة (${activeBranchName}) وبث التغيير بنجاح`,
                      'تم تفعيل الثيم الأبيض للشركة ☀️'
                    );
                  }}
                  className={`relative p-4 rounded-2xl border-2 transition-all cursor-pointer overflow-hidden ${
                    (localShop.theme === 'white')
                      ? 'border-[#008751] bg-emerald-50/40 shadow-md ring-2 ring-emerald-500/20'
                      : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/50'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3 mb-2.5">
                    <div className="flex items-center gap-2.5">
                      <div className="w-9 h-9 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center font-black shadow-xs">
                        <Sun className="w-5 h-5" />
                      </div>
                      <div>
                        <h4 className="text-sm font-black text-slate-900">أبيض كلاسيكي ☀️</h4>
                        <p className="text-[11px] text-slate-500 font-bold">شاشة كلاسيكية مشرقة</p>
                      </div>
                    </div>
                    {(localShop.theme === 'white') && (
                      <span className="bg-[#008751] text-white text-[10px] font-black px-2 py-0.5 rounded-full flex items-center gap-1 shadow-2xs">
                        <Check className="w-3 h-3" />
                        <span>مفعل</span>
                      </span>
                    )}
                  </div>
                  <div className="h-14 rounded-xl border border-slate-300 p-2 flex items-center justify-between text-xs font-bold overflow-hidden shadow-2xs"
                       style={{ background: 'linear-gradient(180deg, #2f95e5 0%, #d1ecfb 100%)' }}>
                    <div className="bg-white text-slate-900 px-2 py-1 rounded-lg shadow-xs text-[10px] font-black border border-red-500/40">
                      بيع: <span className="text-red-600 font-mono">157,000</span>
                    </div>
                    <div className="bg-white text-slate-900 px-2 py-1 rounded-lg shadow-xs text-[10px] font-black border border-emerald-500/40">
                      شراء: <span className="text-emerald-700 font-mono">156,000</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Live Preview Box */}
            <div className="bg-slate-900 text-white p-6 rounded-2xl border border-slate-800 shadow-md space-y-4">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <span className="text-sm font-black text-emerald-400">معاينة حية للنصوص والأرقام بالخط المختار</span>
                <span className="text-xs font-mono text-slate-400">
                  {localShop.fontFamily || 'cairo'} • {localShop.fontWeight || 'bold'} • {localShop.fontSizePx || 16}px
                </span>
              </div>

              <div 
                style={{ fontSize: `${localShop.fontSizePx || 16}px` }}
                className={`p-5 bg-slate-800/90 rounded-xl border border-slate-700 font-fam-${localShop.fontFamily || 'cairo'} font-w-${localShop.fontWeight || 'bold'} space-y-3`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-lg text-white">{localShop.name || 'شركة عطاء الغري للصرافة'}</span>
                  <span className="text-xs text-emerald-400">أسعار الصرف المباشرة</span>
                </div>
                <div className="grid grid-cols-2 gap-3 text-center">
                  <div className="bg-slate-900 p-3 rounded-lg border border-emerald-500/30">
                    <span className="text-xs text-emerald-400 block">شراء 100$</span>
                    <span className="text-xl font-mono text-white">{formatNumber(localUsd.buy100)} د.ع</span>
                  </div>
                  <div className="bg-slate-900 p-3 rounded-lg border border-red-500/30">
                    <span className="text-xs text-red-400 block">بيع 100$</span>
                    <span className="text-xl font-mono text-white">{formatNumber(localUsd.sell100)} د.ع</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Airport Chime Alert & Official Central Bank Rate (moved to Settings) */}
            <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#233845] to-[#0c141a] text-[#2ee6d5] border border-[#00d2be]/60 flex items-center justify-center shrink-0">
                    <Volume2 className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="font-black text-sm text-slate-900">
                      صوت جرس التنبيه ونداء المطار عند تغير سعر الدولار
                    </h4>
                    <p className="text-xs text-slate-600 mt-0.5">
                      دكة ورنة جرس المطار مع صوت المذيعة عند تحديث السعر على شاشة العرض
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      const next = !audioAlertEnabled;
                      setAudioAlertEnabledState(next);
                      setAudioAlertEnabled(next);
                      if (next) playUsdRateChangeAlert(true, selectedChimeStyle);
                    }}
                    className={`px-3 py-1.5 rounded-xl border text-xs font-black transition cursor-pointer ${
                      audioAlertEnabled
                        ? 'bg-[#e6faf7] border-[#00a89d] text-[#005250]'
                        : 'bg-slate-100 border-slate-300 text-slate-600'
                    }`}
                  >
                    {audioAlertEnabled ? 'مفعّل' : 'متوقف'}
                  </button>
                  <button
                    type="button"
                    onClick={() => playUsdRateChangeAlert(true, selectedChimeStyle)}
                    className="fin-btn-gold px-3.5 py-2 rounded-xl font-black text-xs transition flex items-center gap-1.5 cursor-pointer"
                  >
                    <Volume2 className="w-4 h-4" />
                    <span>تجربة الصوت</span>
                  </button>
                </div>
              </div>

              <div className="pt-2 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-bold text-slate-700 text-[11px]">نوع دكة ورنة المطار:</span>
                <div className="flex items-center gap-1.5 bg-slate-50 p-1 rounded-xl border border-slate-300">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedChimeStyle('authentic');
                      setAirportChimeStyle('authentic');
                      playUsdRateChangeAlert(true, 'authentic');
                    }}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                      selectedChimeStyle === 'authentic'
                        ? 'bg-[#132028] text-[#2ee6d5] shadow-2xs'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    نداء المطار الأصلي + صوت المذيعة
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedChimeStyle('dingdong');
                      setAirportChimeStyle('dingdong');
                      playUsdRateChangeAlert(true, 'dingdong');
                    }}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                      selectedChimeStyle === 'dingdong'
                        ? 'bg-[#132028] text-[#2ee6d5] shadow-2xs'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    رنة المطار المزدوجة (Ding-Dong)
                  </button>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 space-y-3">
                <div className="flex items-center justify-between">
                  <label htmlFor="officialToggle" className="text-xs font-bold text-slate-800 cursor-pointer">
                    إظهار سعر البنك المركزي العراقي الرسمي في شاشة العرض
                  </label>
                  <input
                    type="checkbox"
                    id="officialToggle"
                    checked={localShop.showOfficialRate}
                    onChange={(e) => updateShopDraft({ showOfficialRate: e.target.checked })}
                    className="w-4 h-4 accent-[#00d2be] rounded"
                  />
                </div>
                {localShop.showOfficialRate && (
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">
                      السعر الرسمي للبنك المركزي (لكل 100$)
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={usdDrafts.officialRate100 !== undefined ? usdDrafts.officialRate100 : (localUsd.officialRate100 ? formatAmountWithCommas(localUsd.officialRate100) : '')}
                      onChange={(e) => {
                        markLocalModified(true);
                        const formatted = formatAmountWithCommas(e.target.value);
                        setUsdDrafts(prev => ({ ...prev, officialRate100: formatted }));
                        const val = parseFormattedNumber(formatted);
                        const nextUsd = { ...localUsdRef.current, officialRate100: val };
                        localUsdRef.current = nextUsd;
                        setLocalUsd(nextUsd);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleSaveAll();
                      }}
                      className="w-full sm:w-64 px-3 py-2 bg-white border border-slate-300 rounded-xl font-bold font-mono text-slate-900 text-sm shadow-2xs text-left dir-ltr"
                      placeholder="132,000"
                    />
                  </div>
                )}
              </div>
            </div>

            {/* Bottom Actions Bar in Typography Tab */}
            <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs flex items-center justify-between flex-wrap gap-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#13212a] text-[#2ee6d5] flex items-center justify-center font-black shrink-0 border border-[#00d2be]/50">
                  <Sparkles className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-xs sm:text-sm font-black text-slate-900">
                    تطبيق إعدادات الخطوط وتباعد الأسطر على جميع الشركات
                  </h4>
                  <p className="text-[11px] text-slate-500 font-bold mt-0.5">
                    سيتم حفظ الإعدادات للشركة الحالية وتعميم تباعد الأسطر ({localShop.tableRowHeightPx || 42}px) والمظهر على كل الشركات والفروع
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={handleApplySettingsToAllCompanies}
                  disabled={isApplyingToAll}
                  className="fin-btn-gold w-full sm:w-auto px-6 py-3.5 rounded-xl font-black text-xs transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {isApplyingToAll ? (
                    <>
                      <div className="w-4 h-4 border-2 border-[#071115] border-t-transparent rounded-full animate-spin" />
                      <span>جاري التطبيق على الكل...</span>
                    </>
                  ) : (
                    <>
                      <Building2 className="w-4 h-4" />
                      <span>تطبيق على كل الشركات</span>
                    </>
                  )}
                </button>
              </div>
            </div>

          </div>
        )}

        {/* ========================================================================= */}
        {/* TAB 4: SHOP INFO & NEWS TICKER                                           */}
        {/* ========================================================================= */}
        {activeTab === 'shop' && (
          <div className="space-y-6 max-w-4xl">
            <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6 shadow-xs">
              
              <div className="flex items-center justify-between border-b border-slate-200 pb-4">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-xl bg-[#13212a] text-[#2ee6d5] border border-[#00d2be]/40 flex items-center justify-center font-black">
                    <Store className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="font-black text-lg text-slate-900">بيانات الشركة ومعلومات الاتصال</h3>
                    <p className="text-xs text-slate-500">تظهر هذه المعلومات في رأس وتذييل شاشات العرض</p>
                  </div>
                </div>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">اسم الشركة / المكتب</label>
                  <input
                    type="text"
                    value={localShop.name}
                    onChange={(e) => handleShopFieldChange('name', e.target.value)}
                    placeholder="مثال: شركة عطاء الغري للصرافة"
                    className="w-full px-4 py-2.5 bg-slate-50 border border-slate-300 rounded-xl font-bold text-slate-900 text-sm focus:bg-white focus:ring-2 focus:ring-emerald-500 shadow-2xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">الوصف الفرعي (تحت الاسم)</label>
                  <input
                    type="text"
                    value={localShop.subTitle}
                    onChange={(e) => handleShopFieldChange('subTitle', e.target.value)}
                    placeholder="مثال: أسعار الصرف والعملات الأجنبية المباشرة"
                    className="w-full px-4 py-2.5 bg-slate-50 border border-slate-300 rounded-xl font-bold text-slate-900 text-sm focus:bg-white focus:ring-2 focus:ring-emerald-500 shadow-2xs"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">أرقام الهواتف والحوالات</label>
                    <input
                      type="text"
                      value={localShop.phone}
                      onChange={(e) => handleShopFieldChange('phone', e.target.value)}
                      placeholder="0770 123 4567 | 0780 987 6543"
                      className="w-full px-4 py-2.5 bg-slate-50 border border-slate-300 rounded-xl font-bold font-mono text-slate-900 text-sm shadow-2xs text-left dir-ltr focus:bg-white focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">الموقع الجغرافي / العنوان</label>
                    <input
                      type="text"
                      value={localShop.location}
                      onChange={(e) => handleShopFieldChange('location', e.target.value)}
                      placeholder="مثال: النجف الأشرف - شارع الصادق"
                      className="w-full px-4 py-2.5 bg-slate-50 border border-slate-300 rounded-xl font-bold text-slate-900 text-sm focus:bg-white focus:ring-2 focus:ring-emerald-500 shadow-2xs"
                    />
                  </div>
                </div>

                {/* Company Display Theme Selector (ثيم سمائي فاتح بلمعة، ثيم أسود بلمعة، وثيم أبيض) */}
                <div className="pt-2 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <label className="text-xs font-black text-slate-900 mb-0.5 flex items-center gap-1.5">
                        <Palette className="w-4 h-4 text-emerald-600" />
                        <span>ثيم ومظهر شاشة العرض للشركة (بث التلفزيون)</span>
                      </label>
                      <p className="text-[11px] text-slate-500 font-bold">
                        اختر المظهر المعتمد لشاشة هذه الشركة ({activeBranchName}): سمائي فاتح بلمعة، أسود ملكي بلمعة، أو أبيض كلاسيكي
                      </p>
                    </div>
                    <span className="text-[11px] font-bold px-3 py-1 rounded-xl border bg-slate-50 text-slate-700 self-start sm:self-auto shrink-0 shadow-2xs">
                      المظهر المعتمد: {
                        localShop.theme === 'black' || localShop.theme === 'dark' 
                          ? '🌙 الأسود الملكي (ليلي بلمعة فاخرة)' 
                          : localShop.theme === 'white' 
                            ? '☀️ الأبيض الكلاسيكي' 
                            : '✨ السمائي الفاتح (سماوي على بياض بلمعة)'
                      }
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                    {/* 1. Sky Theme Card (سمائي فاتح شلون لون السما على بياض بي لمعه) */}
                    <div 
                      onClick={() => {
                        saveInstantShopPatch(
                          { theme: 'sky' },
                          `تم اعتماد الثيم السمائي الفاتح اللامع لشاشة (${activeBranchName}) وبث التغيير بنجاح`,
                          'تم تفعيل الثيم السمائي الفاتح اللامع للشركة ✨'
                        );
                      }}
                      className={`relative p-4 rounded-2xl border-2 transition-all cursor-pointer overflow-hidden ${
                        (!localShop.theme || localShop.theme === 'sky')
                          ? 'border-[#0284c7] bg-sky-50/60 shadow-md ring-2 ring-sky-400/30'
                          : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/50'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3 mb-2.5">
                        <div className="flex items-center gap-2.5">
                          <div className="w-9 h-9 rounded-xl bg-sky-100 text-sky-600 flex items-center justify-center font-black shadow-xs">
                            <Sparkles className="w-5 h-5 animate-pulse" />
                          </div>
                          <div>
                            <h4 className="text-sm font-black text-slate-900">سمائي فاتح بلمعة ✨</h4>
                            <p className="text-[11px] text-sky-700 font-bold">سماوي على بياض زجاجي لامع</p>
                          </div>
                        </div>
                        {(!localShop.theme || localShop.theme === 'sky') && (
                          <span className="bg-[#0284c7] text-white text-[10px] font-black px-2 py-0.5 rounded-full flex items-center gap-1 shadow-2xs">
                            <Check className="w-3 h-3" />
                            <span>مفعل</span>
                          </span>
                        )}
                      </div>

                      {/* Mini Preview Box */}
                      <div className="h-14 rounded-xl border border-sky-300 p-2 flex items-center justify-between text-xs font-bold overflow-hidden shadow-2xs relative"
                           style={{ background: 'linear-gradient(180deg, #38bdf8 0%, #bae6fd 50%, #ffffff 100%)' }}>
                        <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/30 to-transparent pointer-events-none" />
                        <div className="bg-white/95 text-slate-900 px-2 py-1 rounded-lg shadow-xs text-[10px] font-black border border-red-500/40 relative z-10">
                          بيع: <span className="text-red-600 font-mono">157,000</span>
                        </div>
                        <div className="bg-white/95 text-slate-900 px-2 py-1 rounded-lg shadow-xs text-[10px] font-black border border-emerald-500/40 relative z-10">
                          شراء: <span className="text-emerald-700 font-mono">156,000</span>
                        </div>
                      </div>
                    </div>

                    {/* 2. Black Glossy Theme Card (أسود ملكي بي لمعة نيونية) */}
                    <div 
                      onClick={() => {
                        saveInstantShopPatch(
                          { theme: 'black' },
                          `تم اعتماد الثيم الأسود الملكي اللامع لشاشة (${activeBranchName}) وبث التغيير بنجاح`,
                          'تم تفعيل الثيم الأسود الملكي اللامع للشركة 🌙'
                        );
                      }}
                      className={`relative p-4 rounded-2xl border-2 transition-all cursor-pointer overflow-hidden ${
                        (localShop.theme === 'black' || localShop.theme === 'dark')
                          ? 'border-[#00e676] bg-slate-950 text-white shadow-md ring-2 ring-emerald-500/30'
                          : 'border-slate-800 bg-[#090e1a] text-white hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3 mb-2.5">
                        <div className="flex items-center gap-2.5">
                          <div className="w-9 h-9 rounded-xl bg-slate-800 text-amber-300 flex items-center justify-center font-black shadow-xs border border-slate-700">
                            <Moon className="w-5 h-5" />
                          </div>
                          <div>
                            <h4 className="text-sm font-black text-white">أسود ملكي بلمعة 🌙</h4>
                            <p className="text-[11px] text-slate-400 font-bold">ليلي كربوني بلمعة نيونية</p>
                          </div>
                        </div>
                        {(localShop.theme === 'black' || localShop.theme === 'dark') && (
                          <span className="bg-[#008751] text-white text-[10px] font-black px-2 py-0.5 rounded-full flex items-center gap-1 shadow-2xs">
                            <Check className="w-3 h-3" />
                            <span>مفعل</span>
                          </span>
                        )}
                      </div>

                      {/* Mini Preview Box */}
                      <div className="h-14 rounded-xl border border-sky-500/30 p-2 flex items-center justify-between text-xs font-bold overflow-hidden shadow-2xs relative"
                           style={{ background: 'radial-gradient(ellipse at 50% -20%, #152744 0%, #060a12 100%)' }}>
                        <div className="absolute inset-0 bg-gradient-to-r from-transparent via-cyan-500/10 to-transparent pointer-events-none" />
                        <div className="bg-[#0b1220] text-white px-2 py-1 rounded-lg shadow-xs text-[10px] font-black border border-red-500/60 relative z-10">
                          بيع: <span className="text-[#ff3b30] font-mono">157,000</span>
                        </div>
                        <div className="bg-[#0b1220] text-white px-2 py-1 rounded-lg shadow-xs text-[10px] font-black border border-emerald-500/60 relative z-10">
                          شراء: <span className="text-[#00e676] font-mono">156,000</span>
                        </div>
                      </div>
                    </div>

                    {/* 3. Classic White Theme Card */}
                    <div 
                      onClick={() => {
                        saveInstantShopPatch(
                          { theme: 'white' },
                          `تم اعتماد الثيم الأبيض لشاشة (${activeBranchName}) وبث التغيير بنجاح`,
                          'تم تفعيل الثيم الأبيض للشركة ☀️'
                        );
                      }}
                      className={`relative p-4 rounded-2xl border-2 transition-all cursor-pointer overflow-hidden ${
                        (localShop.theme === 'white')
                          ? 'border-[#008751] bg-emerald-50/40 shadow-md ring-2 ring-emerald-500/20'
                          : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/50'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3 mb-2.5">
                        <div className="flex items-center gap-2.5">
                          <div className="w-9 h-9 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center font-black shadow-xs">
                            <Sun className="w-5 h-5" />
                          </div>
                          <div>
                            <h4 className="text-sm font-black text-slate-900">أبيض كلاسيكي ☀️</h4>
                            <p className="text-[11px] text-slate-500 font-bold">شاشة كلاسيكية مشرقة</p>
                          </div>
                        </div>
                        {(localShop.theme === 'white') && (
                          <span className="bg-[#008751] text-white text-[10px] font-black px-2 py-0.5 rounded-full flex items-center gap-1 shadow-2xs">
                            <Check className="w-3 h-3" />
                            <span>مفعل</span>
                          </span>
                        )}
                      </div>

                      {/* Mini Preview Box */}
                      <div className="h-14 rounded-xl border border-slate-300 p-2 flex items-center justify-between text-xs font-bold overflow-hidden shadow-2xs"
                           style={{ background: 'linear-gradient(180deg, #2f95e5 0%, #d1ecfb 100%)' }}>
                        <div className="bg-white text-slate-900 px-2 py-1 rounded-lg shadow-xs text-[10px] font-black border border-red-500/40">
                          بيع: <span className="text-red-600 font-mono">157,000</span>
                        </div>
                        <div className="bg-white text-slate-900 px-2 py-1 rounded-lg shadow-xs text-[10px] font-black border border-emerald-500/40">
                          شراء: <span className="text-emerald-700 font-mono">156,000</span>
                        </div>
                      </div>
                    </div>

                  </div>
                </div>

                {/* ========================================================================= */}
                {/* News Ticker Bar Comprehensive Suite (شريط الأخبار المتحرك والتخصيص الشامل) */}
                {/* ========================================================================= */}
                <div className="pt-2 space-y-4">
                  {/* Ticker Main Toggle Card */}
                  <div className="p-4 rounded-xl border-2 transition-all flex items-center justify-between gap-4 bg-slate-50 border-slate-200">
                    <div className="flex items-center gap-3">
                      <div className={`w-10 h-10 rounded-xl flex items-center justify-center font-bold transition ${localShop.showTicker !== false ? 'bg-[#13212a] text-[#2ee6d5] border border-[#00d2be]/50' : 'bg-slate-200 text-slate-500'}`}>
                        <Megaphone className="w-5 h-5" />
                      </div>
                      <div>
                        <h4 className="text-sm font-black text-slate-900">
                          شريط الأخبار والتنويهات المتحرك (Ticker)
                        </h4>
                        <p className="text-xs text-slate-500 font-bold">
                          {localShop.showTicker !== false ? 'الشريط مفعل ويتحرك أسفل شاشة التلفزيون' : 'الشريط معطل ومخفي حالياً'}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        const nextVal = !(localShopRef.current.showTicker !== false);
                        saveInstantShopPatch(
                          { showTicker: nextVal },
                          nextVal ? 'تم تفعيل شريط الأخبار وبثه للشاشة' : 'تم إخفاء شريط الأخبار بنجاح',
                          nextVal ? 'تم تفعيل شريط الأخبار' : 'تم إخفاء شريط الأخبار'
                        );
                      }}
                      className={`relative inline-flex h-7 w-14 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                        localShop.showTicker !== false ? 'bg-[#00d2be]' : 'bg-slate-300'
                      }`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-6 w-6 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                          localShop.showTicker !== false ? '-translate-x-7' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>

                  {/* 1. Ticker Direction Selector (اتجاه حركة الشريط) */}
                  <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-bold text-slate-800 flex items-center gap-2">
                        <span>اتجاه حركة شريط الأخبار</span>
                        <span className="text-[10px] text-[#071115] bg-[#e6faf7] px-2 py-0.5 rounded border border-[#009e94]/60 font-black">
                          {localShop.tickerDirection === 'ltr' ? 'من اليسار إلى اليمين' : 'عكس الاتجاه (من اليمين إلى اليسار)'}
                        </span>
                      </label>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          saveInstantShopPatch(
                            { tickerDirection: 'rtl' },
                            'تم ضبط اتجاه الشريط (عكس الاتجاه) وبثه للشاشة',
                            'تم تفعيل الاتجاه المعكوس للشريط'
                          );
                        }}
                        className={`p-3 text-xs font-bold rounded-xl border transition text-right flex items-center justify-between cursor-pointer ${
                          localShop.tickerDirection !== 'ltr'
                            ? 'bg-[#132028] text-[#2ee6d5] border-[#00d2be] shadow-2xs'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        <div>
                          <div className="font-black">عكس الاتجاه (من اليمين إلى اليسار) ←</div>
                          <div className={`text-[10px] mt-0.5 ${localShop.tickerDirection !== 'ltr' ? 'text-slate-300' : 'text-slate-500'}`}>
                            الخيار المطلوب للتلفزيون (حركة طبيعية ومريحة للعين)
                          </div>
                        </div>
                        {localShop.tickerDirection !== 'ltr' && <Check className="w-4 h-4 shrink-0 text-[#2ee6d5]" />}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          saveInstantShopPatch(
                            { tickerDirection: 'ltr' },
                            'تم ضبط اتجاه الشريط (من اليسار إلى اليمين) وبثه للشاشة',
                            'تم تغيير اتجاه الشريط'
                          );
                        }}
                        className={`p-3 text-xs font-bold rounded-xl border transition text-right flex items-center justify-between cursor-pointer ${
                          localShop.tickerDirection === 'ltr'
                            ? 'bg-[#132028] text-[#2ee6d5] border-[#00d2be] shadow-2xs'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        <div>
                          <div className="font-black">الاتجاه العادي (من اليسار إلى اليمين) →</div>
                          <div className={`text-[10px] mt-0.5 ${localShop.tickerDirection === 'ltr' ? 'text-slate-300' : 'text-slate-500'}`}>
                            الاتجاه السابق
                          </div>
                        </div>
                        {localShop.tickerDirection === 'ltr' && <Check className="w-4 h-4 shrink-0 text-[#2ee6d5]" />}
                      </button>
                    </div>
                  </div>

                  {/* 2. Badge & Main Text */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div className="md:col-span-1">
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        شارة البداية للشريط (Badge)
                      </label>
                      <input
                        type="text"
                        value={localShop.tickerBadgeText ?? 'تنويه البورصة:'}
                        onChange={(e) => handleShopFieldChange('tickerBadgeText', e.target.value)}
                        placeholder="تنويه البورصة:"
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-bold text-slate-900 text-xs focus:bg-white focus:ring-2 focus:ring-[#00d2be] shadow-2xs"
                      />
                      <span className="text-[10px] text-slate-500 block mt-1">تظهر بشارة ذهبية مميزة في مقدمة الشريط</span>
                    </div>

                    <div className="md:col-span-2">
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        النص الإخباري والتنويه الرئيسي
                      </label>
                      <textarea
                        rows={2}
                        value={localShop.tickerText ?? ''}
                        onChange={(e) => handleShopFieldChange('tickerText', e.target.value)}
                        placeholder="ملاحظة: الأسعار متغيرة بحسب حركة البورصة المحلية والأنباء الاقتصادية. يرجى التأكد عند إجراء التحويل."
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-bold text-slate-900 text-xs focus:bg-white focus:ring-2 focus:ring-[#00d2be] shadow-2xs"
                      />
                    </div>
                  </div>

                  {/* 3. Customizable Branches Text & Toggle */}
                  <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                        <span>نص فروع الشركة ومميزات الأمان</span>
                      </label>
                      <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-slate-700">
                        <input
                          type="checkbox"
                          checked={localShop.showTickerBranches !== false}
                          onChange={(e) => handleShopFieldChange('showTickerBranches', e.target.checked)}
                          className="w-4 h-4 accent-[#00d2be] rounded border-slate-300"
                        />
                        <span>إظهار في الشريط</span>
                      </label>
                    </div>
                    <input
                      type="text"
                      value={localShop.tickerBranchesText ?? ''}
                      onChange={(e) => handleShopFieldChange('tickerBranchesText', e.target.value)}
                      placeholder="فروعنا في النجف - شارع الصادق / بغداد - الكرادة • أمان في التعاملات • سرعة في التحويل"
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl font-bold text-slate-900 text-xs focus:ring-2 focus:ring-[#00d2be]"
                    />
                  </div>

                  {/* 4. Company Motto / Slogan & Toggle */}
                  <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                        <span>شعار الشركة أو العبارة الترويجية (Motto)</span>
                      </label>
                      <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-slate-700">
                        <input
                          type="checkbox"
                          checked={localShop.showTickerMotto !== false}
                          onChange={(e) => handleShopFieldChange('showTickerMotto', e.target.checked)}
                          className="w-4 h-4 accent-[#00d2be] rounded border-slate-300"
                        />
                        <span>إظهار في الشريط</span>
                      </label>
                    </div>
                    <input
                      type="text"
                      value={localShop.tickerMottoText ?? ''}
                      onChange={(e) => handleShopFieldChange('tickerMottoText', e.target.value)}
                      placeholder="عطاء الغري للصرافة | دقة في التعامل وسرعة في الإنجاز"
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl font-bold text-slate-900 text-xs focus:ring-2 focus:ring-[#00d2be]"
                    />
                  </div>

                  {/* 5. Extra Custom Announcement */}
                  <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
                    <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-[#006967]" />
                      <span>إعلان إضافي مخصص (اختياري - يظهر بأيقونة مضيئة)</span>
                    </label>
                    <input
                      type="text"
                      value={localShop.tickerCustomText ?? ''}
                      onChange={(e) => handleShopFieldChange('tickerCustomText', e.target.value)}
                      placeholder="مثال: نسترعي انتباه زبائننا الكرام بتوفير خدمة الحوالات الفورية إلى تركيا والصين والإمارات"
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl font-bold text-slate-900 text-xs focus:ring-2 focus:ring-[#00d2be]"
                    />
                  </div>

                  {/* 6. Phone and Location toggles in ticker */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 bg-slate-50 rounded-xl border border-slate-200">
                    <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-slate-800">
                      <input
                        type="checkbox"
                        checked={localShop.showTickerPhone !== false}
                        onChange={(e) => handleShopFieldChange('showTickerPhone', e.target.checked)}
                        className="w-4 h-4 accent-[#00d2be] rounded border-slate-300"
                      />
                      <span>إظهار رقم الهاتف للحوالات في شريط الأخبار</span>
                    </label>

                    <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-slate-800">
                      <input
                        type="checkbox"
                        checked={localShop.showTickerLocation !== false}
                        onChange={(e) => handleShopFieldChange('showTickerLocation', e.target.checked)}
                        className="w-4 h-4 accent-[#00d2be] rounded border-slate-300"
                      />
                      <span>إظهار عنوان المحل في شريط الأخبار</span>
                    </label>
                  </div>

                  {/* 7. Ticker Speed Selector */}
                  <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-bold text-slate-800">
                        سرعة حركة شريط الأخبار (بالثواني)
                      </label>
                      <span className="text-xs font-mono font-black text-[#071115] bg-[#e6faf7] px-2.5 py-0.5 rounded border border-[#009e94]/60">
                        {localShop.tickerSpeedSeconds || 55} ثانية
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                      {[
                        { label: 'سريع جداً (15 ثانية)', val: 15 },
                        { label: 'سريع (25 ثانية)', val: 25 },
                        { label: 'متوسط (40 ثانية)', val: 40 },
                        { label: 'هادئ (55 ثانية)', val: 55 },
                        { label: 'بطيء (75 ثانية)', val: 75 },
                      ].map((sp) => (
                        <button
                          key={sp.val}
                          type="button"
                          onClick={() => {
                            saveInstantShopPatch(
                              { tickerSpeedSeconds: sp.val },
                              `تم ضبط سرعة شريط الأخبار إلى ${sp.val} ثانية وبثها لشاشة العرض`,
                              `تم ضبط سرعة الشريط إلى ${sp.val} ثانية`
                            );
                          }}
                          className={`py-2 px-2 text-xs font-bold rounded-lg border transition cursor-pointer ${
                            (localShop.tickerSpeedSeconds || 55) === sp.val
                              ? 'bg-[#132028] text-[#2ee6d5] border-[#00d2be] shadow-2xs'
                              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          {sp.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="pt-4 border-t border-slate-200 flex items-center justify-between">
                  <span className="text-xs text-slate-500 font-bold">
                    💡 يتم الحفظ والبث التلقائي فور تعديل الحقول أو عند الضغط على زر "حفظ وتطبيق الآن" بالأعلى والأسفل
                  </span>
                </div>

              </div>

            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* TAB 5: AUDIT HISTORY LOGS                                                 */}
        {/* ========================================================================= */}
        {activeTab === 'logs' && (
          <div className="space-y-4 max-w-4xl">
            <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-4">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <h3 className="font-black text-base text-slate-900 flex items-center gap-2">
                  <History className="w-5 h-5 text-emerald-600" />
                  <span>سجل العمليات والتحديثات الأخيرة</span>
                </h3>
              </div>

              <div className="divide-y divide-slate-100">
                {historyLogs.length === 0 ? (
                  <p className="text-xs text-slate-500 py-6 text-center">لا توجد عمليات مسجلة بعد</p>
                ) : (
                  historyLogs.map((log) => (
                    <div key={log.id} className="py-3.5 flex items-start justify-between gap-4">
                      <div>
                        <div className="text-xs font-black text-slate-900 flex items-center gap-2">
                          <TrendingUp className="w-3.5 h-3.5 text-emerald-600" />
                          <span>{log.title}</span>
                        </div>
                        <p className="text-xs text-slate-600 mt-0.5">{log.detail}</p>
                      </div>

                      <span className="text-[11px] font-mono text-slate-400 shrink-0 font-bold bg-slate-50 px-2.5 py-1 rounded-lg border border-slate-200">
                        {log.timestamp}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* TAB 6: USERS MANAGEMENT & PERMISSIONS                                    */}
        {/* ========================================================================= */}
        {activeTab === 'users' && currentUser && (
          <UsersManagementTab
            key={activeBranchSlug}
            users={users}
            currentUser={currentUser}
            onUpdateUsers={async (updatedList) => {
              usersRef.current = updatedList;
              if (setUsers) {
                setUsers(updatedList);
              }
              await handleSaveAll('تم حفظ وتحديث بيانات وصلاحيات المستخدمين بنجاح', undefined, updatedList);
            }}
          />
        )}

        {/* ========================================================================= */}
        {/* TAB 7: SYSTEM & SOFTWARE UPDATE                                           */}
        {/* ========================================================================= */}
        {activeTab === 'system-update' && (
          <SystemUpdateTab
            historyLogs={historyLogs}
            onUpdateSuccess={() => {
              handleSaveAll('تم تثبيت التحديث وتحديث النظام بنجاح');
            }}
          />
        )}

        {/* ========================================================================= */}
        {/* TAB 8: NETWORK & ONLINE DOMAIN SETTINGS                                    */}
        {/* ========================================================================= */}
        {activeTab === 'network' && (
          <NetworkTabErrorBoundary onBack={() => handleSelectTab('settings')}>
            <NetworkSettingsTab
              key={activeBranchSlug}
              shopInfo={localShop}
              currentUser={currentUser}
              savedCounter={networkSaveTick}
              onDraftChange={(patch) => {
                updateShopDraft(patch, true);
              }}
              onUpdateShopInfo={async (updated) => {
                const nextShop: ShopInfo = { ...localShopRef.current, ...updated };
                localShopRef.current = nextShop;
                markLocalModified(true);
                setLocalShop(nextShop);
                setShopInfo(nextShop);
                return await handleSaveAll('تم حفظ وتفعيل إعدادات الشبكة والدومين بنجاح', nextShop);
              }}
            />
          </NetworkTabErrorBoundary>
        )}

        {/* ========================================================================= */}
        {/* TAB 9: FULLSCREEN COMMERCIAL ADS (TV APK 100% TAKEOVER)                    */}
        {/* ========================================================================= */}
        {activeTab === 'ads' && (
          <CommercialAdsTab
            key={activeBranchSlug}
            shopInfo={localShop}
            savedCounter={networkSaveTick}
            setShopInfo={(valOrUpdater) => {
              const nextShop = typeof valOrUpdater === 'function'
                ? valOrUpdater(localShopRef.current)
                : valOrUpdater;
              localShopRef.current = nextShop;
              markLocalModified(true);
              setLocalShop(nextShop);
              setShopInfo(nextShop);
            }}
            onSaveSuccess={async (msg, override) => {
              const targetShop = override?.shopInfo
                ? { ...localShopRef.current, ...override.shopInfo }
                : localShopRef.current;
              localShopRef.current = targetShop;
              setLocalShop(targetShop);
              return await handleSaveAll(msg, targetShop);
            }}
            addHistoryLog={addHistoryLog}
            onPreviewAd={onPreviewAd}
          />
        )}

        {/* ========================================================================= */}
        {/* TAB 10: INLINE BRANCHES / COMPANIES MANAGEMENT                            */}
        {/* ========================================================================= */}
        {activeTab === 'companies' && (
          <div className="max-w-3xl mx-auto bg-white rounded-3xl shadow-sm border border-slate-200/90 overflow-hidden text-right relative">
            {branchToDelete && (
              <div className="p-5 bg-rose-50 border-b border-rose-200 flex flex-col sm:flex-row items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <Trash2 className="w-6 h-6 text-rose-600 shrink-0" />
                  <div>
                    <h4 className="text-sm font-black text-rose-900">تأكيد حذف فرع "{branchToDelete.name}"</h4>
                    <p className="text-xs text-rose-700">سيتم حذف شاشة العرض وإعدادات هذا الفرع بشكل نهائي.</p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={isDeletingBranch}
                    onClick={() => setBranchToDelete(null)}
                    className="px-4 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
                  >
                    إلغاء
                  </button>
                  <button
                    type="button"
                    disabled={isDeletingBranch}
                    onClick={handleConfirmDeleteBranch}
                    className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold cursor-pointer"
                  >
                    {isDeletingBranch ? 'جاري الحذف...' : 'نعم، تأكيد الحذف'}
                  </button>
                </div>
              </div>
            )}

            <div className="p-6 space-y-6">
              <div>
                <h4 className="text-xs font-black text-slate-500 uppercase tracking-wider mb-3">
                  الفروع والشركات الحالية ({branchesList.length})
                </h4>
                <div className="space-y-2.5">
                  {branchesList.map((b) => {
                    const isCurrent = b.slug === activeBranchSlug;
                    return (
                      <div
                        key={b.slug}
                        className={`p-3.5 rounded-2xl border flex flex-wrap items-center justify-between gap-3 transition ${
                          isCurrent
                            ? 'bg-[#f0fcfa] border-[#009e94]/70'
                            : 'bg-slate-50 border-slate-200/80'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <div className={`w-9 h-9 rounded-xl flex items-center justify-center font-bold text-xs ${
                            isCurrent ? 'bg-[#132028] text-[#2ee6d5] border border-[#00d2be]/50' : 'bg-slate-200 text-slate-600'
                          }`}>
                            <Building2 className="w-4 h-4" />
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-sm text-slate-800">{b.name}</span>
                              {isCurrent && (
                                <span className="bg-[#132028] text-[#2ee6d5] border border-[#00d2be]/60 text-[10px] font-black px-2 py-0.5 rounded-full">
                                  الفرع النشط
                                </span>
                              )}
                            </div>
                            <span className="text-[11px] font-mono text-slate-400 block mt-0.5">
                              معرف الفرع: {b.slug}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          {!isCurrent && (
                            <button
                              type="button"
                              onClick={() => handleSwitchBranch(b.slug)}
                              className="fin-btn-dark px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer"
                            >
                              التبديل إليه
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              const url = `${window.location.origin}/display?branch=${encodeURIComponent(b.slug)}`;
                              navigator.clipboard.writeText(url);
                              setCopiedBranchSlug(b.slug);
                              setTimeout(() => setCopiedBranchSlug(null), 2500);
                              showSavedFeedback(`تم نسخ رابط شاشة فرع (${b.name}) بنجاح!`);
                            }}
                            title="نسخ رابط شاشة العرض لهذا الفرع"
                            className={`p-2 rounded-xl border transition cursor-pointer ${
                              copiedBranchSlug === b.slug
                                ? 'bg-[#e6faf7] text-[#006967] border-[#009e94]'
                                : 'bg-white border-slate-200 hover:bg-slate-100 text-slate-600'
                            }`}
                          >
                            {copiedBranchSlug === b.slug ? (
                              <Check className="w-3.5 h-3.5 text-[#006967]" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                          {b.slug !== 'main' && (
                            <button
                              type="button"
                              onClick={() => handleDeleteBranch(b.slug, b.name)}
                              title={`حذف فرع ${b.name}`}
                              className="p-2 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 border border-red-200/60 transition cursor-pointer active:scale-95 shadow-2xs"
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

              <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-5 space-y-3">
                <h4 className="text-xs font-black text-slate-700 flex items-center gap-1.5">
                  <Plus className="w-4 h-4 text-[#006967]" />
                  <span>إضافة شركة أو فرع جديد</span>
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">اسم الشركة / الفرع</label>
                    <input
                      type="text"
                      placeholder="مثال: شركة النور للصرافة - فرع المنصور"
                      value={newBranchName}
                      onChange={(e) => setNewBranchName(e.target.value)}
                      className="fin-input w-full px-3.5 py-2 text-xs rounded-xl font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">المعرف الإنجليزي (Slug - اختياري)</label>
                    <input
                      type="text"
                      placeholder="مثال: mansour"
                      value={newBranchSlug}
                      onChange={(e) => setNewBranchSlug(e.target.value)}
                      className="fin-input w-full px-3.5 py-2 text-xs rounded-xl font-mono text-left dir-ltr"
                    />
                  </div>
                </div>
                <button
                  type="button"
                  disabled={!newBranchName.trim()}
                  onClick={handleCreateBranch}
                  className="fin-btn-gold w-full sm:w-auto px-6 py-2.5 rounded-xl disabled:opacity-50 text-xs transition cursor-pointer flex items-center justify-center gap-2"
                >
                  <Plus className="w-4 h-4" />
                  <span>إنشاء الفرع وبدء إدارته</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* TAB 11: INLINE DISPLAY LINKS & QR CODES                                   */}
        {/* ========================================================================= */}
        {activeTab === 'links' && (
          <ExternalLinksModal
            isOpen={true}
            embedded={true}
            onClose={() => {}}
            branches={branchesList}
            shopInfo={localShop}
          />
        )}

              </main>

              {/* FIXED PERMANENT BOTTOM SAVE BAR */}
              {((activeTab !== 'settings' && activeTab !== 'companies' && activeTab !== 'links' && activeTab !== 'logs') || hasUnsavedChanges) && (
              <div className="fin-dark-chrome sticky bottom-0 z-30 bg-gradient-to-b from-[#233845] to-[#0d161d] border-t-2 border-[#00d2be] px-4 sm:px-6 py-3 flex items-center justify-between shadow-[0_-6px_24px_rgba(0,0,0,0.45)] shrink-0 select-none">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className={`w-3.5 h-3.5 rounded-full shrink-0 ${isSaving ? 'bg-[#2ee6d5] animate-spin' : hasUnsavedChanges ? 'bg-[#00d2be] animate-ping' : 'bg-emerald-400'}`}></div>
                  <span className="text-xs font-bold text-slate-200 truncate">
                    {isSaving ? (
                      <span className="text-[#2ee6d5] font-black">جاري الحفظ والتطبيق على قاعدة البيانات والشاشات...</span>
                    ) : hasUnsavedChanges ? (
                      <span className="text-[#2ee6d5] font-black">⚠️ هناك تعديلات قيد الانتظار لم تُحفظ — انقر زر "حفظ وتطبيق" بالأسفل للحفظ</span>
                    ) : (
                      <span className="text-emerald-300 font-extrabold">✓ كافة الأسعار متصلة ومحدثة مع شاشات العرض المباشرة</span>
                    )}
                  </span>
                </div>

                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => handleSaveAll()}
                  className={`px-6 sm:px-7 py-2.5 rounded-xl font-black text-xs sm:text-sm flex items-center gap-2 transition cursor-pointer select-none shrink-0 ${
                    isSaving
                      ? 'bg-slate-600 text-slate-200 cursor-not-allowed'
                      : 'fin-btn-gold'
                  }`}
                  title="حفظ وتطبيق كافة التعديلات وبثها فوراً لشاشات العرض"
                >
                  <Save className={`w-4 h-4 ${isSaving ? 'animate-spin' : ''}`} />
                  <span>{isSaving ? 'جاري الحفظ والتطبيق...' : 'حفظ وتطبيق'}</span>
                </button>
              </div>
              )}
        </div>
      </div>

      {/* MODALS */}
      <AddCurrencyModal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        existingCurrencies={localCurrencies}
        usdRateData={localUsd}
        onAddCurrency={handleAddNewCurrency}
      />

      <ExternalLinksModal
        isOpen={isLinksModalOpen}
        onClose={() => setIsLinksModalOpen(false)}
        branches={branchesList}
        shopInfo={localShop}
      />

      {/* BRANCH MANAGEMENT MODAL */}
      {isBranchManagerModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs animate-in fade-in duration-200 dir-rtl">
          <div className="fin-window rounded-3xl max-w-lg w-full shadow-2xl border border-[#adb9c2] overflow-hidden text-right flex flex-col max-h-[90vh] relative">
            {/* Confirmation Dialog for Branch Deletion */}
            {branchToDelete && (
              <div className="absolute inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150">
                <div className="fin-window rounded-3xl p-6 max-w-sm w-full shadow-2xl border border-[#adb9c2] text-center space-y-4">
                  <div className="w-14 h-14 rounded-2xl bg-red-50 text-red-600 flex items-center justify-center mx-auto border border-red-100 shadow-2xs">
                    <Trash2 className="w-7 h-7" />
                  </div>
                  <div>
                    <h4 className="text-base font-black text-slate-900">تأكيد حذف الفرع</h4>
                    <p className="text-xs text-slate-600 mt-1.5 leading-relaxed font-medium">
                      هل أنت متأكد من حذف فرع <strong className="text-slate-900 font-bold">"{branchToDelete.name}"</strong>؟
                      <br />
                      سيتم حذف شاشة العرض وإعدادات هذا الفرع بشكل نهائي.
                    </p>
                  </div>
                  <div className="flex items-center justify-center gap-2.5 pt-1">
                    <button
                      type="button"
                      disabled={isDeletingBranch}
                      onClick={() => setBranchToDelete(null)}
                      className="fin-btn-silver flex-1 py-2.5 rounded-xl text-xs font-bold transition cursor-pointer"
                    >
                      إلغاء
                    </button>
                    <button
                      type="button"
                      disabled={isDeletingBranch}
                      onClick={handleConfirmDeleteBranch}
                      className="fin-btn-danger flex-1 py-2.5 rounded-xl text-white text-xs font-bold transition cursor-pointer flex items-center justify-center gap-1.5"
                    >
                      {isDeletingBranch ? (
                        <span>جاري الحذف...</span>
                      ) : (
                        <>
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>نعم، تأكيد الحذف</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Modal Header */}
            <div className="fin-window-header px-6 py-4 flex items-center justify-between text-white">
              <div className="flex items-center gap-3">
                <div className="fin-header-badge w-10 h-10 rounded-xl flex items-center justify-center">
                  <Building2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-black text-base text-white">إدارة الشركات والفروع</h3>
                  <p className="text-xs text-[#2ee6d5] font-bold">إضافة وإدارة الفروع المتعددة والشاشات المستقلة</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsBranchManagerModalOpen(false)}
                className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 flex-1 min-h-0 overflow-y-auto overscroll-y-contain space-y-6">
              {/* List of current branches */}
              <div>
                <h4 className="text-xs font-black text-slate-500 uppercase tracking-wider mb-2.5">
                  الفروع والشركات الحالية ({branchesList.length})
                </h4>
                <div className="space-y-2">
                  {branchesList.map((b) => {
                    const isCurrent = b.slug === activeBranchSlug;
                    return (
                      <div
                        key={b.slug}
                        className={`p-3.5 rounded-2xl border flex items-center justify-between transition ${
                          isCurrent
                            ? 'bg-[#f0fcfa] border-[#009e94]/70'
                            : 'bg-slate-50 border-slate-200/80'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <div className={`w-8 h-8 rounded-lg flex items-center justify-center font-bold text-xs ${
                            isCurrent ? 'bg-[#132028] text-[#2ee6d5] border border-[#00d2be]/50' : 'bg-slate-200 text-slate-600'
                          }`}>
                            <Building2 className="w-4 h-4" />
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-sm text-slate-800">{b.name}</span>
                              {isCurrent && (
                                <span className="bg-[#132028] text-[#2ee6d5] border border-[#00d2be]/60 text-[10px] font-black px-2 py-0.5 rounded-full">
                                  الفرع النشط
                                </span>
                              )}
                            </div>
                            <span className="text-[11px] font-mono text-slate-400 block mt-0.5">
                              معرف الفرع: {b.slug}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          {!isCurrent && (
                            <button
                              type="button"
                              onClick={() => handleSwitchBranch(b.slug)}
                              className="fin-btn-dark px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer"
                            >
                              التبديل إليه
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              const url = `${window.location.origin}/display?branch=${encodeURIComponent(b.slug)}`;
                              navigator.clipboard.writeText(url);
                              setCopiedBranchSlug(b.slug);
                              setTimeout(() => setCopiedBranchSlug(null), 2500);
                              showSavedFeedback(`تم نسخ رابط شاشة فرع (${b.name}) بنجاح!`);
                            }}
                            title="نسخ رابط شاشة العرض لهذا الفرع"
                            className={`p-2 rounded-xl border transition cursor-pointer ${
                              copiedBranchSlug === b.slug
                                ? 'bg-[#e6faf7] text-[#006967] border-[#009e94]'
                                : 'bg-white border-slate-200 hover:bg-slate-100 text-slate-600'
                            }`}
                          >
                            {copiedBranchSlug === b.slug ? (
                              <Check className="w-3.5 h-3.5 text-[#006967]" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                          {b.slug !== 'main' && (
                            <button
                              type="button"
                              onClick={() => handleDeleteBranch(b.slug, b.name)}
                              title={`حذف فرع ${b.name}`}
                              className="p-2 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 border border-red-200/60 transition cursor-pointer active:scale-95 shadow-2xs"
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

              {/* Create new branch form */}
              <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-4 space-y-3">
                <h4 className="text-xs font-black text-slate-700 flex items-center gap-1.5">
                  <Plus className="w-4 h-4 text-[#006967]" />
                  <span>إضافة شركة أو فرع جديد</span>
                </h4>
                <div className="space-y-2.5">
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">اسم الشركة / الفرع</label>
                    <input
                      type="text"
                      placeholder="مثال: شركة النور للصرافة - فرع المنصور"
                      value={newBranchName}
                      onChange={(e) => setNewBranchName(e.target.value)}
                      className="fin-input w-full px-3.5 py-2 text-xs rounded-xl font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">المعرف الإنجليزي (Slug - اختياري)</label>
                    <input
                      type="text"
                      placeholder="مثال: mansour"
                      value={newBranchSlug}
                      onChange={(e) => setNewBranchSlug(e.target.value)}
                      className="fin-input w-full px-3.5 py-2 text-xs rounded-xl font-mono text-left dir-ltr"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={!newBranchName.trim()}
                    onClick={handleCreateBranch}
                    className="fin-btn-gold w-full py-2.5 rounded-xl disabled:opacity-50 text-xs font-black transition cursor-pointer flex items-center justify-center gap-2 mt-2"
                  >
                    <Plus className="w-4 h-4" />
                    <span>إنشاء الفرع وبدء إدارته</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="fin-footer-bar px-6 py-3.5 flex items-center justify-between">
              <span className="text-[11px] text-slate-600 font-bold">
                💡 لكل فرع شاشات عرض وروابط وأسعار مستقلة تماماً
              </span>
              <button
                type="button"
                onClick={() => setIsBranchManagerModalOpen(false)}
                className="fin-btn-silver px-4 py-2 rounded-xl text-xs font-bold cursor-pointer"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
