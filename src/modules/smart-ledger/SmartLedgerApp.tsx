/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { WebSidebar, WebScreenTab } from './components/web/WebSidebar';
import { WebDashboardScreen } from './components/web/screens/WebDashboardScreen';
import { WebAccountsScreen } from './components/web/screens/WebAccountsScreen';
import { WebBankAccountsScreen } from './components/web/screens/WebBankAccountsScreen';
import { WebTransfersScreen } from './components/web/screens/WebTransfersScreen';
import { WebAccountStatementScreen } from './components/web/screens/WebAccountStatementScreen';
import { WebIssueTransferScreen } from './components/web/screens/WebIssueTransferScreen';
import { WebPayoutTransferScreen } from './components/web/screens/WebPayoutTransferScreen';
import { WebDepositWithdrawalScreen } from './components/web/screens/WebDepositWithdrawalScreen';
import { WebDoubleEntryScreen } from './components/web/screens/WebDoubleEntryScreen';
import { WebTrialBalanceScreen } from './components/web/screens/WebTrialBalanceScreen';
import { WebFundTransferScreen } from './components/web/screens/WebFundTransferScreen';
import { WebExchangeScreen } from './components/web/screens/WebExchangeScreen';
import { WebAgentNetworkScreen } from './components/web/screens/WebAgentNetworkScreen';
import { WebCashFlowScreen } from './components/web/screens/WebCashFlowScreen';
import { WebSettingsScreen } from './components/web/screens/WebSettingsScreen';
import { WebTemporaryAccountsScreen } from './components/web/screens/WebTemporaryAccountsScreen';
import { WebCommissionsExpensesScreen } from './components/web/screens/WebCommissionsExpensesScreen';
import { WebClientsDirectoryScreen } from './components/web/screens/WebClientsDirectoryScreen';
import { WebReportDesignerScreen } from './components/web/screens/WebReportDesignerScreen';
import { LoginScreen, AuthSessionUser } from './components/web/LoginScreen';
import { AuthArchiveService } from '../../services/authArchive';
import { GlobalSystemSettingsService } from '../../services/globalSystemSettings';
import { canUserDoAction } from './utils/permissions';
import { buildEntryTimestamp } from './utils/entryDate';
import { SectionActionKey, SystemUser } from '../../types';
import archivalBackdrop from '../../assets/images/archival_office_backdrop_1794988056185.jpg';
import { installSequentialEnterNavigation } from '../../utils/sequentialEnterNavigation';

import { SmartLedgerMobileSimulator } from './components/mobile/SmartLedgerMobileSimulator';
import { ProjectFilesAnalyzer } from './components/ProjectFilesAnalyzer';

import { NewTransactionModal } from './components/web/NewTransactionModal';
import { TransactionReceiptModal } from './components/web/TransactionReceiptModal';
import { ClientActivationModal } from './components/modals/ClientActivationModal';
import { LicenseLockedModal } from './components/modals/LicenseLockedModal';
import { AlertTriangle, Clock, KeyRound, Lock, ShieldCheck, CircleDollarSign, Sun, Moon, LogOut, ArrowRight } from 'lucide-react';

import { 
  INITIAL_ACCOUNTS, 
  INITIAL_TRANSACTIONS, 
  INITIAL_P2P_AGENTS, 
  INITIAL_CURRENCIES,
  SYSTEM_UNPAID_INCOMING_ACCOUNT
} from './data/initialData';
import { 
  AccountItem, 
  TransactionRecord, 
  P2PAgent, 
  CurrencyRate, 
  UploadedProjectFile, 
  CurrencyCode,
  ClientEditionInfo
} from './types';

export const UNPAID_INCOMING_ACCOUNT_ID = 'sys_unpaid_incoming';

export const isUnpaidIncomingAccount = (a?: Partial<AccountItem> | null): boolean => {
  if (!a) return false;
  return (
    a.id === UNPAID_INCOMING_ACCOUNT_ID ||
    a.systemType === 'unpaid_incoming' ||
    String(a.name || '').trim() === 'حوالات واردة لم تسلم'
  );
};

// دالة توحيد وتأمين أرصدة وبيانات الحسابات المحاسبية لمنع قيم NaN
export const normalizeAccountData = (a: any): AccountItem => {
  const balIQD = typeof a.balanceIQD === 'number' && !isNaN(a.balanceIQD)
    ? a.balanceIQD
    : (typeof a.balances?.IQD === 'number' && !isNaN(a.balances.IQD)
        ? a.balances.IQD
        : (a.currency === 'IQD' && typeof a.balance === 'number' && !isNaN(a.balance) ? a.balance : 0));
  const balUSD = typeof a.balanceUSD === 'number' && !isNaN(a.balanceUSD)
    ? a.balanceUSD
    : (typeof a.balances?.USD === 'number' && !isNaN(a.balances.USD)
        ? a.balances.USD
        : (a.currency === 'USD' && typeof a.balance === 'number' && !isNaN(a.balance) ? a.balance : 0));

  if (isUnpaidIncomingAccount(a)) {
    return {
      ...SYSTEM_UNPAID_INCOMING_ACCOUNT,
      ...a,
      id: UNPAID_INCOMING_ACCOUNT_ID,
      code: a.code || SYSTEM_UNPAID_INCOMING_ACCOUNT.code,
      name: SYSTEM_UNPAID_INCOMING_ACCOUNT.name,
      type: 'temporary',
      systemType: 'unpaid_incoming',
      isSystem: true,
      isTemporary: true,
      balanceIQD: balIQD,
      balanceUSD: balUSD,
    };
  }

  let type = a.type || 'client';
  const nameLower = (a.name || '').toLowerCase();
  if (a.systemType === 'cash_box' || a.id === 'sys_cash_box' || nameLower.includes('صندوق')) {
    type = 'cash_box';
  } else if (a.systemType === 'vault' || a.id === 'sys_vault' || nameLower.includes('خزنة')) {
    type = 'vault';
  } else if (a.systemType === 'bank' || nameLower.includes('مصرف') || nameLower.includes('بنك')) {
    type = 'bank';
  }

  return {
    ...a,
    type,
    balanceIQD: balIQD,
    balanceUSD: balUSD,
  };
};

export const ensureSystemAccounts = (list: AccountItem[]): AccountItem[] => {
  const normalized = (list || []).map(normalizeAccountData);
  const hasUnpaid = normalized.some((a) => isUnpaidIncomingAccount(a));
  if (hasUnpaid) return normalized;
  return [...normalized, { ...SYSTEM_UNPAID_INCOMING_ACCOUNT }];
};

export interface SmartLedgerAppProps {
  onBackToArchive?: () => void;
  initialTab?: WebScreenTab;
  hideTopHeader?: boolean;
  archiveUser?: SystemUser | null;
  onNavigateUnifiedSection?: (sectionId: string) => void;
}

