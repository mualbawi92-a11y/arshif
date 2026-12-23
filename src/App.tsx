import React, { useState, useEffect, useRef, Suspense } from 'react';
import {
  OrgDepartment,
  Department,
  ArchivedBook,
  BookTemplateForm,
  AppThemeId,
  SystemUser,
} from './types';
import { ArchiveStorage } from './services/storage';
import { AuthArchiveService } from './services/authArchive';
import { DepartmentsManager } from './components/DepartmentsManager';
import { BookTemplateManager } from './components/BookTemplateManager';
import { ArchiveExplorerView } from './components/ArchiveExplorerView';
import { SettingsView } from './components/SettingsView';
import { LoginView } from './components/LoginView';
import { AdminUsersView } from './components/AdminUsersView';
import { AgentPortalView } from './components/AgentPortalView';
import { UnifiedArchiveMode, UnifiedArchiveView } from './components/UnifiedArchiveView';
import {
  DashboardOptionItem,
  OptionsShell,
} from './components/OptionsHubDashboard';
import { ArchiveHubView } from './components/ArchiveHubView';
import { DeviceAutoManager } from './services/deviceAutoManager';
import { GlobalSystemSettingsService } from './services/globalSystemSettings';
import { hasUnifiedPermission } from './services/unifiedPermissions';
import { WebScreenTab } from './modules/smart-ledger/components/web/WebSidebar';
import { installSequentialEnterNavigation } from './utils/sequentialEnterNavigation';

import type { RateDisplaySectionTab } from './modules/rate-display/RateDisplayModule';

const SmartLedgerApp = React.lazy(() => import('./modules/smart-ledger/SmartLedgerApp'));
const RateDisplayModule = React.lazy(() => import('./modules/rate-display/RateDisplayModule'));
const CashFlowMobileApp = React.lazy(() => import('./modules/cash-flow-mobile/CashFlowMobileApp'));

type UnifiedSectionId =
  | 'home'
  | 'smart_ledger:transfers'
  | 'smart_ledger:issue_transfer'
  | 'smart_ledger:payout_transfer'
  | 'smart_ledger:deposit_withdrawal'
  | 'smart_ledger:exchange'
  | 'smart_ledger:double_entry'
  | 'smart_ledger:fund_transfer'
  | 'smart_ledger:statement'
  | 'smart_ledger:temporary_accounts'
  | 'smart_ledger:accounts'
  | 'smart_ledger:trial_balance'
  | 'smart_ledger:clients_directory'
  | 'smart_ledger:commissions_expenses'
  | 'smart_ledger:bank_accounts'
  | 'smart_ledger:report_designer'
  | 'rate_display'
  | 'rate_display:screen'
  | 'rate_display:usd'
  | 'rate_display:currencies'
  | 'rate_display:ads'
  | 'rate_display:logs'
  | 'rate_display:links'
  | 'archive_hub'
  | 'archive'
  | 'explorer'
  | 'departments'
  | 'template'
  | 'users_archive'
  | 'mobile_app'
  | 'settings';

