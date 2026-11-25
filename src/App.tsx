import React, { useState, useEffect, useRef } from 'react';
import {
  Department,
  OrgDepartment,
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
import { UnifiedArchiveMode, UnifiedArchiveView } from './components/UnifiedArchiveView';
import {
  DashboardOptionItem,
  OptionsShell,
} from './components/OptionsHubDashboard';
import { DeviceAutoManager } from './services/deviceAutoManager';

type ActiveTab =
  | 'home'
  | 'archive'
  | 'explorer'
  | 'departments'
  | 'template'
  | 'users_archive'
  | 'settings';

type EmployeeTab = 'home' | 'archive' | 'explorer' | 'settings';

export default function App() {
  const [currentUser, setCurrentUser] = useState<SystemUser | null>(null);
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);

  const [adminNav, setAdminNav] = useState<{ tab: ActiveTab; history: ActiveTab[] }>({
    tab: 'home',
    history: [],
  });
  const [empNav, setEmpNav] = useState<{ tab: EmployeeTab; history: EmployeeTab[] }>({
    tab: 'home',
    history: [],
  });
  const activeTab = adminNav.tab;
  const empTab = empNav.tab;
  const [isExplorerTopOrgView, setIsExplorerTopOrgView] = useState(false);
  const explorerBackRef = useRef<(() => boolean) | null>(null);

  const [archiveMode, setArchiveMode] = useState<UnifiedArchiveMode>('transaction');
  const [orgDepartments, setOrgDepartments] = useState<OrgDepartment[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [archivedBooks, setArchivedBooks] = useState<ArchivedBook[]>([]);
  const [employeeArchiveCount, setEmployeeArchiveCount] = useState<number>(0);
  const [currentTemplate, setCurrentTemplate] = useState<BookTemplateForm | null>(null);
  const [preselectedDeptId, setPreselectedDeptId] = useState<string | undefined>(undefined);
  const [theme, setTheme] = useState<AppThemeId>(() => ArchiveStorage.getTheme());

  const navigateAdmin = (nextTab: ActiveTab) => {
    setIsExplorerTopOrgView(nextTab === 'explorer' && orgDepartments.length > 0);
    setAdminNav((prev) => {
      if (prev.tab === nextTab) return prev;
      if (nextTab === 'home') return { tab: 'home', history: [] };
      return { tab: nextTab, history: [...prev.history, prev.tab] };
    });
  };

  const goBackAdmin = () => {
    if (adminNav.tab === 'explorer' && explorerBackRef.current?.()) {
      return;
    }
    const targetTab =
      adminNav.history.length > 0
        ? adminNav.history[adminNav.history.length - 1]
        : 'home';
    setIsExplorerTopOrgView(targetTab === 'explorer' && orgDepartments.length > 0);
    setAdminNav((prev) => {
      if (prev.history.length === 0) return { tab: 'home', history: [] };
      const nextHistory = [...prev.history];
      const prevTab = nextHistory.pop() || 'home';
      return { tab: prevTab, history: nextHistory };
    });
  };

  const navigateEmployee = (nextTab: EmployeeTab) => {
    setIsExplorerTopOrgView(nextTab === 'explorer' && orgDepartments.length > 0);
    setEmpNav((prev) => {
      if (prev.tab === nextTab) return prev;
      if (nextTab === 'home') return { tab: 'home', history: [] };
      return { tab: nextTab, history: [...prev.history, prev.tab] };
    });
  };

  const goBackEmployee = () => {
    if (empNav.tab === 'explorer' && explorerBackRef.current?.()) {
      return;
    }
    const targetTab =
      empNav.history.length > 0
        ? empNav.history[empNav.history.length - 1]
        : 'home';
    setIsExplorerTopOrgView(targetTab === 'explorer' && orgDepartments.length > 0);
    setEmpNav((prev) => {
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

  // Load persistent data from central archive for authenticated workspace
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

  // Bootstrap authentication session & automatic integrated device detection
  useEffect(() => {
    DeviceAutoManager.start();
    let mounted = true;
    ArchiveStorage.resetSessionCache();
    void AuthArchiveService.getMe()
      .then((user) => {
        if (!mounted) return;
        setCurrentUser(user);
        if (user?.role === 'admin') {
          setAdminNav({ tab: 'home', history: [] });
          setIsExplorerTopOrgView(false);
          void loadData('admin');
        } else if (user?.role === 'employee') {
          setEmpNav({ tab: 'home', history: [] });
          setIsExplorerTopOrgView(false);
          void loadData('employee');
        }
      })
      .finally(() => {
        if (mounted) setIsCheckingAuth(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const handleLoginSuccess = (user: SystemUser) => {
    ArchiveStorage.resetSessionCache();
    setCurrentUser(user);
    setIsExplorerTopOrgView(false);
    if (user.role === 'admin') {
      setAdminNav({ tab: 'home', history: [] });
      setArchiveMode('transaction');
      void loadData('admin');
    } else {
      setEmpNav({ tab: 'home', history: [] });
      setArchiveMode(user.permissions?.canArchiveDocuments ? 'transaction' : 'book');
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
    setAdminNav({ tab: 'home', history: [] });
    setEmpNav({ tab: 'home', history: [] });
  };

  if (isCheckingAuth) {
    return (
      <div
        dir="rtl"
        lang="ar"
        data-theme={theme}
        className="theme-root min-h-screen bg-[#0a121e] text-slate-300 font-['Cairo',sans-serif] flex items-center justify-center text-sm"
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
        className="theme-root min-h-screen bg-[#0a121e] text-slate-100 font-['Cairo',sans-serif]"
      >
        <LoginView onLoginSuccess={handleLoginSuccess} />
      </div>
    );
  }

  // Dedicated isolated interface for Employees with permissions strictly enforced by Admin
  if (currentUser.role === 'employee') {
    const canDocs = Boolean(currentUser.permissions?.canArchiveDocuments);
    const canBooks = Boolean(currentUser.permissions?.canArchiveBooks);
    const empTotalDocs =
      (canDocs ? employeeArchiveCount : 0) + (canBooks ? archivedBooks.length : 0);

    const employeeOptions: DashboardOptionItem[] = [
      ...(canDocs || canBooks
        ? [
            {
              id: 'archive',
              label: 'أرشفة',
              iconKind: 'archive_book' as const,
            },
            {
              id: 'explorer',
              label: 'السجل',
              iconKind: 'books_log' as const,
              count: empTotalDocs,
            },
          ]
        : []),
      {
        id: 'settings',
        label: 'الإعدادات',
        iconKind: 'settings',
      },
    ];

    return (
      <div
        dir="rtl"
        lang="ar"
        data-theme={theme}
        className="theme-root min-h-screen bg-[#0a121e] text-slate-100 font-['Cairo',sans-serif] selection:bg-amber-500/30 selection:text-amber-200"
      >
        <OptionsShell
          currentUser={currentUser}
          options={employeeOptions}
          activeId={empTab}
          totalSystemDocs={empTotalDocs}
          fullBleed={empTab === 'explorer' && isExplorerTopOrgView}
          onBack={goBackEmployee}
          onSelect={(id) => {
            if (id === 'archive') {
              setPreselectedDeptId(undefined);
              setArchiveMode(canDocs ? 'transaction' : 'book');
            }
            navigateEmployee(id as EmployeeTab);
          }}
          onLogout={() => void handleLogout()}
        >
          {empTab === 'settings' ? (
            <SettingsView currentTheme={theme} onThemeChange={setTheme} />
          ) : !canDocs && !canBooks ? (
            <div className="p-10 rounded-2xl bg-[#142238] border border-slate-800 text-center space-y-2">
              <p className="text-sm font-bold text-white">
                لا توجد صلاحية أرشفة مفعّلة لهذا الحساب حالياً.
              </p>
              <p className="text-xs text-slate-400">
                يرجى تفعيل صلاحية «أرشفة مستمسكات» أو «أرشفة كتب» والمجلدات المسموحة من قبل مدير النظام.
              </p>
            </div>
          ) : empTab === 'explorer' ? (
            <ArchiveExplorerView
              userRole="employee"
              currentUser={currentUser}
              hasSettingsAccess={true}
              orgDepartments={orgDepartments}
              departments={departments}
              archivedBooks={canBooks ? archivedBooks : []}
              canManageFolders={false}
              showDatedIdFolders={canDocs}
              onRefresh={() => void loadData('employee')}
              onNavigateToArchive={(deptId) => {
                setPreselectedDeptId(deptId);
                setArchiveMode(canBooks ? 'book' : 'transaction');
                navigateEmployee('archive');
              }}
              onNavigateToDepartments={() => {}}
              onNavigateToSettings={() => navigateEmployee('settings')}
              onNavigateBack={goBackEmployee}
              onLogout={() => void handleLogout()}
              onTopOrgViewChange={setIsExplorerTopOrgView}
              backHandlerRef={explorerBackRef}
            />
          ) : (
            <UnifiedArchiveView
              currentUser={currentUser}
              orgDepartments={orgDepartments}
              departments={departments}
              preselectedDeptId={preselectedDeptId}
              initialMode={archiveMode}
              onRefresh={() => void loadData('employee')}
              onNavigateToDepartments={() => {}}
              onNavigateToExplorer={() => navigateEmployee('explorer')}
              onNavigateToSettings={() => navigateEmployee('settings')}
            />
          )}
        </OptionsShell>
      </div>
    );
  }

  // System Administrator Full Workspace
  const totalSystemDocs = archivedBooks.length + employeeArchiveCount;

  const adminOptions: DashboardOptionItem[] = [
    {
      id: 'archive',
      label: 'أرشفة',
      iconKind: 'archive_book',
    },
    {
      id: 'explorer',
      label: 'السجل',
      iconKind: 'books_log',
      count: totalSystemDocs,
    },
    {
      id: 'departments',
      label: 'إدارة الأقسام',
      iconKind: 'folders_manage',
      count: orgDepartments.length,
    },
    {
      id: 'template',
      label: 'إصدار كتاب',
      iconKind: 'template_pdf',
    },
    {
      id: 'users_archive',
      label: 'المستخدمون والصلاحيات',
      iconKind: 'users_perms',
    },
    {
      id: 'settings',
      label: 'الإعدادات',
      iconKind: 'settings',
    },
  ];

  return (
    <div
      dir="rtl"
      lang="ar"
      data-theme={theme}
      className="theme-root min-h-screen bg-[#0a121e] text-slate-100 font-['Cairo',sans-serif] selection:bg-amber-500/30 selection:text-amber-200"
    >
      <OptionsShell
        currentUser={currentUser}
        options={adminOptions}
        activeId={activeTab}
        totalSystemDocs={totalSystemDocs}
        fullBleed={activeTab === 'explorer' && isExplorerTopOrgView}
        onBack={goBackAdmin}
        onSelect={(id) => {
          if (id === 'archive') {
            setPreselectedDeptId(undefined);
            setArchiveMode('transaction');
          }
          navigateAdmin(id as ActiveTab);
        }}
        onLogout={() => void handleLogout()}
      >
        {activeTab === 'archive' && (
          <UnifiedArchiveView
            currentUser={currentUser}
            orgDepartments={orgDepartments}
            departments={departments}
            preselectedDeptId={preselectedDeptId}
            initialMode={archiveMode}
            onRefresh={() => void loadData('admin')}
            onNavigateToDepartments={() => navigateAdmin('departments')}
            onNavigateToExplorer={() => navigateAdmin('explorer')}
            onNavigateToSettings={() => navigateAdmin('settings')}
          />
        )}

        {activeTab === 'explorer' && (
          <ArchiveExplorerView
            userRole="admin"
            currentUser={currentUser}
            hasSettingsAccess={true}
            orgDepartments={orgDepartments}
            departments={departments}
            archivedBooks={archivedBooks}
            showDatedIdFolders={true}
            onRefresh={() => void loadData('admin')}
            onNavigateToArchive={(deptId) => {
              setPreselectedDeptId(deptId);
              setArchiveMode('book');
              navigateAdmin('archive');
            }}
            onNavigateToDepartments={() => navigateAdmin('departments')}
            onNavigateToSettings={() => navigateAdmin('settings')}
            onNavigateBack={goBackAdmin}
            onLogout={() => void handleLogout()}
            onTopOrgViewChange={setIsExplorerTopOrgView}
            backHandlerRef={explorerBackRef}
          />
        )}

        {activeTab === 'departments' && (
          <DepartmentsManager
            orgDepartments={orgDepartments}
            departments={departments}
            onRefresh={() => void loadData('admin')}
          />
        )}

        {activeTab === 'template' && (
          <BookTemplateManager
            currentTemplate={currentTemplate}
            onRefresh={() => void loadData('admin')}
            onProceedToArchiveWithTemplate={() => {
              setPreselectedDeptId(undefined);
              setArchiveMode('book');
              navigateAdmin('archive');
            }}
          />
        )}

        {activeTab === 'users_archive' && (
          <AdminUsersView currentUser={currentUser} />
        )}

        {activeTab === 'settings' && (
          <SettingsView currentTheme={theme} onThemeChange={setTheme} />
        )}
      </OptionsShell>
    </div>
  );
}