export default function SmartLedgerApp({
  onBackToArchive,
  initialTab = 'dashboard',
  hideTopHeader = false,
  archiveUser,
  onNavigateUnifiedSection,
}: SmartLedgerAppProps = {}) {
  const [activeView, setActiveView] = useState<'web' | 'mobile' | 'files'>('web');
  const [currentTab, setCurrentTab] = useState<WebScreenTab>(initialTab);
  const [previousTab, setPreviousTab] = useState<WebScreenTab>(initialTab);
  const [settingsSubTab, setSettingsSubTab] = useState<'company' | 'license' | 'theme_font' | 'backup' | 'countries' | 'currencies' | 'updates'>('company');
  const [editionInfo, setEditionInfo] = useState<ClientEditionInfo | null>(null);
  const [isSetupModalOpen, setIsSetupModalOpen] = useState(false);
  const [isLicenseLockedModalOpen, setIsLicenseLockedModalOpen] = useState(false);
  const [permissionNotice, setPermissionNotice] = useState<string | null>(null);
  const [editSuccessNotice, setEditSuccessNotice] = useState<string | null>(null);

  useEffect(() => {
    if (initialTab) {
      setCurrentTab(initialTab);
      setActiveView('web');
    }
  }, [initialTab]);

  useEffect(() => {
    if (!onNavigateUnifiedSection) return;
    if (currentTab === 'users') {
      onNavigateUnifiedSection('users_archive');
    } else if (currentTab === 'settings') {
      onNavigateUnifiedSection('settings');
    }
  }, [currentTab, onNavigateUnifiedSection]);

  const navigateLedgerSection = (tab: WebScreenTab, options?: { preserveEditing?: boolean }) => {
    if (!options?.preserveEditing) {
      setEditingTransferTx(null);
      setEditingExchangeTx(null);
    }
    if (tab === 'dashboard' && onNavigateUnifiedSection) {
      onNavigateUnifiedSection('home');
      return;
    }
    if (tab === 'users' && onNavigateUnifiedSection) {
      onNavigateUnifiedSection('users_archive');
      return;
    }
    if (tab === 'settings' && onNavigateUnifiedSection) {
      onNavigateUnifiedSection('settings');
      return;
    }
    if (onNavigateUnifiedSection) {
      onNavigateUnifiedSection(`smart_ledger:${tab}`);
      return;
    }
    setCurrentTab(tab);
  };

  // Core Data Stores (مع دعم التخزين المحلي وقاعدة البيانات المحلية على القرص data/database.json)
  const [accounts, setAccounts] = useState<AccountItem[]>(() => {
    const saved = localStorage.getItem('smart_ledger_accounts_data');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return ensureSystemAccounts(parsed);
        }
      } catch {}
    }
    return ensureSystemAccounts(INITIAL_ACCOUNTS);
  });

  const [transactions, setTransfers] = useState<TransactionRecord[]>(() => {
    const saved = localStorage.getItem('smart_ledger_transactions_data');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      } catch {}
    }
    return INITIAL_TRANSACTIONS;
  });

  const [agents, setAgents] = useState<P2PAgent[]>(() => {
    const saved = localStorage.getItem('smart_ledger_agents_data');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      } catch {}
    }
    return INITIAL_P2P_AGENTS;
  });

  const [currencies, setCurrencies] = useState<CurrencyRate[]>(() => {
    const saved = localStorage.getItem('smart_ledger_currencies_data');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      } catch {}
    }
    return INITIAL_CURRENCIES;
  });

  const [uploadedFiles, setUploadedFiles] = useState<UploadedProjectFile[]>([]);
  const [dbSyncStatus, setDbSyncStatus] = useState<'connected' | 'offline' | 'saving'>('connected');
  const [statementInitialAccountId, setStatementInitialAccountId] = useState<string | undefined>(undefined);
  
  // حراس المزامنة لمنع حفظ البيانات بشكل متكرر دون وجود تغيير فعلي أو تعارض مع بوابة الوكلاء
  const isInitialLoadedRef = React.useRef(false);
  const lastSavedHashRef = React.useRef<string>('');
  const lastKnownRevisionRef = React.useRef<number>(0);
  const isSavingDbRef = React.useRef<boolean>(false);
  const hasPendingLocalChangesRef = React.useRef<boolean>(false);

  // تفعيل التنقل التسلسلي بين الحقول بمفتاح Enter في جميع النوافذ
  useEffect(() => {
    return installSequentialEnterNavigation();
  }, []);

  // جلب البيانات من ملف قاعدة البيانات المحلي data/database.json عند بدء التشغيل
  useEffect(() => {
    fetch('/api/database', {
      headers: AuthArchiveService.getAuthHeaders(),
    })
      .then(res => res.json())
      .then(result => {
        if (result?.success && result?.data) {
          const db = result.data;
          const nextRev = Number(db.serverRevision || 0);
          lastKnownRevisionRef.current = nextRev;

          let loadedAccs = accounts;
          let loadedTxs = transactions;
          let loadedCurrencies = currencies;
          let loadedAgents = agents;

          if (Array.isArray(db.accounts)) {
            loadedAccs = db.accounts.length > 0
              ? ensureSystemAccounts(db.accounts)
              : ensureSystemAccounts(INITIAL_ACCOUNTS);
            setAccounts(loadedAccs);
            localStorage.setItem('smart_ledger_accounts_data', JSON.stringify(loadedAccs));
          }
          if (Array.isArray(db.transactions)) {
            loadedTxs = db.transactions;
            setTransfers(loadedTxs);
            localStorage.setItem('smart_ledger_transactions_data', JSON.stringify(loadedTxs));
          }
          if (Array.isArray(db.currencies) && db.currencies.length > 0) {
            loadedCurrencies = db.currencies;
            setCurrencies(loadedCurrencies);
            localStorage.setItem('smart_ledger_currencies_data', JSON.stringify(loadedCurrencies));
          }
          if (Array.isArray(db.agents)) {
            loadedAgents = db.agents;
            setAgents(loadedAgents);
            localStorage.setItem('smart_ledger_agents_data', JSON.stringify(loadedAgents));
          }
          if (db.companySettings) {
            if (db.companySettings.name) setCompanyName(db.companySettings.name);
            if (db.companySettings.phone) setCompanyPhone(db.companySettings.phone);
            if (db.companySettings.address) setCompanyAddress(db.companySettings.address);
            if (db.companySettings.logo) setCompanyLogo(db.companySettings.logo);
            if (db.companySettings.systemUser) setSystemUser(db.companySettings.systemUser);
          }

          lastSavedHashRef.current = JSON.stringify({
            accounts: loadedAccs,
            transactions: loadedTxs,
            currencies: loadedCurrencies,
            agents: loadedAgents,
            companySettings: {
              name: db.companySettings?.name || companyName,
              phone: db.companySettings?.phone || companyPhone,
              address: db.companySettings?.address || companyAddress,
              logo: db.companySettings?.logo || companyLogo,
              systemUser: db.companySettings?.systemUser || systemUser,
              theme: isDarkMode ? 'dark' : 'light',
            },
          });
          setDbSyncStatus('connected');
        }
      })
      .catch(() => {
        setDbSyncStatus('offline');
      })
      .finally(() => {
        // تأكيد اكتمال التحميل الأولي
        setTimeout(() => {
          isInitialLoadedRef.current = true;
        }, 500);
      });

    // جلب معلومات الترخيص ووضع النسخة (نسخة عميل أو مطور)
    fetchEditionInfo();
  }, [archiveUser?.id]);

  const fetchEditionInfo = () => {
    fetch('/api/system/edition-info')
      .then(res => res.json())
      .then((info: ClientEditionInfo) => {
        setEditionInfo(info);
        if (info?.isClientEdition) {
          localStorage.setItem('smart_ledger_edition_mode', 'client');
          if (info.companyName) {
            setCompanyName(info.companyName);
            localStorage.setItem('smart_ledger_company_name', info.companyName);
          }
          if (info.activationStatus === 'pending_setup') {
            setIsSetupModalOpen(true);
          }
        }
      })
      .catch(() => {});
  };

  const checkCanCreateTransaction = (): boolean => {
    if (editionInfo?.isClientEdition) {
      if (editionInfo.isTrialExpired || !editionInfo.canCreateTransaction) {
        setIsLicenseLockedModalOpen(true);
        return false;
      }
    }
    return true;
  };

  const showPermissionNotice = (message: string) => {
    setPermissionNotice(message);
    window.setTimeout(() => {
      setPermissionNotice((prev) => (prev === message ? null : prev));
    }, 4000);
  };

  const showEditSuccessNotice = (message: string) => {
    setEditSuccessNotice(message);
    window.setTimeout(() => {
      setEditSuccessNotice((prev) => (prev === message ? null : prev));
    }, 3500);
  };

  const checkSectionPermission = (
    screenKeys: string | string[],
    action: SectionActionKey,
    deniedMessage: string
  ): boolean => {
    const keys = Array.isArray(screenKeys) ? screenKeys : [screenKeys];
    const activeArchive = archiveUser || AuthArchiveService.getCurrentUser();
    const allowed = keys.some((k) => canUserDoAction(currentUser, k, action, activeArchive));
    if (!allowed) {
      showPermissionNotice(deniedMessage);
      return false;
    }
    return true;
  };

  // Modals
  const [isNewTxModalOpen, setIsNewTxModalOpen] = useState(false);
  const [isIssueTransferModalOpen, setIsIssueTransferModalOpen] = useState(false);
  const [isPayoutTransferModalOpen, setIsPayoutTransferModalOpen] = useState(false);
  const [isDepositWithdrawalModalOpen, setIsDepositWithdrawalModalOpen] = useState(false);
  const [isDoubleEntryModalOpen, setIsDoubleEntryModalOpen] = useState(false);
  const [isFundTransferModalOpen, setIsFundTransferModalOpen] = useState(false);
  const [activeReceiptTx, setActiveReceiptTx] = useState<TransactionRecord | null>(null);
  const [editingTransferTx, setEditingTransferTx] = useState<TransactionRecord | null>(null);
  const [editingExchangeTx, setEditingExchangeTx] = useState<TransactionRecord | null>(null);
  const [originReturnTab, setOriginReturnTab] = useState<WebScreenTab | null>(null);

  // بيانات الشركة ومنظم القيد (مستخرجة من التخزين المحلي وقاعدة البيانات دون أي أمثلة سابقة)
  const [companyName, setCompanyName] = useState<string>(() => {
    const saved = localStorage.getItem('smart_ledger_company_name');
    if (saved && (saved.includes('عطاء') || saved.includes('الغري') || saved.includes('العرى'))) {
      localStorage.removeItem('smart_ledger_company_name');
      return '';
    }
    return saved || '';
  });
  const [companyPhone, setCompanyPhone] = useState<string>(() => {
    return localStorage.getItem('smart_ledger_company_phone') || '';
  });
  const [companyAddress, setCompanyAddress] = useState<string>(() => {
    return localStorage.getItem('smart_ledger_company_address') || '';
  });
  const [companyLogo, setCompanyLogo] = useState<string>(() => {
    return localStorage.getItem('smart_ledger_company_logo') || '';
  });
  const [systemUser, setSystemUser] = useState<string>(() => {
    return localStorage.getItem('smart_ledger_user_name') || 'المدير العام';
  });

  // إدارة الثيم العام للبرنامج: متوافق افتراضياً مع ثيم الأرشفة النهاري الهادئ
  const [isDarkMode, setIsDarkMode] = useState<boolean>(() => {
    const saved = localStorage.getItem('smart_ledger_login_theme');
    return saved !== null ? saved === 'dark' : false;
  });

  const handleToggleTheme = () => {
    setIsDarkMode((prev) => {
      const next = !prev;
      localStorage.setItem('smart_ledger_login_theme', next ? 'dark' : 'light');
      return next;
    });
  };

  const buildLedgerUserFromArchive = (usr: SystemUser): AuthSessionUser => ({
    id: usr.id,
    username: usr.username,
    fullName: usr.displayName || usr.username,
    userType: usr.role === 'admin' ? 'مدير' : 'موظف',
    branch: usr.branchName || 'الفرع الرئيسي',
    groupId: usr.role === 'admin' ? 'grp-admin' : 'grp-emp',
    groupName: usr.role === 'admin' ? 'الادارة العامة' : 'موظفو الصيرفة والأرشفة',
    cashBox: usr.linkedCashBoxName || '(جميع الكوى)',
    loginTime: new Date().toISOString(),
  });

  // إدارة جلسة تسجيل الدخول الموحدة (تُستمد تلقائياً من مستخدم SQLite الموحّد)
  const [currentUser, setCurrentUser] = useState<AuthSessionUser | null>(() => {
    const activeArchive = archiveUser || AuthArchiveService.getCurrentUser();
    if (activeArchive) {
      const mapped = buildLedgerUserFromArchive(activeArchive);
      localStorage.setItem('smart_ledger_current_auth_user', JSON.stringify(mapped));
      return mapped;
    }
    const saved = localStorage.getItem('smart_ledger_current_auth_user');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch {
        return null;
      }
    }
    return null;
  });

  useEffect(() => {
    if (archiveUser) {
      const mapped = buildLedgerUserFromArchive(archiveUser);
      setCurrentUser(mapped);
      setSystemUser(mapped.fullName);
      localStorage.setItem('smart_ledger_current_auth_user', JSON.stringify(mapped));
      localStorage.setItem('smart_ledger_user_name', mapped.fullName);
    }
  }, [archiveUser?.id, archiveUser?.displayName, archiveUser?.role, archiveUser?.linkedCashBoxName, archiveUser?.branchName]);

  useEffect(() => {
    const applyGlobalCompany = (globalSettings: ReturnType<typeof GlobalSystemSettingsService.getSettings>) => {
      if (globalSettings.companyName && !editionInfo?.isClientEdition) {
        setCompanyName(globalSettings.companyName);
        localStorage.setItem('smart_ledger_company_name', globalSettings.companyName);
      }
      if (typeof globalSettings.companyPhone === 'string' && globalSettings.companyPhone) {
        setCompanyPhone(globalSettings.companyPhone);
        localStorage.setItem('smart_ledger_company_phone', globalSettings.companyPhone);
      }
      if (typeof globalSettings.companyAddress === 'string' && globalSettings.companyAddress) {
        setCompanyAddress(globalSettings.companyAddress);
        localStorage.setItem('smart_ledger_company_address', globalSettings.companyAddress);
      }
      if (typeof globalSettings.companyLogo === 'string' && globalSettings.companyLogo) {
        setCompanyLogo(globalSettings.companyLogo);
        localStorage.setItem('smart_ledger_company_logo', globalSettings.companyLogo);
      }
    };

    applyGlobalCompany(GlobalSystemSettingsService.getSettings());
    const unsubscribe = GlobalSystemSettingsService.subscribe(applyGlobalCompany);
    return () => {
      unsubscribe();
      document.documentElement.style.fontSize = '';
    };
  }, [editionInfo?.isClientEdition]);

  const handleLoginSuccess = (user: AuthSessionUser) => {
    setCurrentUser(user);
    setSystemUser(user.fullName);
    localStorage.setItem('smart_ledger_current_auth_user', JSON.stringify(user));
    localStorage.setItem('smart_ledger_user_name', user.fullName);
    const savedTheme = localStorage.getItem('smart_ledger_login_theme');
    if (savedTheme) {
      setIsDarkMode(savedTheme === 'dark');
    }
  };

  const handleLogout = () => {
    setCurrentUser(null);
    localStorage.removeItem('smart_ledger_current_auth_user');
  };

  // المزامنة الدورية والتلقائية لقاعدة البيانات (LocalStorage + القرص الصلب data/database.json)
  useEffect(() => {
    try {
      localStorage.setItem('smart_ledger_accounts_data', JSON.stringify(accounts));
      localStorage.setItem('smart_ledger_transactions_data', JSON.stringify(transactions));
      localStorage.setItem('smart_ledger_currencies_data', JSON.stringify(currencies));
      localStorage.setItem('smart_ledger_agents_data', JSON.stringify(agents));
    } catch (e) {
      console.error('LocalStorage write error:', e);
    }

    // لا تقم بالكتابة إلى ملف قاعدة البيانات قبل اكتمال القراءة الأولية
    if (!isInitialLoadedRef.current) return;

    // فحص البصمة لمنع تكرار طلبات الحفظ إذا لم يحدث أي تغيير في البيانات
    const currentPayload = {
      accounts,
      transactions,
      currencies,
      agents,
      companySettings: {
        name: companyName,
        phone: companyPhone,
        address: companyAddress,
        logo: companyLogo,
        systemUser,
        theme: isDarkMode ? 'dark' : 'light'
      }
    };
    const currentHash = JSON.stringify(currentPayload);

    if (currentHash === lastSavedHashRef.current) {
      hasPendingLocalChangesRef.current = false;
      return;
    }

    hasPendingLocalChangesRef.current = true;

    const timer = setTimeout(() => {
      isSavingDbRef.current = true;
      setDbSyncStatus('saving');
      fetch('/api/database', {
        method: 'POST',
        headers: AuthArchiveService.getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          ...currentPayload,
          baseRevision: lastKnownRevisionRef.current,
        })
      })
        .then(res => res.json())
        .then(res => {
          if (res?.success) {
            setDbSyncStatus('connected');
            if (typeof res.serverRevision === 'number') {
              lastKnownRevisionRef.current = res.serverRevision;
            }
            const mergedAccs = Array.isArray(res.data?.accounts)
              ? ensureSystemAccounts(res.data.accounts)
              : accounts;
            const mergedTxs = Array.isArray(res.data?.transactions)
              ? res.data.transactions
              : transactions;

            const accountsBalanceDiffers =
              mergedAccs.length !== accounts.length ||
              mergedAccs.some((a: AccountItem) => {
                const localAcc = accounts.find((la) => la.id === a.id);
                return (
                  !localAcc ||
                  Number(localAcc.balanceIQD || 0) !== Number(a.balanceIQD || 0) ||
                  Number(localAcc.balanceUSD || 0) !== Number(a.balanceUSD || 0)
                );
              });

            const serverMergedDiffers =
              Boolean(res.data?.serverMergedChanges) ||
              accountsBalanceDiffers ||
              mergedTxs.length !== transactions.length ||
              (mergedTxs[0]?.id !== transactions[0]?.id) ||
              mergedTxs.some(
                (t: any, i: number) =>
                  t?.status !== transactions[i]?.status ||
                  t?.payoutAgentId !== transactions[i]?.payoutAgentId
              );

            if (serverMergedDiffers) {
              lastSavedHashRef.current = JSON.stringify({
                ...currentPayload,
                accounts: mergedAccs,
                transactions: mergedTxs,
              });
              setAccounts(mergedAccs);
              setTransfers(mergedTxs);
            } else {
              lastSavedHashRef.current = currentHash;
            }
            hasPendingLocalChangesRef.current = false;
          }
        })
        .catch(() => {
          setDbSyncStatus('offline');
        })
        .finally(() => {
          isSavingDbRef.current = false;
        });
    }, 400);

    return () => clearTimeout(timer);
  }, [accounts, transactions, currencies, agents, companyName, companyPhone, companyAddress, companyLogo, systemUser, isDarkMode]);

  // استلام الحوالات والتسليمات الصادرة من بوابة الوكلاء تلقائياً كل 4 ثوانٍ وعند العودة للنافذة
  useEffect(() => {
    const syncFromServer = () => {
      if (!isInitialLoadedRef.current || isSavingDbRef.current || hasPendingLocalChangesRef.current) {
        return;
      }
      fetch('/api/database', {
        headers: AuthArchiveService.getAuthHeaders(),
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((result) => {
          if (!result?.success || !result?.data) return;
          if (isSavingDbRef.current || hasPendingLocalChangesRef.current) return;
          const db = result.data;
          const incomingRev = Number(db.serverRevision || 0);
          if (incomingRev <= lastKnownRevisionRef.current) return;

          lastKnownRevisionRef.current = incomingRev;
          const nextAccs = Array.isArray(db.accounts)
            ? ensureSystemAccounts(db.accounts)
            : accounts;
          const nextTxs = Array.isArray(db.transactions) ? db.transactions : transactions;
          const nextCurrs =
            Array.isArray(db.currencies) && db.currencies.length > 0 ? db.currencies : currencies;
          const nextAgents = Array.isArray(db.agents) ? db.agents : agents;

          lastSavedHashRef.current = JSON.stringify({
            accounts: nextAccs,
            transactions: nextTxs,
            currencies: nextCurrs,
            agents: nextAgents,
            companySettings: {
              name: companyName,
              phone: companyPhone,
              address: companyAddress,
              logo: companyLogo,
              systemUser,
              theme: isDarkMode ? 'dark' : 'light',
            },
          });

          setAccounts(nextAccs);
          setTransfers(nextTxs);
          setCurrencies(nextCurrs);
          setAgents(nextAgents);
        })
        .catch(() => {});
    };

    const pollTimer = window.setInterval(syncFromServer, 4000);
    const onFocus = () => syncFromServer();
    const onVisibility = () => {
      if (document.visibilityState === 'visible') syncFromServer();
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      window.clearInterval(pollTimer);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [companyName, companyPhone, companyAddress, companyLogo, systemUser, isDarkMode]);

  // Handlers
  const handleTransactionCreated = (newTx: TransactionRecord) => {
    const inferredScreens: string[] = [currentTab];
    if (newTx.type === 'exchange') inferredScreens.push('exchange');
    else if (newTx.type === 'cash_in' || newTx.type === 'cash_out') inferredScreens.push('deposit_withdrawal');
    else if (newTx.type === 'journal') {
      inferredScreens.push(
        newTx.titleAr?.includes('مناقلة') || newTx.code?.startsWith('TR-') ? 'fund_transfer' : 'double_entry'
      );
    } else {
      inferredScreens.push('issue_transfer', 'transfers');
    }

    if (!checkSectionPermission(inferredScreens, 'create', 'عذراً، لا تملك صلاحية إضافة عمليات في هذا القسم.')) {
      return;
    }
    if (!checkCanCreateTransaction()) {
      return;
    }

    const isTransferOp =
      newTx.type !== 'journal' &&
      newTx.type !== 'cash_in' &&
      newTx.type !== 'cash_out' &&
      newTx.type !== 'exchange';
    const entersUnpaidIncoming =
      isTransferOp && newTx.status !== 'completed' && newTx.status !== 'canceled';

    const txToSave: TransactionRecord = entersUnpaidIncoming
      ? { ...newTx, unpaidIncomingAccountId: UNPAID_INCOMING_ACCOUNT_ID }
      : newTx;

    setTransfers(prev => [txToSave, ...prev]);
    AuthArchiveService.logAuditEvent({
      actionType: `ledger:${txToSave.type}`,
      entityType: 'transaction',
      entityId: txToSave.code || txToSave.id,
      summary: `${txToSave.titleAr || txToSave.type} (${txToSave.amount} ${txToSave.currency}) - ${txToSave.senderName || ''} / ${txToSave.receiverName || ''}`,
    });

    // معالجة القيد اليومي المزدوج والمناقلة بين الصناديق (journal)
    if (newTx.type === 'journal') {
      const rawIQD = newTx.currency === 'IQD' ? newTx.amount : 0;
      const rawUSD = newTx.currency === 'USD' ? newTx.amount : 0;
      const debitAccName = newTx.receiverName?.trim();
      const creditAccName = newTx.senderName?.trim();
      const debitAccId = newTx.accountId;
      const creditAccId = newTx.cashBoxId || (newTx as any).senderAccountId || (newTx as any).fromAccountId;

      setAccounts(prev => prev.map(acc => {
        // الطرف المدين (Debit 🔴):
        // إذا كان صندوق أو بنك أو خزنة: يزيد رصيده بالنقد الوارد (+).
        // إذا كان عميل/مورد/وكيل: ينقص رصيده الدائن ويصبح عليه أكثر (-).
        const isDebit = Boolean((debitAccId && acc.id === debitAccId) || (debitAccName && acc.name.trim() === debitAccName));

        // الطرف الدائن (Credit 🟢):
        // إذا كان صندوق أو بنك أو خزنة: ينقص رصيده بالنقد الصادر منه (-).
        // إذا كان عميل/مورد/وكيل: يزيد رصيده الدائن ويصبح له أكثر (+).
        const isCredit = Boolean((creditAccId && acc.id === creditAccId) || (creditAccName && acc.name.trim() === creditAccName));

        const isAssetAcc = acc.type === 'cash_box' || acc.type === 'bank' || acc.type === 'vault' || 
                           (acc as any).systemType === 'cash_box' || (acc as any).systemType === 'vault' ||
                           acc.name.includes('صندوق') || acc.name.includes('خزنة') || acc.name.includes('مصرف') || acc.name.includes('بنك');

        const curBalIQD = typeof acc.balanceIQD === 'number' && !isNaN(acc.balanceIQD) ? acc.balanceIQD : 0;
        const curBalUSD = typeof acc.balanceUSD === 'number' && !isNaN(acc.balanceUSD) ? acc.balanceUSD : 0;

        if (isDebit) {
          if (isAssetAcc) {
            return {
              ...acc,
              balanceIQD: curBalIQD + rawIQD,
              balanceUSD: curBalUSD + rawUSD,
            };
          } else {
            return {
              ...acc,
              balanceIQD: curBalIQD - rawIQD,
              balanceUSD: curBalUSD - rawUSD,
            };
          }
        }

        if (isCredit) {
          if (isAssetAcc) {
            return {
              ...acc,
              balanceIQD: curBalIQD - rawIQD,
              balanceUSD: curBalUSD - rawUSD,
            };
          } else {
            return {
              ...acc,
              balanceIQD: curBalIQD + rawIQD,
              balanceUSD: curBalUSD + rawUSD,
            };
          }
        }

        return acc;
      }));

      // لا نقوم بفتح نافذة إيصال الحوالات تلقائياً إذا كانت المعاملة مناقلة بين الصناديق
      const isFundTransfer = newTx.titleAr?.includes('مناقلة') || newTx.code?.startsWith('TR-');
      if (!isFundTransfer) {
        setActiveReceiptTx(newTx);
      }
      return;
    }

    // معالجة سندات القبض (إيداع) وسندات الصرف (سحب) النقدية للزبائن
    // القاعدة المحاسبية الصارمة: القيد حصراً بين الصندوق والعميل، والخزنة لا تسجل عليها أي حركة إطلاقاً!
    if (newTx.type === 'cash_in' || newTx.type === 'cash_out') {
      const isDeposit = newTx.type === 'cash_in';
      const factor = isDeposit ? 1 : -1;
      const rawIQD = newTx.currency === 'IQD' ? newTx.amount : 0;
      const rawUSD = newTx.currency === 'USD' ? newTx.amount : 0;

      // تحديد معرف الصندوق المختار أو الصندوق النقدي الأول
      const targetBoxId = newTx.cashBoxId;
      const targetClientId = newTx.accountId;
      const targetClientName = newTx.accountName?.trim().toLowerCase();

      setAccounts(prev => {
        let boxUpdated = false;
        return prev.map(acc => {
          // 1. حساب الخزنة: معزول تماماً ومحمي ولا يسجل عليه أي أثر نهائياً
          if (acc.type === 'vault') {
            return acc;
          }

          const isBoxAccount = acc.type === 'cash_box' || acc.name.includes('صندوق') || acc.name.toLowerCase().includes('cash');

          // 2. حساب العميل (الزبون):
          // عند القبض (إيداع): العميل دفع فلوس، فيزداد رصيده الدائن (+ factor)
          // عند الصرف (سحب): العميل سحب فلوس، فينقص رصيده الدائن / يصبح مديناً (- factor)
          if (!isBoxAccount) {
            const isClientMatch = targetClientId 
              ? acc.id === targetClientId 
              : (targetClientName && acc.name.trim().toLowerCase() === targetClientName);

            if (isClientMatch) {
              return {
                ...acc,
                balanceIQD: acc.balanceIQD + (rawIQD * factor),
                balanceUSD: acc.balanceUSD + (rawUSD * factor),
              };
            }
          }

          // 3. حساب الصندوق النقدي (Cash Box):
          // عند القبض (إيداع): دخلت نقدية في الصندوق، فيزداد رصيد الصندوق (+ factor)
          // عند الصرف (سحب): خرجت نقدية من الصندوق، فينقص رصيد الصندوق (- factor)
          if (isBoxAccount) {
            const isBoxMatch = targetBoxId ? acc.id === targetBoxId : !boxUpdated;

            if (isBoxMatch) {
              boxUpdated = true;
              return {
                ...acc,
                balanceIQD: acc.balanceIQD + (rawIQD * factor),
                balanceUSD: acc.balanceUSD + (rawUSD * factor),
              };
            }
          }

          return acc;
        });
      });

      setActiveReceiptTx(newTx);
      return;
    }

    // معالجة عمليات الصرافة (بيع وشراء العملات - نقدي وآجل)
    // القاعدة المحاسبية: عزل الخزنة 100%، والتأثير على الصندوق في النقدي، أو على حساب العميل في الآجل
    if (newTx.type === 'exchange') {
      const isBuy = newTx.exchangeOperationType === 'buy' || newTx.titleAr.includes('شراء');
      const isCredit = newTx.exchangeSettlementType === 'credit' || newTx.transferSettlementType === 'credit';
      const baseCurrency = newTx.currency; // العملة الأساسية (USD)
      const baseAmount = newTx.amount; // مبلغ العملة الأساسية
      const targetCurrency = newTx.targetCurrency || 'IQD'; // العملة المقابلة (IQD)
      const targetAmount = newTx.targetAmount || (baseAmount * (newTx.exchangeRate || 1520)); // المبلغ المقابل بالدينار

      // في الشراء: الشركة تستلم العملة الأساسية (+USD) وتدفع المقابل بالدينار (-IQD)
      // في البيع: الشركة تدفع العملة الأساسية (-USD) وتستلم المقابل بالدينار (+IQD)
      const boxBaseDelta = isBuy ? baseAmount : -baseAmount;
      const boxTargetDelta = isBuy ? -targetAmount : targetAmount;

      // على حساب العميل (في الآجل):
      // في الشراء الآجل: العميل سلم العملة الأساسية (-USD) وأصبح له مقابلها بالدينار (+IQD له 🟢)
      // في البيع الآجل: العميل أخذ العملة الأساسية (+USD) وقيد عليه مقابلها بالدينار (-IQD عليه 🔴)
      const clientBaseDelta = isBuy ? -baseAmount : baseAmount;
      const clientTargetDelta = isBuy ? targetAmount : -targetAmount;

      const targetBoxId = newTx.cashBoxId;
      const targetClientId = newTx.accountId;
      const targetClientName = newTx.accountName?.trim().toLowerCase();

      setAccounts(prev => {
        let boxUpdated = false;
        return prev.map(acc => {
          if (acc.type === 'vault') return acc; // الخزنة معزولة تماماً 100%

          // 1. التسوية النقدية: التأثير على الصندوق النقدي المختار
          if (!isCredit) {
            const isBoxMatch = targetBoxId 
              ? acc.id === targetBoxId 
              : (acc.type === 'cash_box' && !boxUpdated);

            if (isBoxMatch) {
              boxUpdated = true;
              let newBalIQD = acc.balanceIQD;
              let newBalUSD = acc.balanceUSD;

              if (baseCurrency === 'USD') newBalUSD += boxBaseDelta;
              else if (baseCurrency === 'IQD') newBalIQD += boxBaseDelta;

              if (targetCurrency === 'IQD') newBalIQD += boxTargetDelta;
              else if (targetCurrency === 'USD') newBalUSD += boxTargetDelta;

              return {
                ...acc,
                balanceIQD: newBalIQD,
                balanceUSD: newBalUSD,
              };
            }
          }

          // 2. التسوية الآجلة: التأثير على حساب العميل
          if (isCredit) {
            const isClientMatch = targetClientId 
              ? acc.id === targetClientId 
              : (targetClientName && acc.name.trim().toLowerCase() === targetClientName);

            if (isClientMatch) {
              let newBalIQD = acc.balanceIQD;
              let newBalUSD = acc.balanceUSD;

              if (baseCurrency === 'USD') newBalUSD += clientBaseDelta;
              else if (baseCurrency === 'IQD') newBalIQD += clientBaseDelta;

              if (targetCurrency === 'IQD') newBalIQD += clientTargetDelta;
              else if (targetCurrency === 'USD') newBalUSD += clientTargetDelta;

              return {
                ...acc,
                balanceIQD: newBalIQD,
                balanceUSD: newBalUSD,
              };
            }
          }

          return acc;
        });
      });

      setActiveReceiptTx(newTx);
      return;
    }

    const commissionDelta = txToSave.commissionType === 'collected'
      ? (txToSave.fee || 0)
      : (txToSave.commissionType === 'on_us' ? -(txToSave.fee || 0) : 0);
    const payableAmount = txToSave.settlementAmount || Math.max(0, txToSave.amount + commissionDelta);
    
    // التحقق هل القبض أو القيد بالدينار العراقي (سواء الحوالة بالدينار، أو بالدولار مع التحويل بسعر الصرف)
    const isSettlementIQD = txToSave.settlementCurrency === 'IQD' || (!txToSave.settlementCurrency && txToSave.currency === 'IQD') || (txToSave.currency === 'USD' && !!txToSave.settlementAmount && txToSave.settlementCurrency !== 'USD');
    const deltaIQD = isSettlementIQD 
      ? (txToSave.settlementAmount || (txToSave.currency === 'IQD' ? payableAmount : payableAmount * (txToSave.exchangeRate || 1520)))
      : (txToSave.currency === 'IQD' ? payableAmount : 0);
    const deltaUSD = isSettlementIQD ? 0 : (txToSave.currency === 'USD' ? payableAmount : 0);

    const unpaidIQD = entersUnpaidIncoming && txToSave.currency === 'IQD' ? txToSave.amount : 0;
    const unpaidUSD = entersUnpaidIncoming && txToSave.currency === 'USD' ? txToSave.amount : 0;

    setAccounts(prev => {
      const base = ensureSystemAccounts(prev);
      let boxUpdated = false;
      return base.map(acc => {
        // إدخال الحوالة الصادرة/الواردة إلى حساب النظام «حوالات واردة لم تسلم» (دائن / له)
        if (entersUnpaidIncoming && isUnpaidIncomingAccount(acc)) {
          return {
            ...acc,
            balanceIQD: acc.balanceIQD + unpaidIQD,
            balanceUSD: acc.balanceUSD + unpaidUSD,
          };
        }

        if (acc.type === 'vault') return acc;

        // 1. If credit (آجلة): debit the customer's account in the Chart of Accounts
        if (txToSave.transferSettlementType === 'credit' && txToSave.accountId) {
          if (acc.id === txToSave.accountId) {
            return {
              ...acc,
              balanceIQD: acc.balanceIQD - deltaIQD,
              balanceUSD: acc.balanceUSD - deltaUSD,
            };
          }
          return acc;
        }

        // 2. If cash (نقدية): credit the cash box (الصندوق) with collected funds - الخزنة لا تتأثر
        if (txToSave.transferSettlementType === 'cash') {
          const targetCashBoxId = txToSave.cashBoxId;
          const isMatch = targetCashBoxId
            ? (acc.id === targetCashBoxId && acc.type === 'cash_box')
            : (acc.type === 'cash_box' && !boxUpdated);
          if (isMatch) {
            boxUpdated = true;
            return {
              ...acc,
              balanceIQD: acc.balanceIQD + deltaIQD,
              balanceUSD: acc.balanceUSD + deltaUSD,
            };
          }
          return acc;
        }

        // 3. Fallback for other standard transactions
        if (txToSave.accountId && acc.id === txToSave.accountId) {
          const rawIQD = txToSave.currency === 'IQD' ? txToSave.amount : 0;
          const rawUSD = txToSave.currency === 'USD' ? txToSave.amount : 0;
          return {
            ...acc,
            balanceIQD: acc.balanceIQD + (txToSave.type === 'cash_in' ? rawIQD : -rawIQD),
            balanceUSD: acc.balanceUSD + (txToSave.type === 'cash_in' ? rawUSD : -rawUSD),
          };
        }

        return acc;
      });
    });

    // Open receipt immediately for user convenience
    setActiveReceiptTx(txToSave);
  };

  const handlePayout = (
    id: string, 
    notes?: string, 
    onAgentAccount?: boolean,
    targetAccountId?: string,
    payoutDate?: string
  ) => {
    if (!checkSectionPermission(['payout_transfer', 'transfers'], 'create', 'عذراً، لا تملك صلاحية تسليم الحوالات النقدية.')) {
      return;
    }
    if (!checkCanCreateTransaction()) {
      return;
    }

    const targetTx = transactions.find(t => t.id === id);
    if (!targetTx || targetTx.status === 'completed' || targetTx.status === 'canceled') {
      return;
    }

    const targetAccount = targetAccountId ? accounts.find(a => a.id === targetAccountId) : undefined;
    const matchedFallbackAgent = !targetAccount && onAgentAccount
      ? accounts.find(a =>
          a.type !== 'vault' &&
          !isUnpaidIncomingAccount(a) &&
          (
            (targetTx.agentBankId && a.id === targetTx.agentBankId) ||
            (targetTx.agentName && a.name === targetTx.agentName) ||
            (targetTx.agentName && a.name.includes(targetTx.agentName)) ||
            (targetTx.senderName && a.name === targetTx.senderName)
          )
        )
      : undefined;
    const effectivePayoutAccount = targetAccount || matchedFallbackAgent;
    const completedAt = payoutDate
      ? buildEntryTimestamp(payoutDate)
      : buildEntryTimestamp();

    setTransfers(prev => prev.map(t => {
      if (t.id === id) {
        return {
          ...t,
          status: 'completed',
          payoutMethod: onAgentAccount ? 'agent_account' : 'cash',
          payoutAccountId: effectivePayoutAccount?.id || targetAccountId,
          payoutAccountName: effectivePayoutAccount ? effectivePayoutAccount.name : (onAgentAccount ? (t.agentName || 'حساب الوكيل') : 'صندوق النقدية'),
          payoutAgentId: onAgentAccount && effectivePayoutAccount?.type === 'bank' ? effectivePayoutAccount.id : t.payoutAgentId,
          unpaidIncomingAccountId: UNPAID_INCOMING_ACCOUNT_ID,
          notes: notes ? `${t.notes ? t.notes + ' | ' : ''}${notes}` : t.notes,
          completedAt,
        };
      }
      return t;
    }));

    AuthArchiveService.logAuditEvent({
      actionType: 'transfer:payout',
      entityType: 'transfer',
      entityId: targetTx.code || targetTx.id,
      summary: `تسليم حوالة ${targetTx.code} للمستفيد ${targetTx.receiverName} (${targetTx.amount} ${targetTx.currency})`,
    });

    const rawIQD = targetTx.currency === 'IQD' ? targetTx.amount : 0;
    const rawUSD = targetTx.currency === 'USD' ? targetTx.amount : 0;

    setAccounts(prev => {
      const base = ensureSystemAccounts(prev);
      let cashUpdated = false;
      return base.map(acc => {
        // 1. قيد عكسي: إطفاء المبلغ من حساب النظام «حوالات واردة لم تسلم» ليصبح صفر
        if (isUnpaidIncomingAccount(acc)) {
          return {
            ...acc,
            balanceIQD: acc.balanceIQD - rawIQD,
            balanceUSD: acc.balanceUSD - rawUSD,
          };
        }

        if (acc.type === 'vault') return acc; // الخزنة معزولة تماماً 100%

        // 2. إذا كان التسليم نقدياً: يُصرف من الصندوق النقدي
        if (!onAgentAccount) {
          if (acc.type === 'cash_box' && !cashUpdated) {
            cashUpdated = true;
            return {
              ...acc,
              balanceIQD: acc.balanceIQD - rawIQD,
              balanceUSD: acc.balanceUSD - rawUSD,
            };
          }
          return acc;
        }

        // 3. إذا كان التسليم على حساب الوكيل / الحساب المحدد: يدخل لحساب الوكيل ويصبح دائن (له +)
        const isMatch = effectivePayoutAccount
          ? acc.id === effectivePayoutAccount.id
          : (targetAccountId
              ? acc.id === targetAccountId
              : (acc.name === (targetTx.agentName || targetTx.senderName)));

        if (isMatch) {
          return {
            ...acc,
            balanceIQD: acc.balanceIQD + rawIQD,
            balanceUSD: acc.balanceUSD + rawUSD,
          };
        }
        return acc;
      });
    });
  };

  const handleCancelTransfer = (id: string, reason?: string) => {
    if (!checkSectionPermission(['transfers', 'payout_transfer'], 'delete', 'عذراً، لا تملك صلاحية إلغاء أو عكس الحوالات.')) {
      return;
    }
    if (!checkCanCreateTransaction()) {
      return;
    }

    const targetTx = transactions.find(t => t.id === id);
    if (!targetTx) return;
    const isUndoDelivery = Boolean(reason && reason.includes('إلغاء التسليم'));

    setTransfers(prev => prev.map(t => {
      if (t.id === id) {
        const newStatus = isUndoDelivery ? 'ready_for_pickup' : 'canceled';
        return {
          ...t,
          status: newStatus,
          completedAt: newStatus === 'ready_for_pickup' ? undefined : t.completedAt,
          payoutMethod: newStatus === 'ready_for_pickup' ? undefined : t.payoutMethod,
          payoutAccountId: newStatus === 'ready_for_pickup' ? undefined : t.payoutAccountId,
          payoutAccountName: newStatus === 'ready_for_pickup' ? undefined : t.payoutAccountName,
          payoutAgentId: newStatus === 'ready_for_pickup' ? undefined : t.payoutAgentId,
          payoutBy: newStatus === 'ready_for_pickup' ? undefined : t.payoutBy,
          payoutByUserId: newStatus === 'ready_for_pickup' ? undefined : t.payoutByUserId,
          canceledAt: newStatus === 'canceled' ? new Date().toISOString().replace('T', ' ').slice(0, 16) : undefined,
          cancelReason: reason || 'تم إلغاء الحوالة بناءً على طلب العميل',
        };
      }
      return t;
    }));

    const rawIQD = targetTx.currency === 'IQD' ? targetTx.amount : 0;
    const rawUSD = targetTx.currency === 'USD' ? targetTx.amount : 0;

    if (targetTx.status === 'completed' && isUndoDelivery) {
      // إلغاء التسليم: إعادة الحوالة إلى «حوالات واردة لم تسلم» وعكس أثر الصرف من الوكيل أو الصندوق
      setAccounts(prev => {
        const base = ensureSystemAccounts(prev);
        let cashRestored = false;
        return base.map(acc => {
          if (isUnpaidIncomingAccount(acc)) {
            return {
              ...acc,
              balanceIQD: acc.balanceIQD + rawIQD,
              balanceUSD: acc.balanceUSD + rawUSD,
            };
          }
          if (acc.type === 'vault') return acc;
          if (targetTx.payoutMethod === 'agent_account' || targetTx.payoutAccountId || targetTx.payoutAgentId) {
            if (
              acc.id === targetTx.payoutAccountId ||
              acc.id === targetTx.payoutAgentId ||
              acc.name === targetTx.payoutAccountName ||
              acc.name === targetTx.agentName
            ) {
              return {
                ...acc,
                balanceIQD: acc.balanceIQD - rawIQD,
                balanceUSD: acc.balanceUSD - rawUSD,
              };
            }
          } else if (acc.type === 'cash_box' && !cashRestored) {
            cashRestored = true;
            return {
              ...acc,
              balanceIQD: acc.balanceIQD + rawIQD,
              balanceUSD: acc.balanceUSD + rawUSD,
            };
          }
          return acc;
        });
      });
    } else if (!isUndoDelivery && targetTx.status !== 'canceled') {
      // إلغاء حوالة غير مسلمة: قيد عكسي لتصفير «حوالات واردة لم تسلم» وعكس حساب المرسل أو الصندوق
      const { deltaIQD, deltaUSD } = computeTransferAccountDeltas(targetTx);
      const wasUnpaid = targetTx.status !== 'completed';
      setAccounts(prev => {
        const base = ensureSystemAccounts(prev);
        let cashBoxReversed = false;
        return base.map(acc => {
          if (wasUnpaid && isUnpaidIncomingAccount(acc)) {
            return {
              ...acc,
              balanceIQD: acc.balanceIQD - rawIQD,
              balanceUSD: acc.balanceUSD - rawUSD,
            };
          }
          if (acc.type === 'vault') return acc;
          if (targetTx.transferSettlementType === 'credit' && targetTx.accountId && acc.id === targetTx.accountId) {
            return {
              ...acc,
              balanceIQD: acc.balanceIQD + deltaIQD,
              balanceUSD: acc.balanceUSD + deltaUSD,
            };
          }
          if (targetTx.transferSettlementType === 'cash') {
            const isBoxMatch = targetTx.cashBoxId
              ? (acc.id === targetTx.cashBoxId && acc.type === 'cash_box')
              : (acc.type === 'cash_box' && !cashBoxReversed);
            if (isBoxMatch) {
              cashBoxReversed = true;
              return {
                ...acc,
                balanceIQD: acc.balanceIQD - deltaIQD,
                balanceUSD: acc.balanceUSD - deltaUSD,
              };
            }
          }
          return acc;
        });
      });
    }
  };

  const handleCancelExchange = (id: string, reason?: string) => {
    if (!checkSectionPermission('exchange', 'delete', 'عذراً، لا تملك صلاحية إلغاء عمليات الصرافة.')) {
      return;
    }
    const targetTx = transactions.find(t => t.id === id);
    if (!targetTx || targetTx.status === 'canceled') return;

    // 1. تحديث حالة الحركة في السجل إلى ملغاة
    setTransfers(prev => prev.map(t => {
      if (t.id === id) {
        return {
          ...t,
          status: 'canceled',
          canceledAt: new Date().toISOString().replace('T', ' ').slice(0, 16),
          cancelReason: reason || 'إلغاء حركة الصرافة بناءً على طلب المستخدم',
        };
      }
      return t;
    }));

    // 2. عكس الأثر المالي في الصندوق أو حساب العميل
    const isBuy = targetTx.exchangeOperationType === 'buy' || targetTx.titleAr.includes('شراء');
    const isCredit = targetTx.exchangeSettlementType === 'credit' || targetTx.transferSettlementType === 'credit';
    const baseAmount = targetTx.amount;
    const targetAmount = targetTx.targetAmount || (baseAmount * (targetTx.exchangeRate || 1520));
    const baseCurrency = targetTx.currency;
    const targetCurrency = targetTx.targetCurrency || 'IQD';

    // لعكس القيد نعكس إشارات التغير
    const revBoxBaseDelta = -(isBuy ? baseAmount : -baseAmount);
    const revBoxTargetDelta = -(isBuy ? -targetAmount : targetAmount);
    const revClientBaseDelta = -(isBuy ? -baseAmount : baseAmount);
    const revClientTargetDelta = -(isBuy ? targetAmount : -targetAmount);

    setAccounts(prev => prev.map(acc => {
      if (acc.type === 'vault') return acc; // الخزنة معزولة تماماً

      if (!isCredit && targetTx.cashBoxId && acc.id === targetTx.cashBoxId) {
        let newBalIQD = acc.balanceIQD;
        let newBalUSD = acc.balanceUSD;
        if (baseCurrency === 'USD') newBalUSD += revBoxBaseDelta;
        else if (baseCurrency === 'IQD') newBalIQD += revBoxBaseDelta;
        if (targetCurrency === 'IQD') newBalIQD += revBoxTargetDelta;
        else if (targetCurrency === 'USD') newBalUSD += revBoxTargetDelta;
        return { ...acc, balanceIQD: newBalIQD, balanceUSD: newBalUSD };
      }

      if (isCredit && targetTx.accountId && acc.id === targetTx.accountId) {
        let newBalIQD = acc.balanceIQD;
        let newBalUSD = acc.balanceUSD;
        if (baseCurrency === 'USD') newBalUSD += revClientBaseDelta;
        else if (baseCurrency === 'IQD') newBalIQD += revClientBaseDelta;
        if (targetCurrency === 'IQD') newBalIQD += revClientTargetDelta;
        else if (targetCurrency === 'USD') newBalUSD += revClientTargetDelta;
        return { ...acc, balanceIQD: newBalIQD, balanceUSD: newBalUSD };
      }

      return acc;
    }));
  };

  const handleUpdateExchangeTransaction = (updatedTx: TransactionRecord) => {
    if (!checkSectionPermission('exchange', 'edit', 'عذراً، لا تملك صلاحية تعديل عمليات الصرافة.')) {
      return;
    }
    const prevTx = transactions.find(t => t.id === updatedTx.id);
    if (!prevTx) return;

    // 1. تحديث بيانات السند في سجل الحركات
    setTransfers(prev => prev.map(t => t.id === updatedTx.id ? updatedTx : t));

    // 2. عكس الأثر المالي السابق ثم تطبيق الأثر المالي المعدل
    const prevIsBuy = prevTx.exchangeOperationType === 'buy' || prevTx.titleAr.includes('شراء');
    const prevIsCredit = prevTx.exchangeSettlementType === 'credit' || prevTx.transferSettlementType === 'credit';
    const prevBaseAmt = prevTx.amount;
    const prevTargetAmt = prevTx.targetAmount || (prevBaseAmt * (prevTx.exchangeRate || 1520));

    const newIsBuy = updatedTx.exchangeOperationType === 'buy' || updatedTx.titleAr.includes('شراء');
    const newIsCredit = updatedTx.exchangeSettlementType === 'credit' || updatedTx.transferSettlementType === 'credit';
    const newBaseAmt = updatedTx.amount;
    const newTargetAmt = updatedTx.targetAmount || (newBaseAmt * (updatedTx.exchangeRate || 1520));

    setAccounts(prev => {
      // أ. عكس السند القديم
      const rolledBack = prev.map(acc => {
        if (acc.type === 'vault') return acc;
        if (!prevIsCredit && prevTx.cashBoxId && acc.id === prevTx.cashBoxId) {
          return {
            ...acc,
            balanceIQD: acc.balanceIQD - (prevIsBuy ? -prevTargetAmt : prevTargetAmt),
            balanceUSD: acc.balanceUSD - (prevIsBuy ? prevBaseAmt : -prevBaseAmt),
          };
        }
        if (prevIsCredit && prevTx.accountId && acc.id === prevTx.accountId) {
          return {
            ...acc,
            balanceIQD: acc.balanceIQD - (prevIsBuy ? prevTargetAmt : -prevTargetAmt),
            balanceUSD: acc.balanceUSD - (prevIsBuy ? -prevBaseAmt : prevBaseAmt),
          };
        }
        return acc;
      });

      // ب. تطبيق السند المعدل الجديد
      return rolledBack.map(acc => {
        if (acc.type === 'vault') return acc;
        if (!newIsCredit && updatedTx.cashBoxId && acc.id === updatedTx.cashBoxId) {
          return {
            ...acc,
            balanceIQD: acc.balanceIQD + (newIsBuy ? -newTargetAmt : newTargetAmt),
            balanceUSD: acc.balanceUSD + (newIsBuy ? newBaseAmt : -newBaseAmt),
          };
        }
        if (newIsCredit && updatedTx.accountId && acc.id === updatedTx.accountId) {
          return {
            ...acc,
            balanceIQD: acc.balanceIQD + (newIsBuy ? newTargetAmt : -newTargetAmt),
            balanceUSD: acc.balanceUSD + (newIsBuy ? -newBaseAmt : newBaseAmt),
          };
        }
        return acc;
      });
    });

    setEditingExchangeTx(null);
    showEditSuccessNotice(`تم حفظ تعديل حركة الصرافة رقم #${updatedTx.code} بنجاح وتحديث الأرصدة.`);
    if (originReturnTab) {
      const returnTab = originReturnTab;
      setOriginReturnTab(null);
      navigateLedgerSection(returnTab);
    }
  };

  const computeTransferAccountDeltas = (tx: TransactionRecord) => {
    const commissionDelta = tx.commissionType === 'collected'
      ? (tx.fee || 0)
      : (tx.commissionType === 'on_us' ? -(tx.fee || 0) : 0);
    const payableAmount = tx.settlementAmount || Math.max(0, tx.amount + commissionDelta);
    const isSettlementIQD =
      tx.settlementCurrency === 'IQD' ||
      (!tx.settlementCurrency && tx.currency === 'IQD') ||
      (tx.currency === 'USD' && !!tx.settlementAmount && tx.settlementCurrency !== 'USD');
    const deltaIQD = isSettlementIQD
      ? (tx.settlementAmount || (tx.currency === 'IQD' ? payableAmount : payableAmount * (tx.exchangeRate || 1520)))
      : (tx.currency === 'IQD' ? payableAmount : 0);
    const deltaUSD = isSettlementIQD ? 0 : (tx.currency === 'USD' ? payableAmount : 0);
    return { deltaIQD, deltaUSD };
  };

  const handleUpdateTransferTransaction = (updatedTx: TransactionRecord) => {
    if (!checkSectionPermission(['issue_transfer', 'transfers'], 'edit', 'عذراً، لا تملك صلاحية تعديل الحوالات.')) {
      return;
    }
    const prevTx = transactions.find(t => t.id === updatedTx.id);
    if (!prevTx) return;

    setTransfers(prev => prev.map(t => (t.id === updatedTx.id ? updatedTx : t)));

    AuthArchiveService.logAuditEvent({
      actionType: 'transfer:edit',
      entityType: 'transfer',
      entityId: updatedTx.code || updatedTx.id,
      summary: `تعديل أصل الحوالة ${updatedTx.code} - ${updatedTx.senderName} -> ${updatedTx.receiverName} (${updatedTx.amount} ${updatedTx.currency})`,
    });

    if (prevTx.status !== 'canceled') {
      const { deltaIQD: prevIQD, deltaUSD: prevUSD } = computeTransferAccountDeltas(prevTx);
      const { deltaIQD: newIQD, deltaUSD: newUSD } = computeTransferAccountDeltas(updatedTx);
      const prevUnpaidIQD = prevTx.status !== 'completed' && prevTx.currency === 'IQD' ? prevTx.amount : 0;
      const prevUnpaidUSD = prevTx.status !== 'completed' && prevTx.currency === 'USD' ? prevTx.amount : 0;
      const newUnpaidIQD = updatedTx.status !== 'completed' && updatedTx.status !== 'canceled' && updatedTx.currency === 'IQD' ? updatedTx.amount : 0;
      const newUnpaidUSD = updatedTx.status !== 'completed' && updatedTx.status !== 'canceled' && updatedTx.currency === 'USD' ? updatedTx.amount : 0;

      setAccounts(prev => {
        const base = ensureSystemAccounts(prev);
        let rolledCashUpdated = false;
        const rolledBack = base.map(acc => {
          if (isUnpaidIncomingAccount(acc)) {
            return {
              ...acc,
              balanceIQD: acc.balanceIQD - prevUnpaidIQD,
              balanceUSD: acc.balanceUSD - prevUnpaidUSD,
            };
          }
          if (acc.type === 'vault') return acc;
          if (prevTx.transferSettlementType === 'credit' && prevTx.accountId) {
            if (acc.id === prevTx.accountId) {
              return {
                ...acc,
                balanceIQD: acc.balanceIQD + prevIQD,
                balanceUSD: acc.balanceUSD + prevUSD,
              };
            }
            return acc;
          }
          if (prevTx.transferSettlementType === 'cash') {
            const isMatch = prevTx.cashBoxId
              ? (acc.id === prevTx.cashBoxId && acc.type === 'cash_box')
              : (acc.type === 'cash_box' && !rolledCashUpdated);
            if (isMatch) {
              rolledCashUpdated = true;
              return {
                ...acc,
                balanceIQD: acc.balanceIQD - prevIQD,
                balanceUSD: acc.balanceUSD - prevUSD,
              };
            }
            return acc;
          }
          if (prevTx.accountId && acc.id === prevTx.accountId) {
            const rawIQD = prevTx.currency === 'IQD' ? prevTx.amount : 0;
            const rawUSD = prevTx.currency === 'USD' ? prevTx.amount : 0;
            return {
              ...acc,
              balanceIQD: acc.balanceIQD - (prevTx.type === 'cash_in' ? rawIQD : -rawIQD),
              balanceUSD: acc.balanceUSD - (prevTx.type === 'cash_in' ? rawUSD : -rawUSD),
            };
          }
          return acc;
        });

        if (updatedTx.status === 'canceled') return rolledBack;

        let appliedCashUpdated = false;
        return rolledBack.map(acc => {
          if (isUnpaidIncomingAccount(acc)) {
            return {
              ...acc,
              balanceIQD: acc.balanceIQD + newUnpaidIQD,
              balanceUSD: acc.balanceUSD + newUnpaidUSD,
            };
          }
          if (acc.type === 'vault') return acc;
          if (updatedTx.transferSettlementType === 'credit' && updatedTx.accountId) {
            if (acc.id === updatedTx.accountId) {
              return {
                ...acc,
                balanceIQD: acc.balanceIQD - newIQD,
                balanceUSD: acc.balanceUSD - newUSD,
              };
            }
            return acc;
          }
          if (updatedTx.transferSettlementType === 'cash') {
            const isMatch = updatedTx.cashBoxId
              ? (acc.id === updatedTx.cashBoxId && acc.type === 'cash_box')
              : (acc.type === 'cash_box' && !appliedCashUpdated);
            if (isMatch) {
              appliedCashUpdated = true;
              return {
                ...acc,
                balanceIQD: acc.balanceIQD + newIQD,
                balanceUSD: acc.balanceUSD + newUSD,
              };
            }
            return acc;
          }
          if (updatedTx.accountId && acc.id === updatedTx.accountId) {
            const rawIQD = updatedTx.currency === 'IQD' ? updatedTx.amount : 0;
            const rawUSD = updatedTx.currency === 'USD' ? updatedTx.amount : 0;
            return {
              ...acc,
              balanceIQD: acc.balanceIQD + (updatedTx.type === 'cash_in' ? rawIQD : -rawIQD),
              balanceUSD: acc.balanceUSD + (updatedTx.type === 'cash_in' ? rawUSD : -rawUSD),
            };
          }
          return acc;
        });
      });
    }

    setEditingTransferTx(null);
    setIsIssueTransferModalOpen(false);
    showEditSuccessNotice(`تم حفظ تعديل الحوالة رقم #${updatedTx.code} بنجاح وتحديث الأرصدة.`);
    if (originReturnTab) {
      const returnTab = originReturnTab;
      setOriginReturnTab(null);
      navigateLedgerSection(returnTab);
    }
  };

  const handleUpdateCashVoucherTransaction = (updatedTx: TransactionRecord) => {
    if (!checkSectionPermission('deposit_withdrawal', 'edit', 'عذراً، لا تملك صلاحية تعديل سندات القبض والصرف.')) {
      return;
    }
    const prevTx = transactions.find(t => t.id === updatedTx.id);
    if (!prevTx) return;

    setTransfers(prev => prev.map(t => (t.id === updatedTx.id ? updatedTx : t)));

    AuthArchiveService.logAuditEvent({
      actionType: 'voucher:edit',
      entityType: 'transaction',
      entityId: updatedTx.code || updatedTx.id,
      summary: `تعديل سند ${updatedTx.type === 'cash_in' ? 'إيداع' : 'سحب'} #${updatedTx.code} - ${updatedTx.accountName || ''} (${updatedTx.amount} ${updatedTx.currency})`,
    });

    if (prevTx.status !== 'canceled') {
      const prevFactor = prevTx.type === 'cash_in' ? 1 : -1;
      const prevIQD = prevTx.currency === 'IQD' ? prevTx.amount : 0;
      const prevUSD = prevTx.currency === 'USD' ? prevTx.amount : 0;
      const prevClientName = prevTx.accountName?.trim().toLowerCase();

      const newFactor = updatedTx.type === 'cash_in' ? 1 : -1;
      const newIQD = updatedTx.currency === 'IQD' ? updatedTx.amount : 0;
      const newUSD = updatedTx.currency === 'USD' ? updatedTx.amount : 0;
      const newClientName = updatedTx.accountName?.trim().toLowerCase();

      setAccounts(prev => {
        let rolledBoxUpdated = false;
        const rolledBack = prev.map(acc => {
          if (acc.type === 'vault') return acc;
          const isBox = acc.type === 'cash_box' || acc.name.includes('صندوق') || acc.name.toLowerCase().includes('cash');
          if (!isBox) {
            const matchClient = prevTx.accountId
              ? acc.id === prevTx.accountId
              : (prevClientName && acc.name.trim().toLowerCase() === prevClientName);
            if (matchClient) {
              return {
                ...acc,
                balanceIQD: acc.balanceIQD - prevIQD * prevFactor,
                balanceUSD: acc.balanceUSD - prevUSD * prevFactor,
              };
            }
          } else {
            const matchBox = prevTx.cashBoxId ? acc.id === prevTx.cashBoxId : !rolledBoxUpdated;
            if (matchBox) {
              rolledBoxUpdated = true;
              return {
                ...acc,
                balanceIQD: acc.balanceIQD - prevIQD * prevFactor,
                balanceUSD: acc.balanceUSD - prevUSD * prevFactor,
              };
            }
          }
          return acc;
        });

        if (updatedTx.status === 'canceled') return rolledBack;

        let appliedBoxUpdated = false;
        return rolledBack.map(acc => {
          if (acc.type === 'vault') return acc;
          const isBox = acc.type === 'cash_box' || acc.name.includes('صندوق') || acc.name.toLowerCase().includes('cash');
          if (!isBox) {
            const matchClient = updatedTx.accountId
              ? acc.id === updatedTx.accountId
              : (newClientName && acc.name.trim().toLowerCase() === newClientName);
            if (matchClient) {
              return {
                ...acc,
                balanceIQD: acc.balanceIQD + newIQD * newFactor,
                balanceUSD: acc.balanceUSD + newUSD * newFactor,
              };
            }
          } else {
            const matchBox = updatedTx.cashBoxId ? acc.id === updatedTx.cashBoxId : !appliedBoxUpdated;
            if (matchBox) {
              appliedBoxUpdated = true;
              return {
                ...acc,
                balanceIQD: acc.balanceIQD + newIQD * newFactor,
                balanceUSD: acc.balanceUSD + newUSD * newFactor,
              };
            }
          }
          return acc;
        });
      });
    }

    showEditSuccessNotice(`تم حفظ تعديل السند رقم #${updatedTx.code} بنجاح وتحديث الأرصدة.`);
  };

  const handleOpenTransferOriginForEdit = (tx: TransactionRecord) => {
    setEditingExchangeTx(null);
    setEditingTransferTx(tx);
    if (currentTab === 'issue_transfer') {
      setIsIssueTransferModalOpen(false);
      return;
    }
    setIsIssueTransferModalOpen(true);
  };

  const handleOpenExchangeOriginForEdit = (tx: TransactionRecord) => {
    setEditingTransferTx(null);
    setEditingExchangeTx(tx);
    if (currentTab !== 'exchange') {
      setOriginReturnTab(currentTab);
    }
    navigateLedgerSection('exchange', { preserveEditing: true });
  };

  const handleOpenTransactionOriginForEdit = (tx: TransactionRecord) => {
    if (tx.type === 'exchange') {
      handleOpenExchangeOriginForEdit(tx);
      return;
    }
    handleOpenTransferOriginForEdit(tx);
  };

  const handleRedeemOTP = (otp: string, pin: string): boolean => {
    let matched = false;
    setTransfers(prev => prev.map(t => {
      if (t.otpCode === otp && t.status === 'ready_for_pickup') {
        matched = true;
        return {
          ...t,
          status: 'completed',
          completedAt: new Date().toISOString().replace('T', ' ').slice(0, 16),
        };
      }
      return t;
    }));
    return matched;
  };

  const handleRecordExchange = (fromCurr: CurrencyCode, toCurr: CurrencyCode, amount: number, result: number) => {
    const randomCode = `SL-EX-${Math.floor(100 + Math.random() * 900)}`;
    const newTx: TransactionRecord = {
      id: `tx-${Date.now()}`,
      code: randomCode,
      type: 'exchange',
      titleAr: `صرف ${amount.toLocaleString()} ${fromCurr} إلى ${toCurr}`,
      senderName: 'صندوق النقد الرئيسي',
      receiverName: 'عميل الصرافة',
      amount,
      currency: fromCurr,
      targetAmount: result,
      targetCurrency: toCurr,
      fee: 0,
      status: 'completed',
      createdAt: new Date().toISOString().replace('T', ' ').slice(0, 16),
      completedAt: new Date().toISOString().replace('T', ' ').slice(0, 16),
      notes: `صرف مباشر بسعر الصرف الحالي المعتمد`,
    };

    setTransfers(prev => [newTx, ...prev]);
  };

  const resolveAccountsScreenKey = () => {
    if (
      currentTab === 'bank_accounts' ||
      currentTab === 'clients_directory' ||
      currentTab === 'temporary_accounts' ||
      currentTab === 'commissions_expenses'
    ) {
      return [currentTab, 'accounts'];
    }
    return 'accounts';
  };

  const handleAddAccount = (newAcc: AccountItem) => {
    if (!checkSectionPermission(resolveAccountsScreenKey(), 'create', 'عذراً، لا تملك صلاحية إضافة حسابات جديدة.')) {
      return;
    }
    setAccounts(prev => [newAcc, ...prev]);
  };

  const handleUpdateAccount = (updatedAcc: AccountItem) => {
    if (!checkSectionPermission(resolveAccountsScreenKey(), 'edit', 'عذراً، لا تملك صلاحية تعديل بيانات الحسابات.')) {
      return;
    }
    setAccounts(prev => prev.map(a => a.id === updatedAcc.id ? updatedAcc : a));
  };

  const handleDeleteAccount = (id: string) => {
    if (!checkSectionPermission(resolveAccountsScreenKey(), 'delete', 'عذراً، لا تملك صلاحية حذف الحسابات.')) {
      return;
    }
    const target = accounts.find(a => a.id === id);
    if (target?.isSystem || isUnpaidIncomingAccount(target)) {
      showPermissionNotice('لا يمكن حذف حساب النظام الأساسي «حوالات واردة لم تسلم».');
      return;
    }
    setAccounts(prev => prev.filter(a => a.id !== id));
  };

  const handleToggleLockAccount = (id: string) => {
    if (!checkSectionPermission(resolveAccountsScreenKey(), 'edit', 'عذراً، لا تملك صلاحية قفل أو فتح الحسابات.')) {
      return;
    }
    setAccounts(prev => prev.map(a => a.id === id ? { ...a, isLocked: !a.isLocked } : a));
  };

  const handleClearAllAccounts = () => {
    if (!checkSectionPermission('accounts', 'delete', 'عذراً، لا تملك صلاحية تفريغ دليل الحسابات.')) {
      return;
    }
    setAccounts(prev => ensureSystemAccounts(prev.filter(a => a.isSystem || isUnpaidIncomingAccount(a))));
  };

  const handleAddFiles = (newFiles: UploadedProjectFile[]) => {
    setUploadedFiles(prev => [...prev, ...newFiles]);
    setActiveView('files');
  };

  const effectiveArchiveUser = archiveUser || AuthArchiveService.getCurrentUser();
  const canAddTransferDocs = Boolean(
    effectiveArchiveUser?.role === 'admin' || effectiveArchiveUser?.permissions?.canAddTransferDocs
  );
  const canViewSensitiveDocs = Boolean(
    effectiveArchiveUser?.role === 'admin' || effectiveArchiveUser?.permissions?.canViewSensitiveDocs
  );
  const canDeleteSensitiveDocs = Boolean(
    effectiveArchiveUser?.role === 'admin' || effectiveArchiveUser?.permissions?.canDeleteSensitiveDocs
  );

  // لوحة تسجيل الدخول للبرنامج (إذا لم يكن هناك جلسة نشطة)
  if (!currentUser) {
    return (
      <LoginScreen
        companyName={companyName}
        companyLogo={companyLogo}
        onLoginSuccess={handleLoginSuccess}
        onBackToArchive={onBackToArchive}
      />
    );
  }

  return (
    <div className={`fin-theme ${
      hideTopHeader
        ? 'flex-1 w-full min-h-0 bg-transparent'
        : 'h-[100dvh] max-h-[100dvh] w-full fixed inset-0 bg-gradient-to-br from-[#192a34] via-[#0e171e] to-[#070c10]'
    } overflow-hidden flex flex-col font-['Cairo',sans-serif] antialiased selection:bg-[#00d2be] selection:text-[#071115] transition-colors duration-200 text-[#071115]`} dir="rtl">
      {!hideTopHeader && (
        <div
          aria-hidden="true"
          className="no-print absolute inset-0 bg-[radial-gradient(circle_at_top,rgba(0,210,190,0.09),transparent_58%)] pointer-events-none"
        />
      )}
      
      {/* 1. الشريط العلوي (يُخفى تلقائياً عند التضمين داخل الشريط العلوي الموحد للنظام) */}
      {!hideTopHeader && (
        <header className="w-full h-14 px-4 sm:px-6 flex items-center justify-between border-b-2 border-[#00d2be] bg-gradient-to-b from-[#1d303b] to-[#0d161d] text-white shrink-0 z-40 transition-colors duration-200 select-none shadow-md">
          {/* الجانب الأيمن: الشعار واسم الشركة والنظام */}
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setCurrentTab('dashboard')}
              className="flex items-center gap-2.5 hover:opacity-95 transition-opacity cursor-pointer text-right"
              title="العودة للرئيسية"
            >
              <div className="fin-header-badge w-10 h-10 rounded-xl flex items-center justify-center overflow-hidden p-1 shrink-0">
                {companyLogo ? (
                  <img src={companyLogo} alt="Logo" className="w-full h-full object-contain" />
                ) : (
                  <svg className="w-6 h-6 drop-shadow-sm" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <path d="M12 2L3 7V17L12 22L21 17V7L12 2Z" fill="#0d161d" stroke="#071115" strokeWidth="1.5" strokeLinejoin="round"/>
                    <path d="M12 6V18M7.5 9.5L16.5 14.5M16.5 9.5L7.5 14.5" stroke="#2ee6d5" strokeWidth="1.8" strokeLinecap="round"/>
                    <circle cx="12" cy="12" r="2.5" fill="#00d2be" stroke="#ffffff" strokeWidth="1"/>
                  </svg>
                )}
              </div>
              <div className="flex flex-col text-right">
                <h1 className="text-sm sm:text-base font-black tracking-tight leading-tight truncate max-w-[200px] sm:max-w-xs text-white" title={companyName}>
                  {companyName || 'شركة الصرافة والحوالات'}
                </h1>
                <div className="flex items-center gap-1.5 text-[10px] sm:text-[11px]">
                  <span className="text-[#2ee6d5] font-bold">
                    منظومة الصيرفة والأرشفة الموحدة
                  </span>
                  <span className="text-white/30">•</span>
                  <span className="font-semibold text-slate-300">
                    Smart Ledger
                  </span>
                </div>
              </div>
            </button>
          </div>

          {/* الجانب الأيسر: اسم اليوزر • زر العودة / الخروج */}
          <div className="flex items-center gap-2 sm:gap-3">
            <div 
              className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg border bg-[#091015] border-white/15 text-white transition-colors"
              title={`${currentUser?.fullName || 'المستخدم'} (${currentUser?.userType || 'مدير'})`}
            >
              <div className="w-7 h-7 rounded-md bg-gradient-to-b from-[#5ef7e8] to-[#00d2be] text-[#071115] flex items-center justify-center font-black text-xs shadow-xs shrink-0">
                {currentUser?.fullName ? currentUser.fullName.slice(0, 2) : 'م.ع'}
              </div>
              <div className="flex flex-col text-right">
                <span className="text-xs font-black truncate max-w-[120px] sm:max-w-[160px] leading-tight">
                  {currentUser?.fullName || 'المدير العام'}
                </span>
                <span className="text-[9.5px] font-bold leading-tight text-[#2ee6d5]">
                  {currentUser?.userType === 'admin' || currentUser?.userType === 'مدير' || currentUser?.userType === 'الادارة'
                    ? 'مدير (صلاحيات كاملة)'
                    : currentUser?.userType === 'branch_manager' || currentUser?.userType === 'مدير فرع'
                    ? 'مدير فرع'
                    : 'موظف'}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={handleToggleTheme}
              className="fin-btn-dark px-2.5 py-1.5 rounded-lg text-xs flex items-center gap-1.5 cursor-pointer"
              title={isDarkMode ? 'التحويل إلى الوضع النهاري' : 'التحويل إلى الوضع الليلي'}
            >
              {isDarkMode ? <Sun className="w-4 h-4 text-[#2ee6d5]" /> : <Moon className="w-4 h-4 text-[#2ee6d5]" />}
              <span className="hidden lg:inline text-[11px]">
                {isDarkMode ? 'نهاري' : 'ليلي'}
              </span>
            </button>

            {onBackToArchive && (
              <button
                type="button"
                onClick={onBackToArchive}
                className="fin-btn-gold px-3 py-1.5 rounded-lg text-xs flex items-center gap-1.5 cursor-pointer"
                title="العودة إلى نظام الأرشيف"
              >
                <ArrowRight className="w-4 h-4" />
                <span className="text-[11px]">الأرشيف</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleLogout}
              className="fin-btn-danger px-3 py-1.5 rounded-lg text-xs flex items-center gap-1.5 cursor-pointer"
              title="تسجيل الخروج من المحاسب الذكي"
            >
              <LogOut className="w-4 h-4" />
              <span className="text-[11px]">خروج</span>
            </button>
          </div>
        </header>
      )}

      {/* 2. Main Workspace Layout */}
      <div className="flex-1 flex overflow-hidden min-h-0 h-full w-full">
        
        {/* Right RTL Sidebar (يظهر فقط في الوضع المستقل، ويُخفى في النظام الموحد لأن كل الخيارات بالصفحة الرئيسية) */}
        {!hideTopHeader && (
          <WebSidebar
            currentTab={currentTab}
            onSelectTab={(tab) => {
              if (tab === 'settings' && currentTab !== 'settings') {
                setPreviousTab(currentTab);
              }
              navigateLedgerSection(tab);
              if (activeView !== 'web') setActiveView('web');
            }}
            settingsSubTab={settingsSubTab}
            onSelectSettingsSubTab={(sub) => setSettingsSubTab(sub)}
            onBackFromSettings={() => setCurrentTab(previousTab || 'dashboard')}
            onOpenNewTransaction={() => {
              if (checkCanCreateTransaction()) {
                navigateLedgerSection('issue_transfer');
              }
            }}
            activeView={activeView}
            onSwitchView={(v) => setActiveView(v)}
            transactionsCount={transactions.length}
            companyName={companyName}
            companyLogo={companyLogo}
            onLogout={handleLogout}
            currentUser={currentUser}
            userName={currentUser.fullName}
            userRole={currentUser.userType}
            isDarkMode={isDarkMode}
            onToggleTheme={handleToggleTheme}
          />
        )}

        {/* Content Area */}
        <div className="relative z-10 flex-1 flex flex-col min-w-0 min-h-0 transition-colors duration-200 bg-transparent overflow-y-auto">
          {/* شريط حالة الترخيص والفترة التجريبية العلوي */}
          {editionInfo?.isClientEdition && (
            <>
              {/* في حال انتهاء الفترة التجريبية */}
              {editionInfo.isTrialExpired && (
                <div className="bg-gradient-to-r from-rose-800 via-rose-700 to-red-900 text-white px-4 py-2.5 flex items-center justify-between text-xs font-bold border-b border-rose-900 shadow-md shrink-0 sticky top-0 z-20">
                  <div className="flex items-center gap-2.5">
                    <AlertTriangle className="w-4 h-4 text-rose-200 animate-pulse shrink-0" />
                    <span>
                      انتهت فترة الاستخدام التجريبي (30 يوماً). تم قفل إنشاء القيود المحاسبية، بينما يمكنك تصفح واستعراض البيانات بحرية تامة.
                    </span>
                  </div>
                  <button
                    onClick={() => {
                      if (onNavigateUnifiedSection) {
                        onNavigateUnifiedSection('settings');
                        return;
                      }
                      setPreviousTab(currentTab);
                      setCurrentTab('settings');
                      setSettingsSubTab('license');
                    }}
                    className="bg-white text-rose-900 hover:bg-rose-50 px-3.5 py-1 rounded-lg text-xs font-black flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs shrink-0"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    <span>تفعيل النسخة الآن</span>
                  </button>
                </div>
              )}

              {/* في حال كانت الفترة التجريبية نشطة */}
              {editionInfo.activationStatus === 'trial' && !editionInfo.isTrialExpired && (
                <div className="bg-gradient-to-r from-amber-600 via-amber-700 to-orange-700 text-white px-4 py-1.5 flex items-center justify-between text-[11px] font-bold border-b border-amber-800 shadow-xs shrink-0">
                  <div className="flex items-center gap-2">
                    <Clock className="w-3.5 h-3.5 text-amber-200 shrink-0" />
                    <span>
                      نسخة تجريبية نشطة لشركة «{editionInfo.companyName}» (متبقي {editionInfo.remainingTrialDays} يوماً على انتهاء التجربة).
                    </span>
                  </div>
                  <button
                    onClick={() => {
                      if (onNavigateUnifiedSection) {
                        onNavigateUnifiedSection('settings');
                        return;
                      }
                      setPreviousTab(currentTab);
                      setCurrentTab('settings');
                      setSettingsSubTab('license');
                    }}
                    className="bg-black/20 hover:bg-black/30 text-white border border-white/20 px-2.5 py-0.5 rounded-lg text-[10px] font-bold flex items-center gap-1 transition-colors cursor-pointer"
                  >
                    <KeyRound className="w-3 h-3 text-amber-300" />
                    <span>تفعيل النسخة</span>
                  </button>
                </div>
              )}
            </>
          )}

          {permissionNotice && (
            <div className="mx-4 mt-3 px-4 py-2.5 rounded-xl bg-rose-50 border border-rose-300 text-rose-800 text-xs font-bold flex items-center justify-between gap-3 shadow-sm shrink-0">
              <div className="flex items-center gap-2">
                <Lock className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{permissionNotice}</span>
              </div>
              <button
                type="button"
                onClick={() => setPermissionNotice(null)}
                className="text-rose-700 hover:text-rose-900 font-black text-[11px] px-2 py-0.5 rounded cursor-pointer"
              >
                إغلاق
              </button>
            </div>
          )}

          {editSuccessNotice && (
            <div className="mx-4 mt-3 px-4 py-2.5 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-900 text-xs font-bold flex items-center justify-between gap-3 shadow-sm shrink-0 animate-in fade-in duration-150">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{editSuccessNotice}</span>
              </div>
              <button
                type="button"
                onClick={() => setEditSuccessNotice(null)}
                className="text-emerald-700 hover:text-emerald-950 font-black text-[11px] px-2 py-0.5 rounded cursor-pointer"
              >
                إغلاق
              </button>
            </div>
          )}

          {/* Screen Body Router */}
          <main className="flex-1 flex flex-col w-full min-h-0 px-3 sm:px-6 py-2.5 sm:py-3.5 print:p-0 print:max-w-none">
            {activeView === 'web' && (
              <>
                {currentTab === 'dashboard' && (
                  <WebDashboardScreen
                    accounts={accounts}
                    transactions={transactions}
                    currencies={currencies}
                    onOpenNewTransaction={() => {
                      if (checkCanCreateTransaction()) {
                        setIsNewTxModalOpen(true);
                      }
                    }}
                    onViewReceipt={(tx) => setActiveReceiptTx(tx)}
                    isDarkMode={isDarkMode}
                    currentUser={currentUser}
                    companyName={companyName}
                    companyPhone={companyPhone}
                    companyAddress={companyAddress}
                    companyLogo={companyLogo}
                    onNavigateTab={(tab) => {
                      if (tab === 'files') {
                        setActiveView('files');
                      } else if (tab === 'mobile') {
                        setActiveView('mobile');
                      } else {
                        navigateLedgerSection(tab);
                      }
                    }}
                    onToggleTheme={handleToggleTheme}
                    onLogout={handleLogout}
                    onOpenSetup={() => setIsSetupModalOpen(true)}
                  />
                )}

                {currentTab === 'issue_transfer' && (
                  <WebIssueTransferScreen
                    isEmbedded={true}
                    isOpen={true}
                    onClose={() => navigateLedgerSection('dashboard')}
                    onNavigateToTransfers={() => navigateLedgerSection('transfers')}
                    onNavigateToPayout={() => navigateLedgerSection('payout_transfer')}
                    accounts={accounts}
                    agents={agents}
                    currencies={currencies}
                    transactions={transactions}
                    onCreateTransaction={handleTransactionCreated}
                    onUpdateTransaction={handleUpdateTransferTransaction}
                    initialEditingTx={editingTransferTx}
                    onClearEditingTx={() => setEditingTransferTx(null)}
                    onViewReceipt={(tx) => setActiveReceiptTx(tx)}
                    companyName={companyName}
                    systemUser={systemUser}
                    canAddTransferDocs={canAddTransferDocs}
                    canViewSensitiveDocs={canViewSensitiveDocs}
                    canDeleteSensitiveDocs={canDeleteSensitiveDocs}
                    onNavigateToBankAccounts={() => navigateLedgerSection('bank_accounts')}
                  />
                )}

                {currentTab === 'payout_transfer' && (
                  <WebPayoutTransferScreen
                    isEmbedded={true}
                    isOpen={true}
                    onClose={() => navigateLedgerSection('dashboard')}
                    onNavigateToIssue={() => navigateLedgerSection('issue_transfer')}
                    onNavigateToTransfers={() => navigateLedgerSection('transfers')}
                    onOpenOriginForEdit={handleOpenTransferOriginForEdit}
                    transactions={transactions}
                    accounts={accounts}
                    agents={agents}
                    onPayout={handlePayout}
                    onCancelTransfer={handleCancelTransfer}
                    onViewReceipt={(tx) => setActiveReceiptTx(tx)}
                    companyName={companyName}
                    systemUser={systemUser}
                    canAddTransferDocs={canAddTransferDocs}
                    canViewSensitiveDocs={canViewSensitiveDocs}
                    canDeleteSensitiveDocs={canDeleteSensitiveDocs}
                  />
                )}

                {currentTab === 'deposit_withdrawal' && (
                  <WebDepositWithdrawalScreen
                    isEmbedded={true}
                    isOpen={true}
                    onClose={() => navigateLedgerSection('dashboard')}
                    accounts={accounts}
                    transactions={transactions}
                    onCreateTransaction={handleTransactionCreated}
                    onUpdateTransaction={handleUpdateCashVoucherTransaction}
                    onViewReceipt={(tx) => setActiveReceiptTx(tx)}
                    companyName={companyName}
                    systemUser={systemUser}
                  />
                )}

                {currentTab === 'fund_transfer' && (
                  <WebFundTransferScreen
                    isEmbedded={true}
                    isOpen={true}
                    onClose={() => navigateLedgerSection('dashboard')}
                    accounts={accounts}
                    transactions={transactions}
                    currencies={currencies}
                    onCreateTransaction={handleTransactionCreated}
                    companyName={companyName}
                    systemUser={systemUser}
                    onOpenReceipt={(tx) => setActiveReceiptTx(tx)}
                  />
                )}

                {currentTab === 'double_entry' && (
                  <WebDoubleEntryScreen
                    isEmbedded={true}
                    isOpen={true}
                    onClose={() => navigateLedgerSection('dashboard')}
                    accounts={accounts}
                    transactions={transactions}
                    onCreateTransaction={handleTransactionCreated}
                    onViewReceipt={(tx) => setActiveReceiptTx(tx)}
                    companyName={companyName}
                    systemUser={systemUser}
                  />
                )}

                {currentTab === 'trial_balance' && (
                  <WebTrialBalanceScreen
                    accounts={accounts}
                    transactions={transactions}
                    currencies={currencies}
                    companyName={companyName}
                    systemUser={currentUser.fullName}
                    isDarkMode={isDarkMode}
                    onClose={() => navigateLedgerSection('dashboard')}
                    onNavigateToStatement={(accId) => {
                      setStatementInitialAccountId(accId);
                      navigateLedgerSection('statement');
                    }}
                  />
                )}

                {currentTab === 'accounts' && (
                  <WebAccountsScreen
                    accounts={accounts}
                    currencies={currencies}
                    onAddAccount={handleAddAccount}
                    onUpdateAccount={handleUpdateAccount}
                    onDeleteAccount={handleDeleteAccount}
                    onToggleLockAccount={handleToggleLockAccount}
                    onClearAllAccounts={handleClearAllAccounts}
                    onCreateTransaction={handleTransactionCreated}
                    onOpenNewTransaction={() => setIsNewTxModalOpen(true)}
                    onClose={() => navigateLedgerSection('dashboard')}
                    onNavigateToBankAccounts={() => navigateLedgerSection('bank_accounts')}
                  />
                )}

                {currentTab === 'temporary_accounts' && (
                  <WebTemporaryAccountsScreen
                    accounts={accounts}
                    transactions={transactions}
                    onAddAccount={handleAddAccount}
                    onUpdateAccount={handleUpdateAccount}
                    onCreateTransaction={handleTransactionCreated}
                    onNavigateToStatement={(accId) => {
                      setStatementInitialAccountId(accId);
                      navigateLedgerSection('statement');
                    }}
                    systemUser={systemUser}
                    onClose={() => navigateLedgerSection('dashboard')}
                  />
                )}

                {currentTab === 'commissions_expenses' && (
                  <WebCommissionsExpensesScreen
                    accounts={accounts}
                    transactions={transactions}
                    onAddAccount={handleAddAccount}
                    onCreateTransaction={handleTransactionCreated}
                    systemUser={systemUser}
                    onClose={() => navigateLedgerSection('dashboard')}
                  />
                )}

                {currentTab === 'clients_directory' && (
                  <WebClientsDirectoryScreen
                    accounts={accounts}
                    transactions={transactions}
                    onAddAccount={handleAddAccount}
                    onUpdateAccount={handleUpdateAccount}
                    onNavigateToStatement={(accId) => {
                      setStatementInitialAccountId(accId);
                      navigateLedgerSection('statement');
                    }}
                    canAddDocs={canAddTransferDocs}
                    canViewSensitiveDocs={canViewSensitiveDocs}
                    canDeleteSensitiveDocs={canDeleteSensitiveDocs}
                    onClose={() => navigateLedgerSection('dashboard')}
                  />
                )}

                {currentTab === 'bank_accounts' && (
                  <WebBankAccountsScreen
                    accounts={accounts}
                    transactions={transactions}
                    currencies={currencies}
                    onAddAccount={handleAddAccount}
                    onUpdateAccount={handleUpdateAccount}
                    onDeleteAccount={handleDeleteAccount}
                    onToggleLockAccount={handleToggleLockAccount}
                    onPayoutTransfer={handlePayout}
                    companyName={companyName}
                    systemUser={currentUser.fullName}
                    onClose={() => navigateLedgerSection('dashboard')}
                    onNavigateToStatement={(accId) => {
                      setStatementInitialAccountId(accId);
                      navigateLedgerSection('statement');
                    }}
                    onNavigateToPayout={() => navigateLedgerSection('payout_transfer')}
                    onOpenIssueTransferWithBank={() => {
                      navigateLedgerSection('issue_transfer');
                    }}
                  />
                )}

                {currentTab === 'report_designer' && (
                  <WebReportDesignerScreen
                    accounts={accounts}
                    transactions={transactions}
                    currencies={currencies}
                    companyName={companyName}
                    companyPhone={companyPhone}
                    companyAddress={companyAddress}
                    companyLogo={companyLogo}
                    systemUser={currentUser?.fullName || systemUser}
                    onClose={() => navigateLedgerSection('dashboard')}
                  />
                )}

                {currentTab === 'transfers' && (
                  <WebTransfersScreen
                    transactions={transactions}
                    onOpenNewTransaction={() => navigateLedgerSection('issue_transfer')}
                    onNavigateToIssue={() => navigateLedgerSection('issue_transfer')}
                    onNavigateToPayout={() => navigateLedgerSection('payout_transfer')}
                    onOpenOriginForEdit={handleOpenTransferOriginForEdit}
                    onViewReceipt={(tx) => setActiveReceiptTx(tx)}
                    onPayout={handlePayout}
                    onCancelTransfer={handleCancelTransfer}
                    canAddTransferDocs={canAddTransferDocs}
                    canViewSensitiveDocs={canViewSensitiveDocs}
                    canDeleteSensitiveDocs={canDeleteSensitiveDocs}
                    onClose={() => navigateLedgerSection('dashboard')}
                  />
                )}

                {currentTab === 'statement' && (
                  <WebAccountStatementScreen
                    accounts={accounts}
                    transactions={transactions}
                    initialAccountId={statementInitialAccountId}
                    onOpenOriginForEdit={handleOpenTransactionOriginForEdit}
                    companyName={companyName}
                    companyPhone={companyPhone}
                    companyAddress={companyAddress}
                    companyLogo={companyLogo}
                    systemUser={currentUser?.fullName || systemUser}
                    onClose={() => navigateLedgerSection('dashboard')}
                  />
                )}

                {currentTab === 'exchange' && (
                  <WebExchangeScreen
                    accounts={accounts}
                    currencies={currencies}
                    transactions={transactions}
                    onCreateTransaction={handleTransactionCreated}
                    onUpdateTransaction={handleUpdateExchangeTransaction}
                    initialEditingTx={editingExchangeTx}
                    onClearEditingTx={() => setEditingExchangeTx(null)}
                    onCancelTransaction={handleCancelExchange}
                    onViewReceipt={(tx) => setActiveReceiptTx(tx)}
                    companyName={companyName}
                    systemUser={currentUser.fullName}
                    onClose={() => navigateLedgerSection('dashboard')}
                  />
                )}

                {currentTab === 'network' && (
                  <WebAgentNetworkScreen
                    agents={agents}
                    transactions={transactions}
                    onOpenNewTransaction={() => setIsNewTxModalOpen(true)}
                    onRedeemOTP={handleRedeemOTP}
                    onClose={() => navigateLedgerSection('dashboard')}
                  />
                )}

                {currentTab === 'deposits' && (
                  <WebCashFlowScreen
                    transactions={transactions}
                    accounts={accounts}
                    companyName={companyName}
                    companyPhone={companyPhone}
                    companyAddress={companyAddress}
                    companyLogo={companyLogo}
                    systemUser={currentUser?.fullName || systemUser}
                    onOpenNewTransaction={() => setIsNewTxModalOpen(true)}
                    onViewReceipt={(tx) => setActiveReceiptTx(tx)}
                    onClose={() => navigateLedgerSection('dashboard')}
                  />
                )}

                {currentTab === 'cash_flow' && (
                  <WebCashFlowScreen
                    transactions={transactions}
                    accounts={accounts}
                    companyName={companyName}
                    companyPhone={companyPhone}
                    companyAddress={companyAddress}
                    companyLogo={companyLogo}
                    systemUser={currentUser?.fullName || systemUser}
                    onOpenNewTransaction={() => setIsNewTxModalOpen(true)}
                    onViewReceipt={(tx) => setActiveReceiptTx(tx)}
                    onClose={() => navigateLedgerSection('dashboard')}
                  />
                )}

                {currentTab === 'settings' && (
                  <WebSettingsScreen
                    activeTab={settingsSubTab}
                    onSelectTab={(sub) => setSettingsSubTab(sub)}
                    companyInfo={{
                      name: companyName,
                      phone: companyPhone,
                      address: companyAddress,
                      logo: companyLogo,
                    }}
                    onUpdateCompanyInfo={(info) => {
                      if (!editionInfo?.isClientEdition) {
                        setCompanyName(info.name);
                      }
                      setCompanyPhone(info.phone);
                      setCompanyAddress(info.address);
                      setCompanyLogo(info.logo || '');
                    }}
                    editionInfo={editionInfo}
                    onRefreshEditionInfo={fetchEditionInfo}
                    currentUser={{
                      name: currentUser.fullName,
                      role: currentUser.userType,
                      email: currentUser.username ? `${currentUser.username}@smartledger.iq` : 'admin@smartledger.iq',
                    }}
                    onUpdateCurrentUser={(usr) => setSystemUser(usr.name)}
                    accounts={accounts}
                    transactions={transactions}
                    currencies={currencies}
                    onRestoreData={(restored) => {
                      if (restored.accounts && restored.accounts.length > 0) {
                        setAccounts(ensureSystemAccounts(restored.accounts));
                      }
                      if (restored.transactions && restored.transactions.length > 0) {
                        setTransfers(restored.transactions);
                      }
                      if (restored.currencies && restored.currencies.length > 0) {
                        setCurrencies(restored.currencies);
                      }
                      if (restored.companyInfo) {
                        if (restored.companyInfo.name) setCompanyName(restored.companyInfo.name);
                        if (restored.companyInfo.phone) setCompanyPhone(restored.companyInfo.phone);
                        if (restored.companyInfo.address) setCompanyAddress(restored.companyInfo.address);
                        if (restored.companyInfo.logo) setCompanyLogo(restored.companyInfo.logo);
                      }
                    }}
                    onClose={() => setCurrentTab(previousTab || 'dashboard')}
                  />
                )}
              </>
            )}

            {activeView === 'mobile' && (
              <SmartLedgerMobileSimulator
                accounts={accounts}
                transactions={transactions}
                currencies={currencies}
                agents={agents}
                onOpenNewTransaction={() => setIsNewTxModalOpen(true)}
                onViewReceipt={(tx) => setActiveReceiptTx(tx)}
              />
            )}

            {activeView === 'files' && (
              <ProjectFilesAnalyzer
                uploadedFiles={uploadedFiles}
                onAddFiles={handleAddFiles}
                onClearFiles={() => setUploadedFiles([])}
                onSwitchToWeb={() => setActiveView('web')}
                onSwitchToMobile={() => setActiveView('mobile')}
              />
            )}
          </main>

        </div>

      </div>

      {/* Desktop Style Issue Transfer Window Modal (في حال فتحها كنافذة منبثقة مستقلة) */}
      {isIssueTransferModalOpen && currentTab !== 'issue_transfer' && (
        <WebIssueTransferScreen
          isOpen={isIssueTransferModalOpen}
          isEmbedded={false}
          onClose={() => {
            setIsIssueTransferModalOpen(false);
            setEditingTransferTx(null);
          }}
          accounts={accounts}
          agents={agents}
          currencies={currencies}
          transactions={transactions}
          onCreateTransaction={handleTransactionCreated}
          onUpdateTransaction={handleUpdateTransferTransaction}
          initialEditingTx={editingTransferTx}
          onClearEditingTx={() => setEditingTransferTx(null)}
          onViewReceipt={(tx) => setActiveReceiptTx(tx)}
          companyName={companyName}
          systemUser={systemUser}
          canAddTransferDocs={canAddTransferDocs}
          canViewSensitiveDocs={canViewSensitiveDocs}
          canDeleteSensitiveDocs={canDeleteSensitiveDocs}
          onNavigateToBankAccounts={() => {
            setIsIssueTransferModalOpen(false);
            setCurrentTab('bank_accounts');
          }}
        />
      )}

      {/* Desktop Style Payout Transfer Window Modal (تسلم حوالة - في حال فتحها كنافذة مستقلة) */}
      {isPayoutTransferModalOpen && currentTab !== 'payout_transfer' && (
        <WebPayoutTransferScreen
          isOpen={isPayoutTransferModalOpen}
          isEmbedded={false}
          onClose={() => {
            setIsPayoutTransferModalOpen(false);
          }}
          onOpenOriginForEdit={handleOpenTransferOriginForEdit}
          transactions={transactions}
          accounts={accounts}
          agents={agents}
          onPayout={handlePayout}
          onCancelTransfer={handleCancelTransfer}
          onViewReceipt={(tx) => setActiveReceiptTx(tx)}
          companyName={companyName}
          systemUser={systemUser}
          canAddTransferDocs={canAddTransferDocs}
          canViewSensitiveDocs={canViewSensitiveDocs}
          canDeleteSensitiveDocs={canDeleteSensitiveDocs}
        />
      )}

      {/* Desktop Style Deposit & Withdrawal Window Modal (سحب وإيداع - في حال فتحها كنافذة مستقلة) */}
      {isDepositWithdrawalModalOpen && currentTab !== 'deposit_withdrawal' && (
        <WebDepositWithdrawalScreen
          isOpen={isDepositWithdrawalModalOpen}
          isEmbedded={false}
          onClose={() => setIsDepositWithdrawalModalOpen(false)}
          accounts={accounts}
          transactions={transactions}
          onCreateTransaction={handleTransactionCreated}
          onUpdateTransaction={handleUpdateCashVoucherTransaction}
          onViewReceipt={(tx) => setActiveReceiptTx(tx)}
          companyName={companyName}
          systemUser={systemUser}
        />
      )}

      {/* Desktop Style Double Entry Voucher Modal (إضافة قيد يومية مزدوج - في حال فتحها كنافذة مستقلة) */}
      {isDoubleEntryModalOpen && currentTab !== 'double_entry' && (
        <WebDoubleEntryScreen
          isOpen={isDoubleEntryModalOpen}
          isEmbedded={false}
          onClose={() => setIsDoubleEntryModalOpen(false)}
          accounts={accounts}
          transactions={transactions}
          onCreateTransaction={handleTransactionCreated}
          onViewReceipt={(tx) => setActiveReceiptTx(tx)}
          companyName={companyName}
          systemUser={systemUser}
        />
      )}

      {/* Desktop Style Fund Transfer Window Modal (مناقلة بين الصناديق - في حال فتحها كنافذة مستقلة) */}
      {isFundTransferModalOpen && currentTab !== 'fund_transfer' && (
        <WebFundTransferScreen
          isOpen={isFundTransferModalOpen}
          isEmbedded={false}
          onClose={() => setIsFundTransferModalOpen(false)}
          accounts={accounts}
          transactions={transactions}
          currencies={currencies}
          onCreateTransaction={handleTransactionCreated}
          companyName={companyName}
          systemUser={systemUser}
          onOpenReceipt={(tx) => setActiveReceiptTx(tx)}
        />
      )}

      {/* Unified New Transaction Modal */}
      <NewTransactionModal
        isOpen={isNewTxModalOpen}
        onClose={() => setIsNewTxModalOpen(false)}
        accounts={accounts}
        agents={agents}
        onTransactionCreated={handleTransactionCreated}
      />

      {/* Official Printable Voucher / Receipt Modal */}
      <TransactionReceiptModal
        transaction={activeReceiptTx}
        onClose={() => setActiveReceiptTx(null)}
        companyName={companyName}
        companyPhone={companyPhone}
        companyAddress={companyAddress}
        companyLogo={companyLogo}
      />

      {/* Client Activation & Setup Modal (First Launch Choice: 30-Day Trial or Direct Key) */}
      <ClientActivationModal
        isOpen={isSetupModalOpen}
        editionInfo={editionInfo}
        onSuccess={() => {
          setIsSetupModalOpen(false);
          fetchEditionInfo();
        }}
        onClose={() => setIsSetupModalOpen(false)}
      />

      {/* License Locked Modal (When Trial Expired and client attempts to make an entry) */}
      <LicenseLockedModal
        isOpen={isLicenseLockedModalOpen}
        editionInfo={editionInfo}
        onClose={() => setIsLicenseLockedModalOpen(false)}
        onSuccess={() => {
          setIsLicenseLockedModalOpen(false);
          fetchEditionInfo();
        }}
        onNavigateToSettingsLicense={() => {
          if (onNavigateUnifiedSection) {
            onNavigateUnifiedSection('settings');
            return;
          }
          setPreviousTab(currentTab);
          setCurrentTab('settings');
          setSettingsSubTab('license');
        }}
      />

    </div>
  );
}