const SECTION_LABELS: Record<UnifiedSectionId, string> = {
  home: 'سطح المكتب',
  'smart_ledger:transfers': 'الحوالات',
  'smart_ledger:issue_transfer': 'إصدار الحوالات',
  'smart_ledger:payout_transfer': 'تسليم الحوالات النقدية',
  'smart_ledger:deposit_withdrawal': 'سحب وإيداع',
  'smart_ledger:exchange': 'الصرافة',
  'smart_ledger:double_entry': 'قيد مزدوج',
  'smart_ledger:fund_transfer': 'مناقلة الصناديق',
  'smart_ledger:statement': 'كشف حساب',
  'smart_ledger:temporary_accounts': 'الحسابات المؤقتة',
  'smart_ledger:accounts': 'الحسابات والصناديق',
  'smart_ledger:trial_balance': 'الحسابات والعمولات',
  'smart_ledger:clients_directory': 'إدارة العملاء',
  'smart_ledger:commissions_expenses': 'العمولات والمصاريف',
  'smart_ledger:bank_accounts': 'الوكلاء',
  'smart_ledger:report_designer': 'مصمم الجداول والتقارير',
  rate_display: 'نشرة الأسعار',
  'rate_display:screen': 'شاشة العرض (TV)',
  'rate_display:usd': 'سعر الدولار والعملات',
  'rate_display:currencies': 'سعر الدولار والعملات',
  'rate_display:ads': 'إعلانات الشاشة (TV)',
  'rate_display:logs': 'سجل تعديلات الأسعار',
  'rate_display:links': 'روابط العرض و QR',
  archive_hub: 'الأرشفة',
  archive: 'الأرشفة والمستندات',
  explorer: 'البحث في الأرشيف',
  departments: 'الأقسام والمجلدات',
  template: 'إصدار كتاب رسمي',
  users_archive: 'المستخدمون والصلاحيات',
  mobile_app: 'تطبيق الموبايل (Cash-Flow)',
  settings: 'الإعدادات',
};

