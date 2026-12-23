import React, { useState, useEffect, useMemo } from 'react';
import { 
  UsdRateData, 
  CurrencyItem, 
  ShopInfo, 
  ThemeMode, 
  PriceHistoryLog, 
  AppUser,
  AppUserPermissions 
} from '../types';
import { 
  DollarSign, 
  Building2, 
  Building, 
  Palette, 
  Users, 
  User, 
  UserCheck, 
  FileText, 
  History, 
  RefreshCw, 
  Link2, 
  Link as LinkIcon, 
  QrCode, 
  Search, 
  Plus, 
  Edit3, 
  Edit, 
  Check, 
  CheckCircle2, 
  AlertCircle, 
  Trash2, 
  Sun, 
  Moon, 
  Share2, 
  Download, 
  ExternalLink, 
  Menu, 
  X, 
  Settings, 
  Home, 
  Coins, 
  MoreHorizontal, 
  Sparkles, 
  Calculator, 
  Monitor, 
  ChevronLeft, 
  ChevronRight, 
  UploadCloud, 
  Copy, 
  Phone, 
  MapPin, 
  Clock, 
  Image as ImageIcon,
  LogOut,
  FolderArchive,
  Info,
  CheckCircle,
  Lock,
  Shield,
  Tv,
  KeyRound,
  ArrowUpDown
} from 'lucide-react';
import { FlagIcon } from './Flags';
import { formatNumber, formatPreciseNumber, getCurrentTimeArabic, toEnglishDigits } from '../utils/formatters';
import { formatAmountWithCommas, parseFormattedNumber } from '../../../utils/numberFormat';
import { applySettingsToAllBranches } from '../utils/api';
import { AddCurrencyModal } from './AddCurrencyModal';
import { QuickEditModal } from './QuickEditModal';
import QRCode from 'qrcode';
import { CommercialAdsTab } from './CommercialAdsTab';
import { CommercialAdItem } from '../types';
import { TvLiveDisplayBoard } from './TvLiveDisplayBoard';
import { SettingsHubView, SettingsHubDestination } from './SettingsHubView';

export type MobileScreenId = 
  | 'menu'          // Screen 1: لوحة التحكم (القائمة الرئيسية)
  | 'currencies'    // Screen 2: أسعار العملات الأجنبية
  | 'usd'           // Screen 3: سعر صرف الدولار
  | 'shop'          // Screen 4: بيانات الشركة والفرع
  | 'typography'    // Screen 5: تخصيص الخط والمظهر
  | 'ads'           // Screen: إعلانات الشاشة الكاملة (APK TV)
  | 'users'         // Screen 6: المستخدمين والصلاحيات
  | 'companies'     // Screen 7: إدارة الشركات والفروع
  | 'logs'          // Screen 8: سجل التعديلات
  | 'update'        // Screen 9: تحديث البرنامج
  | 'links'         // Screen 10: الروابط و QR
  | 'display';      // Screen 11: شاشة العرض المباشرة بالموبايل (مرتبة وأنيقة)

interface MobileAppViewProps {
  usdData: UsdRateData;
  setUsdData: React.Dispatch<React.SetStateAction<UsdRateData>>;
  currencies: CurrencyItem[];
  setCurrencies: React.Dispatch<React.SetStateAction<CurrencyItem[]>>;
  shopInfo: ShopInfo;
  setShopInfo: React.Dispatch<React.SetStateAction<ShopInfo>>;
  onSaveSuccess: (msg?: any, dataOverride?: any) => Promise<any>;
  onResetDefaults?: () => void;
  addHistoryLog: (title: string, detail: string) => void;
  onBackToDisplay: () => void;
  historyLogs: PriceHistoryLog[];
  onOpenCalculator: () => void;
  onOpenPoster: () => void;
  currentUser: AppUser | null;
  onLogout: () => void;
  users: AppUser[];
  setUsers: (users: AppUser[]) => void;
  themeMode: ThemeMode;
  setThemeMode: (mode: ThemeMode) => void;
  activeBranch: string;
  onSwitchBranch: (slug: string) => void;
  onToggleDesktopMode?: () => void;
  onPreviewAd?: (ad: CommercialAdItem) => void;
  onDirtyStateChange?: (isDirty: boolean) => void;
  initialScreen?: MobileScreenId;
  hideTopHeader?: boolean;
}

