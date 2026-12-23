import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import {
  UsdRateData,
  CurrencyItem,
  ShopInfo,
  ThemeMode,
  PriceHistoryLog,
  AppUser,
  CommercialAdItem,
} from './types';
import {
  initialUsdData,
  initialShopInfo,
  initialCurrencies,
  initialUsers,
} from './data/defaultData';
import { loadSavedData, saveLocalData, getCurrentTimeArabic } from './utils/formatters';
import {
  fetchServerState,
  saveServerState,
  subscribeToServerUpdates,
  AppServerState,
  getActiveBranch,
  setActiveBranchStorage,
} from './utils/api';
import { ControlPanel } from './components/ControlPanel';
import { MobileAppView } from './components/MobileAppView';
import { CurrencyConverterModal } from './components/CurrencyConverterModal';
import { PosterExportModal } from './components/PosterExportModal';
import { ExternalLinksModal } from './components/ExternalLinksModal';
import { TvLiveDisplayBoard } from './components/TvLiveDisplayBoard';
import { FullscreenAdPlayer } from './components/FullscreenAdPlayer';
import { playUsdRateChangeAlert } from './utils/audioAlert';
import { useDeviceDetector, isTvApk } from './utils/deviceDetector';
import { preloadCommercialAds } from './utils/adMediaCache';
import { GlobalSystemSettingsService } from '../../services/globalSystemSettings';
import { SystemUser } from '../../types';
import { CheckCircle2, AlertCircle, ArrowRight } from 'lucide-react';

import { hasUnifiedPermission } from '../../services/unifiedPermissions';

export type RateDisplaySectionTab =
  | 'screen'
  | 'usd'
  | 'currencies'
  | 'shop'
  | 'typography'
  | 'ads'
  | 'companies'
  | 'logs'
  | 'links'
  | 'settings';

const SYNC_CHANNEL_NAME = 'iraq_currency_exchange_sync_channel';

interface RateDisplayModuleProps {
  mode: 'display' | 'control';
  initialTab?: RateDisplaySectionTab;
  hideTopHeader?: boolean;
  archiveUser?: SystemUser | null;
  onExitStandaloneDisplay?: () => void;
  onNavigateSettings?: () => void;
  onNavigateUnifiedSection?: (sectionId: string) => void;
}