export default function App() {
  const [currentUser, setCurrentUser] = useState<SystemUser | null>(null);
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);

  const [navState, setNavState] = useState<{
    tab: UnifiedSectionId;
    history: UnifiedSectionId[];
  }>({
    tab: 'home',
    history: [],
  });
  const activeTab = navState.tab;
  const [isExplorerTopOrgView, setIsExplorerTopOrgView] = useState(false);
  const [explorerStartSearch, setExplorerStartSearch] = useState(false);
  const [explorerMountKey, setExplorerMountKey] = useState(0);
  const explorerBackRef = useRef<(() => boolean) | null>(null);

  const [archiveMode, setArchiveMode] = useState<UnifiedArchiveMode>('transaction');
  const [orgDepartments, setOrgDepartments] = useState<OrgDepartment[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [archivedBooks, setArchivedBooks] = useState<ArchivedBook[]>([]);
  const [employeeArchiveCount, setEmployeeArchiveCount] = useState<number>(0);
  const [currentTemplate, setCurrentTemplate] = useState<BookTemplateForm | null>(null);
  const [preselectedDeptId, setPreselectedDeptId] = useState<string | undefined>(undefined);
  const [theme, setTheme] = useState<AppThemeId>(() => ArchiveStorage.getTheme());

  const navigateSection = (rawTarget: string, opts?: { searchFirst?: boolean; archiveMode?: UnifiedArchiveMode }) => {
    const isArchiveScan = rawTarget === 'archive_scan';
    const isArchiveBook = rawTarget === 'archive_book';
    const normalized =
      rawTarget === 'main_dashboard' || rawTarget === 'smart_ledger:dashboard'
        ? 'home'
        : isArchiveScan || isArchiveBook
          ? 'archive'
          : rawTarget === 'rate_display:shop' ||
              rawTarget === 'rate_display:typography' ||
              rawTarget === 'rate_display:companies'
            ? 'settings'
            : rawTarget;
    const nextTab = normalized as UnifiedSectionId;
    if (nextTab === 'archive') {
      setPreselectedDeptId(undefined);
      if (isArchiveScan || opts?.archiveMode === 'transaction') {
        setArchiveMode('transaction');
      } else if (isArchiveBook || opts?.archiveMode === 'book') {
        setArchiveMode('book');
      } else {
        const canDocs = Boolean(currentUser?.permissions?.canArchiveDocuments || currentUser?.role === 'admin');
        setArchiveMode(canDocs ? 'transaction' : 'book');
      }
    }
    if (nextTab === 'explorer') {
      const searchFirst = opts?.searchFirst ?? false;
      setExplorerStartSearch(searchFirst);
      setExplorerMountKey((k) => k + 1);
      setIsExplorerTopOrgView(!searchFirst && orgDepartments.length > 0);
    } else {
      setIsExplorerTopOrgView(false);
    }
    setNavState((prev) => {
      if (prev.tab === nextTab) return prev;
      if (nextTab === 'home') return { tab: 'home', history: [] };
      return { tab: nextTab, history: [...prev.history, prev.tab] };
    });
  };

  const goBack = () => {
    if (navState.tab === 'explorer' && explorerBackRef.current?.()) {
      return;
    }
    const targetTab =
      navState.history.length > 0
        ? navState.history[navState.history.length - 1]
        : 'home';
    setIsExplorerTopOrgView(
      targetTab === 'explorer' && !explorerStartSearch && orgDepartments.length > 0
    );
    setNavState((prev) => {
      if (prev.history.length === 0) return { tab: 'home', history: [] };
      const nextHistory = [...prev.history];
      const prevTab = nextHistory.pop() || 'home';
      return { tab: prevTab, history: nextHistory };
    });
  };

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    ArchiveStorage.saveTheme(theme);
  }, [theme]);

  const loadData = async (roleOverride?: 'admin' | 'employee') => {
    const effectiveRole = roleOverride || currentUser?.role;
    if (effectiveRole === 'admin') {
      const [orgDepts, depts, books, template, empOverview] = await Promise.all([
        ArchiveStorage.getOrgDepartments(),
        ArchiveStorage.getDepartments(),
        ArchiveStorage.getArchivedBooks(),
        ArchiveStorage.getTemplateForm(),
        AuthArchiveService.getAdminOverview().catch(() => null),
      ]);

      setOrgDepartments(orgDepts);
      setDepartments(depts);
      setArchivedBooks(books);
      setCurrentTemplate(template);
      if (empOverview) {
        setEmployeeArchiveCount(empOverview.documents.length);
      }
      return;
    }

    const [orgDepts, depts, books, myArchive] = await Promise.all([
      ArchiveStorage.getOrgDepartments().catch(() => []),
      ArchiveStorage.getDepartments().catch(() => []),
      ArchiveStorage.getArchivedBooks().catch(() => []),
      AuthArchiveService.getMyArchiveState().catch(() => null),
    ]);
    setOrgDepartments(orgDepts);
    setDepartments(depts);
    setArchivedBooks(books);
    if (myArchive) {
      setEmployeeArchiveCount(myArchive.documents.length);
    }
  };

  useEffect(() => {
    const cleanupSequentialEnter = installSequentialEnterNavigation();
    DeviceAutoManager.start();
    void GlobalSystemSettingsService.load();
    let mounted = true;
    ArchiveStorage.resetSessionCache();
    void AuthArchiveService.getMe()
      .then((user) => {
        if (!mounted) return;
        setCurrentUser(user);
        if (user) {
          setNavState({ tab: 'home', history: [] });
          setIsExplorerTopOrgView(false);
          void GlobalSystemSettingsService.load(true);
          if (user.accountKind !== 'agent' && !user.linkedAgentId) {
            void loadData(user.role);
          }
        }
      })
      .finally(() => {
        if (mounted) setIsCheckingAuth(false);
      });
    return () => {
      mounted = false;
      cleanupSequentialEnter();
    };
  }, []);

  const handleLoginSuccess = (user: SystemUser) => {
    ArchiveStorage.resetSessionCache();
    setCurrentUser(user);
    setIsExplorerTopOrgView(false);
    setNavState({ tab: 'home', history: [] });
    void GlobalSystemSettingsService.load(true);
    if (user.accountKind === 'agent' || Boolean(user.linkedAgentId)) {
      return;
    }
    if (user.role === 'admin') {
      setArchiveMode('transaction');
      void loadData('admin');
    } else {
      const canDocsLogin = hasUnifiedPermission(user, 'archive_documents', 'view');
      setArchiveMode(canDocsLogin ? 'transaction' : 'book');
      void loadData('employee');
    }
  };

  const handleLogout = async () => {
    await AuthArchiveService.logout();
    ArchiveStorage.resetSessionCache();
    setCurrentUser(null);
    setOrgDepartments([]);
    setDepartments([]);
    setArchivedBooks([]);
    setCurrentTemplate(null);
    setEmployeeArchiveCount(0);
    setPreselectedDeptId(undefined);
    setArchiveMode('transaction');
    setIsExplorerTopOrgView(false);
    setNavState({ tab: 'home', history: [] });
  };

  const isStandaloneDisplayRoute =
    typeof window !== 'undefined' &&
    (window.location.pathname.startsWith('/display') ||
      window.location.pathname.startsWith('/rate-display'));

  if (isStandaloneDisplayRoute) {
    return (
      <Suspense
        fallback={
          <div
            dir="rtl"
            lang="ar"
            className="min-h-[100dvh] w-full bg-[#040814] text-white/90 font-['Cairo',sans-serif] flex items-center justify-center text-sm font-bold"
          >
            جاري تحميل شاشة عرض أسعار الصرف...
          </div>
        }
      >
        <RateDisplayModule
          mode="display"
          onExitStandaloneDisplay={() => {
            window.history.pushState({}, '', '/');
            window.location.reload();
          }}
        />
      </Suspense>
    );
  }

  const isStandaloneMobileRoute =
    typeof window !== 'undefined' && window.location.pathname.startsWith('/mobile');

  if (isStandaloneMobileRoute) {
    return (
      <Suspense
        fallback={
          <div
            dir="rtl"
            lang="ar"
            className="min-h-[100dvh] w-full bg-[#002920] text-white/90 font-['Cairo',sans-serif] flex items-center justify-center text-sm font-bold"
          >
            جاري تحميل تطبيق الموبايل (Cash-Flow)...
          </div>
        }
      >
        <CashFlowMobileApp standalone={true} />
      </Suspense>
    );
  }

  if (isCheckingAuth) {
    return (
      <div
        dir="rtl"
        lang="ar"
        data-theme={theme}
        className="theme-root min-h-[100dvh] w-full bg-gradient-to-br from-[#2a5971] via-[#1f475c] to-[#133040] text-white/90 font-['Cairo',sans-serif] flex items-center justify-center text-sm"
      >
        جاري التحقق من جلسة المستخدم...
      </div>
    );
  }

  if (!currentUser) {
    return (
      <div
        dir="rtl"
        lang="ar"
        data-theme={theme}
        className="theme-root min-h-[100dvh] w-full bg-gradient-to-br from-[#2a5971] via-[#1f475c] to-[#133040] text-white font-['Cairo',sans-serif]"
      >
        <LoginView onLoginSuccess={handleLoginSuccess} />
      </div>
    );
  }

  if (currentUser.accountKind === 'agent' || Boolean(currentUser.linkedAgentId)) {
    return (
      <AgentPortalView
        currentUser={currentUser}
        onLogout={() => void handleLogout()}
      />
    );
  }

  const isAdmin = currentUser.role === 'admin';
  const perms = currentUser.permissions || ({} as SystemUser['permissions']);
  const canDocs = isAdmin || hasUnifiedPermission(currentUser, 'archive_documents', 'view');
  const canBooks = isAdmin || hasUnifiedPermission(currentUser, 'archive_books', 'view');
  const canSearch =
    isAdmin ||
    hasUnifiedPermission(currentUser, 'explorer', 'view') ||
    canDocs ||
    canBooks ||
    Boolean(perms.canViewSensitiveDocs);
  const canManageFolders = isAdmin || hasUnifiedPermission(currentUser, 'departments', 'view');
  const canTemplate = isAdmin || hasUnifiedPermission(currentUser, 'template', 'view');
  const canUsers = isAdmin || hasUnifiedPermission(currentUser, 'users', 'view');
  const canSettings = isAdmin || hasUnifiedPermission(currentUser, 'settings', 'view');
  const canDeleteSensitiveDocs =
    isAdmin ||
    hasUnifiedPermission(currentUser, 'archive_documents', 'delete') ||
    hasUnifiedPermission(currentUser, 'explorer', 'delete') ||
    Boolean(perms.canDeleteSensitiveDocs);

  const totalSystemDocs =
    (isAdmin || canBooks ? archivedBooks.length : 0) +
    (isAdmin || canDocs || perms.canViewSensitiveDocs ? employeeArchiveCount : 0);

  const canViewLedgerSection = (tabKey: string) =>
    isAdmin || hasUnifiedPermission(currentUser, tabKey, 'view');

  // بناء بطاقات جميع أوبشنات النظام الموحد (صيرفة + حوالات + أرشفة) مباشرة على سطح المكتب
  const unifiedOptions: DashboardOptionItem[] = [
    ...(canViewLedgerSection('transfers')
      ? [
          {
            id: 'smart_ledger:transfers',
            label: 'الحوالات',
            shortLabel: 'الحوالات',
            iconKind: 'transfers_log' as const,
          },
        ]
      : []),
    ...(canViewLedgerSection('issue_transfer')
      ? [
          {
            id: 'smart_ledger:issue_transfer',
            label: 'إصدار الحوالات',
            shortLabel: 'إصدار حوالة',
            iconKind: 'issue_transfer' as const,
          },
        ]
      : []),
    ...(canViewLedgerSection('payout_transfer')
      ? [
          {
            id: 'smart_ledger:payout_transfer',
            label: 'تسليم الحوالات النقدية',
            shortLabel: 'تسليم حوالات',
            iconKind: 'payout_transfer' as const,
          },
        ]
      : []),
    ...(canViewLedgerSection('deposit_withdrawal')
      ? [
          {
            id: 'smart_ledger:deposit_withdrawal',
            label: 'سحب وإيداع',
            shortLabel: 'سحب وإيداع',
            iconKind: 'deposit_withdrawal' as const,
          },
        ]
      : []),
    ...(canViewLedgerSection('exchange')
      ? [
          {
            id: 'smart_ledger:exchange',
            label: 'الصرافة',
            shortLabel: 'الصرافة',
            iconKind: 'exchange' as const,
          },
        ]
      : []),
    ...(canViewLedgerSection('double_entry')
      ? [
          {
            id: 'smart_ledger:double_entry',
            label: 'قيد مزدوج',
            shortLabel: 'قيد مزدوج',
            iconKind: 'double_entry' as const,
          },
        ]
      : []),
    ...(canViewLedgerSection('fund_transfer')
      ? [
          {
            id: 'smart_ledger:fund_transfer',
            label: 'مناقلة الصناديق',
            shortLabel: 'مناقلة',
            iconKind: 'fund_transfer' as const,
          },
        ]
      : []),
    ...(canViewLedgerSection('statement')
      ? [
          {
            id: 'smart_ledger:statement',
            label: 'كشف حساب',
            shortLabel: 'كشف حساب',
            iconKind: 'account_statement' as const,
          },
        ]
      : []),
    ...(canDocs || canBooks || canSearch || canManageFolders || canTemplate
      ? [
          {
            id: 'archive_hub',
            label: 'الأرشفة',
            shortLabel: 'الأرشفة',
            iconKind: 'archive_book' as const,
            count: totalSystemDocs,
          },
        ]
      : []),
    ...(canViewLedgerSection('temporary_accounts')
      ? [
          {
            id: 'smart_ledger:temporary_accounts',
            label: 'الحسابات المؤقتة',
            shortLabel: 'المؤقتة',
            iconKind: 'temporary_accounts' as const,
          },
        ]
      : []),
    ...(canViewLedgerSection('accounts')
      ? [
          {
            id: 'smart_ledger:accounts',
            label: 'الحسابات والصناديق',
            shortLabel: 'الصناديق',
            iconKind: 'accounts_boxes' as const,
          },
        ]
      : []),
    ...(canViewLedgerSection('trial_balance')
      ? [
          {
            id: 'smart_ledger:trial_balance',
            label: 'الحسابات والعمولات',
            shortLabel: 'الحسابات والعمولات',
            iconKind: 'trial_balance' as const,
          },
        ]
      : []),
    ...(canViewLedgerSection('clients_directory')
      ? [
          {
            id: 'smart_ledger:clients_directory',
            label: 'إدارة العملاء',
            shortLabel: 'العملاء',
            iconKind: 'clients_directory' as const,
          },
        ]
      : []),
    ...(canViewLedgerSection('commissions_expenses')
      ? [
          {
            id: 'smart_ledger:commissions_expenses',
            label: 'العمولات والمصاريف',
            shortLabel: 'العمولات والمصاريف',
            iconKind: 'commissions_expenses' as const,
          },
        ]
      : []),
    ...(canViewLedgerSection('bank_accounts')
      ? [
          {
            id: 'smart_ledger:bank_accounts',
            label: 'الوكلاء',
            shortLabel: 'الوكلاء',
            iconKind: 'agents_network' as const,
          },
        ]
      : []),
    ...(canViewLedgerSection('report_designer') || isAdmin
      ? [
          {
            id: 'smart_ledger:report_designer',
            label: 'مصمم الجداول والتقارير',
            shortLabel: 'مصمم الجداول',
            iconKind: 'report_designer' as const,
          },
        ]
      : []),
    ...(canViewLedgerSection('rate_screen')
      ? [
          {
            id: 'rate_display:screen',
            label: 'شاشة العرض (TV)',
            shortLabel: 'شاشة العرض',
            iconKind: 'rate_screen' as const,
          },
        ]
      : []),
    ...(canViewLedgerSection('rate_usd') || canViewLedgerSection('rate_currencies')
      ? [
          {
            id: 'rate_display:currencies',
            label: 'سعر الدولار والعملات',
            shortLabel: 'الدولار والعملات',
            iconKind: 'rate_currencies' as const,
          },
        ]
      : []),
    ...(canViewLedgerSection('rate_ads')
      ? [
          {
            id: 'rate_display:ads',
            label: 'إعلانات الشاشة (TV)',
            shortLabel: 'إعلانات الشاشة',
            iconKind: 'rate_ads' as const,
          },
        ]
      : []),
    ...(canViewLedgerSection('rate_logs')
      ? [
          {
            id: 'rate_display:logs',
            label: 'سجل تعديلات الأسعار',
            shortLabel: 'سجل الأسعار',
            iconKind: 'rate_logs' as const,
          },
        ]
      : []),
    ...(canViewLedgerSection('rate_links')
      ? [
          {
            id: 'rate_display:links',
            label: 'روابط العرض و QR',
            shortLabel: 'روابط و QR',
            iconKind: 'rate_links' as const,
          },
        ]
      : []),
    ...(canUsers
      ? [
          {
            id: 'users_archive',
            label: 'المستخدمون والصلاحيات',
            shortLabel: 'المستخدمون',
            iconKind: 'users_perms' as const,
          },
        ]
      : []),
    {
      id: 'mobile_app',
      label: 'تطبيق الموبايل (Cash-Flow)',
      shortLabel: 'تطبيق الموبايل',
      iconKind: 'mobile_app' as const,
    },
    ...(canSettings
      ? [
          {
            id: 'settings',
            label: 'الإعدادات',
            shortLabel: 'الإعدادات',
            iconKind: 'settings' as const,
          },
        ]
      : []),
  ];

  const archiveSubOptions: DashboardOptionItem[] = [
    ...(canDocs
      ? [
          {
            id: 'archive_scan',
            label: 'أخذ سكنر / أرشفة معاملة',
            shortLabel: 'سكنر معاملة',
            iconKind: 'scanner_docs' as const,
            count: employeeArchiveCount,
          },
        ]
      : []),
    ...(canBooks
      ? [
          {
            id: 'archive_book',
            label: 'أرشفة كتاب رسمي',
            shortLabel: 'أرشفة كتاب',
            iconKind: 'archive_book' as const,
            count: archivedBooks.length,
          },
        ]
      : []),
    ...(canSearch
      ? [
          {
            id: 'explorer',
            label: 'البحث في الأرشيف',
            shortLabel: 'البحث بالأرشيف',
            iconKind: 'transactions_log' as const,
            count: totalSystemDocs,
          },
        ]
      : []),
    ...(canManageFolders
      ? [
          {
            id: 'departments',
            label: 'الأقسام والمجلدات',
            shortLabel: 'الأقسام والمجلدات',
            iconKind: 'folders_manage' as const,
            count: orgDepartments.length,
          },
        ]
      : []),
    ...(canTemplate
      ? [
          {
            id: 'template',
            label: 'إصدار كتاب رسمي',
            shortLabel: 'كتاب رسمي',
            iconKind: 'template_pdf' as const,
          },
        ]
      : []),
  ];

  const isSmartLedgerActive = activeTab.startsWith('smart_ledger:');
  const activeLedgerTab = (
    isSmartLedgerActive ? activeTab.replace('smart_ledger:', '') : 'dashboard'
  ) as WebScreenTab;

  const isRateDisplayActive =
    activeTab === 'rate_display' || activeTab.startsWith('rate_display:');
  const activeRateSection = (
    activeTab.startsWith('rate_display:') ? activeTab.replace('rate_display:', '') : 'usd'
  ) as RateDisplaySectionTab;
  const activeRatePermKey =
    activeRateSection === 'settings' ? 'rate_display' : `rate_${activeRateSection}`;

  return (
    <div
      dir="rtl"
      lang="ar"
      data-theme={theme}
      className="theme-root min-h-[100dvh] w-full flex flex-col bg-[#070c10] text-slate-100 font-['Cairo',sans-serif] selection:bg-[#00d2be] selection:text-[#071115]"
    >
      <OptionsShell
        currentUser={currentUser}
        options={unifiedOptions}
        activeId={activeTab}
        activeLabelOverride={
          activeTab === 'archive'
            ? archiveMode === 'book'
              ? 'أرشفة كتاب رسمي'
              : 'أخذ سكنر / أرشفة معاملة'
            : SECTION_LABELS[activeTab]
        }
        totalSystemDocs={totalSystemDocs}
        fullBleed={
          (activeTab === 'explorer' && isExplorerTopOrgView) ||
          isSmartLedgerActive ||
          isRateDisplayActive ||
          activeTab === 'mobile_app'
        }
        hideHeader={activeTab === 'explorer' && isExplorerTopOrgView}
        useFinancialShell={true}
        disableGlassContent={isSmartLedgerActive || isRateDisplayActive || activeTab === 'mobile_app'}
        onBack={goBack}
        onSelect={(id) => {
          navigateSection(id, { searchFirst: id === 'explorer' });
        }}
        onLogout={() => void handleLogout()}
      >
        {isRateDisplayActive &&
          (canViewLedgerSection(activeRatePermKey) || canViewLedgerSection('rate_display')) && (
          <Suspense
            fallback={
              <div className="min-h-[60vh] text-white flex items-center justify-center text-sm font-bold">
                جاري تحميل نظام نشرة الأسعار والبث...
              </div>
            }
          >
            <RateDisplayModule
              mode="control"
              initialTab={activeRateSection}
              hideTopHeader={true}
              archiveUser={currentUser}
              onNavigateSettings={() => navigateSection('settings')}
              onNavigateUnifiedSection={(target) => navigateSection(target)}
            />
          </Suspense>
        )}

        {isSmartLedgerActive && (
          <Suspense
            fallback={
              <div className="min-h-[60vh] text-white flex items-center justify-center text-sm font-bold">
                جاري تحميل منظومة الصيرفة والحوالات...
              </div>
            }
          >
            <SmartLedgerApp
              initialTab={activeLedgerTab}
              hideTopHeader={true}
              archiveUser={currentUser}
              onBackToArchive={() => navigateSection('home')}
              onNavigateUnifiedSection={(target) => navigateSection(target)}
            />
          </Suspense>
        )}

        {activeTab === 'archive_hub' && archiveSubOptions.length > 0 && (
          <ArchiveHubView
            options={archiveSubOptions}
            totalDocs={totalSystemDocs}
            booksCount={isAdmin || canBooks ? archivedBooks.length : 0}
            departmentsCount={orgDepartments.length}
            onSelect={(id) => navigateSection(id, { searchFirst: id === 'explorer' })}
          />
        )}

        {activeTab === 'archive' && (canDocs || canBooks) && (
          <UnifiedArchiveView
            currentUser={currentUser}
            orgDepartments={orgDepartments}
            departments={departments}
            preselectedDeptId={preselectedDeptId}
            initialMode={archiveMode}
            onRefresh={() => void loadData(currentUser.role)}
            onNavigateToDepartments={() =>
              canManageFolders ? navigateSection('departments') : undefined
            }
            onNavigateToExplorer={() => navigateSection('explorer', { searchFirst: false })}
            onNavigateToSettings={() => navigateSection('settings')}
          />
        )}

        {activeTab === 'explorer' && canSearch && (
          <ArchiveExplorerView
            key={`explorer-${explorerMountKey}`}
            userRole={currentUser.role}
            currentUser={currentUser}
            hasSettingsAccess={canSettings}
            orgDepartments={orgDepartments}
            departments={departments}
            archivedBooks={isAdmin || canBooks ? archivedBooks : []}
            canManageFolders={canManageFolders}
            canEditExplorer={isAdmin || hasUnifiedPermission(currentUser, 'explorer', 'edit')}
            canPrintExplorer={isAdmin || hasUnifiedPermission(currentUser, 'explorer', 'print')}
            canDeleteBooks={isAdmin || hasUnifiedPermission(currentUser, 'explorer', 'delete')}
            canDeleteSensitiveDocs={canDeleteSensitiveDocs}
            startInSearchMode={explorerStartSearch}
            showDatedIdFolders={isAdmin || canDocs}
            onRefresh={() => void loadData(currentUser.role)}
            onNavigateToArchive={(deptId) => {
              setPreselectedDeptId(deptId);
              setArchiveMode(isAdmin || canBooks ? 'book' : 'transaction');
              setNavState((prev) => ({
                tab: 'archive',
                history: [...prev.history, prev.tab],
              }));
            }}
            onNavigateToDepartments={() =>
              canManageFolders ? navigateSection('departments') : undefined
            }
            onNavigateToSettings={() => navigateSection('settings')}
            onNavigateBack={goBack}
            onLogout={() => void handleLogout()}
            onTopOrgViewChange={setIsExplorerTopOrgView}
            backHandlerRef={explorerBackRef}
          />
        )}

        {activeTab === 'departments' && canManageFolders && (
          <DepartmentsManager
            currentUser={currentUser}
            orgDepartments={orgDepartments}
            departments={departments}
            onRefresh={() => void loadData(currentUser.role)}
          />
        )}

        {activeTab === 'template' && canTemplate && (
          <BookTemplateManager
            currentUser={currentUser}
            currentTemplate={currentTemplate}
            onRefresh={() => void loadData(currentUser.role)}
            onProceedToArchiveWithTemplate={() => {
              setPreselectedDeptId(undefined);
              setArchiveMode('book');
              setNavState((prev) => ({
                tab: 'archive',
                history: [...prev.history, prev.tab],
              }));
            }}
          />
        )}

        {activeTab === 'users_archive' && canUsers && (
          <AdminUsersView
            currentUser={currentUser}
            onCurrentUserUpdated={(updatedUser) => setCurrentUser(updatedUser)}
          />
        )}

        {activeTab === 'mobile_app' && (
          <Suspense
            fallback={
              <div className="min-h-[60vh] text-white flex items-center justify-center text-sm font-bold">
                جاري تحميل تطبيق الموبايل (Cash-Flow)...
              </div>
            }
          >
            <CashFlowMobileApp onExit={() => navigateSection('home')} />
          </Suspense>
        )}

        {activeTab === 'settings' && canSettings && (
          <SettingsView
            currentTheme={theme}
            onThemeChange={setTheme}
            currentUser={currentUser}
          />
        )}
      </OptionsShell>
    </div>
  );
}