export const MobileAppView: React.FC<MobileAppViewProps> = ({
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
  historyLogs,
  onOpenCalculator,
  onOpenPoster,
  currentUser,
  onLogout,
  users,
  setUsers,
  themeMode,
  setThemeMode,
  activeBranch,
  onSwitchBranch,
  onToggleDesktopMode,
  onPreviewAd,
  onDirtyStateChange,
  initialScreen,
  hideTopHeader = false,
}) => {
  // Navigation State - الرئيسية هي لوحة التحكم بشكل افتراضي
  const [currentScreen, setCurrentScreen] = useState<MobileScreenId>(initialScreen || 'menu');
  const [activeBottomTab, setActiveBottomTab] = useState<'home' | 'usd' | 'currencies' | 'display' | 'more'>('home');
  const [isMoreDrawerOpen, setIsMoreDrawerOpen] = useState(false);
  const mainScrollRef = React.useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (initialScreen) {
      setCurrentScreen(initialScreen);
    }
  }, [initialScreen]);

  useEffect(() => {
    if (mainScrollRef.current) {
      mainScrollRef.current.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [currentScreen]);

  const isStandaloneMobile = useMemo(() => {
    if (typeof window === 'undefined' || window.innerWidth >= 768) return false;
    return Boolean(
      (window.navigator as any).standalone === true ||
      window.matchMedia?.('(display-mode: standalone)')?.matches === true ||
      window.matchMedia?.('(display-mode: fullscreen)')?.matches === true ||
      window.matchMedia?.('(display-mode: minimal-ui)')?.matches === true ||
      document.referrer?.startsWith('android-app://')
    );
  }, []);

  useEffect(() => {
    if (typeof document === 'undefined' || hideTopHeader) return;
    document.body.style.backgroundColor = '#f1f5f9';
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', '#004d2e');
  }, [hideTopHeader]);

  // Search & Filter States
  const [currencySearch, setCurrencySearch] = useState('');
  const [userSearch, setUserSearch] = useState('');
  const [userBranchFilter, setUserBranchFilter] = useState('all');
  const [logFilterDays, setLogFilterDays] = useState('7');
  const [logFilterAction, setLogFilterAction] = useState('all');

  // Single USD exchange rate for dynamic conversions
  const usdBuySingle = (usdData.buy100 || 154000) / 100;
  const usdSellSingle = (usdData.sell100 || 154500) / 100;

  // Modals inside mobile view
  const [isAddCurrencyModalOpen, setIsAddCurrencyModalOpen] = useState(false);
  const [editingCurrency, setEditingCurrency] = useState<CurrencyItem | null>(null);
  const [mobileBuyStr, setMobileBuyStr] = useState<string>('');
  const [mobileSellStr, setMobileSellStr] = useState<string>('');

  const openEditCurrencyModal = (c: CurrencyItem) => {
    setEditingCurrency(c);
    const bUsd = c.buyPriceUsd !== undefined && c.buyPriceUsd > 0
      ? c.buyPriceUsd 
      : (usdBuySingle > 0 && c.buyPrice ? (c.buyPrice >= 1 ? Number((c.buyPrice / usdBuySingle).toFixed(4)) : Number((c.buyPrice / usdBuySingle).toFixed(12))) : 0);
    const sUsd = c.sellPriceUsd !== undefined && c.sellPriceUsd > 0
      ? c.sellPriceUsd 
      : (usdSellSingle > 0 && c.sellPrice ? (c.sellPrice >= 1 ? Number((c.sellPrice / usdSellSingle).toFixed(4)) : Number((c.sellPrice / usdSellSingle).toFixed(12))) : 0);
    setMobileBuyStr(bUsd > 0 ? formatPreciseNumber(bUsd) : '');
    setMobileSellStr(sUsd > 0 ? formatPreciseNumber(sUsd) : '');
  };

  // Local Form States
  // USD Form State - string based to prevent resetting/jumping while typing
  const [usdBuyStr, setUsdBuyStr] = useState<string>(() => usdData.buy100 ? formatAmountWithCommas(usdData.buy100) : '');
  const [usdSellStr, setUsdSellStr] = useState<string>(() => usdData.sell100 ? formatAmountWithCommas(usdData.sell100) : '');
  const [usdNotes, setUsdNotes] = useState<string>(usdData.notes || '');
  const isEditingUsdRef = React.useRef(false);

  // Direct Inline Currency Editing Drafts
  const [currencyDrafts, setCurrencyDrafts] = useState<Record<string, string>>({});
  const [hasUnsavedCurrencyChanges, setHasUnsavedCurrencyChanges] = useState<boolean>(false);

  // Shop Form State
  const [shopName, setShopName] = useState<string>(shopInfo.name || '');
  const [shopSubTitle, setShopSubTitle] = useState<string>(shopInfo.subTitle || '');
  const [shopLocation, setShopLocation] = useState<string>(shopInfo.location || '');
  const [shopPhone, setShopPhone] = useState<string>(shopInfo.phone || '');
  const [shopTicker, setShopTicker] = useState<string>(shopInfo.tickerText || '');
  const isEditingShopRef = React.useRef(false);

  // Typography Form State
  const [appLanguage, setAppLanguage] = useState<string>('ar');
  const [fontFamily, setFontFamily] = useState<string>(shopInfo.fontFamily || 'cairo');
  const [fontSize, setFontSize] = useState<string>(shopInfo.fontSize || 'normal');
  const [selectedTheme, setSelectedTheme] = useState<string>(shopInfo.theme || 'white');
  const [primaryColor, setPrimaryColor] = useState<string>('emerald');
  const [tableRowHeightPx, setTableRowHeightPx] = useState<number>(() => shopInfo.tableRowHeightPx || 42);
  const [isApplyingToAll, setIsApplyingToAll] = useState<boolean>(false);
  const [confirmDeleteUserId, setConfirmDeleteUserId] = useState<string | null>(null);
  const isEditingTypographyRef = React.useRef(false);
  const [isSavingMobile, setIsSavingMobile] = useState<boolean>(false);

  // Branches list
  const [branchesList, setBranchesList] = useState<any[]>([
    { slug: 'main', name: 'الفرع الرئيسي', subtitle: 'شركة عطاء الغري للصرافة' },
    { slug: 'najaf', name: 'شركة الغري للصرافة', subtitle: 'النجف الأشرف - حي السلام' },
    { slug: 'muthanna', name: 'فرع المثنى', subtitle: 'حي المثنى' },
    { slug: 'kufa', name: 'فرع الكوفة', subtitle: 'الكوفة - السوق المركزي' }
  ]);
  const [isBranchSelectorModalOpen, setIsBranchSelectorModalOpen] = useState(false);
  const [isAddBranchModalOpen, setIsAddBranchModalOpen] = useState(false);
  const [newBranchName, setNewBranchName] = useState('');

  // Add User Form State & Permissions
  const [isAddUserModalOpen, setIsAddUserModalOpen] = useState(false);
  const [newUsername, setNewUsername] = useState('');
  const [newFullName, setNewFullName] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newUserRole, setNewUserRole] = useState<'admin' | 'custom'>('custom');
  const [newUserPermissions, setNewUserPermissions] = useState<AppUserPermissions>({
    canEditUsd: true,
    canEditCurrencies: false,
    canEditShopInfo: false,
    canEditTypography: false,
    canManageUsers: false,
    canViewLogs: true
  });

  // User Operations Modal State (إجراء العمليات وتعديل الصلاحيات)
  const [operatingUser, setOperatingUser] = useState<AppUser | null>(null);
  const [opFullName, setOpFullName] = useState('');
  const [opUsername, setOpUsername] = useState('');
  const [opPassword, setOpPassword] = useState('');
  const [opRole, setOpRole] = useState<'admin' | 'custom'>('custom');
  const [opPermissions, setOpPermissions] = useState<AppUserPermissions>({
    canEditUsd: true,
    canEditCurrencies: false,
    canEditShopInfo: false,
    canEditTypography: false,
    canManageUsers: false,
    canViewLogs: true
  });

  // Live Clock & Date for Mobile Display Board
  const [liveClockStr, setLiveClockStr] = useState<string>('');
  const [liveDateStr, setLiveDateStr] = useState<string>('');

  useEffect(() => {
    const updateClock = () => {
      const now = new Date();
      const t = now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true });
      const d = now.toLocaleDateString('ar-IQ-u-nu-latn', { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric' });
      setLiveClockStr(toEnglishDigits(t));
      setLiveDateStr(toEnglishDigits(d));
    };
    updateClock();
    const interval = setInterval(updateClock, 1000);
    return () => clearInterval(interval);
  }, []);

  // Permission Check Helper
  const canPerform = (permissionKey: keyof AppUserPermissions): boolean => {
    if (!currentUser) return true;
    if (currentUser.role === 'admin') return true;
    return !!(currentUser.permissions && currentUser.permissions[permissionKey]);
  };

  // QR Code State for Screen 10
  const [qrCodeDataUrl, setQrCodeDataUrl] = useState<string>('');
  const [copiedLink, setCopiedLink] = useState(false);

  // Synchronize local states with incoming props (only when user is not actively typing)
  useEffect(() => {
    if (!isEditingUsdRef.current) {
      setUsdBuyStr(usdData.buy100 ? formatAmountWithCommas(usdData.buy100) : '');
      setUsdSellStr(usdData.sell100 ? formatAmountWithCommas(usdData.sell100) : '');
      setUsdNotes(usdData.notes || '');
    }
  }, [usdData]);

  // Reset dirty flags and currency drafts when switching branch
  useEffect(() => {
    isEditingUsdRef.current = false;
    isEditingShopRef.current = false;
    isEditingTypographyRef.current = false;
    setCurrencyDrafts({});
    setHasUnsavedCurrencyChanges(false);
    onDirtyStateChange?.(false);
  }, [activeBranch, onDirtyStateChange]);

  useEffect(() => {
    return () => { onDirtyStateChange?.(false); };
  }, [onDirtyStateChange]);

  const notifyDirty = () => {
    const dirty = isEditingUsdRef.current || isEditingShopRef.current || isEditingTypographyRef.current || hasUnsavedCurrencyChanges;
    onDirtyStateChange?.(dirty);
  };

  useEffect(() => {
    if (!isEditingShopRef.current) {
      setShopName(shopInfo.name || '');
      setShopSubTitle(shopInfo.subTitle || '');
      setShopLocation(shopInfo.location || '');
      setShopPhone(shopInfo.phone || '');
      setShopTicker(shopInfo.tickerText || '');
    }
    if (!isEditingTypographyRef.current) {
      setFontFamily(shopInfo.fontFamily || 'cairo');
      setFontSize(shopInfo.fontSize || 'normal');
      setSelectedTheme(shopInfo.theme || 'white');
      if (shopInfo.tableRowHeightPx) {
        setTableRowHeightPx(shopInfo.tableRowHeightPx);
      }
    }
  }, [shopInfo]);

  // Load branches
  useEffect(() => {
    const fetchBranches = async () => {
      try {
        const res = await fetch('/api/branches?t=' + Date.now());
        if (res.ok) {
          const data = await res.json();
          if (data && Array.isArray(data.branches)) {
            setBranchesList(data.branches);
          }
        }
      } catch {}
    };
    fetchBranches();
  }, [activeBranch]);

  // Active Branch Name helper
  const activeBranchName = useMemo(() => {
    const found = branchesList.find(b => b.slug === activeBranch);
    if (found && found.name) return found.name;
    if (activeBranch === 'main') return 'الفرع الرئيسي';
    if (activeBranch === 'najaf') return 'شركة الغري للصرافة';
    if (activeBranch === 'muthanna') return 'فرع المثنى';
    if (activeBranch === 'kufa') return 'فرع الكوفة';
    return activeBranch ? `فرع ${activeBranch}` : 'الفرع الرئيسي';
  }, [branchesList, activeBranch]);

  // Generate Independent Mobile Price Screen URL
  const activeDisplayUrl = useMemo(() => {
    const branchSlug = activeBranch || 'main';
    const customDisplay = shopInfo?.customWebAppDisplayUrl?.trim();
    const targetBranch = (shopInfo?.selectedLinkBranch || 'main').trim();
    if (customDisplay && branchSlug === targetBranch) {
      return customDisplay;
    }
    if (typeof window === 'undefined') return `http://ataarates.net/display?branch=${encodeURIComponent(branchSlug)}`;
    const origin = window.location.origin;
    return `${origin}/display?branch=${encodeURIComponent(branchSlug)}`;
  }, [activeBranch, shopInfo?.customWebAppDisplayUrl, shopInfo?.selectedLinkBranch]);

  useEffect(() => {
    if (currentScreen === 'links' || currentScreen === 'menu') {
      QRCode.toDataURL(activeDisplayUrl, {
        width: 320,
        margin: 2,
        color: {
          dark: '#004d2e',
          light: '#ffffff'
        }
      }).then(setQrCodeDataUrl).catch(() => {});
    }
  }, [currentScreen, activeDisplayUrl]);

  // Handle Tab Switch - الصفحة الرئيسية هي لوحة التحكم
  const handleTabChange = (tab: 'home' | 'usd' | 'currencies' | 'display' | 'more') => {
    setActiveBottomTab(tab);
    if (tab === 'home') {
      setCurrentScreen('menu'); // لوحة التحكم
    } else if (tab === 'usd') {
      setCurrentScreen('usd');  // سعر صرف الدولار
    } else if (tab === 'currencies') {
      setCurrentScreen('currencies'); // العملات
    } else if (tab === 'display') {
      setCurrentScreen('display'); // شاشة العرض المرتبة للموبايل
    } else if (tab === 'more') {
      setIsMoreDrawerOpen(true);
    }
  };

  // Screen Title Map
  const SCREEN_TITLES: Record<MobileScreenId, string> = {
    menu: 'لوحة التحكم',
    currencies: 'أسعار العملات الأجنبية',
    usd: 'سعر صرف الدولار',
    shop: 'بيانات الشركة والفرع',
    typography: 'تخصيص الخط والمظهر',
    ads: 'إعلانات الشاشة الكاملة (APK TV)',
    users: 'المستخدمين والصلاحيات',
    companies: 'إدارة الشركات',
    logs: 'سجل التعديلات',
    update: 'تحديث البرنامج',
    links: 'الروابط و QR',
    display: 'شاشة العرض المباشرة'
  };

  // Filtered Currencies for Screen 2
  const filteredCurrencies = useMemo(() => {
    if (!currencySearch.trim()) return currencies;
    const q = currencySearch.toLowerCase().trim();
    return currencies.filter(c => 
      c.nameAr.toLowerCase().includes(q) || 
      c.code.toLowerCase().includes(q) ||
      (c.nameEn && c.nameEn.toLowerCase().includes(q))
    );
  }, [currencies, currencySearch]);

  // Filtered Users for Screen 6
  const filteredUsers = useMemo(() => {
    let list = users;
    if (userSearch.trim()) {
      const q = userSearch.toLowerCase().trim();
      list = list.filter(u => 
        u.username.toLowerCase().includes(q) || 
        (u.fullName && u.fullName.toLowerCase().includes(q))
      );
    }
    return list;
  }, [users, userSearch]);

  // Filtered Logs for Screen 8
  const filteredLogs = useMemo(() => {
    let list = historyLogs;
    if (logFilterAction !== 'all') {
      list = list.filter(l => l.title.includes(logFilterAction));
    }
    return list;
  }, [historyLogs, logFilterAction]);

  // Handle Save USD
  const handleSaveUsd = async () => {
    if (isSavingMobile) return;
    setIsSavingMobile(true);
    const bNum = parseFormattedNumber(usdBuyStr);
    const sNum = parseFormattedNumber(usdSellStr);
    const updatedUsd = {
      ...usdData,
      buy100: bNum,
      sell100: sNum,
      notes: usdNotes,
      lastUpdated: getCurrentTimeArabic()
    };
    setUsdData(updatedUsd);

    const newUsdBuySingle = bNum / 100;
    const newUsdSellSingle = sNum / 100;

    // Automatically recalculate foreign currencies against the new USD/IQD rate!
    const recalculatedCurrencies = currencies.map(c => {
      const bUsd = c.buyPriceUsd ?? (newUsdBuySingle > 0 ? (c.buyPrice >= 1 ? Number((c.buyPrice / newUsdBuySingle).toFixed(4)) : Number((c.buyPrice / newUsdBuySingle).toFixed(12))) : 0);
      const sUsd = c.sellPriceUsd ?? (newUsdSellSingle > 0 ? (c.sellPrice >= 1 ? Number((c.sellPrice / newUsdSellSingle).toFixed(4)) : Number((c.sellPrice / newUsdSellSingle).toFixed(12))) : 0);
      const newBuyIqd = bUsd > 0 && newUsdBuySingle > 0 ? (bUsd >= 1 ? Math.round(bUsd * newUsdBuySingle) : Number((bUsd * newUsdBuySingle).toFixed(12))) : c.buyPrice;
      const newSellIqd = sUsd > 0 && newUsdSellSingle > 0 ? (sUsd >= 1 ? Math.round(sUsd * newUsdSellSingle) : Number((sUsd * newUsdSellSingle).toFixed(12))) : c.sellPrice;
      return {
        ...c,
        buyPriceUsd: bUsd,
        sellPriceUsd: sUsd,
        buyPrice: newBuyIqd,
        sellPrice: newSellIqd,
        lastUpdated: getCurrentTimeArabic()
      };
    });
    setCurrencies(recalculatedCurrencies);

    addHistoryLog('تعديل سعر عملة', `تم تعديل سعر صرف الدولار: شراء ${bNum} د.ع - بيع ${sNum} د.ع واحتساب العملات تلقائياً`);
    try {
      const res = await onSaveSuccess('تم حفظ سعر صرف الدولار وإعادة احتساب جميع العملات بنجاح ✅', { usdData: updatedUsd, currencies: recalculatedCurrencies });
      if (res !== false) {
        isEditingUsdRef.current = false;
        notifyDirty();
        setCurrentScreen('menu');
      }
    } finally {
      setIsSavingMobile(false);
    }
  };

  // Direct Inline Currency Editing Handlers (Now in USD $)
  const handleCurrencyInputChange = (id: string, field: 'buyUsd' | 'sellUsd', value: string) => {
    const formatted = formatAmountWithCommas(value);
    setCurrencyDrafts(prev => ({ ...prev, [`${id}_${field}`]: formatted }));
    setHasUnsavedCurrencyChanges(true);
    onDirtyStateChange?.(true);
  };

  const handleSaveAllCurrenciesDrafts = async () => {
    if (isSavingMobile) return;
    setIsSavingMobile(true);
    const updated = currencies.map(c => {
      const buyDraft = currencyDrafts[`${c.id}_buyUsd`];
      const sellDraft = currencyDrafts[`${c.id}_sellUsd`];
      const newBuyUsd = buyDraft !== undefined ? parseFormattedNumber(buyDraft) : (c.buyPriceUsd ?? (usdBuySingle > 0 ? (c.buyPrice >= 1 ? Number((c.buyPrice / usdBuySingle).toFixed(4)) : Number((c.buyPrice / usdBuySingle).toFixed(12))) : 0));
      const newSellUsd = sellDraft !== undefined ? parseFormattedNumber(sellDraft) : (c.sellPriceUsd ?? (usdSellSingle > 0 ? (c.sellPrice >= 1 ? Number((c.sellPrice / usdSellSingle).toFixed(4)) : Number((c.sellPrice / usdSellSingle).toFixed(12))) : 0));

      const newBuyIqd = newBuyUsd >= 1 ? Math.round(newBuyUsd * usdBuySingle) : Number((newBuyUsd * usdBuySingle).toFixed(12));
      const newSellIqd = newSellUsd >= 1 ? Math.round(newSellUsd * usdSellSingle) : Number((newSellUsd * usdSellSingle).toFixed(12));

      return {
        ...c,
        buyPriceUsd: newBuyUsd,
        sellPriceUsd: newSellUsd,
        buyPrice: newBuyIqd,
        sellPrice: newSellIqd,
        lastUpdated: getCurrentTimeArabic()
      };
    });
    setCurrencies(updated);
    setCurrencyDrafts({});
    addHistoryLog('تعديل أسعار العملات', 'تم تحديث أسعار العملات بالدولار ($) واحتساب المعادل بالدينار العراقي بنجاح');
    try {
      const res = await onSaveSuccess('تم حفظ وتحديث أسعار العملات بنجاح ✅', { currencies: updated });
      if (res !== false) {
        setHasUnsavedCurrencyChanges(false);
        const dirty = isEditingUsdRef.current || isEditingShopRef.current || isEditingTypographyRef.current;
        onDirtyStateChange?.(dirty);
      }
    } finally {
      setIsSavingMobile(false);
    }
  };

  // Handle Save Shop Info
  const handleSaveShop = async () => {
    if (isSavingMobile) return;
    setIsSavingMobile(true);
    const updatedShop = {
      ...shopInfo,
      name: shopName.trim() || shopInfo.name,
      subTitle: shopSubTitle.trim() || shopInfo.subTitle,
      location: shopLocation.trim(),
      phone: shopPhone.trim(),
      tickerText: shopTicker.trim() || shopInfo.tickerText
    };
    setShopInfo(updatedShop);
    addHistoryLog('تعديل بيانات الشركة', `تم تحديث بيانات الشركة والفرع (${updatedShop.name})`);
    try {
      const res = await onSaveSuccess('تم حفظ بيانات الشركة والفرع بنجاح ✅', { shopInfo: updatedShop });
      if (res !== false) {
        isEditingShopRef.current = false;
        notifyDirty();
        setCurrentScreen('menu');
      }
    } finally {
      setIsSavingMobile(false);
    }
  };

  // Handle Save Typography & Appearance
  const handleSaveTypography = async () => {
    if (isSavingMobile) return;
    setIsSavingMobile(true);
    const updatedShop: ShopInfo = {
      ...shopInfo,
      fontFamily: fontFamily as any,
      fontSize: fontSize as any,
      theme: selectedTheme as any,
      tableRowHeightPx: tableRowHeightPx || 42,
    };
    setShopInfo(updatedShop);
    addHistoryLog('تعديل المظهر', `تم تحديث نمط العرض والثيم (${selectedTheme})، الخط (${fontFamily})، وتباعد الأسطر (${tableRowHeightPx}px)`);
    try {
      const res = await onSaveSuccess('تم حفظ إعدادات الخط والمظهر بنجاح ✅', { shopInfo: updatedShop });
      if (res !== false) {
        isEditingTypographyRef.current = false;
        notifyDirty();
        setCurrentScreen('menu');
      }
    } finally {
      setIsSavingMobile(false);
    }
  };

  // Handle Apply Typography & Appearance to All Companies
  const handleApplyTypographyToAllCompanies = async () => {
    if (isApplyingToAll) return;
    setIsApplyingToAll(true);
    const updatedShop: ShopInfo = {
      ...shopInfo,
      fontFamily: fontFamily as any,
      fontSize: fontSize as any,
      theme: selectedTheme as any,
      tableRowHeightPx: tableRowHeightPx || 42,
    };
    setShopInfo(updatedShop);
    try {
      await onSaveSuccess('جاري تطبيق الإعدادات على جميع الشركات...', { shopInfo: updatedShop });
      const res = await applySettingsToAllBranches(updatedShop);
      if (res.success) {
        addHistoryLog('تعميم الإعدادات', `تم تطبيق إعدادات الخط والمظهر وتباعد الأسطر (${tableRowHeightPx}px) على جميع الشركات`);
        await onSaveSuccess('تم تطبيق إعدادات الخط والمظهر وتباعد الأسطر على جميع الشركات والفروع بنجاح ✅');
      } else {
        await onSaveSuccess(res.error || 'تعذر تطبيق الإعدادات على جميع الشركات');
      }
    } catch {
      await onSaveSuccess('حدث خطأ أثناء تطبيق الإعدادات على جميع الشركات');
    } finally {
      setIsApplyingToAll(false);
    }
  };

  // Handle Add Branch
  const handleCreateBranch = async () => {
    if (!newBranchName.trim()) return;
    try {
      const res = await fetch('/api/branches', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newBranchName.trim(),
          subtitle: 'فرع شركة صرافة',
          shopInfo: { ...shopInfo, name: newBranchName.trim() }
        })
      });
      if (res.ok) {
        const data = await res.json();
        if (data.branches) setBranchesList(data.branches);
        setIsAddBranchModalOpen(false);
        setNewBranchName('');
        addHistoryLog('إضافة فرع', `تم إنشاء فرع جديد: ${newBranchName}`);
        await onSaveSuccess(`تم إضافة ${newBranchName} بنجاح ✅`);
      }
    } catch {}
  };

  // Handle Add User with detailed permissions
  const handleCreateUser = async () => {
    if (!newUsername.trim() || !newFullName.trim()) return;
    const newUser: AppUser = {
      id: `user-${Date.now()}`,
      username: newUsername.trim().toLowerCase(),
      fullName: newFullName.trim(),
      password: newPassword.trim() || '1234',
      mustChangePassword: !newPassword.trim(),
      role: newUserRole,
      permissions: newUserRole === 'admin' ? {
        canEditUsd: true,
        canEditCurrencies: true,
        canEditShopInfo: true,
        canEditTypography: true,
        canManageUsers: true,
        canViewLogs: true
      } : { ...newUserPermissions },
      createdAt: new Date().toISOString()
    };
    const updatedUsers = [...users, newUser];
    setUsers(updatedUsers);
    setIsAddUserModalOpen(false);
    setNewUsername('');
    setNewFullName('');
    setNewPassword('');
    setNewUserRole('custom');
    setNewUserPermissions({
      canEditUsd: true,
      canEditCurrencies: false,
      canEditShopInfo: false,
      canEditTypography: false,
      canManageUsers: false,
      canViewLogs: true
    });
    addHistoryLog('إضافة مستخدم', `تم إنشاء مستخدم جديد وتحديد الصلاحيات: ${newUser.fullName} (${newUser.username})`);
    await onSaveSuccess('تم إنشاء المستخدم وتحديد الصلاحيات بنجاح ✅', { users: updatedUsers });
  };

  // Open User Operations & Permissions Modal
  const handleOpenUserOperations = (user: AppUser) => {
    setOperatingUser(user);
    setOpFullName(user.fullName || '');
    setOpUsername(user.username || '');
    setOpPassword('');
    setOpRole(user.role || 'custom');
    setOpPermissions(user.permissions ? { ...user.permissions } : {
      canEditUsd: true,
      canEditCurrencies: false,
      canEditShopInfo: false,
      canEditTypography: false,
      canManageUsers: false,
      canViewLogs: true
    });
  };

  // Save User Operations & Permissions
  const handleSaveUserOperations = async () => {
    if (!operatingUser) return;
    const updatedUsers = users.map(u => {
      if (u.id === operatingUser.id) {
        return {
          ...u,
          fullName: opFullName.trim() || u.fullName,
          username: opUsername.trim().toLowerCase() || u.username,
          password: opPassword.trim() ? opPassword.trim() : u.password,
          role: opRole,
          permissions: opRole === 'admin' ? {
            canEditUsd: true,
            canEditCurrencies: true,
            canEditShopInfo: true,
            canEditTypography: true,
            canManageUsers: true,
            canViewLogs: true
          } : { ...opPermissions }
        };
      }
      return u;
    });

    setUsers(updatedUsers);
    setOperatingUser(null);
    addHistoryLog('تعديل صلاحيات مستخدم', `تم تعديل بيانات وصلاحيات المستخدم: ${opFullName}`);
    await onSaveSuccess('تم حفظ بيانات وصلاحيات المستخدم بنجاح ✅', { users: updatedUsers });
  };

  // Delete User
  const handleDeleteUser = async (user: AppUser) => {
    if (user.id === currentUser?.id) {
      await onSaveSuccess('فشل الحذف: لا يمكنك حذف حسابك الحالي الذي تستخدمه لتسجيل الدخول!');
      return;
    }
    if (confirmDeleteUserId !== user.id) {
      setConfirmDeleteUserId(user.id);
      setTimeout(() => setConfirmDeleteUserId((prev) => (prev === user.id ? null : prev)), 4000);
      return;
    }
    setConfirmDeleteUserId(null);
    const updatedUsers = users.filter(u => u.id !== user.id);
    setUsers(updatedUsers);
    setOperatingUser(null);
    addHistoryLog('حذف مستخدم', `تم حذف المستخدم: ${user.fullName || user.username}`);
    await onSaveSuccess('تم حذف المستخدم بنجاح ✅', { users: updatedUsers });
  };

  // Copy display link helper
  const handleCopyLink = () => {
    try {
      navigator.clipboard.writeText(activeDisplayUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    } catch {}
  };

  // Share display link helper
  const handleShareLink = () => {
    if (typeof navigator !== 'undefined' && navigator.share) {
      navigator.share({
        title: shopInfo.name || 'شاشة أسعار الصرف',
        text: 'رابط العرض المباشر لشاشة أسعار العملات',
        url: activeDisplayUrl
      }).catch(() => handleCopyLink());
    } else {
      handleCopyLink();
    }
  };

  return (
    <div className="fin-theme w-full h-full max-h-full bg-gradient-to-b from-[#192a34] via-[#0e171e] to-[#070c10] text-slate-800 dir-rtl font-fam-cairo flex flex-col select-none relative overflow-hidden">
      <div className="w-full max-w-6xl mx-auto h-full max-h-full bg-[#f4f6f9] flex flex-col relative shadow-2xl border-x border-[#adb9c2] overflow-hidden">
      
      {/* ========================================================================= */}
      {/* 1. TOP MOBILE HEADER (مخفي عند الفتح من داخل الشريط العلوي الموحد)       */}
      {/* ========================================================================= */}
      {!hideTopHeader && (
      <header
        style={{
          paddingTop: isStandaloneMobile
            ? 'max(calc(env(safe-area-inset-top, 0px) + 8px), 56px)'
            : 'max(calc(env(safe-area-inset-top, 0px) + 8px), 12px)',
          paddingLeft: 'max(env(safe-area-inset-left, 0px), 16px)',
          paddingRight: 'max(env(safe-area-inset-right, 0px), 16px)',
        }}
        className="fin-window-header text-white px-4 sm:px-6 pb-3.5 shrink-0 z-40 shadow-md"
      >
        <div className="flex items-center justify-between gap-3 max-w-6xl mx-auto">
          
          {/* Right Icon Button (Back button on sub-screens, Hamburger on main menu) */}
          {currentScreen === 'menu' ? (
            <button 
              type="button"
              onClick={() => setIsMoreDrawerOpen(true)}
              className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 active:scale-95 flex items-center justify-center transition shrink-0 cursor-pointer"
              title="القائمة"
            >
              <Menu className="w-5 h-5 text-[#2ee6d5]" />
            </button>
          ) : (
            <button 
              type="button"
              onClick={() => setCurrentScreen('menu')}
              className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 active:scale-95 flex items-center justify-center transition shrink-0 cursor-pointer"
              title="رجوع"
            >
              <ChevronRight className="w-6 h-6 text-[#2ee6d5]" />
            </button>
          )}

          {/* Center Title and Subtitle */}
          <div className="text-center flex-1 min-w-0">
            <h1 className="text-base font-black text-white leading-tight truncate">
              {SCREEN_TITLES[currentScreen]}
            </h1>
            {currentScreen === 'menu' && (
              <p className="text-[11px] text-[#2ee6d5] font-bold leading-tight mt-0.5 truncate">
                إدارة شاملة وسهلة لعملك
              </p>
            )}
          </div>

          {/* Left Icon Button (Settings or Action) */}
          {currentScreen === 'menu' ? (
            <button 
              type="button"
              onClick={() => setCurrentScreen('shop')}
              className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 active:scale-95 flex items-center justify-center transition shrink-0 cursor-pointer"
              title="الإعدادات"
            >
              <Settings className="w-5 h-5 text-[#2ee6d5]" />
            </button>
          ) : (
            <button 
              type="button"
              onClick={onBackToDisplay}
              className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 active:scale-95 flex items-center justify-center transition shrink-0 cursor-pointer text-[11px] font-bold"
              title="مشاهدة الشاشة الحية"
            >
              <Home className="w-4 h-4 text-[#2ee6d5]" />
            </button>
          )}

        </div>
      </header>
      )}

      {/* ========================================================================= */}
      {/* 1.1 BRANCH SELECTOR BAR (شريط اختيار وتبديل الفرع النشط في تطبيق الموبايل) */}
      {/* ========================================================================= */}
      <div className="fin-dark-chrome bg-gradient-to-b from-[#192a34] to-[#0c141a] text-white px-3.5 sm:px-6 py-2.5 flex items-center justify-between border-b-2 border-[#00d2be] shadow-2xs shrink-0 z-30">
        <div className="flex items-center justify-between gap-3 max-w-6xl mx-auto w-full">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="fin-header-badge w-8 h-8 rounded-xl flex items-center justify-center shrink-0 shadow-2xs">
              <Building2 className="w-4.5 h-4.5" />
            </div>
            <div className="min-w-0 text-right">
              <div className="text-[10px] text-[#2ee6d5] font-bold leading-none">الشركة / الفرع المحدّد:</div>
              <div className="text-xs font-black text-white truncate mt-0.5 max-w-[240px]">{activeBranchName}</div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsBranchSelectorModalOpen(true)}
            className="fin-btn-gold px-3.5 py-1.5 rounded-xl text-xs font-black flex items-center gap-1.5 transition cursor-pointer shrink-0"
          >
            <span>اختيار الفرع</span>
            <ArrowUpDown className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 2. SCREEN BODY CONTENT (Scrollable area inside fixed viewport)            */}
      {/* ========================================================================= */}
      <main
        ref={mainScrollRef}
        className={
          currentScreen === 'display'
            ? 'flex-1 min-h-0 overflow-hidden flex flex-col p-0 max-w-6xl mx-auto w-full'
            : 'flex-1 min-h-0 overflow-y-auto overscroll-y-contain p-3.5 sm:p-6 pb-8 max-w-6xl mx-auto w-full'
        }
        style={currentScreen === 'display' ? undefined : { WebkitOverflowScrolling: 'touch', touchAction: 'pan-y' }}
      >

        {/* ----------------------------------------------------------------------- */}
        {/* SCREEN 1: الإعدادات (Modern Grid Layout Settings Hub)                   */}
        {/* ----------------------------------------------------------------------- */}
        {currentScreen === 'menu' && (
          <SettingsHubView
            usdData={usdData}
            currenciesCount={currencies.length}
            usersCount={users.length}
            logsCount={historyLogs.length}
            branchesCount={branchesList.length}
            shopInfo={shopInfo}
            activeBranchName={activeBranchName}
            permissions={{
              canEditUsd: canPerform('canEditUsd'),
              canEditCurrencies: canPerform('canEditCurrencies'),
              canEditShopInfo: canPerform('canEditShopInfo'),
              canEditTypography: canPerform('canEditTypography'),
              canManageUsers: canPerform('canManageUsers'),
              canViewLogs: canPerform('canViewLogs'),
              isAdmin: !currentUser || currentUser.role === 'admin',
            }}
            showNetworkOption={false}
            onOpenDisplay={() => {
              setCurrentScreen('display');
              setActiveBottomTab('display');
            }}
            onUpdateCompanyLogo={async (logoDataUrl) => {
              const updatedShop: ShopInfo = { ...shopInfo, logoImageUrl: logoDataUrl };
              setShopInfo(updatedShop);
              addHistoryLog('تحديث شعار الشركة', 'تم رفع وتحديث شعار الشركة من صفحة الإعدادات');
              await onSaveSuccess('تم تحديث شعار الشركة بنجاح ✅', { shopInfo: updatedShop });
            }}
            onSelectDestination={(dest: SettingsHubDestination) => {
              if (dest === 'usd') {
                setCurrentScreen('usd');
                setActiveBottomTab('usd');
              } else if (dest === 'currencies') {
                setCurrentScreen('currencies');
                setActiveBottomTab('currencies');
              } else if (dest === 'shop') {
                setCurrentScreen('shop');
              } else if (dest === 'typography') {
                setCurrentScreen('typography');
              } else if (dest === 'ads') {
                setCurrentScreen('ads');
              } else if (dest === 'users') {
                setCurrentScreen('users');
              } else if (dest === 'companies') {
                setCurrentScreen('companies');
              } else if (dest === 'logs') {
                setCurrentScreen('logs');
              } else if (dest === 'update') {
                setCurrentScreen('update');
              } else if (dest === 'links') {
                setCurrentScreen('links');
              }
            }}
          />
        )}

        {/* ----------------------------------------------------------------------- */}
        {/* SCREEN 2: أسعار العملات الأجنبية (Foreign Currencies Rates)              */}
        {/* ----------------------------------------------------------------------- */}
        {currentScreen === 'currencies' && (
          <div className="space-y-3 animate-in fade-in duration-200">
            
            {/* Search Input */}
            <div className="relative">
              <input 
                type="text"
                value={currencySearch}
                onChange={e => setCurrencySearch(e.target.value)}
                placeholder="بحث عن عملة..."
                className="w-full bg-white border border-slate-200 rounded-xl py-2.5 pr-9 pl-4 text-xs font-bold text-slate-800 shadow-2xs outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 transition"
              />
              <Search className="w-4 h-4 text-slate-400 absolute right-3 top-3" />
            </div>

            {/* Add Currency Button & Quick Save Bar */}
            <div className="flex items-center gap-2">
              <button 
                type="button"
                onClick={() => setIsAddCurrencyModalOpen(true)}
                className="fin-btn-gold flex-1 py-2.5 rounded-xl font-black text-xs transition flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4 stroke-[3]" />
                <span>إضافة عملة جديدة</span>
              </button>
              {hasUnsavedCurrencyChanges && (
                <button
                  type="button"
                  onClick={handleSaveAllCurrenciesDrafts}
                  className="fin-btn-dark px-4 py-2.5 rounded-xl font-black text-xs transition flex items-center gap-1.5 animate-pulse cursor-pointer shrink-0"
                >
                  <Check className="w-3.5 h-3.5 text-[#2ee6d5] stroke-[3]" />
                  <span>حفظ الأسعار فورياً</span>
                </button>
              )}
            </div>

            {/* Direct Save Banner Notification */}
            {hasUnsavedCurrencyChanges && (
              <div className="bg-emerald-50 border border-emerald-300 rounded-xl p-2.5 shadow-2xs flex items-center justify-between text-xs animate-in fade-in">
                <span className="font-bold text-emerald-900 text-[11px]">
                  ✍️ كتبت أسعار جديدة مباشرة! اضغط "حفظ" لتطبيقها فورياً.
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setCurrencyDrafts({});
                    setHasUnsavedCurrencyChanges(false);
                  }}
                  className="text-slate-500 hover:text-slate-800 text-[11px] font-bold px-2 py-0.5 rounded-md hover:bg-slate-200 transition"
                >
                  إلغاء التعديلات
                </button>
              </div>
            )}

            {/* Currencies Table matching screenshot */}
            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs">
              <div className="grid grid-cols-12 bg-slate-50/90 text-slate-700 text-[11px] font-black py-2.5 px-3 border-b border-slate-200 text-center">
                <div className="col-span-3 text-right">العملة</div>
                <div className="col-span-4">سعر الشراء ($ بالدولار)</div>
                <div className="col-span-4">سعر البيع ($ بالدولار)</div>
                <div className="col-span-1">خيارات</div>
              </div>

              <div className="divide-y divide-slate-100">
                {filteredCurrencies.map(c => {
                  const buyVal = currencyDrafts[`${c.id}_buyUsd`] !== undefined 
                    ? currencyDrafts[`${c.id}_buyUsd`] 
                    : (c.buyPriceUsd !== undefined && c.buyPriceUsd > 0 
                        ? formatPreciseNumber(c.buyPriceUsd) 
                        : (usdBuySingle > 0 && c.buyPrice ? (c.buyPrice >= 1 ? formatPreciseNumber(Number((c.buyPrice / usdBuySingle).toFixed(4))) : formatPreciseNumber(Number((c.buyPrice / usdBuySingle).toFixed(12)))) : ''));

                  const sellVal = currencyDrafts[`${c.id}_sellUsd`] !== undefined 
                    ? currencyDrafts[`${c.id}_sellUsd`] 
                    : (c.sellPriceUsd !== undefined && c.sellPriceUsd > 0 
                        ? formatPreciseNumber(c.sellPriceUsd) 
                        : (usdSellSingle > 0 && c.sellPrice ? (c.sellPrice >= 1 ? formatPreciseNumber(Number((c.sellPrice / usdSellSingle).toFixed(4))) : formatPreciseNumber(Number((c.sellPrice / usdSellSingle).toFixed(12)))) : ''));

                  const numB = parseFormattedNumber(buyVal);
                  const numS = parseFormattedNumber(sellVal);
                  const calculatedBuyIqd = numB > 0 && usdBuySingle > 0 ? (numB >= 1 ? Math.round(numB * usdBuySingle) : Number((numB * usdBuySingle).toFixed(12))) : (c.buyPrice || 0);
                  const calculatedSellIqd = numS > 0 && usdSellSingle > 0 ? (numS >= 1 ? Math.round(numS * usdSellSingle) : Number((numS * usdSellSingle).toFixed(12))) : (c.sellPrice || 0);

                  return (
                    <div 
                      key={c.id} 
                      style={{ minHeight: `${tableRowHeightPx ? Math.max(38, tableRowHeightPx - 2) : 44}px` }}
                      className="grid grid-cols-12 items-center py-2 px-2.5 text-xs hover:bg-slate-50/60 transition gap-1.5"
                    >
                      {/* Currency Name & Flag */}
                      <div className="col-span-3 flex items-center gap-1.5 text-right min-w-0">
                        <FlagIcon 
                          code={c.code} 
                          flagEmoji={c.flag} 
                          className="w-5 h-3.5 rounded shadow-2xs border border-slate-200 object-cover shrink-0" 
                        />
                        <span className="font-mono font-black text-slate-900 text-xs truncate">{c.code}</span>
                      </div>

                      {/* Buy Price Direct Input in USD ($) with IQD calculation underneath */}
                      <div className="col-span-4 flex flex-col items-center">
                        <input 
                          type="text"
                          inputMode="decimal"
                          value={buyVal}
                          onChange={e => handleCurrencyInputChange(c.id, 'buyUsd', e.target.value)}
                          onKeyDown={e => {
                            if (e.key === 'Enter') handleSaveAllCurrenciesDrafts();
                          }}
                          placeholder="0.00 $"
                          className="w-full text-center font-mono font-black text-xs text-emerald-700 bg-emerald-50/70 focus:bg-white border border-emerald-200 rounded-lg py-1 px-1 outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 transition"
                        />
                        <span className="text-[10px] font-bold text-slate-500 font-mono mt-0.5">
                          {calculatedBuyIqd > 0 ? `${formatNumber(calculatedBuyIqd)} د.ع` : '—'}
                        </span>
                      </div>

                      {/* Sell Price Direct Input in USD ($) with IQD calculation underneath */}
                      <div className="col-span-4 flex flex-col items-center">
                        <input 
                          type="text"
                          inputMode="decimal"
                          value={sellVal}
                          onChange={e => handleCurrencyInputChange(c.id, 'sellUsd', e.target.value)}
                          onKeyDown={e => {
                            if (e.key === 'Enter') handleSaveAllCurrenciesDrafts();
                          }}
                          placeholder="0.00 $"
                          className="w-full text-center font-mono font-black text-xs text-rose-600 bg-rose-50/70 focus:bg-white border border-rose-200 rounded-lg py-1 px-1 outline-none focus:border-rose-500 focus:ring-1 focus:ring-rose-500 transition"
                        />
                        <span className="text-[10px] font-bold text-slate-500 font-mono mt-0.5">
                          {calculatedSellIqd > 0 ? `${formatNumber(calculatedSellIqd)} د.ع` : '—'}
                        </span>
                      </div>

                      {/* Action Edit Button */}
                      <div className="col-span-1 flex items-center justify-center">
                        <button 
                          type="button"
                          onClick={() => openEditCurrencyModal(c)}
                          className="w-6 h-6 rounded-md border border-slate-200 bg-slate-50 hover:bg-emerald-50 text-slate-500 hover:text-emerald-700 flex items-center justify-center transition active:scale-95 cursor-pointer shadow-2xs"
                          title="تعديل التفاصيل والتفعيل"
                        >
                          <Edit className="w-3 h-3" />
                        </button>
                      </div>

                    </div>
                  );
                })}
              </div>
            </div>

          </div>
        )}

        {/* ----------------------------------------------------------------------- */}
        {/* SCREEN 3: سعر صرف الدولار (USD Rate Setting)                             */}
        {/* ----------------------------------------------------------------------- */}
        {currentScreen === 'usd' && (
          <div className="space-y-4 animate-in fade-in duration-200">
            
            {/* Top USD Banner Card */}
            <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-2xs text-center flex flex-col items-center justify-center">
              <div className="w-12 h-12 rounded-full overflow-hidden shadow-xs mb-2 border-2 border-white ring-2 ring-emerald-500/20">
                <FlagIcon code="USD" className="w-full h-full object-cover" />
              </div>
              <div className="text-xs font-bold text-slate-500">سعر الدولار الحالي</div>
              <div className="text-3xl font-black font-mono text-[#004d2e] mt-1 tracking-tight">
                {formatNumber(parseFormattedNumber(usdBuyStr) || usdData.buy100 || 1320)} <span className="text-sm font-sans text-slate-500">د.ع</span>
              </div>
            </div>

            {/* Input Form Card */}
            <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-2xs space-y-3.5">
              
              {/* Buy Price */}
              <div>
                <label className="block text-xs font-black text-slate-700 mb-1">سعر الشراء</label>
                <div className="relative">
                  <input 
                    type="text"
                    inputMode="decimal"
                    value={usdBuyStr}
                    onFocus={() => { isEditingUsdRef.current = true; }}
                    onChange={e => {
                      isEditingUsdRef.current = true;
                      setUsdBuyStr(formatAmountWithCommas(e.target.value));
                    }}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl py-2.5 pr-3 pl-12 text-sm font-black font-mono text-slate-900 outline-none focus:border-emerald-500 focus:bg-white transition"
                    placeholder="157,000"
                  />
                  <span className="absolute left-3 top-2.5 text-xs font-bold text-slate-400">د.ع</span>
                </div>
              </div>

              {/* Sell Price */}
              <div>
                <label className="block text-xs font-black text-slate-700 mb-1">سعر البيع</label>
                <div className="relative">
                  <input 
                    type="text"
                    inputMode="decimal"
                    value={usdSellStr}
                    onFocus={() => { isEditingUsdRef.current = true; }}
                    onChange={e => {
                      isEditingUsdRef.current = true;
                      setUsdSellStr(formatAmountWithCommas(e.target.value));
                    }}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl py-2.5 pr-3 pl-12 text-sm font-black font-mono text-slate-900 outline-none focus:border-emerald-500 focus:bg-white transition"
                    placeholder="158,000"
                  />
                  <span className="absolute left-3 top-2.5 text-xs font-bold text-slate-400">د.ع</span>
                </div>
              </div>

              {/* Notes */}
              <div>
                <label className="block text-xs font-black text-slate-700 mb-1">ملاحظات (اختياري)</label>
                <input 
                  type="text"
                  value={usdNotes}
                  onChange={e => setUsdNotes(e.target.value)}
                  placeholder="أدخل ملاحظات..."
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl py-2.5 px-3 text-xs font-bold text-slate-800 outline-none focus:border-emerald-500 focus:bg-white transition"
                />
              </div>

            </div>

            {/* Save Button */}
            <button 
              type="button"
              onClick={handleSaveUsd}
              className="fin-btn-gold w-full py-3.5 rounded-xl font-black text-sm transition flex items-center justify-center gap-2 cursor-pointer"
            >
              <Check className="w-4 h-4 stroke-[3]" />
              <span>حفظ التغييرات</span>
            </button>

            {/* Info Callout */}
            <div className="bg-sky-50 border border-sky-200 rounded-xl p-3 flex items-start gap-2 text-[11px] text-sky-800 font-bold leading-relaxed">
              <Info className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
              <span>سيتم تطبيق هذا السعر على جميع العمليات التي تستخدم الدولار كعملة أساسية وبثه مباشرة إلى شاشات العرض.</span>
            </div>

          </div>
        )}

        {/* ----------------------------------------------------------------------- */}
        {/* SCREEN 4: بيانات الشركة والفرع (Company & Branch Info)                   */}
        {/* ----------------------------------------------------------------------- */}
        {currentScreen === 'shop' && (
          <div className="space-y-3.5 animate-in fade-in duration-200">
            
            <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-2xs space-y-3">
              
              {/* Company Select */}
              <div>
                <label className="block text-xs font-black text-slate-700 mb-1">الشركة / الفرع المحدد</label>
                <select 
                  value={activeBranch}
                  onChange={e => onSwitchBranch(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl py-2.5 px-3 text-xs font-bold text-slate-800 outline-none focus:border-emerald-500"
                >
                  <option value="main">الفرع الرئيسي</option>
                  {branchesList.filter(b => b.slug !== 'main').map(b => (
                    <option key={b.slug} value={b.slug}>{b.name}</option>
                  ))}
                </select>
              </div>

              {/* Company Name Input */}
              <div>
                <label className="block text-xs font-black text-slate-700 mb-1">اسم الشركة</label>
                <input 
                  type="text"
                  value={shopName}
                  onChange={e => {
                    isEditingShopRef.current = true;
                    setShopName(e.target.value);
                  }}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl py-2.5 px-3 text-xs font-bold text-slate-800 outline-none focus:border-emerald-500"
                />
              </div>

              {/* Address Input */}
              <div>
                <label className="block text-xs font-black text-slate-700 mb-1">العنوان</label>
                <input 
                  type="text"
                  value={shopLocation}
                  onChange={e => {
                    isEditingShopRef.current = true;
                    setShopLocation(e.target.value);
                  }}
                  placeholder="النجف الأشرف - حي الفرات"
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl py-2.5 px-3 text-xs font-bold text-slate-800 outline-none focus:border-emerald-500"
                />
              </div>

              {/* Phone Input */}
              <div>
                <label className="block text-xs font-black text-slate-700 mb-1">رقم الهاتف</label>
                <input 
                  type="text"
                  value={shopPhone}
                  onChange={e => {
                    isEditingShopRef.current = true;
                    setShopPhone(e.target.value);
                  }}
                  placeholder="07801234567"
                  dir="ltr"
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl py-2.5 px-3 text-xs font-bold text-slate-800 outline-none focus:border-emerald-500 text-right"
                />
              </div>

              {/* Logo Upload Box */}
              <div>
                <label className="block text-xs font-black text-slate-700 mb-1">الشعار</label>
                <label className="border-2 border-dashed border-slate-300 hover:border-emerald-500 rounded-2xl p-5 flex flex-col items-center justify-center gap-2 cursor-pointer bg-slate-50 hover:bg-slate-100 transition">
                  <div className="w-10 h-10 rounded-full bg-white shadow-2xs flex items-center justify-center text-slate-500">
                    <UploadCloud className="w-5 h-5 text-emerald-600" />
                  </div>
                  <span className="text-xs font-bold text-slate-600">اضغط لاختيار صورة الشعار</span>
                  <input type="file" accept="image/*" className="hidden" onChange={e => {
                    const file = e.target.files?.[0];
                    if (file) {
                      const reader = new FileReader();
                      reader.onload = ev => {
                        const b64 = ev.target?.result as string;
                        isEditingShopRef.current = true;
                        onDirtyStateChange?.(true);
                        setShopInfo(prev => ({ ...prev, customLogoUrl: b64 }));
                      };
                      reader.readAsDataURL(file);
                    }
                  }} />
                </label>
              </div>

            </div>

            {/* Save Button */}
            <button 
              type="button"
              disabled={isSavingMobile}
              onClick={handleSaveShop}
              className="fin-btn-gold w-full disabled:opacity-60 py-3.5 rounded-xl font-black text-sm transition flex items-center justify-center gap-2 cursor-pointer"
            >
              <Check className="w-4 h-4 stroke-[3]" />
              <span>{isSavingMobile ? 'جاري الحفظ...' : 'حفظ البيانات'}</span>
            </button>

          </div>
        )}

        {/* ----------------------------------------------------------------------- */}
        {/* SCREEN 5: تخصيص الخط والمظهر (Typography & Appearance)                   */}
        {/* ----------------------------------------------------------------------- */}
        {currentScreen === 'typography' && (
          <div className="space-y-3.5 animate-in fade-in duration-200">
            
            <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-2xs space-y-3.5">
              
              {/* Language */}
              <div>
                <label className="block text-xs font-black text-slate-700 mb-1">اللغة</label>
                <select 
                  value={appLanguage}
                  onChange={e => setAppLanguage(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl py-2 px-3 text-xs font-bold text-slate-800 outline-none"
                >
                  <option value="ar">العربية</option>
                  <option value="en">English</option>
                </select>
              </div>

              {/* Font Family */}
              <div>
                <label className="block text-xs font-black text-slate-700 mb-1">نوع الخط</label>
                <select 
                  value={fontFamily}
                  onChange={e => {
                    isEditingTypographyRef.current = true;
                    setFontFamily(e.target.value);
                  }}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl py-2 px-3 text-xs font-bold text-slate-800 outline-none"
                >
                  <option value="cairo">Cairo (الافتراضي المعياري)</option>
                  <option value="tajawal">Tajawal</option>
                  <option value="almarai">Almarai</option>
                  <option value="alexandria">Alexandria</option>
                  <option value="noto-sans-arabic">Noto Sans Arabic</option>
                </select>
              </div>

              {/* Font Size */}
              <div>
                <label className="block text-xs font-black text-slate-700 mb-1">حجم الخط</label>
                <select 
                  value={fontSize}
                  onChange={e => {
                    isEditingTypographyRef.current = true;
                    setFontSize(e.target.value);
                  }}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl py-2 px-3 text-xs font-bold text-slate-800 outline-none"
                >
                  <option value="compact">صغير (Compact)</option>
                  <option value="normal">متوسط (Normal)</option>
                  <option value="large">كبير (Large)</option>
                </select>
              </div>

              {/* Theme Mode Toggle (مطابق للصورة: الوضع الفاتح & الوضع الداكن) */}
              <div>
                <label className="block text-xs font-black text-slate-700 mb-1.5">النمط</label>
                <div className="grid grid-cols-2 gap-2.5">
                  
                  {/* Light Mode */}
                  <div 
                    onClick={() => {
                      isEditingTypographyRef.current = true;
                      setSelectedTheme('white');
                    }}
                    className={`border-2 rounded-2xl p-3 flex flex-col items-center justify-center gap-1.5 cursor-pointer transition ${
                      selectedTheme === 'white' 
                        ? 'border-emerald-600 bg-emerald-50/50 text-emerald-900 shadow-xs' 
                        : 'border-slate-200 bg-slate-50 text-slate-600'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <Sun className="w-4 h-4 text-amber-500" />
                      <span className="text-xs font-black">الوضع الفاتح</span>
                      {selectedTheme === 'white' && <CheckCircle className="w-3.5 h-3.5 text-emerald-600" />}
                    </div>
                  </div>

                  {/* Dark Mode */}
                  <div 
                    onClick={() => {
                      isEditingTypographyRef.current = true;
                      setSelectedTheme('black');
                    }}
                    className={`border-2 rounded-2xl p-3 flex flex-col items-center justify-center gap-1.5 cursor-pointer transition ${
                      selectedTheme === 'black' 
                        ? 'border-emerald-600 bg-slate-900 text-white shadow-xs' 
                        : 'border-slate-800 bg-[#0f172a] text-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <Moon className="w-4 h-4 text-amber-300" />
                      <span className="text-xs font-black">الوضع الداكن</span>
                      {selectedTheme === 'black' && <CheckCircle className="w-3.5 h-3.5 text-emerald-400" />}
                    </div>
                  </div>

                </div>

                {/* Third theme: سمائي بلمعة ✨ */}
                <div 
                  onClick={() => {
                    isEditingTypographyRef.current = true;
                    setSelectedTheme('sky');
                  }}
                  className={`mt-2 border-2 rounded-2xl p-2.5 flex items-center justify-center gap-2 cursor-pointer transition ${
                    selectedTheme === 'sky' 
                      ? 'border-sky-500 bg-sky-50 text-sky-900 shadow-xs font-black' 
                      : 'border-slate-200 bg-white text-slate-600 font-bold'
                  }`}
                >
                  <Sparkles className="w-4 h-4 text-sky-500 animate-pulse" />
                  <span className="text-xs">النمط السمائي الكريستالي اللامع ✨</span>
                  {selectedTheme === 'sky' && <CheckCircle className="w-3.5 h-3.5 text-sky-600" />}
                </div>

              </div>

              {/* Primary Color Dots */}
              <div>
                <label className="block text-xs font-black text-slate-700 mb-1.5">اللون الرئيسي</label>
                <div className="flex items-center justify-center gap-3 py-1">
                  {[
                    { id: 'emerald', bg: 'bg-[#004d2e]' },
                    { id: 'blue', bg: 'bg-blue-600' },
                    { id: 'red', bg: 'bg-red-600' },
                    { id: 'purple', bg: 'bg-purple-600' },
                    { id: 'orange', bg: 'bg-amber-500' }
                  ].map(c => (
                    <button 
                      key={c.id}
                      type="button"
                      onClick={() => setPrimaryColor(c.id)}
                      className={`w-7 h-7 rounded-full ${c.bg} flex items-center justify-center transition active:scale-90 shadow-2xs ${
                        primaryColor === c.id ? 'ring-2 ring-offset-2 ring-emerald-600' : ''
                      }`}
                    >
                      {primaryColor === c.id && <Check className="w-3.5 h-3.5 text-white stroke-[3]" />}
                    </button>
                  ))}
                </div>
              </div>

              {/* Preview Box */}
              <div>
                <label className="block text-xs font-black text-slate-700 mb-1">معاينة الخط</label>
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-center">
                  <div className="text-[11px] font-bold text-slate-500 mb-0.5">مثال على النص</div>
                  <div className={`text-xs font-black text-slate-800 font-fam-${fontFamily}`}>
                    هذا مثال يوضح شكل الخط والمظهر
                  </div>
                </div>
              </div>

              {/* ========================================================================= */}
              {/* LINE SPACING / ROW SPACING CONTROL (تباعد الأسطر - أنت تحدد المسافة)      */}
              {/* ========================================================================= */}
              <div className="pt-3 border-t border-slate-200 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
                      <ArrowUpDown className="w-4 h-4" />
                    </div>
                    <div>
                      <label className="block text-xs font-black text-slate-800">
                        تباعد الأسطر (ارتفاع صفوف العملات)
                      </label>
                      <span className="text-[10px] text-slate-500 font-bold block">
                        أنت تحدد المسافة التي تناسبك بدقة (بالبكسل px)
                      </span>
                    </div>
                  </div>
                  <span className="text-xs font-mono font-black bg-indigo-100 text-indigo-900 px-2.5 py-1 rounded-lg border border-indigo-200 shadow-2xs">
                    {tableRowHeightPx} px
                  </span>
                </div>

                {/* Direct Number Input + Stepper Buttons */}
                <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-200 flex items-center justify-between gap-2">
                  <span className="text-[11px] font-black text-slate-700">المسافة الدقيقة:</span>
                  
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        isEditingTypographyRef.current = true;
                        setTableRowHeightPx(prev => Math.max(24, prev - 2));
                      }}
                      className="w-8 h-8 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 active:scale-95 text-slate-800 font-black text-base flex items-center justify-center transition shadow-2xs cursor-pointer"
                      title="تقليل 2px"
                    >
                      -
                    </button>

                    <div className="relative">
                      <input
                        type="number"
                        min="24"
                        max="80"
                        value={tableRowHeightPx}
                        onChange={e => {
                          const v = parseInt(e.target.value, 10);
                          if (!isNaN(v) && v >= 20 && v <= 90) {
                            isEditingTypographyRef.current = true;
                            setTableRowHeightPx(v);
                          }
                        }}
                        className="w-16 text-center font-mono font-black text-sm py-1 px-1 bg-white border border-indigo-300 rounded-lg text-indigo-950 outline-none"
                      />
                      <span className="absolute left-1 top-1 text-[9px] font-mono text-slate-400 pointer-events-none">px</span>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        isEditingTypographyRef.current = true;
                        setTableRowHeightPx(prev => Math.min(80, prev + 2));
                      }}
                      className="w-8 h-8 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 active:scale-95 text-slate-800 font-black text-base flex items-center justify-center transition shadow-2xs cursor-pointer"
                      title="زيادة 2px"
                    >
                      +
                    </button>
                  </div>
                </div>

                {/* Slider */}
                <div className="space-y-1">
                  <div className="flex justify-between text-[10px] font-bold text-slate-500">
                    <span>مدمج (26px)</span>
                    <span className="font-mono text-indigo-600 font-black">{tableRowHeightPx}px</span>
                    <span>متباعد جداً (75px)</span>
                  </div>
                  <input
                    type="range"
                    min="26"
                    max="75"
                    step="1"
                    value={tableRowHeightPx}
                    onChange={e => {
                      isEditingTypographyRef.current = true;
                      setTableRowHeightPx(parseInt(e.target.value, 10));
                    }}
                    className="w-full accent-indigo-600 cursor-pointer h-2 bg-slate-200 rounded-lg"
                  />
                </div>

                {/* Quick Presets */}
                <div className="grid grid-cols-5 gap-1.5 pt-0.5">
                  {[
                    { label: 'ضيق', val: 30 },
                    { label: 'مدمج', val: 36 },
                    { label: 'متناسق', val: 44 },
                    { label: 'متباعد', val: 52 },
                    { label: 'عريض', val: 60 },
                  ].map(p => (
                    <button
                      key={p.val}
                      type="button"
                      onClick={() => {
                        isEditingTypographyRef.current = true;
                        setTableRowHeightPx(p.val);
                      }}
                      className={`py-1.5 px-1 rounded-lg border text-center transition cursor-pointer ${
                        tableRowHeightPx === p.val
                          ? 'border-indigo-600 bg-indigo-600 text-white font-black shadow-2xs'
                          : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 font-bold'
                      }`}
                    >
                      <div className="text-[10px] leading-none">{p.label}</div>
                      <div className="text-[9px] font-mono opacity-80 mt-0.5">{p.val}px</div>
                    </button>
                  ))}
                </div>

                {/* Live Preview of Rows at this Spacing */}
                <div className="p-2.5 rounded-xl bg-slate-900 border border-slate-800 text-white space-y-1.5">
                  <div className="text-[10px] font-black text-slate-300 flex items-center justify-between border-b border-slate-800 pb-1">
                    <span>معاينة حية لشكل وتباعد الأسطر بالمسافة المختارة:</span>
                    <span className="text-indigo-400 font-mono">{tableRowHeightPx}px</span>
                  </div>

                  <div className="space-y-1 pt-1">
                    <div 
                      style={{ minHeight: `${tableRowHeightPx}px`, height: `${tableRowHeightPx}px` }}
                      className="grid grid-cols-12 items-center bg-[#0d1629] rounded-lg px-2 border border-slate-700/80 text-[11px]"
                    >
                      <div className="col-span-5 flex items-center gap-1.5 min-w-0 pr-1">
                        <FlagIcon code="EUR" flagEmoji="🇪🇺" className="w-5 h-3.5 rounded object-cover shrink-0" />
                        <span className="font-black text-white truncate">يورو EUR</span>
                      </div>
                      <div className="col-span-3 text-center font-mono font-black text-[#00e676]">164,750</div>
                      <div className="col-span-4 text-center font-mono font-black text-[#ff3b30]">166,500</div>
                    </div>

                    <div 
                      style={{ minHeight: `${tableRowHeightPx}px`, height: `${tableRowHeightPx}px` }}
                      className="grid grid-cols-12 items-center bg-[#09101d] rounded-lg px-2 border border-slate-700/80 text-[11px]"
                    >
                      <div className="col-span-5 flex items-center gap-1.5 min-w-0 pr-1">
                        <FlagIcon code="SAR" flagEmoji="🇸🇦" className="w-5 h-3.5 rounded object-cover shrink-0" />
                        <span className="font-black text-white truncate">ريال SAR</span>
                      </div>
                      <div className="col-span-3 text-center font-mono font-black text-[#00e676]">41,250</div>
                      <div className="col-span-4 text-center font-mono font-black text-[#ff3b30]">41,800</div>
                    </div>
                  </div>
                </div>

              </div>

            </div>

            {/* Action Buttons: Apply to All Companies + Save */}
            <div className="space-y-2 pt-1">
              
              {/* Button 1: تطبيق على كل الشركات (زر تطبيق على كل الشركات تطبيق الاعدادت على كل الشركات) */}
              <button 
                type="button"
                onClick={handleApplyTypographyToAllCompanies}
                disabled={isApplyingToAll}
                className="w-full bg-gradient-to-r from-emerald-600 via-[#008751] to-emerald-700 hover:from-emerald-700 hover:to-emerald-800 text-white py-3.5 rounded-xl font-black text-xs shadow-md transition active:scale-98 flex items-center justify-center gap-2 cursor-pointer border border-emerald-400/40 disabled:opacity-50"
              >
                {isApplyingToAll ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    <span>جاري تطبيق الإعدادات على جميع الشركات...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4 text-emerald-200" />
                    <span>تطبيق الإعدادات على كل الشركات</span>
                  </>
                )}
              </button>

              {/* Button 2: حفظ الإعدادات للشركة الحالية */}
              <button 
                type="button"
                onClick={handleSaveTypography}
                className="w-full bg-slate-900 hover:bg-slate-800 text-white py-3 rounded-xl font-black text-xs shadow-sm transition active:scale-98 flex items-center justify-center gap-2 cursor-pointer"
              >
                <Check className="w-4 h-4 stroke-[3]" />
                <span>حفظ الإعدادات للفرع الحالي</span>
              </button>

            </div>

          </div>
        )}

        {/* ----------------------------------------------------------------------- */}
        {/* SCREEN: إعلانات الشاشة الكاملة (Commercial Fullscreen Ads)              */}
        {/* ----------------------------------------------------------------------- */}
        {currentScreen === 'ads' && (
          <div className="space-y-4 animate-in fade-in duration-200">
            <CommercialAdsTab
              shopInfo={shopInfo}
              setShopInfo={setShopInfo}
              onSaveSuccess={onSaveSuccess}
              addHistoryLog={addHistoryLog}
              onPreviewAd={onPreviewAd}
            />
          </div>
        )}

        {/* ----------------------------------------------------------------------- */}
        {/* SCREEN 6: المستخدمين والصلاحيات (Users & Permissions)                     */}
        {/* ----------------------------------------------------------------------- */}
        {currentScreen === 'users' && (
          <div className="space-y-3 animate-in fade-in duration-200">
            
            {/* Search Input */}
            <div className="relative">
              <input 
                type="text"
                value={userSearch}
                onChange={e => setUserSearch(e.target.value)}
                placeholder="بحث عن مستخدم..."
                className="w-full bg-white border border-slate-200 rounded-xl py-2.5 pr-9 pl-4 text-xs font-bold text-slate-800 shadow-2xs outline-none focus:border-emerald-500"
              />
              <Search className="w-4 h-4 text-slate-400 absolute right-3 top-3" />
            </div>

            {/* Add User Button */}
            <button 
              type="button"
              onClick={() => setIsAddUserModalOpen(true)}
              className="fin-btn-gold w-full py-3 rounded-xl font-black text-xs transition flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4 stroke-[3]" />
              <span>مستخدم جديد</span>
            </button>

            {/* Filters Row */}
            <div className="grid grid-cols-2 gap-2 text-xs">
              <select className="bg-white border border-slate-200 rounded-xl py-2 px-3 font-bold text-slate-700 outline-none">
                <option value="all">الكل</option>
                <option value="admin">مدراء</option>
                <option value="cashier">كاشير</option>
              </select>
              <select 
                value={userBranchFilter}
                onChange={e => setUserBranchFilter(e.target.value)}
                className="bg-white border border-slate-200 rounded-xl py-2 px-3 font-bold text-slate-700 outline-none"
              >
                <option value="all">جميع الفروع</option>
                <option value="main">الفرع الرئيسي</option>
                {branchesList.filter(b => b.slug !== 'main').map(b => (
                  <option key={b.slug} value={b.slug}>{b.name}</option>
                ))}
              </select>
            </div>

            {/* Users Table */}
            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs">
              <div className="grid grid-cols-12 bg-slate-50 text-slate-700 text-[11px] font-black py-2.5 px-3 border-b border-slate-200 text-center">
                <div className="col-span-4 text-right">اسم المستخدم</div>
                <div className="col-span-3">الفرع</div>
                <div className="col-span-3">الحالة</div>
                <div className="col-span-2">العمليات</div>
              </div>

              <div className="divide-y divide-slate-100">
                {filteredUsers.map(u => (
                  <div 
                    key={u.id} 
                    onClick={() => handleOpenUserOperations(u)}
                    className="grid grid-cols-12 items-center py-2.5 px-3 text-xs hover:bg-emerald-50/40 transition cursor-pointer"
                  >
                    
                    {/* User Full Name & Username */}
                    <div className="col-span-4 text-right min-w-0 pr-1">
                      <div className="font-bold text-slate-900 truncate">{u.fullName || u.username}</div>
                      <div className="text-[10px] text-slate-400 font-mono truncate">@{u.username}</div>
                    </div>

                    {/* Branch */}
                    <div className="col-span-3 text-center text-[11px] font-bold text-slate-600 truncate">
                      الرئيسي
                    </div>

                    {/* Role & Status Badge */}
                    <div className="col-span-3 flex flex-col items-center justify-center gap-0.5">
                      <span className={`text-[10px] font-black px-2 py-0.5 rounded-full ${
                        u.role === 'admin' 
                          ? 'bg-purple-50 text-purple-700 border border-purple-200' 
                          : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      }`}>
                        {u.role === 'admin' ? 'مدير عام' : 'كاشير'}
                      </span>
                    </div>

                    {/* Operations Button */}
                    <div className="col-span-2 flex items-center justify-center">
                      <button 
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleOpenUserOperations(u);
                        }}
                        className="px-2 py-1 rounded-lg border border-emerald-600 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-bold text-[10px] flex items-center gap-1 transition active:scale-95 shadow-2xs cursor-pointer"
                        title="إجراء العمليات وتعديل الصلاحيات"
                      >
                        <Edit className="w-3 h-3 text-emerald-700" />
                        <span>الصلاحيات</span>
                      </button>
                    </div>

                  </div>
                ))}
              </div>

              {/* Total Users Footer */}
              <div className="p-2.5 bg-slate-50/80 border-t border-slate-200 text-center text-xs font-bold text-slate-500">
                إجمالي المستخدمين: {filteredUsers.length}
              </div>
            </div>

          </div>
        )}

        {/* ----------------------------------------------------------------------- */}
        {/* SCREEN 7: إدارة الشركات والفروع (Companies & Branches Management)         */}
        {/* ----------------------------------------------------------------------- */}
        {currentScreen === 'companies' && (
          <div className="space-y-3 animate-in fade-in duration-200">
            
            {/* Add Branch Button */}
            <button 
              type="button"
              onClick={() => setIsAddBranchModalOpen(true)}
              className="fin-btn-gold w-full py-3 rounded-xl font-black text-xs transition flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4 stroke-[3]" />
              <span>شركة / فرع جديد</span>
            </button>

            {/* Companies List matching screenshot */}
            <div className="space-y-2">
              
              {/* Main Branch */}
              <div 
                onClick={() => onSwitchBranch('main')}
                className={`bg-white rounded-2xl p-3.5 flex items-center justify-between border shadow-2xs hover:shadow-xs transition active:scale-98 cursor-pointer ${
                  activeBranch === 'main' ? 'border-emerald-500 ring-2 ring-emerald-500/20' : 'border-slate-200'
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-sky-500/15 text-sky-600 flex items-center justify-center shrink-0">
                    <Building2 className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-black text-slate-900">{shopInfo.name || 'شركة عطاء الغري للصرافة'}</h3>
                    <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                      الفرع الرئيسي
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  {activeBranch === 'main' && <CheckCircle className="w-4 h-4 text-emerald-600" />}
                  <ChevronLeft className="w-5 h-5 text-slate-400 shrink-0" />
                </div>
              </div>

              {/* Dynamic Branches */}
              {branchesList.filter(b => b.slug !== 'main').map(b => (
                <div 
                  key={b.slug}
                  onClick={() => onSwitchBranch(b.slug)}
                  className={`bg-white rounded-2xl p-3.5 flex items-center justify-between border shadow-2xs hover:shadow-xs transition active:scale-98 cursor-pointer ${
                    activeBranch === b.slug ? 'border-emerald-500 ring-2 ring-emerald-500/20' : 'border-slate-200'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-teal-500/15 text-teal-600 flex items-center justify-center shrink-0">
                      <Building className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-sm font-black text-slate-900">{b.name}</h3>
                      <span className="text-[10px] font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md border border-slate-200">
                        {b.subtitle || 'فرعي'}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    {activeBranch === b.slug && <CheckCircle className="w-4 h-4 text-emerald-600" />}
                    <ChevronLeft className="w-5 h-5 text-slate-400 shrink-0" />
                  </div>
                </div>
              ))}

              {/* Demo partners if list is small */}
              {branchesList.length <= 1 && (
                <>
                  <div className="bg-white rounded-2xl p-3.5 flex items-center justify-between border border-slate-200 shadow-2xs">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-purple-500/15 text-purple-600 flex items-center justify-center shrink-0">
                        <Building2 className="w-5 h-5" />
                      </div>
                      <div>
                        <h3 className="text-sm font-black text-slate-900">شركة النخبة للتحويل المالي</h3>
                        <span className="text-[10px] font-bold text-purple-700 bg-purple-50 px-2 py-0.5 rounded-md border border-purple-200">
                          شريك
                        </span>
                      </div>
                    </div>
                    <ChevronLeft className="w-5 h-5 text-slate-400 shrink-0" />
                  </div>
                </>
              )}

            </div>

          </div>
        )}

        {/* ----------------------------------------------------------------------- */}
        {/* SCREEN 8: سجل التعديلات (Audit Logs)                                     */}
        {/* ----------------------------------------------------------------------- */}
        {currentScreen === 'logs' && (
          <div className="space-y-3 animate-in fade-in duration-200">
            
            {/* Filters Row */}
            <div className="grid grid-cols-2 gap-2 text-xs">
              <select 
                value={logFilterDays}
                onChange={e => setLogFilterDays(e.target.value)}
                className="bg-white border border-slate-200 rounded-xl py-2 px-3 font-bold text-slate-700 outline-none"
              >
                <option value="7">آخر 7 أيام</option>
                <option value="30">آخر 30 يوم</option>
                <option value="all">كافة السجلات</option>
              </select>
              <select 
                value={logFilterAction}
                onChange={e => setLogFilterAction(e.target.value)}
                className="bg-white border border-slate-200 rounded-xl py-2 px-3 font-bold text-slate-700 outline-none"
              >
                <option value="all">جميع العمليات</option>
                <option value="تعديل سعر">تعديل سعر عملة</option>
                <option value="مستخدم">إضافة مستخدم</option>
                <option value="الشركة">بيانات الشركة</option>
              </select>
            </div>

            {/* Logs List */}
            <div className="space-y-2">
              {filteredLogs.map(l => (
                <div key={l.id} className="bg-white rounded-2xl p-3.5 border border-slate-200 shadow-2xs flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-600 flex items-center justify-center shrink-0">
                      {l.title.includes('سعر') ? <DollarSign className="w-5 h-5 stroke-[2.5]" /> :
                       l.title.includes('مستخدم') ? <User className="w-5 h-5" /> :
                       l.title.includes('شركة') ? <Building2 className="w-5 h-5" /> :
                       l.title.includes('حذف') ? <Trash2 className="w-5 h-5 text-rose-600" /> :
                       <History className="w-5 h-5" />}
                    </div>
                    <div className="min-w-0">
                      <h4 className="text-xs font-black text-slate-800 truncate">{l.title}</h4>
                      <p className="text-[11px] text-slate-500 font-medium truncate mt-0.5">{l.detail}</p>
                    </div>
                  </div>
                  <div className="text-[10px] font-mono text-slate-400 font-bold shrink-0 text-left" dir="ltr">
                    {l.timestamp}
                  </div>
                </div>
              ))}
            </div>

          </div>
        )}

        {/* ----------------------------------------------------------------------- */}
        {/* SCREEN 9: تحديث البرنامج (App & System Update)                           */}
        {/* ----------------------------------------------------------------------- */}
        {currentScreen === 'update' && (
          <div className="space-y-4 animate-in fade-in duration-200">
            
            {/* Version Card */}
            <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-2xs text-center flex flex-col items-center justify-center">
              <div className="w-16 h-16 rounded-full bg-emerald-50 border-2 border-emerald-500/30 text-emerald-600 flex items-center justify-center shadow-xs mb-3">
                <UploadCloud className="w-8 h-8" />
              </div>
              <div className="text-xs font-bold text-slate-500">النسخة الحالية</div>
              <div className="text-2xl font-black font-mono text-slate-900 mt-1">v1.3.2</div>
            </div>

            {/* Action 1: Instant 1-Click Update */}
            <div className="bg-gradient-to-r from-emerald-700 to-teal-800 text-white rounded-2xl p-4 shadow-md flex items-center justify-between gap-3">
              <div>
                <h4 className="text-xs font-black text-white flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-amber-300" />
                  <span>تحديث فوري مباشر بنقرة واحدة</span>
                </h4>
                <p className="text-[11px] text-emerald-100 font-medium mt-0.5">يسحب ويثبت أحدث نسخة فوراً (2.1 MB)</p>
              </div>
              <button 
                type="button"
                onClick={async () => {
                  try {
                    let blob: Blob | null = null;
                    const res = await fetch('/api/system/cloud-bundle');
                    if (res.ok) {
                      blob = await res.blob();
                    } else {
                      const directRes = await fetch('/downloads/exchange_rates_update.zip');
                      if (directRes.ok) blob = await directRes.blob();
                    }

                    if (!blob) throw new Error('Failed to fetch bundle');

                    const upRes = await fetch('/api/system/update', {
                      method: 'POST',
                      headers: {
                        'Content-Type': 'application/octet-stream',
                        'X-Filename': 'exchange_rates_update.zip',
                        'X-Update-Type': 'zip'
                      },
                      body: blob
                    });

                    if (upRes.ok) {
                      await onSaveSuccess('تم تثبيت التحديث وتطبيقه على النظام بنجاح 🚀 سيتم إعادة التحميل الآن');
                      window.location.reload();
                    } else {
                      await onSaveSuccess('فشل التحديث: تعذر تثبيت التحديث على السيرفر');
                    }
                  } catch (e) {
                    await onSaveSuccess('فشل التحديث: تعذر إتمام التحديث الفوري');
                  }
                }}
                className="px-3 py-2 rounded-xl bg-white text-emerald-800 hover:bg-emerald-50 active:scale-95 flex items-center justify-center gap-1.5 transition font-black text-xs shadow-xs cursor-pointer shrink-0"
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                <span>تحديث الآن</span>
              </button>
            </div>

            {/* Divider "أو" */}
            <div className="relative text-center my-1">
              <div className="absolute inset-0 flex items-center"><div className="w-full border-t border-slate-200"></div></div>
              <span className="relative bg-[#f3f4f6] px-3 text-xs font-bold text-slate-400">أو</span>
            </div>

            {/* Action 2: Install Update from ZIP file */}
            <label className="bg-white rounded-2xl p-4 border border-slate-200 shadow-2xs flex items-center justify-between gap-3 cursor-pointer hover:bg-slate-50 transition block">
              <div>
                <h4 className="text-xs font-black text-slate-800">تثبيت تحديث من ملف</h4>
                <p className="text-[11px] text-slate-400 font-medium mt-0.5">اختر ملف التحديث (.ZIP)</p>
              </div>
              <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-xs shrink-0">
                <FolderArchive className="w-5 h-5" />
              </div>
              <input type="file" accept=".zip,.json" className="hidden" onChange={async (e) => {
                const file = e.target.files?.[0];
                if (file) {
                  const reader = new FileReader();
                  reader.onload = async ev => {
                    const raw = ev.target?.result as string;
                    const base64 = raw.split(',')[1] || raw;
                    try {
                      const res = await fetch('/api/system/update', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                          filename: file.name,
                          fileBase64: base64,
                          updateType: file.name.endsWith('.zip') ? 'zip' : 'json'
                        })
                      });
                      if (res.ok) {
                        await onSaveSuccess('تم تثبيت التحديث وتطبيقه على النظام بنجاح 🚀');
                        window.location.reload();
                      }
                    } catch {}
                  };
                  reader.readAsDataURL(file);
                }
              }} />
            </label>

            {/* Info Callout */}
            <div className="bg-sky-50 border border-sky-200 rounded-xl p-3 flex items-start gap-2 text-[11px] text-sky-800 font-bold leading-relaxed">
              <Info className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
              <span>سيتم تثبيت التحديث وإعادة تشغيل التطبيق تلقائياً دون فقدان بيانات العملات المخزنة.</span>
            </div>

          </div>
        )}

        {/* ----------------------------------------------------------------------- */}
        {/* SCREEN 10: الروابط و QR (Links & QR Codes)                                */}
        {/* ----------------------------------------------------------------------- */}
        {currentScreen === 'links' && (
          <div className="space-y-4 animate-in fade-in duration-200">
            
            {/* QR Card */}
            <div className="bg-white rounded-3xl p-5 border border-slate-200 shadow-2xs text-center flex flex-col items-center justify-center">
              
              {/* QR Image */}
              <div className="p-3 bg-white border border-slate-200 rounded-2xl shadow-inner mb-3">
                {qrCodeDataUrl ? (
                  <img src={qrCodeDataUrl} alt="QR Code" className="w-44 h-44 object-contain" />
                ) : (
                  <div className="w-44 h-44 bg-slate-100 flex items-center justify-center rounded-xl text-slate-400">
                    جاري توليد QR...
                  </div>
                )}
              </div>

              <div className="text-xs font-black text-slate-700 mb-2">رابط العرض المباشر</div>

              {/* URL Display with Copy Button */}
              <div className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 flex items-center justify-between gap-2 text-xs font-mono font-bold text-slate-700">
                <span className="truncate text-left dir-ltr flex-1">{activeDisplayUrl}</span>
                <button 
                  type="button"
                  onClick={handleCopyLink}
                  className="p-1.5 rounded-lg bg-white border border-slate-300 text-slate-700 hover:text-emerald-700 transition shrink-0 cursor-pointer shadow-2xs"
                  title="نسخ الرابط"
                >
                  {copiedLink ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                </button>
              </div>

              {/* Share Button */}
              <button 
                type="button"
                onClick={handleShareLink}
                className="fin-btn-gold w-full mt-3 py-3 rounded-xl font-black text-xs transition flex items-center justify-center gap-2 cursor-pointer"
              >
                <Share2 className="w-4 h-4" />
                <span>مشاركة الرابط</span>
              </button>

            </div>

            {/* Additional Options matching screenshot */}
            <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-2xs">
              <h4 className="text-xs font-black text-slate-500 mb-2">خيارات إضافية</h4>
              <div className="space-y-1 divide-y divide-slate-100 text-xs font-bold text-slate-700">
                
                {/* Download QR image */}
                <a 
                  href={qrCodeDataUrl} 
                  download="exchange_rates_qr.png"
                  className="py-2.5 flex items-center justify-between hover:text-emerald-700 transition cursor-pointer"
                >
                  <span>تحميل QR كصورة</span>
                  <Download className="w-4 h-4 text-slate-400" />
                </a>

                {/* Regenerate Link */}
                <button 
                  type="button"
                  onClick={() => {
                    handleCopyLink();
                  }}
                  className="w-full py-2.5 flex items-center justify-between hover:text-emerald-700 transition cursor-pointer text-right"
                >
                  <span>إعادة توليد الرابط</span>
                  <RefreshCw className="w-4 h-4 text-slate-400" />
                </button>

                {/* Open Link */}
                <a 
                  href={activeDisplayUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="py-2.5 flex items-center justify-between hover:text-emerald-700 transition cursor-pointer"
                >
                  <span>فتح الرابط</span>
                  <ExternalLink className="w-4 h-4 text-slate-400" />
                </a>

              </div>
            </div>

          </div>
        )}

        {/* ----------------------------------------------------------------------- */}
        {/* SCREEN 11: شاشة العرض المباشرة للموبايل (Live Prices Display Board)      */}
        {/* ----------------------------------------------------------------------- */}
        {currentScreen === 'display' && (
          <div className="flex-1 min-h-0 w-full h-full overflow-hidden">
            <TvLiveDisplayBoard
              usdData={usdData}
              currencies={currencies}
              shopInfo={shopInfo}
              activeBranch={activeBranch}
              onSwitchBranch={onSwitchBranch}
              onRequestAdminAccess={() => {
                setCurrentScreen('menu');
                setActiveBottomTab('home');
              }}
              embedded={true}
            />
          </div>
        )}

      </main>

      {/* ========================================================================= */}
      {/* 3. FLOATING PILL BOTTOM NAVIGATION BAR                                    */}
      {/* ========================================================================= */}
      <div
        style={{
          paddingBottom: isStandaloneMobile
            ? 'max(calc(env(safe-area-inset-bottom, 0px) + 6px), 24px)'
            : 'max(env(safe-area-inset-bottom, 0px), 12px)',
        }}
        className="shrink-0 z-40 px-3 pt-1.5 bg-gradient-to-t from-[#0c141a] via-[#132028]/95 to-transparent select-none"
      >
        <nav className="max-w-lg mx-auto bg-[#132028] border border-[#00d2be]/45 shadow-[0_8px_28px_rgba(0,0,0,0.45)] rounded-full px-2 py-1.5 flex items-center justify-around w-full">
        
        {/* Tab 1: الرئيسية (لوحة التحكم) */}
        <button
          type="button"
          onClick={() => handleTabChange('home')}
          className={`flex flex-col items-center justify-center gap-0.5 flex-1 py-1.5 rounded-full transition cursor-pointer active:scale-95 ${
            activeBottomTab === 'home' || currentScreen === 'menu' ? 'bg-[#00d2be] text-[#071115] font-black shadow-xs' : 'text-slate-300 hover:text-white font-bold'
          }`}
        >
          <Home className={`w-5 h-5 ${activeBottomTab === 'home' || currentScreen === 'menu' ? 'stroke-[2.5]' : ''}`} />
          <span className="text-[10px]">الرئيسية</span>
        </button>

        {/* Tab 2: سعر الصرف (سعر صرف الدولار) - مضاف بالشريط السفلي جنب العملات */}
        <button
          type="button"
          onClick={() => handleTabChange('usd')}
          className={`flex flex-col items-center justify-center gap-0.5 flex-1 py-1.5 rounded-full transition cursor-pointer active:scale-95 ${
            activeBottomTab === 'usd' || currentScreen === 'usd' ? 'bg-[#00d2be] text-[#071115] font-black shadow-xs' : 'text-slate-300 hover:text-white font-bold'
          }`}
        >
          <DollarSign className={`w-5 h-5 ${activeBottomTab === 'usd' || currentScreen === 'usd' ? 'stroke-[2.5]' : ''}`} />
          <span className="text-[10px]">سعر الصرف</span>
        </button>

        {/* Tab 3: العملات (أسعار العملات الأجنبية) */}
        <button
          type="button"
          onClick={() => handleTabChange('currencies')}
          className={`flex flex-col items-center justify-center gap-0.5 flex-1 py-1.5 rounded-full transition cursor-pointer active:scale-95 ${
            activeBottomTab === 'currencies' || currentScreen === 'currencies' 
              ? 'bg-[#00d2be] text-[#071115] font-black shadow-xs' 
              : 'text-slate-300 hover:text-white font-bold'
          }`}
        >
          <Coins className={`w-5 h-5 ${activeBottomTab === 'currencies' || currentScreen === 'currencies' ? 'stroke-[2.5]' : ''}`} />
          <span className="text-[10px]">العملات</span>
        </button>

        {/* Tab 4: شاشة العرض (شاشة العرض المرتبة للموبايل) */}
        <button
          type="button"
          onClick={() => handleTabChange('display')}
          className={`flex flex-col items-center justify-center gap-0.5 flex-1 py-1.5 rounded-full transition cursor-pointer active:scale-95 ${
            activeBottomTab === 'display' || currentScreen === 'display' 
              ? 'bg-[#00d2be] text-[#071115] font-black shadow-xs' 
              : 'text-slate-300 hover:text-white font-bold'
          }`}
        >
          <Monitor className={`w-5 h-5 ${activeBottomTab === 'display' || currentScreen === 'display' ? 'stroke-[2.5]' : ''}`} />
          <span className="text-[10px]">شاشة العرض</span>
        </button>

        {/* Tab 5: المزيد (More Drawer) */}
        <button
          type="button"
          onClick={() => handleTabChange('more')}
          className={`flex flex-col items-center justify-center gap-0.5 flex-1 py-1.5 rounded-full transition cursor-pointer active:scale-95 ${
            isMoreDrawerOpen ? 'bg-[#00d2be] text-[#071115] font-black shadow-xs' : 'text-slate-300 hover:text-white font-bold'
          }`}
        >
          <MoreHorizontal className="w-5 h-5" />
          <span className="text-[10px]">المزيد</span>
        </button>

        </nav>
      </div>

      {/* ========================================================================= */}
      {/* 4. "المزيد" & NAVIGATION DRAWER MODAL                                     */}
      {/* ========================================================================= */}
      {isMoreDrawerOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex flex-col justify-end p-0 animate-in fade-in duration-200">
          <div 
            onClick={() => setIsMoreDrawerOpen(false)}
            className="flex-1 min-h-[10dvh]"
          />
          <div className="fin-window rounded-t-3xl shadow-2xl flex flex-col max-h-[85dvh] overflow-hidden">
            
            {/* Drawer Handle & Header */}
            <div className="fin-window-header px-5 pt-3 pb-3.5 shrink-0">
              <div className="w-12 h-1.5 bg-[#00d2be]/60 rounded-full mx-auto mb-3" />
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="fin-header-badge w-9 h-9 rounded-xl flex items-center justify-center">
                    <User className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-xs font-black text-white">{currentUser?.fullName || currentUser?.username || 'مدير النظام'}</h3>
                    <p className="text-[10px] text-[#2ee6d5] font-bold">{shopInfo.name}</p>
                  </div>
                </div>
                <button 
                  type="button"
                  onClick={() => setIsMoreDrawerOpen(false)}
                  className="p-1.5 rounded-lg bg-white/10 text-white hover:bg-white/20 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Scrollable Drawer Body */}
            <div
              className="flex-1 min-h-0 overflow-y-auto overscroll-y-contain p-5 pb-8 space-y-4 bg-white"
              style={{ WebkitOverflowScrolling: 'touch', touchAction: 'pan-y' }}
            >
              {/* Full Navigation Sections */}
              <div className="space-y-1.5">
                <div className="text-[11px] font-black text-slate-400 px-1">قائمة أقسام لوحة التحكم</div>
                <div className="grid grid-cols-2 gap-2 text-xs font-bold text-slate-700">
                  {[
                    { id: 'menu' as MobileScreenId, label: 'القائمة الرئيسية', icon: Home, show: true },
                    { id: 'usd' as MobileScreenId, label: 'سعر صرف الدولار', icon: DollarSign, show: canPerform('canEditUsd') },
                    { id: 'currencies' as MobileScreenId, label: 'العملات الأجنبية', icon: Coins, show: canPerform('canEditCurrencies') },
                    { id: 'display' as MobileScreenId, label: 'شاشة العرض بالموبايل', icon: Monitor, show: true },
                    { id: 'shop' as MobileScreenId, label: 'بيانات الشركة والشريط', icon: Building2, show: canPerform('canEditShopInfo') },
                    { id: 'typography' as MobileScreenId, label: 'الخطوط والمظهر', icon: Palette, show: canPerform('canEditTypography') },
                    { id: 'ads' as MobileScreenId, label: 'إعلانات الشاشة الكاملة', icon: Tv, show: canPerform('canEditShopInfo') },
                    { id: 'companies' as MobileScreenId, label: 'الشركات والفروع', icon: Building, show: true },
                    { id: 'users' as MobileScreenId, label: 'المستخدمين والصلاحيات', icon: Users, show: canPerform('canManageUsers') },
                    { id: 'logs' as MobileScreenId, label: 'سجل التعديلات', icon: History, show: canPerform('canViewLogs') },
                    { id: 'update' as MobileScreenId, label: 'تحديث البرنامج', icon: RefreshCw, show: currentUser?.role === 'admin' },
                    { id: 'links' as MobileScreenId, label: 'الروابط و QR', icon: QrCode, show: true },
                  ]
                    .filter((item) => item.show)
                    .map((item) => {
                      const Icon = item.icon;
                      const isActive = currentScreen === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            setCurrentScreen(item.id);
                            if (item.id === 'menu') setActiveBottomTab('home');
                            else if (item.id === 'usd') setActiveBottomTab('usd');
                            else if (item.id === 'currencies') setActiveBottomTab('currencies');
                            else if (item.id === 'display') setActiveBottomTab('display');
                            else setActiveBottomTab('more');
                            setIsMoreDrawerOpen(false);
                          }}
                          className={`p-2.5 rounded-xl border flex items-center gap-2 text-right transition active:scale-98 cursor-pointer ${
                            isActive
                              ? 'bg-[#132028] text-[#2ee6d5] border-[#00d2be] shadow-xs'
                              : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200/70'
                          }`}
                        >
                          <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-[#2ee6d5]' : 'text-[#132028]'}`} />
                          <span className="text-[11px] font-black truncate">{item.label}</span>
                        </button>
                      );
                    })}
                </div>
              </div>

              {/* Quick Actions List */}
              <div className="space-y-1.5 text-xs font-bold text-slate-700 pt-2 border-t border-slate-100">
                <div className="text-[11px] font-black text-slate-400 px-1 pb-1">أدوات سريعة</div>
                
                {/* Financial Calculator */}
                <div 
                  onClick={() => { setIsMoreDrawerOpen(false); onOpenCalculator(); }}
                  className="p-3 bg-slate-50 hover:bg-slate-100 rounded-xl flex items-center justify-between cursor-pointer transition active:scale-98"
                >
                  <div className="flex items-center gap-2.5">
                    <Calculator className="w-4 h-4 text-emerald-600" />
                    <span>حاسبة التحويل المالي المباشرة</span>
                  </div>
                  <ChevronLeft className="w-4 h-4 text-slate-400" />
                </div>

                {/* Poster Export */}
                <div 
                  onClick={() => { setIsMoreDrawerOpen(false); onOpenPoster(); }}
                  className="p-3 bg-slate-50 hover:bg-slate-100 rounded-xl flex items-center justify-between cursor-pointer transition active:scale-98"
                >
                  <div className="flex items-center gap-2.5">
                    <ImageIcon className="w-4 h-4 text-blue-600" />
                    <span>تصدير بوستر أسعار العملات (صورة)</span>
                  </div>
                  <ChevronLeft className="w-4 h-4 text-slate-400" />
                </div>

                {/* Toggle Desktop View */}
                {onToggleDesktopMode && (
                  <div 
                    onClick={() => { setIsMoreDrawerOpen(false); onToggleDesktopMode(); }}
                    className="p-3 bg-slate-50 hover:bg-slate-100 rounded-xl flex items-center justify-between cursor-pointer transition active:scale-98"
                  >
                    <div className="flex items-center gap-2.5">
                      <Monitor className="w-4 h-4 text-purple-600" />
                      <span>التبديل إلى عرض الحاسبة (Desktop Mode)</span>
                    </div>
                    <ChevronLeft className="w-4 h-4 text-slate-400" />
                  </div>
                )}

                {/* View TV Live Board */}
                <div 
                  onClick={() => { setIsMoreDrawerOpen(false); onBackToDisplay(); }}
                  className="p-3 bg-emerald-50 text-emerald-800 rounded-xl flex items-center justify-between cursor-pointer transition active:scale-98"
                >
                  <div className="flex items-center gap-2.5">
                    <Home className="w-4 h-4 text-emerald-600" />
                    <span>فتح شاشة العرض الحية الرئيسية</span>
                  </div>
                  <ChevronLeft className="w-4 h-4 text-emerald-600" />
                </div>

                {/* Logout */}
                <div 
                  onClick={() => { setIsMoreDrawerOpen(false); onLogout(); }}
                  className="p-3 bg-rose-50 text-rose-700 hover:bg-rose-100 rounded-xl flex items-center justify-between cursor-pointer transition active:scale-98"
                >
                  <div className="flex items-center gap-2.5">
                    <LogOut className="w-4 h-4 text-rose-600" />
                    <span>تسجيل الخروج</span>
                  </div>
                  <ChevronLeft className="w-4 h-4 text-rose-400" />
                </div>

              </div>
            </div>

          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 5. EDIT CURRENCY MODAL (INLINE POPUP)                                      */}
      {/* ========================================================================= */}
      {editingCurrency && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-5 w-full max-w-sm border border-slate-200 shadow-2xl space-y-4">
            
            <div className="flex items-center justify-between border-b pb-3">
              <div className="flex items-center gap-2">
                <FlagIcon code={editingCurrency.code} className="w-6 h-4.5 rounded shadow-2xs object-cover" />
                <h3 className="text-sm font-black text-slate-900">{editingCurrency.nameAr} ({editingCurrency.code})</h3>
              </div>
              <button onClick={() => setEditingCurrency(null)} className="p-1 rounded-lg text-slate-400 hover:bg-slate-100">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-black text-slate-700 mb-1">سعر الشراء بالدولار ($ USD)</label>
                <div className="relative">
                  <input 
                    type="text"
                    inputMode="decimal"
                    value={mobileBuyStr}
                    onChange={e => setMobileBuyStr(formatAmountWithCommas(e.target.value))}
                    placeholder="مثال: 1.085"
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-sm font-black font-mono text-emerald-700 dir-ltr text-left pl-7"
                  />
                  <span className="absolute left-2.5 top-1/2 -translate-y-1/2 font-mono font-bold text-slate-400">$</span>
                </div>
                <div className="flex items-center justify-between mt-1 px-1">
                  <span className="text-[11px] font-bold text-slate-500">يعادل بالدينار العراقي:</span>
                  <span className="text-xs font-black font-mono text-emerald-700">
                    {formatNumber(parseFormattedNumber(mobileBuyStr) >= 1 ? Math.round(parseFormattedNumber(mobileBuyStr) * usdBuySingle) : Number((parseFormattedNumber(mobileBuyStr) * usdBuySingle).toFixed(12)))} د.ع
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-black text-slate-700 mb-1">سعر البيع بالدولار ($ USD)</label>
                <div className="relative">
                  <input 
                    type="text"
                    inputMode="decimal"
                    value={mobileSellStr}
                    onChange={e => setMobileSellStr(formatAmountWithCommas(e.target.value))}
                    placeholder="مثال: 1.090"
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-sm font-black font-mono text-rose-600 dir-ltr text-left pl-7"
                  />
                  <span className="absolute left-2.5 top-1/2 -translate-y-1/2 font-mono font-bold text-slate-400">$</span>
                </div>
                <div className="flex items-center justify-between mt-1 px-1">
                  <span className="text-[11px] font-bold text-slate-500">يعادل بالدينار العراقي:</span>
                  <span className="text-xs font-black font-mono text-rose-600">
                    {formatNumber(parseFormattedNumber(mobileSellStr) >= 1 ? Math.round(parseFormattedNumber(mobileSellStr) * usdSellSingle) : Number((parseFormattedNumber(mobileSellStr) * usdSellSingle).toFixed(12)))} د.ع
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between p-2.5 bg-slate-50 rounded-xl border border-slate-200">
                <span className="text-xs font-bold text-slate-700">تفعيل العملة في الشاشة</span>
                <input 
                  type="checkbox"
                  checked={editingCurrency.enabled !== false}
                  onChange={e => setEditingCurrency({ ...editingCurrency, enabled: e.target.checked })}
                  className="w-4 h-4 accent-emerald-600"
                />
              </div>
            </div>

            <div className="flex items-center gap-2 pt-2">
              <button
                type="button"
                onClick={async () => {
                  const bUsdVal = parseFormattedNumber(mobileBuyStr);
                  const sUsdVal = parseFormattedNumber(mobileSellStr);
                  const newBuyIqd = bUsdVal >= 1 ? Math.round(bUsdVal * usdBuySingle) : Number((bUsdVal * usdBuySingle).toFixed(12));
                  const newSellIqd = sUsdVal >= 1 ? Math.round(sUsdVal * usdSellSingle) : Number((sUsdVal * usdSellSingle).toFixed(12));

                  const updatedItem: CurrencyItem = {
                    ...editingCurrency,
                    buyPriceUsd: bUsdVal,
                    sellPriceUsd: sUsdVal,
                    buyPrice: newBuyIqd,
                    sellPrice: newSellIqd,
                    lastUpdated: getCurrentTimeArabic()
                  };
                  const updated = currencies.map(c => c.id === editingCurrency.id ? updatedItem : c);
                  setCurrencies(updated);
                  setEditingCurrency(null);
                  addHistoryLog('تعديل سعر عملة', `تم تعديل أسعار ${updatedItem.nameAr}: شراء $${formatPreciseNumber(bUsdVal)} (${formatNumber(newBuyIqd)} د.ع) - بيع $${formatPreciseNumber(sUsdVal)} (${formatNumber(newSellIqd)} د.ع)`);
                  await onSaveSuccess(`تم تحديث سعر ${updatedItem.nameAr} بنجاح ✅`, { currencies: updated });
                }}
                className="fin-btn-gold flex-1 py-2.5 rounded-xl font-black text-xs transition cursor-pointer"
              >
                حفظ التعديل
              </button>
              <button
                type="button"
                onClick={() => setEditingCurrency(null)}
                className="fin-btn-silver px-4 py-2.5 font-bold text-xs rounded-xl cursor-pointer"
              >
                إلغاء
              </button>
            </div>

          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 6. ADD CURRENCY MODAL                                                     */}
      {/* ========================================================================= */}
      <AddCurrencyModal
        isOpen={isAddCurrencyModalOpen}
        onClose={() => setIsAddCurrencyModalOpen(false)}
        existingCurrencies={currencies}
        currencies={currencies}
        usdRateData={usdData}
        setCurrencies={setCurrencies}
        onAddCurrency={async (newCurrency) => {
          const updated = [...currencies, newCurrency];
          setCurrencies(updated);
          setIsAddCurrencyModalOpen(false);
          addHistoryLog('إضافة عملة جديدة', `تمت إضافة عملة ${newCurrency.nameAr} (${newCurrency.code})`);
          await onSaveSuccess(`تمت إضافة عملة ${newCurrency.nameAr} بنجاح ✅`, { currencies: updated });
        }}
        onSaveSuccess={async (msg, data) => {
          setIsAddCurrencyModalOpen(false);
          await onSaveSuccess(msg, data);
        }}
      />

      {/* ========================================================================= */}
      {/* 7. ADD BRANCH MODAL                                                       */}
      {/* ========================================================================= */}
      {isAddBranchModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-5 w-full max-w-sm border border-slate-200 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b pb-2">
              <h3 className="text-sm font-black text-slate-800">إضافة شركة أو فرع جديد</h3>
              <button onClick={() => setIsAddBranchModalOpen(false)} className="p-1 rounded-lg text-slate-400">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-black text-slate-700 mb-1">اسم الفرع / الشركة</label>
              <input 
                type="text"
                value={newBranchName}
                onChange={e => setNewBranchName(e.target.value)}
                placeholder="مثال: فرع الكوفة"
                className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-xs font-bold text-slate-800 outline-none focus:border-emerald-500"
              />
            </div>
            <div className="flex items-center gap-2">
              <button 
                type="button"
                onClick={handleCreateBranch}
                className="fin-btn-gold flex-1 py-2.5 rounded-xl font-black text-xs cursor-pointer"
              >
                إنشاء الفرع
              </button>
              <button 
                type="button"
                onClick={() => setIsAddBranchModalOpen(false)}
                className="fin-btn-silver px-4 py-2.5 rounded-xl text-xs font-bold cursor-pointer"
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 8. ADD USER MODAL                                                         */}
      {/* ========================================================================= */}
      {isAddUserModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3">
          <div className="bg-white rounded-3xl p-5 w-full max-w-sm border border-slate-200 shadow-2xl space-y-3.5 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b pb-2">
              <h3 className="text-xs font-black text-slate-800">إضافة مستخدم وتحديد الصلاحيات</h3>
              <button onClick={() => setIsAddUserModalOpen(false)} className="p-1 rounded-lg text-slate-400">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div>
              <label className="block text-[11px] font-black text-slate-700 mb-0.5">الاسم الكامل</label>
              <input 
                type="text"
                value={newFullName}
                onChange={e => setNewFullName(e.target.value)}
                placeholder="مثال: علي محمد"
                className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2 text-xs font-bold"
              />
            </div>
            <div>
              <label className="block text-[11px] font-black text-slate-700 mb-0.5">اسم المستخدم (Username)</label>
              <input 
                type="text"
                value={newUsername}
                onChange={e => setNewUsername(e.target.value)}
                placeholder="ali"
                className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2 text-xs font-bold"
              />
            </div>
            <div>
              <label className="block text-[11px] font-black text-slate-700 mb-0.5">كلمة المرور</label>
              <input 
                type="password"
                value={newPassword}
                onChange={e => setNewPassword(e.target.value)}
                placeholder="اترك فارغاً لتعيينها عند أول دخول"
                className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2 text-xs font-bold"
              />
            </div>
            <div>
              <label className="block text-[11px] font-black text-slate-700 mb-0.5">نوع الحساب</label>
              <select 
                value={newUserRole}
                onChange={e => setNewUserRole(e.target.value as any)}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2 text-xs font-bold"
              >
                <option value="custom">كاشير / موظف صرف (صلاحيات مخصصة)</option>
                <option value="admin">مدير عام (صلاحيات كاملة)</option>
              </select>
            </div>

            {/* Custom Permissions for New User */}
            {newUserRole === 'custom' && (
              <div className="space-y-1.5 bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                <span className="block text-[11px] font-black text-slate-800 mb-1">العمليات المسموحة:</span>
                <label className="flex items-center justify-between p-1 hover:bg-white rounded text-xs font-bold text-slate-700 cursor-pointer">
                  <span>تعديل سعر صرف الدولار</span>
                  <input 
                    type="checkbox" 
                    checked={newUserPermissions.canEditUsd}
                    onChange={e => setNewUserPermissions({ ...newUserPermissions, canEditUsd: e.target.checked })}
                    className="accent-emerald-600 rounded"
                  />
                </label>
                <label className="flex items-center justify-between p-1 hover:bg-white rounded text-xs font-bold text-slate-700 cursor-pointer">
                  <span>تعديل العملات الأجنبية</span>
                  <input 
                    type="checkbox" 
                    checked={newUserPermissions.canEditCurrencies}
                    onChange={e => setNewUserPermissions({ ...newUserPermissions, canEditCurrencies: e.target.checked })}
                    className="accent-emerald-600 rounded"
                  />
                </label>
                <label className="flex items-center justify-between p-1 hover:bg-white rounded text-xs font-bold text-slate-700 cursor-pointer">
                  <span>تعديل بيانات الشركة والشريط</span>
                  <input 
                    type="checkbox" 
                    checked={newUserPermissions.canEditShopInfo}
                    onChange={e => setNewUserPermissions({ ...newUserPermissions, canEditShopInfo: e.target.checked })}
                    className="accent-emerald-600 rounded"
                  />
                </label>
                <label className="flex items-center justify-between p-1 hover:bg-white rounded text-xs font-bold text-slate-700 cursor-pointer">
                  <span>تخصيص الخط والمظهر</span>
                  <input 
                    type="checkbox" 
                    checked={newUserPermissions.canEditTypography}
                    onChange={e => setNewUserPermissions({ ...newUserPermissions, canEditTypography: e.target.checked })}
                    className="accent-emerald-600 rounded"
                  />
                </label>
                <label className="flex items-center justify-between p-1 hover:bg-white rounded text-xs font-bold text-slate-700 cursor-pointer">
                  <span>إدارة المستخدمين والصلاحيات</span>
                  <input 
                    type="checkbox" 
                    checked={newUserPermissions.canManageUsers}
                    onChange={e => setNewUserPermissions({ ...newUserPermissions, canManageUsers: e.target.checked })}
                    className="accent-emerald-600 rounded"
                  />
                </label>
              </div>
            )}

            <div className="flex items-center gap-2 pt-1">
              <button 
                type="button"
                onClick={handleCreateUser}
                className="fin-btn-gold flex-1 py-2.5 rounded-xl font-black text-xs cursor-pointer"
              >
                حفظ المستخدم
              </button>
              <button 
                type="button"
                onClick={() => setIsAddUserModalOpen(false)}
                className="fin-btn-silver px-4 py-2.5 rounded-xl text-xs font-bold cursor-pointer"
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 9. USER OPERATIONS & PERMISSIONS MODAL (إجراء العمليات وتعديل الصلاحيات)     */}
      {/* ========================================================================= */}
      {operatingUser && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl p-5 w-full max-w-sm border border-slate-200 shadow-2xl space-y-3.5 max-h-[92vh] overflow-y-auto">
            
            {/* Header */}
            <div className="flex items-center justify-between border-b pb-2.5">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
                  <UserCheck className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-xs font-black text-slate-800">إجراء العمليات وتعديل الصلاحيات</h3>
                  <p className="text-[10px] text-slate-400 font-mono truncate">@{operatingUser.username}</p>
                </div>
              </div>
              <button 
                type="button" 
                onClick={() => setOperatingUser(null)} 
                className="p-1 rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Inputs: Full Name & Username */}
            <div className="space-y-2">
              <div>
                <label className="block text-[11px] font-black text-slate-700 mb-0.5">الاسم الكامل</label>
                <input 
                  type="text"
                  value={opFullName}
                  onChange={e => setOpFullName(e.target.value)}
                  placeholder="الاسم الكامل"
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2 text-xs font-bold text-slate-800"
                />
              </div>

              <div>
                <label className="block text-[11px] font-black text-slate-700 mb-0.5">اسم الدخول (Username)</label>
                <input 
                  type="text"
                  value={opUsername}
                  onChange={e => setOpUsername(e.target.value)}
                  placeholder="اسم المستخدم"
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2 text-xs font-bold text-slate-800"
                />
              </div>

              <div>
                <label className="block text-[11px] font-black text-slate-700 mb-0.5">كلمة المرور الجديدة</label>
                <input 
                  type="password"
                  value={opPassword}
                  onChange={e => setOpPassword(e.target.value)}
                  placeholder="اترك فارغاً للإبقاء على الحالية"
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2 text-xs font-bold text-slate-800"
                />
              </div>
            </div>

            {/* Role Switcher */}
            <div>
              <label className="block text-[11px] font-black text-slate-700 mb-1">نوع الحساب والصلاحيات</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setOpRole('custom');
                  }}
                  className={`p-2 rounded-xl border text-center transition cursor-pointer ${
                    opRole === 'custom' 
                      ? 'bg-emerald-50 border-emerald-600 text-emerald-800 font-black shadow-2xs' 
                      : 'bg-slate-50 border-slate-200 text-slate-600 font-bold'
                  }`}
                >
                  <span className="text-xs">كاشير / موظف</span>
                  <div className="text-[9px] text-slate-400 mt-0.5">صلاحيات مخصصة</div>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOpRole('admin');
                  }}
                  className={`p-2 rounded-xl border text-center transition cursor-pointer ${
                    opRole === 'admin' 
                      ? 'bg-purple-50 border-purple-600 text-purple-800 font-black shadow-2xs' 
                      : 'bg-slate-50 border-slate-200 text-slate-600 font-bold'
                  }`}
                >
                  <span className="text-xs">مدير عام</span>
                  <div className="text-[9px] text-slate-400 mt-0.5">كامل الصلاحيات</div>
                </button>
              </div>
            </div>

            {/* Permissions Checkbox Matrix */}
            {opRole === 'custom' ? (
              <div className="space-y-1.5 bg-slate-50 p-3 rounded-2xl border border-slate-200">
                <div className="flex items-center justify-between pb-1 border-b border-slate-200">
                  <span className="text-[11px] font-black text-slate-800">قائمة العمليات المسموحة:</span>
                  <span className="text-[9px] text-emerald-700 font-bold">حدد الصلاحيات</span>
                </div>

                {/* 1. canEditUsd */}
                <label className="flex items-center justify-between p-1.5 hover:bg-white rounded-lg transition cursor-pointer">
                  <span className="text-xs font-bold text-slate-700">تعديل سعر صرف الدولار</span>
                  <input 
                    type="checkbox"
                    checked={opPermissions.canEditUsd}
                    onChange={e => setOpPermissions({ ...opPermissions, canEditUsd: e.target.checked })}
                    className="w-4 h-4 accent-emerald-600 rounded"
                  />
                </label>

                {/* 2. canEditCurrencies */}
                <label className="flex items-center justify-between p-1.5 hover:bg-white rounded-lg transition cursor-pointer">
                  <span className="text-xs font-bold text-slate-700">تعديل العملات الأجنبية</span>
                  <input 
                    type="checkbox"
                    checked={opPermissions.canEditCurrencies}
                    onChange={e => setOpPermissions({ ...opPermissions, canEditCurrencies: e.target.checked })}
                    className="w-4 h-4 accent-emerald-600 rounded"
                  />
                </label>

                {/* 3. canEditShopInfo */}
                <label className="flex items-center justify-between p-1.5 hover:bg-white rounded-lg transition cursor-pointer">
                  <span className="text-xs font-bold text-slate-700">تعديل بيانات الشركة والشريط</span>
                  <input 
                    type="checkbox"
                    checked={opPermissions.canEditShopInfo}
                    onChange={e => setOpPermissions({ ...opPermissions, canEditShopInfo: e.target.checked })}
                    className="w-4 h-4 accent-emerald-600 rounded"
                  />
                </label>

                {/* 4. canEditTypography */}
                <label className="flex items-center justify-between p-1.5 hover:bg-white rounded-lg transition cursor-pointer">
                  <span className="text-xs font-bold text-slate-700">تخصيص الخط والمظهر</span>
                  <input 
                    type="checkbox"
                    checked={opPermissions.canEditTypography}
                    onChange={e => setOpPermissions({ ...opPermissions, canEditTypography: e.target.checked })}
                    className="w-4 h-4 accent-emerald-600 rounded"
                  />
                </label>

                {/* 5. canManageUsers */}
                <label className="flex items-center justify-between p-1.5 hover:bg-white rounded-lg transition cursor-pointer">
                  <span className="text-xs font-bold text-slate-700">إدارة المستخدمين والصلاحيات</span>
                  <input 
                    type="checkbox"
                    checked={opPermissions.canManageUsers}
                    onChange={e => setOpPermissions({ ...opPermissions, canManageUsers: e.target.checked })}
                    className="w-4 h-4 accent-emerald-600 rounded"
                  />
                </label>

                {/* 6. canViewLogs */}
                <label className="flex items-center justify-between p-1.5 hover:bg-white rounded-lg transition cursor-pointer">
                  <span className="text-xs font-bold text-slate-700">عرض سجل التعديلات</span>
                  <input 
                    type="checkbox"
                    checked={opPermissions.canViewLogs}
                    onChange={e => setOpPermissions({ ...opPermissions, canViewLogs: e.target.checked })}
                    className="w-4 h-4 accent-emerald-600 rounded"
                  />
                </label>

                {/* Presets */}
                <div className="pt-2 border-t border-slate-200 flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setOpPermissions({
                        canEditUsd: true,
                        canEditCurrencies: false,
                        canEditShopInfo: false,
                        canEditTypography: false,
                        canManageUsers: false,
                        canViewLogs: true
                      });
                    }}
                    className="flex-1 py-1 bg-white border border-slate-200 rounded-md text-[9px] font-black text-slate-600 hover:bg-slate-100"
                  >
                    دولار فقط
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOpPermissions({
                        canEditUsd: true,
                        canEditCurrencies: true,
                        canEditShopInfo: false,
                        canEditTypography: false,
                        canManageUsers: false,
                        canViewLogs: true
                      });
                    }}
                    className="flex-1 py-1 bg-white border border-slate-200 rounded-md text-[9px] font-black text-slate-600 hover:bg-slate-100"
                  >
                    جميع الأسعار
                  </button>
                </div>

              </div>
            ) : (
              <div className="p-3 bg-purple-50 border border-purple-200 rounded-xl text-center text-xs font-bold text-purple-900">
                ✅ المدير العام يمتلك حق الوصول وإجراء جميع العمليات والصلاحيات بالكامل.
              </div>
            )}

            {/* Action Buttons */}
            <div className="space-y-2 pt-1">
              <button 
                type="button"
                onClick={handleSaveUserOperations}
                className="fin-btn-gold w-full py-2.5 rounded-xl font-black text-xs transition flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Check className="w-4 h-4" />
                <span>حفظ التعديلات والصلاحيات</span>
              </button>

              <div className="flex items-center gap-2">
                <button 
                  type="button"
                  onClick={() => handleDeleteUser(operatingUser)}
                  className={`flex-1 py-2 rounded-xl font-black text-[11px] border transition active:scale-98 flex items-center justify-center gap-1 cursor-pointer ${
                    confirmDeleteUserId === operatingUser.id
                      ? 'bg-rose-600 text-white border-rose-700'
                      : 'bg-rose-50 hover:bg-rose-100 text-rose-700 border-rose-200'
                  }`}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{confirmDeleteUserId === operatingUser.id ? 'اضغط لتأكيد الحذف' : 'حذف المستخدم'}</span>
                </button>
                <button 
                  type="button"
                  onClick={() => setOperatingUser(null)}
                  className="px-4 py-2 bg-slate-100 text-slate-700 hover:bg-slate-200 rounded-xl font-bold text-[11px] cursor-pointer"
                >
                  إلغاء
                </button>
              </div>
            </div>

          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 6. BRANCH SELECTOR MODAL (اختيار وتبديل الفرع في تطبيق الموبايل)            */}
      {/* ========================================================================= */}
      {isBranchSelectorModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-t-3xl sm:rounded-3xl p-5 w-full max-w-md border border-slate-200 shadow-2xl space-y-4 max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between border-b pb-3">
              <div className="flex items-center gap-2">
                <div className="w-9 h-9 rounded-xl bg-emerald-100 text-[#004d2e] flex items-center justify-center">
                  <Building2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-slate-900">اختيار وتغيير الفرع</h3>
                  <p className="text-[10px] text-slate-500 font-bold">الفرع المحدّد حالياً: {activeBranchName}</p>
                </div>
              </div>
              <button 
                type="button"
                onClick={() => setIsBranchSelectorModalOpen(false)} 
                className="p-1 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-2 py-1">
              {branchesList.map((branch) => {
                const isCurrent = (branch.slug || 'main') === (activeBranch || 'main');
                return (
                  <button
                    key={branch.slug}
                    type="button"
                    onClick={() => {
                      onSwitchBranch(branch.slug);
                      setIsBranchSelectorModalOpen(false);
                    }}
                    className={`w-full p-3.5 rounded-2xl border text-right transition flex items-center justify-between gap-3 cursor-pointer ${
                      isCurrent 
                        ? 'bg-emerald-50 border-emerald-500 shadow-xs ring-1 ring-emerald-400' 
                        : 'bg-white hover:bg-slate-50 border-slate-200'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                        isCurrent ? 'bg-emerald-600 text-white shadow-xs' : 'bg-slate-100 text-slate-600'
                      }`}>
                        <Building2 className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-black text-slate-900 truncate">{branch.name}</span>
                          {isCurrent && (
                            <span className="text-[9px] bg-emerald-600 text-white font-black px-1.5 py-0.5 rounded-md">
                              النشط حالياً
                            </span>
                          )}
                        </div>
                        {branch.subtitle && (
                          <div className="text-[10px] text-slate-400 truncate mt-0.5">{branch.subtitle}</div>
                        )}
                      </div>
                    </div>
                    {isCurrent ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                    ) : (
                      <ChevronLeft className="w-4 h-4 text-slate-400 shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>

            <div className="pt-2 border-t border-slate-100 flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setIsBranchSelectorModalOpen(false);
                  setCurrentScreen('companies');
                }}
                className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-700 py-2.5 rounded-xl font-bold text-xs transition flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>إدارة وإضافة الفروع</span>
              </button>
            </div>
          </div>
        </div>
      )}

      </div>
    </div>
  );
};