export const RateDisplayModule: React.FC<RateDisplayModuleProps> = ({
  mode,
  initialTab,
  hideTopHeader = true,
  archiveUser,
  onExitStandaloneDisplay,
  onNavigateUnifiedSection,
}) => {
  const [viewMode, setViewMode] = useState<'admin-panel' | 'display-main'>(() =>
    mode === 'display' || initialTab === 'screen' ? 'display-main' : 'admin-panel'
  );

  useEffect(() => {
    setViewMode(mode === 'display' || initialTab === 'screen' ? 'display-main' : 'admin-panel');
  }, [mode, initialTab]);

  const [usdData, setUsdData] = useState<UsdRateData>(() =>
    loadSavedData('usd_data_v60', initialUsdData)
  );
  const [currencies, setCurrencies] = useState<CurrencyItem[]>(() =>
    loadSavedData('currencies_data_v60', initialCurrencies)
  );
  const [shopInfo, setShopInfo] = useState<ShopInfo>(() => {
    const saved = loadSavedData('shop_info_v60', initialShopInfo);
    const gs = GlobalSystemSettingsService.getSettings();
    return {
      ...initialShopInfo,
      ...saved,
      name:
        saved.name && saved.name !== initialShopInfo.name
          ? saved.name
          : gs.companyName || saved.name || initialShopInfo.name,
      phone: saved.phone || gs.companyPhone || '',
      location: saved.location || gs.companyAddress || '',
      logoImageUrl: saved.logoImageUrl || gs.companyLogo || '',
      customDomain:
        saved.customDomain ||
        (gs.primaryDomain && gs.primaryDomain !== 'localhost' ? gs.primaryDomain : ''),
      serverPort: saved.serverPort || gs.serverPort,
      enableHttps: Boolean(saved.enableHttps ?? gs.sslEnabled),
    };
  });
  const [themeMode, setThemeMode] = useState<ThemeMode>(() =>
    loadSavedData('theme_mode_v60', 'modern-light')
  );
  const [historyLogs, setHistoryLogs] = useState<PriceHistoryLog[]>([
    {
      id: '1',
      timestamp: getCurrentTimeArabic(),
      title: 'افتتاح البورصة',
      detail: 'تم بدء شاشة عرض أسعار الصرف بنجاح.',
    },
  ]);

  const [users, setUsers] = useState<AppUser[]>(initialUsers);
  const mappedCurrentUser: AppUser = useMemo(() => {
    const isAdminRole = !archiveUser || archiveUser.role === 'admin';
    return {
      id: archiveUser?.id || 'unified-admin',
      username: archiveUser?.username || 'admin',
      fullName: archiveUser?.displayName || 'المدير العام',
      password: '',
      role: isAdminRole ? 'admin' : 'custom',
      createdAt: new Date().toISOString(),
      permissions: {
        canEditUsd: isAdminRole || hasUnifiedPermission(archiveUser, 'rate_usd', 'edit') || hasUnifiedPermission(archiveUser, 'rate_usd', 'view'),
        canEditCurrencies: isAdminRole || hasUnifiedPermission(archiveUser, 'rate_currencies', 'edit') || hasUnifiedPermission(archiveUser, 'rate_currencies', 'view'),
        canEditShopInfo: isAdminRole || hasUnifiedPermission(archiveUser, 'settings', 'edit') || hasUnifiedPermission(archiveUser, 'rate_ads', 'edit') || hasUnifiedPermission(archiveUser, 'rate_display', 'edit'),
        canEditTypography: isAdminRole || hasUnifiedPermission(archiveUser, 'settings', 'edit') || hasUnifiedPermission(archiveUser, 'rate_display', 'edit'),
        canManageUsers: isAdminRole,
        canViewLogs: isAdminRole || hasUnifiedPermission(archiveUser, 'rate_logs', 'view') || hasUnifiedPermission(archiveUser, 'rate_display', 'view'),
      },
    };
  }, [archiveUser]);

  const [activeBranch, setActiveBranch] = useState<string>(() => getActiveBranch());
  const [isCalculatorOpen, setIsCalculatorOpen] = useState<boolean>(false);
  const [isPosterOpen, setIsPosterOpen] = useState<boolean>(false);
  const [isExternalLinksOpen, setIsExternalLinksOpen] = useState<boolean>(false);
  const [isFullScreen, setIsFullScreen] = useState<boolean>(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const deviceInfo = useDeviceDetector();
  const [adminLayoutOverride, setAdminLayoutOverride] = useState<'auto' | 'mobile' | 'desktop'>('auto');
  const isMobileLayout =
    adminLayoutOverride === 'auto' ? deviceInfo.isMobile : adminLayoutOverride === 'mobile';

  const activeBranchRef = useRef<string>(activeBranch);
  const branchVersionsRef = useRef<Record<string, number>>({});
  const branchLastSavedTsRef = useRef<Record<string, number>>({});
  const branchAppliedSigRef = useRef<Record<string, string>>({});
  const isSavingRef = useRef<boolean>(false);
  const activeSaveCountRef = useRef<number>(0);
  const saveQueueRef = useRef<Promise<any>>(Promise.resolve());
  const saveCooldownTimerRef = useRef<any>(null);
  const hasPendingAdminEditsRef = useRef<boolean>(false);
  const isAdPlayingRef = useRef<boolean>(false);
  const lastUsdRateRef = useRef<{ buy100: number; sell100: number } | null>(null);
  const viewModeRef = useRef<'admin-panel' | 'display-main'>(viewMode);
  const usdDataRef = useRef<UsdRateData>(usdData);
  const currenciesRef = useRef<CurrencyItem[]>(currencies);
  const shopInfoRef = useRef<ShopInfo>(shopInfo);
  const historyLogsRef = useRef<PriceHistoryLog[]>(historyLogs);
  const usersRef = useRef<AppUser[]>(users);

  useEffect(() => { usdDataRef.current = usdData; }, [usdData]);
  useEffect(() => { currenciesRef.current = currencies; }, [currencies]);
  useEffect(() => { shopInfoRef.current = shopInfo; }, [shopInfo]);
  useEffect(() => { historyLogsRef.current = historyLogs; }, [historyLogs]);
  useEffect(() => { usersRef.current = users; }, [users]);
  useEffect(() => { activeBranchRef.current = activeBranch; }, [activeBranch]);
  useEffect(() => {
    viewModeRef.current = viewMode;
    if (typeof window !== 'undefined') {
      (window as any).__IS_DISPLAY_SCREEN__ = viewMode === 'display-main';
      (window as any).__IS_CONTROL_PANEL__ = viewMode === 'admin-panel';
    }
  }, [viewMode]);

  // Commercial Fullscreen Ads (TV APK Takeover or manual admin preview)
  const [isAdPlaying, setIsAdPlaying] = useState<boolean>(false);
  const [currentAdIndex, setCurrentAdIndex] = useState<number>(0);
  const [activeCommercialAd, setActiveCommercialAd] = useState<CommercialAdItem | null>(null);
  const [previewAd, setPreviewAd] = useState<CommercialAdItem | null>(null);

  const adsConfigKey = useMemo(() => {
    const cfg = shopInfo?.adsConfig;
    if (!cfg) return '';
    return JSON.stringify({
      enabled: cfg.enabled,
      intervalMinutes: cfg.intervalMinutes,
      intervalSeconds: cfg.intervalSeconds,
      playOrder: cfg.playOrder,
      startAfterSaveDelaySeconds: cfg.startAfterSaveDelaySeconds,
      adsUpdatedAt: cfg.adsUpdatedAt,
      ads: (cfg.ads || []).map((a) => ({ id: a.id, url: a.url, enabled: a.enabled, durationSeconds: a.durationSeconds })),
    });
  }, [shopInfo?.adsConfig]);

  const latestAdsConfigRef = useRef(shopInfo?.adsConfig);
  useEffect(() => {
    latestAdsConfigRef.current = shopInfo?.adsConfig;
    if (shopInfo?.adsConfig?.ads) {
      preloadCommercialAds(shopInfo.adsConfig.ads);
    }
  }, [shopInfo?.adsConfig]);

  useEffect(() => {
    if (viewMode !== 'display-main' || !isTvApk()) {
      setIsAdPlaying(false);
      return;
    }
    const adsConfig = latestAdsConfigRef.current;
    if (!adsConfig || !adsConfig.enabled) {
      setIsAdPlaying(false);
      return;
    }
    const validAds = (adsConfig.ads || []).filter((ad) => ad.enabled && ad.url && ad.url.trim().length > 0);
    if (validAds.length === 0 || isAdPlaying) return;

    const triggerAd = () => {
      const chosenAd =
        adsConfig.playOrder === 'random'
          ? validAds[Math.floor(Math.random() * validAds.length)]
          : validAds[currentAdIndex % validAds.length];
      setActiveCommercialAd(chosenAd);
      setIsAdPlaying(true);
    };

    const intervalSec =
      (adsConfig.intervalMinutes ? adsConfig.intervalMinutes * 60 : 0) || adsConfig.intervalSeconds || 600;
    const adTimer = setTimeout(triggerAd, Math.max(5, intervalSec) * 1000);
    return () => clearTimeout(adTimer);
  }, [viewMode, adsConfigKey, isAdPlaying, currentAdIndex]);

  const handleAdCompleted = useCallback(() => {
    setIsAdPlaying(false);
    setActiveCommercialAd(null);
    setPreviewAd(null);
    setCurrentAdIndex((prev) => prev + 1);
  }, []);

  useEffect(() => {
    isAdPlayingRef.current = isAdPlaying || Boolean(previewAd);
  }, [isAdPlaying, previewAd]);

  const showToast = useCallback((message: any) => {
    const text =
      typeof message === 'string'
        ? message
        : 'تم حفظ وتحديث الأسعار وبثها فورياً لشاشة العرض';
    setToastMsg(text);
    setTimeout(() => {
      setToastMsg(null);
    }, 3200);
  }, []);

  const applyServerState = useCallback(
    (serverState: AppServerState, options?: { force?: boolean; branch?: string }) => {
      if (!serverState) return;
      if (!options?.force && (isSavingRef.current || hasPendingAdminEditsRef.current)) return;

      const branchKey = options?.branch || activeBranchRef.current || 'main';
      const stateSig = `${serverState.version || 0}_${serverState.lastUpdatedTimestamp || 0}_${serverState.shopInfo?.adsConfig?.adsUpdatedAt || 0}`;
      if (!options?.force && branchAppliedSigRef.current[branchKey] === stateSig) return;

      const isUserTypingNow =
        !options?.force &&
        typeof document !== 'undefined' &&
        document.activeElement &&
        ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName);
      if (isUserTypingNow) return;

      if (serverState.version) branchVersionsRef.current[branchKey] = serverState.version;
      if (serverState.lastUpdatedTimestamp) {
        branchLastSavedTsRef.current[branchKey] = Math.max(
          branchLastSavedTsRef.current[branchKey] || 0,
          serverState.lastUpdatedTimestamp
        );
      }
      branchAppliedSigRef.current[branchKey] = stateSig;

      if (serverState.usdData && typeof serverState.usdData === 'object') {
        const newBuy = Number(serverState.usdData.buy100);
        const newSell = Number(serverState.usdData.sell100);
        if (!options?.force && lastUsdRateRef.current !== null) {
          const oldBuy = lastUsdRateRef.current.buy100;
          const oldSell = lastUsdRateRef.current.sell100;
          const isUsdChanged =
            (oldBuy > 0 && newBuy > 0 && oldBuy !== newBuy) ||
            (oldSell > 0 && newSell > 0 && oldSell !== newSell);
          if (isUsdChanged && viewModeRef.current === 'display-main') {
            playUsdRateChangeAlert();
          }
        }
        if (newBuy > 0 || newSell > 0) {
          lastUsdRateRef.current = { buy100: newBuy, sell100: newSell };
        }
        usdDataRef.current = serverState.usdData;
        setUsdData(serverState.usdData);
        saveLocalData('usd_data_v60', usdDataRef.current);
      }
      if (Array.isArray(serverState.currencies)) {
        currenciesRef.current = serverState.currencies;
        setCurrencies(serverState.currencies);
        saveLocalData('currencies_data_v60', currenciesRef.current);
      }
      if (serverState.shopInfo && typeof serverState.shopInfo === 'object') {
        const gs = GlobalSystemSettingsService.getSettings();
        const mergedShop = {
          ...initialShopInfo,
          ...serverState.shopInfo,
          name: gs.companyName || serverState.shopInfo.name || initialShopInfo.name,
          phone: gs.companyPhone || serverState.shopInfo.phone || '',
          location: gs.companyAddress || serverState.shopInfo.location || '',
          logoImageUrl: gs.companyLogo || serverState.shopInfo.logoImageUrl || '',
          showTicker:
            serverState.shopInfo.showTicker !== undefined ? serverState.shopInfo.showTicker : true,
        };
        shopInfoRef.current = mergedShop;
        setShopInfo(mergedShop);
        saveLocalData('shop_info_v60', mergedShop);
      }
      if (Array.isArray(serverState.historyLogs)) {
        historyLogsRef.current = serverState.historyLogs;
        setHistoryLogs(serverState.historyLogs);
      }
      if (Array.isArray(serverState.users) && serverState.users.length > 0) {
        usersRef.current = serverState.users;
        setUsers(serverState.users);
      }
    },
    []
  );

  const syncFromServer = useCallback(
    async (branchToSync?: string) => {
      try {
        const slug = branchToSync || activeBranchRef.current;
        const serverState = await fetchServerState(slug);
        if (serverState) {
          applyServerState(serverState, { branch: slug });
        }
      } catch {}
    },
    [applyServerState]
  );

  const handleBranchSwitch = useCallback(
    async (slug: string) => {
      const clean = setActiveBranchStorage(slug);
      setActiveBranch(clean);
      activeBranchRef.current = clean;
      try {
        const branchState = await fetchServerState(clean);
        if (branchState) {
          applyServerState(branchState, { force: true, branch: clean });
          showToast(`تم التبديل إلى ${branchState.shopInfo?.name || clean} بنجاح ✅`);
        }
      } catch {}
    },
    [applyServerState, showToast]
  );

  const broadcastSyncUpdate = (
    newUsd: UsdRateData,
    newCurrencies: CurrencyItem[],
    newShop: ShopInfo,
    newLogs: PriceHistoryLog[],
    branchSlugOverride?: string
  ) => {
    try {
      if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
        const channel = new BroadcastChannel(SYNC_CHANNEL_NAME);
        channel.postMessage({
          type: 'RATES_UPDATED',
          payload: {
            branch: branchSlugOverride || activeBranchRef.current || 'main',
            usd: newUsd,
            currencies: newCurrencies,
            shop: newShop,
            logs: newLogs,
            time: getCurrentTimeArabic(),
          },
        });
        channel.close();
      }
    } catch {}
  };

  const handleUpdateUsers = useCallback(
    (newUsers: AppUser[], skipServerSave: boolean = false) => {
      usersRef.current = newUsers;
      setUsers(newUsers);
      if (!skipServerSave) {
        const currentBranch = activeBranchRef.current || 'main';
        saveServerState(
          {
            usdData: usdDataRef.current,
            currencies: currenciesRef.current,
            shopInfo: shopInfoRef.current,
            historyLogs: historyLogsRef.current,
            users: newUsers,
          },
          currentBranch
        ).catch(() => {});
      }
    },
    []
  );

  const handleSaveSuccess = useCallback(
    async (
      customMsg?: any,
      dataOverride?: {
        usdData?: UsdRateData;
        currencies?: CurrencyItem[];
        shopInfo?: ShopInfo;
        historyLogs?: PriceHistoryLog[];
        users?: AppUser[];
      }
    ) => {
      if (saveCooldownTimerRef.current) {
        clearTimeout(saveCooldownTimerRef.current);
        saveCooldownTimerRef.current = null;
      }
      activeSaveCountRef.current += 1;
      isSavingRef.current = true;

      const nextUsd = dataOverride?.usdData !== undefined ? dataOverride.usdData : usdDataRef.current;
      const nextCurrencies =
        dataOverride?.currencies !== undefined ? dataOverride.currencies : currenciesRef.current;
      const nextShop = dataOverride?.shopInfo !== undefined ? dataOverride.shopInfo : shopInfoRef.current;
      const nextLogs =
        dataOverride?.historyLogs !== undefined ? dataOverride.historyLogs : historyLogsRef.current;
      const nextUsers = dataOverride?.users !== undefined ? dataOverride.users : usersRef.current;

      usdDataRef.current = nextUsd;
      currenciesRef.current = nextCurrencies;
      shopInfoRef.current = nextShop;
      historyLogsRef.current = nextLogs;
      usersRef.current = nextUsers;

      if (dataOverride?.usdData !== undefined) setUsdData(nextUsd);
      if (dataOverride?.currencies !== undefined) setCurrencies(nextCurrencies);
      if (dataOverride?.shopInfo !== undefined) setShopInfo(nextShop);
      if (dataOverride?.historyLogs !== undefined) setHistoryLogs(nextLogs);
      if (dataOverride?.users !== undefined) setUsers(nextUsers);

      const currentBranch = activeBranchRef.current || 'main';
      const saveTimestamp = Date.now();

      const executeServerSave = async () => {
        try {
          const result = await saveServerState(
            {
              usdData: nextUsd,
              currencies: nextCurrencies,
              shopInfo: nextShop,
              historyLogs: nextLogs,
              users: nextUsers,
              lastUpdatedTimestamp: saveTimestamp,
            },
            currentBranch
          );
          if (!result.success) throw new Error(result.error || 'فشل الحفظ في السيرفر المركزي');
          if (result.version) {
            branchVersionsRef.current[currentBranch] = Math.max(
              branchVersionsRef.current[currentBranch] || 0,
              result.version
            );
          }
          const confirmedTs = result.lastUpdatedTimestamp || saveTimestamp;
          branchLastSavedTsRef.current[currentBranch] = Math.max(
            branchLastSavedTsRef.current[currentBranch] || 0,
            confirmedTs
          );
          const adsTs = result.state?.shopInfo?.adsConfig?.adsUpdatedAt ?? nextShop?.adsConfig?.adsUpdatedAt ?? 0;
          branchAppliedSigRef.current[currentBranch] = `${result.version || 0}_${confirmedTs}_${adsTs}`;
          saveLocalData('usd_data_v60', nextUsd);
          saveLocalData('currencies_data_v60', nextCurrencies);
          saveLocalData('shop_info_v60', nextShop);
          saveLocalData('history_logs_v60', nextLogs);
          broadcastSyncUpdate(nextUsd, nextCurrencies, nextShop, nextLogs, currentBranch);
          const msgText =
            typeof customMsg === 'string'
              ? customMsg
              : `تم حفظ وتحديث السيرفر المركزي وشاشات العرض بنجاح (v${result.version || ''}) ✅`;
          showToast(msgText);
          return result;
        } catch (err: any) {
          showToast(err?.message || 'تعذر الاتصال بالسيرفر المركزي لحفظ التعديلات ❌');
          throw err;
        } finally {
          activeSaveCountRef.current = Math.max(0, activeSaveCountRef.current - 1);
          if (activeSaveCountRef.current === 0) {
            saveCooldownTimerRef.current = setTimeout(() => {
              if (activeSaveCountRef.current === 0) isSavingRef.current = false;
              saveCooldownTimerRef.current = null;
            }, 800);
          }
        }
      };

      const queuedSave = saveQueueRef.current.then(executeServerSave, executeServerSave);
      saveQueueRef.current = queuedSave.catch(() => undefined);
      return await queuedSave;
    },
    [showToast]
  );

  useEffect(() => {
    saveLocalData('theme_mode_v60', themeMode);
  }, [themeMode]);

  // Sync unified single company identity from GlobalSystemSettings
  useEffect(() => {
    const applyUnifiedCompany = (gs: ReturnType<typeof GlobalSystemSettingsService.getSettings>) => {
      if (!gs.companyName && !gs.companyPhone && !gs.companyAddress && !gs.companyLogo) return;
      const nextShop: ShopInfo = {
        ...shopInfoRef.current,
        name: gs.companyName || shopInfoRef.current.name,
        phone: gs.companyPhone || shopInfoRef.current.phone,
        location: gs.companyAddress || shopInfoRef.current.location,
        logoImageUrl: gs.companyLogo || shopInfoRef.current.logoImageUrl,
      };
      shopInfoRef.current = nextShop;
      setShopInfo(nextShop);
    };
    void GlobalSystemSettingsService.load().then(applyUnifiedCompany);
    return GlobalSystemSettingsService.subscribe(applyUnifiedCompany);
  }, []);

  // Real-time SSE + BroadcastChannel + Periodic polling sync
  useEffect(() => {
    syncFromServer(activeBranch);
    const unsubscribeSse = subscribeToServerUpdates(
      (incomingState) => applyServerState(incomingState, { branch: activeBranch }),
      (status) => {
        if (status === 'connected') syncFromServer(activeBranch);
      },
      activeBranch
    );

    const handleBranchChangeEvent = (e: any) => {
      if (e.detail?.branch && e.detail.branch !== activeBranchRef.current) {
        handleBranchSwitch(e.detail.branch);
      }
    };
    window.addEventListener('ataa-branch-change', handleBranchChangeEvent);

    let channel: BroadcastChannel | null = null;
    try {
      if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
        channel = new BroadcastChannel(SYNC_CHANNEL_NAME);
        channel.onmessage = (event) => {
          if (event.data?.type === 'RATES_UPDATED' && event.data.payload) {
            if (isSavingRef.current || hasPendingAdminEditsRef.current) return;
            const { branch: payloadBranch, usd, currencies: newCurr, shop, logs } = event.data.payload;
            const currentActive = activeBranchRef.current || 'main';
            if ((payloadBranch || 'main') !== currentActive) return;
            if (usd) {
              usdDataRef.current = usd;
              setUsdData(usd);
            }
            if (newCurr) {
              currenciesRef.current = newCurr;
              setCurrencies(newCurr);
            }
            if (shop) {
              const merged = { ...initialShopInfo, ...shop };
              shopInfoRef.current = merged;
              setShopInfo(merged);
            }
            if (logs) {
              historyLogsRef.current = logs;
              setHistoryLogs(logs);
            }
          }
        };
      }
    } catch {}

    const livePollingInterval = setInterval(() => {
      if (!isSavingRef.current && !isAdPlayingRef.current) {
        syncFromServer(activeBranch);
      }
    }, 10000);

    return () => {
      unsubscribeSse();
      clearInterval(livePollingInterval);
      channel?.close();
      window.removeEventListener('ataa-branch-change', handleBranchChangeEvent);
    };
  }, [activeBranch, handleBranchSwitch, syncFromServer, applyServerState]);

  const addHistoryLog = (title: string, detail: string) => {
    const newLog: PriceHistoryLog = {
      id: Date.now().toString(),
      timestamp: getCurrentTimeArabic(),
      title,
      detail,
    };
    setHistoryLogs((prev) => [newLog, ...prev.slice(0, 49)]);
  };

  const handleResetDefaults = () => {
    void handleSaveSuccess('تمت استعادة الإعدادات والأسعار الافتراضية', {
      usdData: initialUsdData,
      currencies: initialCurrencies,
      shopInfo: initialShopInfo,
      historyLogs: [
        {
          id: Date.now().toString(),
          timestamp: getCurrentTimeArabic(),
          title: 'استعادة الافتراضي',
          detail: 'تمت استعادة جميع الأسعار والإعدادات الافتراضية.',
        },
      ],
    });
  };

  const toggleFullScreen = useCallback(() => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
      setIsFullScreen(true);
    } else {
      document.exitFullscreen?.().catch(() => {});
      setIsFullScreen(false);
    }
  }, []);

  const handleTvThemeChange = useCallback(
    (newTheme: 'sky' | 'black' | 'white') => {
      const nextShop = { ...shopInfoRef.current, theme: newTheme };
      shopInfoRef.current = nextShop;
      setShopInfo(nextShop);
      void handleSaveSuccess('تم تطبيق الثيم وحفظه بنجاح', { shopInfo: nextShop });
    },
    [handleSaveSuccess]
  );

  const handleRequestAdminAccess = useCallback(() => {
    if (mode === 'display') {
      if (onExitStandaloneDisplay) {
        onExitStandaloneDisplay();
      } else {
        window.history.pushState({}, '', '/');
        window.location.reload();
      }
    } else if (onNavigateUnifiedSection && initialTab === 'screen') {
      onNavigateUnifiedSection('rate_display:currencies');
    } else {
      setViewMode('admin-panel');
    }
  }, [mode, onExitStandaloneDisplay, onNavigateUnifiedSection, initialTab]);

  return (
    <div
      dir="rtl"
      lang="ar"
      className={
        mode === 'display'
          ? 'w-full h-[100dvh] overflow-hidden relative bg-[#040814]'
          : 'fin-theme w-full flex-1 min-h-0 h-[calc(100dvh-54px)] overflow-hidden relative bg-gradient-to-br from-[#192a34] via-[#0e171e] to-[#070c10] text-slate-100'
      }
    >
      {toastMsg && (() => {
        const lower = toastMsg.toLowerCase();
        const isError =
          toastMsg.includes('فشل') ||
          toastMsg.includes('تعذر') ||
          toastMsg.includes('خطأ') ||
          toastMsg.includes('❌') ||
          lower.includes('error') ||
          lower.includes('failed');
        return (
          <div
            className={`fixed top-4 left-1/2 -translate-x-1/2 z-[120] ${
              isError
                ? 'bg-gradient-to-b from-[#dc2626] to-[#991b1b] border-[#fecaca]'
                : 'bg-gradient-to-b from-[#233845] to-[#0c141a] border-[#00d2be]'
            } text-white px-5 py-2.5 rounded-2xl shadow-2xl font-bold text-xs sm:text-sm flex items-center gap-2 border-2`}
          >
            {isError ? (
              <AlertCircle className="w-4 h-4 text-rose-200 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-[#2ee6d5] shrink-0" />
            )}
            <span>{toastMsg}</span>
          </div>
        );
      })()}

      {viewMode === 'admin-panel' ? (
        <div className="w-full h-full flex flex-col font-fam-cairo overflow-hidden bg-transparent">
          {isMobileLayout ? (
            <MobileAppView
              usdData={usdData}
              setUsdData={setUsdData}
              currencies={currencies}
              setCurrencies={setCurrencies}
              shopInfo={shopInfo}
              setShopInfo={setShopInfo}
              onSaveSuccess={handleSaveSuccess}
              onResetDefaults={handleResetDefaults}
              addHistoryLog={addHistoryLog}
              onBackToDisplay={() =>
                onNavigateUnifiedSection
                  ? onNavigateUnifiedSection('rate_display:screen')
                  : setViewMode('display-main')
              }
              historyLogs={historyLogs}
              onOpenCalculator={() => setIsCalculatorOpen(true)}
              onOpenPoster={() => setIsPosterOpen(true)}
              currentUser={mappedCurrentUser}
              onLogout={() => setViewMode('display-main')}
              users={users}
              setUsers={(nextList) => handleUpdateUsers(nextList, true)}
              themeMode={themeMode}
              setThemeMode={setThemeMode}
              activeBranch={activeBranch}
              onSwitchBranch={handleBranchSwitch}
              onToggleDesktopMode={() => setAdminLayoutOverride('desktop')}
              onPreviewAd={(ad) => setPreviewAd(ad)}
              onDirtyStateChange={(dirty) => {
                hasPendingAdminEditsRef.current = dirty;
              }}
              initialScreen={
                initialTab && initialTab !== 'screen' && initialTab !== 'settings'
                  ? (initialTab as any)
                  : 'usd'
              }
              hideTopHeader={hideTopHeader}
            />
          ) : (
            <ControlPanel
              usdData={usdData}
              setUsdData={setUsdData}
              currencies={currencies}
              setCurrencies={setCurrencies}
              shopInfo={shopInfo}
              setShopInfo={setShopInfo}
              onSaveSuccess={handleSaveSuccess}
              onResetDefaults={handleResetDefaults}
              addHistoryLog={addHistoryLog}
              onBackToDisplay={() =>
                onNavigateUnifiedSection
                  ? onNavigateUnifiedSection('rate_display:screen')
                  : setViewMode('display-main')
              }
              historyLogs={historyLogs}
              onOpenCalculator={() => setIsCalculatorOpen(true)}
              onOpenPoster={() => setIsPosterOpen(true)}
              currentUser={mappedCurrentUser}
              onLogout={() => setViewMode('display-main')}
              users={users}
              setUsers={(nextList) => handleUpdateUsers(nextList, true)}
              themeMode={themeMode}
              setThemeMode={setThemeMode}
              activeBranch={activeBranch}
              onSwitchBranch={handleBranchSwitch}
              onPreviewAd={(ad) => setPreviewAd(ad)}
              onDirtyStateChange={(dirty) => {
                hasPendingAdminEditsRef.current = dirty;
              }}
              initialTab={
                initialTab && initialTab !== 'screen'
                  ? initialTab === 'usd'
                    ? 'currencies'
                    : initialTab
                  : 'currencies'
              }
              hideTopHeader={hideTopHeader}
              onBackToUnifiedHome={() => onNavigateUnifiedSection?.('home')}
            />
          )}
        </div>
      ) : (
        <div className={`w-full h-full relative ${(isAdPlaying || Boolean(previewAd)) ? 'hidden' : 'block'}`}>
          {mode === 'control' && (
            <button
              type="button"
              onClick={() =>
                onNavigateUnifiedSection
                  ? onNavigateUnifiedSection('rate_display:currencies')
                  : setViewMode('admin-panel')
              }
              className="fixed bottom-4 left-4 z-50 px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs shadow-xl flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowRight className="w-4 h-4" />
              <span>العودة لتحرير الأسعار</span>
            </button>
          )}
          <TvLiveDisplayBoard
            usdData={usdData}
            currencies={currencies}
            shopInfo={shopInfo}
            onRequestAdminAccess={handleRequestAdminAccess}
            isFullScreen={isFullScreen}
            toggleFullScreen={toggleFullScreen}
            refreshSecondsLeft={30}
            onManualRefresh={() => void syncFromServer(activeBranchRef.current)}
            activeBranch={activeBranch}
            onSwitchBranch={handleBranchSwitch}
            onThemeChange={handleTvThemeChange}
          />
        </div>
      )}

      {(isAdPlaying || previewAd) && (previewAd || activeCommercialAd) && (
        <FullscreenAdPlayer
          ad={previewAd || activeCommercialAd!}
          onAdCompleted={handleAdCompleted}
          allowManualDismiss={Boolean(previewAd)}
        />
      )}

      <CurrencyConverterModal
        isOpen={isCalculatorOpen}
        onClose={() => setIsCalculatorOpen(false)}
        usdData={usdData}
        currencies={currencies}
      />

      <PosterExportModal
        isOpen={isPosterOpen}
        onClose={() => setIsPosterOpen(false)}
        shopInfo={shopInfo}
        usdData={usdData}
        currencies={currencies}
      />

      <ExternalLinksModal
        isOpen={isExternalLinksOpen}
        onClose={() => setIsExternalLinksOpen(false)}
        shopInfo={shopInfo}
        onNavigateToAdmin={() => {
          setIsExternalLinksOpen(false);
          setViewMode('admin-panel');
        }}
      />
    </div>
  );
};

export default RateDisplayModule;
