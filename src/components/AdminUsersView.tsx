import React, { useEffect, useState } from 'react';
import {
  Users,
  UserPlus,
  ShieldCheck,
  Folder,
  Trash2,
  CheckCircle,
  AlertCircle,
  Search,
  RefreshCw,
  Lock,
  Unlock,
  KeyRound,
  X,
  Building2,
  ClipboardList,
  Wallet,
} from 'lucide-react';
import {
  AccountKind,
  AuditLogRecord,
  Department,
  GlobalBranch,
  OrgDepartment,
  SectionActionKey,
  SectionActionPerms,
  SystemUser,
  UserPermissions,
  UserRole,
} from '../types';
import { AuthArchiveService } from '../services/authArchive';
import { ArchiveStorage } from '../services/storage';
import { GlobalSystemSettingsService } from '../services/globalSystemSettings';
import {
  buildPresetSectionPermissions,
  deriveSectionPermissionsFromUser,
  EMPTY_SECTION_PERMS,
  hasUnifiedPermission,
  UNIFIED_PERMISSION_SECTIONS,
  UnifiedSectionGroup,
} from '../services/unifiedPermissions';
import {
  flattenDepartmentsTree,
  groupFoldersByOrgDepartment,
} from '../utils/departmentTree';

interface AdminUsersViewProps {
  currentUser: SystemUser;
  onCurrentUserUpdated?: (user: SystemUser) => void;
}

const ACTION_COLUMNS: Array<{ key: SectionActionKey; label: string }> = [
  { key: 'view', label: 'عرض' },
  { key: 'create', label: 'إضافة' },
  { key: 'edit', label: 'تعديل' },
  { key: 'delete', label: 'حذف' },
  { key: 'print', label: 'طباعة' },
];

const GROUP_LABELS: Array<{ id: UnifiedSectionGroup; title: string; badge: string }> = [
  { id: 'exchange', title: 'أقسام الصيرفة والحوالات', badge: 'نظام الصيرفة' },
  { id: 'archive', title: 'أقسام الأرشفة والمستندات', badge: 'نظام الأرشفة' },
  { id: 'system', title: 'إدارة النظام والصلاحيات والإعدادات', badge: 'الإدارة العامة' },
];

function buildSyncedPermissions(
  basePerms: UserPermissions,
  sectionPermissions: Record<string, SectionActionPerms>
): UserPermissions {
  const ledgerScreens = UNIFIED_PERMISSION_SECTIONS.filter(
    (s) => s.group === 'exchange' && Boolean(sectionPermissions[s.id]?.view)
  ).map((s) => s.id);

  const canAccessSmartLedger = ledgerScreens.length > 0;
  const canArchiveDocuments = Boolean(sectionPermissions.archive_documents?.view);
  const canArchiveBooks = Boolean(sectionPermissions.archive_books?.view);
  const canSearchSharedArchive = Boolean(sectionPermissions.explorer?.view);
  const canScan = Boolean(sectionPermissions.archive_documents?.create);
  const canViewSensitiveDocs = Boolean(
    sectionPermissions.archive_documents?.view || sectionPermissions.explorer?.view
  );
  const canAddTransferDocs = Boolean(
    sectionPermissions.archive_documents?.create ||
      sectionPermissions.issue_transfer?.create ||
      sectionPermissions.payout_transfer?.create
  );
  const canDeleteSensitiveDocs = Boolean(
    sectionPermissions.archive_documents?.delete || sectionPermissions.explorer?.delete
  );
  const canManageArchiveFolders = Boolean(
    sectionPermissions.departments?.view &&
      (sectionPermissions.departments?.create ||
        sectionPermissions.departments?.edit ||
        sectionPermissions.departments?.delete)
  );
  const canViewAuditLogs = Boolean(sectionPermissions.audit_logs?.view);

  return {
    ...basePerms,
    canAccessSmartLedger,
    ledgerScreens,
    canArchiveDocuments,
    canArchiveBooks,
    canScan,
    canSearchSharedArchive,
    canViewSensitiveDocs,
    canAddTransferDocs,
    canDeleteSensitiveDocs,
    canManageArchiveFolders,
    canViewAuditLogs,
    sectionPermissions,
  };
}

const DEFAULT_EMP_SECTIONS = (() => {
  const base = buildPresetSectionPermissions('none');
  for (const id of ['transfers', 'issue_transfer', 'payout_transfer']) {
    base[id] = { view: true, create: true, edit: true, delete: false, print: true };
  }
  base.archive_documents = { view: true, create: true, edit: false, delete: false, print: true };
  base.explorer = { view: true, create: false, edit: false, delete: false, print: true };
  return base;
})();

const AGENT_ALLOWED_SECTION_IDS = ['issue_transfer', 'payout_transfer', 'transfers', 'statement'] as const;

const DEFAULT_AGENT_SECTIONS = (() => {
  const base = buildPresetSectionPermissions('none');
  base.issue_transfer = { view: true, create: true, edit: false, delete: false, print: true };
  base.payout_transfer = { view: true, create: true, edit: false, delete: false, print: true };
  base.transfers = { view: true, create: false, edit: false, delete: false, print: true };
  base.statement = { view: true, create: false, edit: false, delete: false, print: true };
  return base;
})();

const DEFAULT_EMP_PERMS: UserPermissions = buildSyncedPermissions(
  {
    canAccessTransfers: false,
    canAccessTravelers: false,
    allowedFolderIds: [],
    canArchiveBooks: false,
    canArchiveDocuments: true,
    canScan: true,
    canSearchSharedArchive: true,
    canAccessSmartLedger: true,
    canViewSensitiveDocs: true,
    canAddTransferDocs: true,
    canDeleteSensitiveDocs: false,
    canManageArchiveFolders: false,
    canViewAuditLogs: false,
    ledgerScreens: ['transfers', 'issue_transfer', 'payout_transfer'],
  },
  DEFAULT_EMP_SECTIONS
);

export const AdminUsersView: React.FC<AdminUsersViewProps> = ({
  currentUser,
  onCurrentUserUpdated,
}) => {
  const canCreateUsers = hasUnifiedPermission(currentUser, 'users', 'create');
  const canEditUsers = hasUnifiedPermission(currentUser, 'users', 'edit');
  const canDeleteUsers = hasUnifiedPermission(currentUser, 'users', 'delete');
  const canViewAuditLogs = hasUnifiedPermission(currentUser, 'audit_logs', 'view');

  const [activeAdminTab, setActiveAdminTab] = useState<'users' | 'audit'>('users');
  const [users, setUsers] = useState<SystemUser[]>([]);
  const [orgDepartments, setOrgDepartments] = useState<OrgDepartment[]>([]);
  const [centralFolders, setCentralFolders] = useState<Department[]>([]);
  const [cashBoxes, setCashBoxes] = useState<Array<{ id: string; name: string }>>([]);
  const [agentAccounts, setAgentAccounts] = useState<Array<{ id: string; code?: string; name: string; city?: string }>>([]);
  const [branches, setBranches] = useState<GlobalBranch[]>(() => GlobalSystemSettingsService.getBranches());
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);
  const [auditSearch, setAuditSearch] = useState('');
  const [isLoadingAudit, setIsLoadingAudit] = useState(false);

  const [permissionsModalUserId, setPermissionsModalUserId] = useState<string | null>(null);
  const [userFilterQuery, setUserFilterQuery] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Create user form (unified account + initial unified permissions & folders)
  const [newUsername, setNewUsername] = useState('');
  const [newDisplayName, setNewDisplayName] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newAccountType, setNewAccountType] = useState<'employee' | 'admin' | 'agent'>('employee');
  const [newBranchName, setNewBranchName] = useState(() => {
    const def = GlobalSystemSettingsService.getBranches().find((b) => b.isDefault);
    return def?.name || GlobalSystemSettingsService.getBranches()[0]?.name || 'الفرع الرئيسي';
  });
  const [newLinkedCashBoxId, setNewLinkedCashBoxId] = useState('');
  const [newLinkedAgentId, setNewLinkedAgentId] = useState('');
  const [newPresetKey, setNewPresetKey] = useState<'default' | 'full' | 'exchange_only' | 'archive_only' | 'view_only' | 'custom'>('default');
  const [newSectionMatrix, setNewSectionMatrix] = useState<Record<string, SectionActionPerms>>(() => ({
    ...DEFAULT_EMP_SECTIONS,
  }));
  const [newAllowedFolderIds, setNewAllowedFolderIds] = useState<string[]>([]);
  const [showCreatePermissions, setShowCreatePermissions] = useState(false);
  const [isCreating, setIsCreating] = useState(false);

  // Confirm delete inline (no window.confirm)
  const [confirmDeleteUserId, setConfirmDeleteUserId] = useState<string | null>(null);

  // Password reset inline row
  const [resetPassUserId, setResetPassUserId] = useState<string | null>(null);
  const [resetPassValue, setResetPassValue] = useState('');

  const loadAuditLogs = async () => {
    if (!canViewAuditLogs) {
      setAuditLogs([]);
      return;
    }
    setIsLoadingAudit(true);
    try {
      const logs = await AuthArchiveService.getAuditLogs({ limit: 250 });
      setAuditLogs(logs);
    } catch {
      setAuditLogs([]);
    } finally {
      setIsLoadingAudit(false);
    }
  };

  const loadAll = async () => {
    setIsLoading(true);
    setError('');
    try {
      const [usersList, orgDeptList, deptList, dbJson, globalSettings] = await Promise.all([
        AuthArchiveService.getUsers(),
        ArchiveStorage.getOrgDepartments(),
        ArchiveStorage.getDepartments(),
        fetch('/api/database', { headers: AuthArchiveService.getAuthHeaders() })
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null),
        GlobalSystemSettingsService.load(true),
      ]);
      setUsers(usersList);
      if (globalSettings?.branches?.length) {
        setBranches(globalSettings.branches);
        const defBranch = globalSettings.branches.find((b) => b.isDefault) || globalSettings.branches[0];
        if (defBranch?.name) {
          setNewBranchName((prev) => prev || defBranch.name);
        }
      }
      setPermissionsModalUserId((prev) =>
        prev && usersList.some((u) => u.id === prev) ? prev : null
      );
      setOrgDepartments(orgDeptList);
      setCentralFolders(deptList);
      const rawAccs: any[] = Array.isArray(dbJson?.data?.accounts) ? dbJson.data.accounts : [];
      const boxes = rawAccs
        .filter((a) => a.type === 'cash_box' || a.systemType === 'cash_box')
        .map((a) => ({ id: String(a.id), name: String(a.name) }));
      setCashBoxes(boxes);
      const agentsList = rawAccs
        .filter((a) => a.type === 'bank')
        .map((a) => ({
          id: String(a.id),
          code: a.code ? String(a.code) : '',
          name: String(a.name || ''),
          city: a.city ? String(a.city) : '',
        }));
      setAgentAccounts(agentsList);
    } catch (err: any) {
      setError(err?.message || 'تعذر تحميل بيانات المستخدمين والصلاحيات');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
    void loadAuditLogs();
    const unsub = GlobalSystemSettingsService.subscribe((next) => {
      if (next.branches?.length) setBranches(next.branches);
    });
    return unsub;
  }, []);

  const applyCreatePreset = (preset: 'default' | 'full' | 'exchange_only' | 'archive_only' | 'view_only') => {
    setNewPresetKey(preset);
    if (preset === 'default') {
      setNewSectionMatrix({ ...DEFAULT_EMP_SECTIONS });
      return;
    }
    setNewSectionMatrix(buildPresetSectionPermissions(preset));
  };

  const toggleNewSectionAction = (sectionId: string, action: SectionActionKey) => {
    setNewPresetKey('custom');
    setNewSectionMatrix((prev) => {
      const row = prev[sectionId] || { ...EMPTY_SECTION_PERMS };
      const nextVal = !row[action];
      const nextRow: SectionActionPerms = { ...row, [action]: nextVal };
      if (action !== 'view' && nextVal) {
        nextRow.view = true;
      } else if (action === 'view' && !nextVal) {
        nextRow.create = false;
        nextRow.edit = false;
        nextRow.delete = false;
        nextRow.print = false;
      }
      return { ...prev, [sectionId]: nextRow };
    });
  };

  const toggleNewFolderId = (folderId: string) => {
    setNewAllowedFolderIds((prev) =>
      prev.includes(folderId) ? prev.filter((id) => id !== folderId) : [...prev, folderId]
    );
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    const isAgentAccount = newAccountType === 'agent';
    const selectedAgent = isAgentAccount
      ? agentAccounts.find((a) => a.id === newLinkedAgentId)
      : undefined;

    if (isAgentAccount && !selectedAgent) {
      setError('يرجى اختيار الوكيل المراد ربط حساب الدخول به.');
      return;
    }

    setIsCreating(true);
    try {
      const cleanUsername = newUsername.trim();
      const box = !isAgentAccount ? cashBoxes.find((b) => b.id === newLinkedCashBoxId) : undefined;
      const effectiveRole: UserRole = newAccountType === 'admin' ? 'admin' : 'employee';
      const effectiveKind: AccountKind = isAgentAccount ? 'agent' : 'staff';

      let effectiveMatrix: Record<string, SectionActionPerms>;
      if (effectiveRole === 'admin') {
        effectiveMatrix = buildPresetSectionPermissions('full');
      } else if (isAgentAccount) {
        effectiveMatrix = buildPresetSectionPermissions('none');
        for (const key of AGENT_ALLOWED_SECTION_IDS) {
          effectiveMatrix[key] = newSectionMatrix[key] || DEFAULT_AGENT_SECTIONS[key];
        }
      } else {
        effectiveMatrix = newSectionMatrix;
      }

      const effectiveFolders =
        effectiveRole === 'admin'
          ? flattenedCentralFolders.map(({ dept }) => dept.id)
          : isAgentAccount
          ? []
          : newAllowedFolderIds;

      const initialPerms = buildSyncedPermissions(
        {
          ...DEFAULT_EMP_PERMS,
          allowedFolderIds: effectiveFolders,
          canAccessTransfers: effectiveFolders.includes('transfers'),
          canAccessTravelers: effectiveFolders.includes('travelers'),
        },
        effectiveMatrix
      );

      await AuthArchiveService.createUser({
        username: cleanUsername,
        displayName: newDisplayName.trim() || selectedAgent?.name || cleanUsername,
        password: newPassword,
        role: effectiveRole,
        accountKind: effectiveKind,
        branchName: newBranchName.trim() || 'الفرع الرئيسي',
        linkedCashBoxId: box?.id || '',
        linkedCashBoxName: box?.name || '',
        linkedAgentId: selectedAgent?.id || '',
        linkedAgentName: selectedAgent?.name || '',
        permissions: initialPerms,
      });
      setNewUsername('');
      setNewDisplayName('');
      setNewPassword('');
      setNewAccountType('employee');
      setNewLinkedCashBoxId('');
      setNewLinkedAgentId('');
      setNewPresetKey('default');
      setNewSectionMatrix({ ...DEFAULT_EMP_SECTIONS });
      setNewAllowedFolderIds([]);
      setShowCreatePermissions(false);
      setSuccess(
        isAgentAccount
          ? `تم إنشاء حساب دخول الوكيل (${selectedAgent?.name}) بنجاح.`
          : 'تم إنشاء الحساب الموحد وصلاحياته على الصيرفة والأرشفة بنجاح.'
      );
      setTimeout(() => setSuccess(''), 4000);
      await loadAll();
      await loadAuditLogs();
    } catch (err: any) {
      setError(err?.message || 'تعذر إنشاء الحساب');
    } finally {
      setIsCreating(false);
    }
  };

  const syncUpdatedUser = (updated: SystemUser) => {
    setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
    if (updated.id === currentUser.id) {
      onCurrentUserUpdated?.(updated);
    }
  };

  const applySectionMatrixUpdate = async (
    target: SystemUser,
    nextMatrix: Record<string, SectionActionPerms>,
    toastMsg?: string
  ) => {
    if (!canEditUsers) return;
    setError('');
    try {
      const nextPerms = buildSyncedPermissions(target.permissions, nextMatrix);
      const updated = await AuthArchiveService.updateUser(target.id, {
        permissions: nextPerms,
      });
      syncUpdatedUser(updated);
      setSuccess(toastMsg || `تم تحديث الصلاحيات الموحدة للمستخدم (${updated.displayName}) على مستوى الخادم.`);
      setTimeout(() => setSuccess(''), 3000);
    } catch (err: any) {
      setError(err?.message || 'تعذر تحديث الصلاحيات');
    }
  };

  const toggleSectionAction = async (
    target: SystemUser,
    sectionId: string,
    action: SectionActionKey
  ) => {
    const currentMatrix = deriveSectionPermissionsFromUser(target);
    const currentRow = currentMatrix[sectionId] || { ...EMPTY_SECTION_PERMS };
    const nextVal = !currentRow[action];
    const nextRow: SectionActionPerms = {
      ...currentRow,
      [action]: nextVal,
    };
    // منح أي إجراء كتابة/حذف/طباعة يفعل العرض تلقائياً، وإلغاء العرض يغلق السطر
    if (action !== 'view' && nextVal) {
      nextRow.view = true;
    } else if (action === 'view' && !nextVal) {
      nextRow.create = false;
      nextRow.edit = false;
      nextRow.delete = false;
      nextRow.print = false;
    }
    await applySectionMatrixUpdate(target, {
      ...currentMatrix,
      [sectionId]: nextRow,
    });
  };

  const toggleSectionWholeRow = async (
    target: SystemUser,
    sectionId: string,
    supportedActions: SectionActionKey[],
    enableRow: boolean
  ) => {
    const currentMatrix = deriveSectionPermissionsFromUser(target);
    const nextRow: SectionActionPerms = { ...EMPTY_SECTION_PERMS };
    if (enableRow) {
      for (const act of supportedActions) {
        nextRow[act] = true;
      }
    }
    await applySectionMatrixUpdate(target, {
      ...currentMatrix,
      [sectionId]: nextRow,
    });
  };

  const applyPresetToUser = async (
    target: SystemUser,
    preset: 'full' | 'exchange_only' | 'archive_only' | 'view_only' | 'none'
  ) => {
    const nextMatrix = buildPresetSectionPermissions(preset);
    const presetLabels: Record<typeof preset, string> = {
      full: 'منح كافة الصلاحيات',
      exchange_only: 'منح الصيرفة والحوالات فقط',
      archive_only: 'منح الأرشفة والمستندات فقط',
      view_only: 'منح صلاحية العرض والطباعة فقط',
      none: 'إلغاء جميع الصلاحيات',
    };
    await applySectionMatrixUpdate(
      target,
      nextMatrix,
      `تم تطبيق (${presetLabels[preset]}) على حساب (${target.displayName}).`
    );
  };

  const toggleUserFolder = async (target: SystemUser, folderId: string) => {
    if (!canEditUsers) return;
    setError('');
    const curIds = new Set(target.permissions.allowedFolderIds || []);
    if (curIds.has(folderId)) {
      curIds.delete(folderId);
    } else {
      curIds.add(folderId);
    }
    const nextIds = Array.from(curIds);
    try {
      const updated = await AuthArchiveService.updateUser(target.id, {
        permissions: {
          ...target.permissions,
          allowedFolderIds: nextIds,
          canAccessTransfers: nextIds.includes('transfers'),
          canAccessTravelers: nextIds.includes('travelers'),
        },
      });
      syncUpdatedUser(updated);
      setSuccess(`تم تحديث المجلدات المفعّلة للمستخدم (${updated.displayName}).`);
      setTimeout(() => setSuccess(''), 3000);
    } catch (err: any) {
      setError(err?.message || 'تعذر تحديث صلاحيات المجلدات');
    }
  };

  const toggleAllUserFolders = async (target: SystemUser, enableAll: boolean) => {
    if (!canEditUsers) return;
    setError('');
    const nextIds = enableAll ? flattenedCentralFolders.map(({ dept }) => dept.id) : [];
    try {
      const updated = await AuthArchiveService.updateUser(target.id, {
        permissions: {
          ...target.permissions,
          allowedFolderIds: nextIds,
          canAccessTransfers: nextIds.includes('transfers'),
          canAccessTravelers: nextIds.includes('travelers'),
        },
      });
      syncUpdatedUser(updated);
      setSuccess(
        enableAll
          ? `تم تفعيل جميع المجلدات للمستخدم (${updated.displayName}).`
          : `تم إلغاء تفعيل المجلدات للمستخدم (${updated.displayName}).`
      );
      setTimeout(() => setSuccess(''), 3000);
    } catch (err: any) {
      setError(err?.message || 'تعذر تحديث صلاحيات المجلدات');
    }
  };

  const toggleOrgGroupFolders = async (
    target: SystemUser,
    groupFolderIds: string[],
    enableGroup: boolean
  ) => {
    if (!canEditUsers) return;
    setError('');
    const current = Array.isArray(target.permissions.allowedFolderIds)
      ? target.permissions.allowedFolderIds
      : [];
    const nextIds = enableGroup
      ? Array.from(new Set([...current, ...groupFolderIds]))
      : current.filter((id) => !groupFolderIds.includes(id));

    try {
      const updated = await AuthArchiveService.updateUser(target.id, {
        permissions: {
          ...target.permissions,
          allowedFolderIds: nextIds,
          canAccessTransfers: nextIds.includes('transfers'),
          canAccessTravelers: nextIds.includes('travelers'),
        },
      });
      syncUpdatedUser(updated);
      setSuccess(
        enableGroup
          ? `تم تفعيل مجلدات القسم للمستخدم (${updated.displayName}).`
          : `تم إلغاء تفعيل مجلدات القسم للمستخدم (${updated.displayName}).`
      );
      setTimeout(() => setSuccess(''), 3000);
    } catch (err: any) {
      setError(err?.message || 'تعذر تحديث صلاحيات المجلدات');
    }
  };

  const updateUserBranchAndBox = async (
    target: SystemUser,
    branchName: string,
    linkedCashBoxId: string,
    linkedAgentId?: string
  ) => {
    setError('');
    const box = cashBoxes.find((b) => b.id === linkedCashBoxId);
    const agent = linkedAgentId ? agentAccounts.find((a) => a.id === linkedAgentId) : undefined;
    try {
      const updated = await AuthArchiveService.updateUser(target.id, {
        branchName,
        linkedCashBoxId: box?.id || '',
        linkedCashBoxName: box?.name || '',
        ...(linkedAgentId !== undefined
          ? {
              accountKind: 'agent',
              linkedAgentId: agent?.id || linkedAgentId,
              linkedAgentName: agent?.name || target.linkedAgentName || '',
            }
          : {}),
      });
      syncUpdatedUser(updated);
      setSuccess(`تم تحديث ربط الحساب للمستخدم (${updated.displayName}).`);
      setTimeout(() => setSuccess(''), 2500);
    } catch (err: any) {
      setError(err?.message || 'تعذر تحديث بيانات الربط');
    }
  };

  const toggleActive = async (target: SystemUser) => {
    setError('');
    try {
      const updated = await AuthArchiveService.updateUser(target.id, {
        active: !target.active,
      });
      syncUpdatedUser(updated);
      setSuccess(
        updated.active
          ? `تم تفعيل حساب (${updated.displayName}).`
          : `تم تعطيل حساب (${updated.displayName}) وإنهاء جلساته.`
      );
      setTimeout(() => setSuccess(''), 3000);
    } catch (err: any) {
      setError(err?.message || 'تعذر تغيير حالة الحساب');
    }
  };

  const handleResetPassword = async (userId: string) => {
    if (resetPassValue.length < 4) {
      setError('كلمة المرور يجب أن تكون 4 أحرف على الأقل');
      return;
    }
    setError('');
    try {
      await AuthArchiveService.updateUser(userId, { password: resetPassValue });
      setResetPassUserId(null);
      setResetPassValue('');
      setSuccess('تم تحديث كلمة المرور بنجاح.');
      setTimeout(() => setSuccess(''), 3000);
    } catch (err: any) {
      setError(err?.message || 'تعذر تحديث كلمة المرور');
    }
  };

  const handleDeleteUser = async (userId: string) => {
    setError('');
    try {
      await AuthArchiveService.deleteUser(userId);
      setConfirmDeleteUserId(null);
      setSuccess('تم حذف الحساب من النظام.');
      setTimeout(() => setSuccess(''), 3000);
      await loadAll();
    } catch (err: any) {
      setError(err?.message || 'تعذر حذف المستخدم');
    }
  };

  const flattenedCentralFolders = flattenDepartmentsTree(centralFolders);
  const groupedCentralFolders = groupFoldersByOrgDepartment(centralFolders, orgDepartments);

  return (
    <div className="space-y-6 w-full max-w-[1240px] mx-auto text-right">
      <div className="no-print space-y-6">
      {/* Header */}
      <div className="p-5 rounded-2xl bg-[#142238] border border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <Users className="w-5 h-5 text-amber-400" />
            <span>المستخدمون والصلاحيات وسجل التدقيق</span>
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveAdminTab('users')}
            className={`px-3.5 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 transition cursor-pointer ${
              activeAdminTab === 'users'
                ? 'bg-amber-500 text-slate-950'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>المستخدمون والصلاحيات</span>
          </button>
          {canViewAuditLogs && (
            <button
              type="button"
              onClick={() => {
                setActiveAdminTab('audit');
                void loadAuditLogs();
              }}
              className={`px-3.5 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 transition cursor-pointer ${
                activeAdminTab === 'audit'
                  ? 'bg-amber-500 text-slate-950'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              <ClipboardList className="w-4 h-4" />
              <span>سجل التدقيق ({auditLogs.length})</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              void loadAll();
              void loadAuditLogs();
            }}
            disabled={isLoading || isLoadingAudit}
            className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading || isLoadingAudit ? 'animate-spin' : ''}`} />
            <span>تحديث</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-rose-950/70 border border-rose-500/40 text-rose-200 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div className="p-3.5 rounded-xl bg-emerald-950/70 border border-emerald-500/40 text-emerald-200 text-xs flex items-center gap-2">
          <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{success}</span>
        </div>
      )}

      {activeAdminTab === 'audit' && canViewAuditLogs ? (
        <div className="p-5 rounded-2xl bg-[#142238] border border-slate-800 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-xs font-bold text-amber-400 flex items-center gap-2">
              <ClipboardList className="w-4 h-4" />
              <span>سجل التدقيق والعمليات الحساسة</span>
            </h3>
            <div className="relative w-72">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={auditSearch}
                onChange={(e) => setAuditSearch(e.target.value)}
                placeholder="بحث بالموظف، نوع العملية، رقم الحوالة..."
                className="w-full pr-8 pl-3 py-1.5 rounded-xl bg-[#0a121e] border border-slate-700 text-xs text-white focus:outline-none focus:border-amber-500"
              />
            </div>
          </div>

          <div className="rounded-xl bg-[#0a121e] border border-slate-800 overflow-x-auto">
            <table className="w-full text-right text-xs min-w-[720px]">
              <thead className="bg-[#0e192a] text-slate-400 border-b border-slate-800 text-[11px]">
                <tr>
                  <th className="py-3 px-4">التوقيت</th>
                  <th className="py-3 px-4">الموظف</th>
                  <th className="py-3 px-4">نوع الحدث</th>
                  <th className="py-3 px-4">المرجع</th>
                  <th className="py-3 px-4">التفاصيل</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80 text-slate-200">
                {auditLogs
                  .filter((l) => {
                    const q = auditSearch.trim().toLowerCase();
                    if (!q) return true;
                    return (
                      (l.actorName || '').toLowerCase().includes(q) ||
                      (l.actionType || '').toLowerCase().includes(q) ||
                      (l.entityId || '').toLowerCase().includes(q) ||
                      (l.summary || '').toLowerCase().includes(q)
                    );
                  })
                  .map((log) => (
                    <tr key={log.id} className="hover:bg-slate-800/40">
                      <td className="py-2.5 px-4 font-mono text-[11px] text-slate-400 whitespace-nowrap">
                        {new Date(log.createdAt).toLocaleString('ar-IQ')}
                      </td>
                      <td className="py-2.5 px-4 font-bold text-amber-300 whitespace-nowrap">
                        {log.actorName}
                      </td>
                      <td className="py-2.5 px-4 whitespace-nowrap">
                        <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-200 border border-amber-500/30 text-[10px] font-mono">
                          {log.actionType}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 font-mono text-xs text-slate-300 whitespace-nowrap">
                        {log.entityId || '—'}
                      </td>
                      <td className="py-2.5 px-4 text-slate-200">{log.summary}</td>
                    </tr>
                  ))}
                {auditLogs.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-500">
                      لا توجد سجلات تدقيق مسجلة حتى الآن.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <>
      {/* 1. Create Employee Account */}
      {canCreateUsers && (
      <form
        onSubmit={handleCreateUser}
        className="p-6 rounded-2xl bg-[#142238] border border-slate-800 space-y-4"
      >
        <h3 className="text-xs font-bold text-amber-400 flex items-center gap-2 border-b border-slate-800 pb-3">
          <UserPlus className="w-4 h-4" />
          <span>إنشاء حساب مستخدم موحد جديد:</span>
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <div>
            <label className="block text-[11px] font-bold text-slate-300 mb-1">
              اسم المستخدم (اليوزر) *
            </label>
            <input
              type="text"
              value={newUsername}
              onChange={(e) => setNewUsername(e.target.value)}
              placeholder="مثال: علي / employee_d"
              required
              className="w-full px-3 py-2 rounded-xl bg-[#0a121e] border border-slate-700 text-xs text-white focus:outline-none focus:border-amber-500"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-300 mb-1">
              الاسم الكامل الظاهر
            </label>
            <input
              type="text"
              value={newDisplayName}
              onChange={(e) => setNewDisplayName(e.target.value)}
              placeholder="الاسم الثلاثي للموظف"
              className="w-full px-3 py-2 rounded-xl bg-[#0a121e] border border-slate-700 text-xs text-white focus:outline-none focus:border-amber-500"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-300 mb-1">
              كلمة المرور *
            </label>
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="4 أحرف على الأقل"
              required
              className="w-full px-3 py-2 rounded-xl bg-[#0a121e] border border-slate-700 text-xs text-white focus:outline-none focus:border-amber-500"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-300 mb-1">
              نوع الحساب
            </label>
            <select
              value={newAccountType}
              onChange={(e) => {
                const nextType = e.target.value as 'employee' | 'admin' | 'agent';
                setNewAccountType(nextType);
                if (nextType === 'agent') {
                  setNewSectionMatrix({ ...DEFAULT_AGENT_SECTIONS });
                  setNewAllowedFolderIds([]);
                  setNewLinkedCashBoxId('');
                } else if (nextType === 'employee') {
                  setNewSectionMatrix({ ...DEFAULT_EMP_SECTIONS });
                  setNewPresetKey('default');
                }
              }}
              className="w-full px-3 py-2 rounded-xl bg-[#0a121e] border border-slate-700 text-xs text-white focus:outline-none focus:border-amber-500"
            >
              <option value="employee">موظف (نظام الشركة)</option>
              <option value="agent">وكيل (بوابة إصدار وتسليم الحوالات)</option>
              {currentUser.role === 'admin' && (
                <option value="admin">مدير نظام (صلاحية كاملة)</option>
              )}
            </select>
          </div>

          {newAccountType === 'agent' ? (
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold text-amber-300 mb-1">
                الوكيل المرتبط بحساب الدخول *
              </label>
              <select
                value={newLinkedAgentId}
                onChange={(e) => {
                  const chosenId = e.target.value;
                  setNewLinkedAgentId(chosenId);
                  const chosen = agentAccounts.find((a) => a.id === chosenId);
                  if (chosen && !newDisplayName.trim()) {
                    setNewDisplayName(chosen.name);
                  }
                }}
                required
                className="w-full px-3 py-2 rounded-xl bg-[#0a121e] border border-amber-500/60 text-xs text-white focus:outline-none focus:border-amber-400"
              >
                <option value="">— اختر الوكيل من قائمة الوكلاء —</option>
                {agentAccounts.map((ag) => (
                  <option key={ag.id} value={ag.id}>
                    {ag.code ? `[#${ag.code}] ` : ''}{ag.name}{ag.city ? ` (${ag.city})` : ''}
                  </option>
                ))}
              </select>
              {agentAccounts.length === 0 && (
                <p className="text-[10px] text-rose-300 mt-1">
                  لا يوجد وكلاء مسجلين بعد — يرجى إضافة الوكيل أولاً من شاشة «إدارة الوكلاء».
                </p>
              )}
            </div>
          ) : (
            <>
              <div>
                <label className="block text-[11px] font-bold text-slate-300 mb-1">
                  الفرع المرتبط (من الإعدادات العامة)
                </label>
                <select
                  value={newBranchName}
                  onChange={(e) => setNewBranchName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#0a121e] border border-slate-700 text-xs text-white focus:outline-none focus:border-amber-500"
                >
                  {!branches.some((b) => b.name === newBranchName) && newBranchName && (
                    <option value={newBranchName}>{newBranchName}</option>
                  )}
                  {branches.map((br) => (
                    <option key={br.id} value={br.name}>
                      {br.name}{br.isDefault ? ' (الافتراضي)' : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-300 mb-1">
                  الصندوق المرتبط (للكوى والصيرفة)
                </label>
                <select
                  value={newLinkedCashBoxId}
                  onChange={(e) => setNewLinkedCashBoxId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#0a121e] border border-slate-700 text-xs text-white focus:outline-none focus:border-amber-500"
                >
                  <option value="">— جميع الصناديق / غير محدد —</option>
                  {cashBoxes.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
            </>
          )}
        </div>

        {/* صلاحيات حساب الوكيل المعزولة */}
        {newAccountType === 'agent' && (
          <div className="p-4 rounded-xl bg-[#0a121e] border border-sky-500/30 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-sky-300">
                <ShieldCheck className="w-4 h-4" />
                <span>صلاحيات بوابة الوكيل (معزولة تماماً عن بيانات الشركة والموظفين):</span>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-xs">
              {[
                { id: 'issue_transfer', label: 'إصدار الحوالات', hint: 'إنشاء حوالة جديدة من حسابه' },
                { id: 'payout_transfer', label: 'تسليم الحوالات', hint: 'صرف الحوالات الواردة باسمه' },
                { id: 'transfers', label: 'سجل الحوالات', hint: 'متابعة حوالات الوكيل فقط' },
                { id: 'statement', label: 'كشف حساب الوكيل', hint: 'معاينة رصيده وحركاته' },
              ].map((item) => {
                const enabled = Boolean(newSectionMatrix[item.id]?.view);
                return (
                  <label
                    key={item.id}
                    className={`p-2.5 rounded-lg border cursor-pointer flex items-start gap-2 transition ${
                      enabled
                        ? 'bg-sky-500/15 border-sky-400/50 text-white'
                        : 'bg-[#142238] border-slate-800 text-slate-400'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={enabled}
                      onChange={() => {
                        setNewSectionMatrix((prev) => {
                          const next = !Boolean(prev[item.id]?.view);
                          return {
                            ...prev,
                            [item.id]: next
                              ? {
                                  view: true,
                                  create: item.id === 'issue_transfer' || item.id === 'payout_transfer',
                                  edit: false,
                                  delete: false,
                                  print: true,
                                }
                              : { ...EMPTY_SECTION_PERMS },
                          };
                        });
                      }}
                      className="w-4 h-4 accent-amber-500 mt-0.5 cursor-pointer"
                    />
                    <div>
                      <div className="font-bold text-[11px]">{item.label}</div>
                      <div className="text-[10px] text-slate-400">{item.hint}</div>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>
        )}

        {/* اختيار الصلاحيات الموحدة (صيرفة + أرشفة) مباشرة أثناء إنشاء المستخدم */}
        {newAccountType === 'employee' && (
          <div className="p-4 rounded-xl bg-[#0a121e] border border-slate-800 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-amber-400">
                <ShieldCheck className="w-4 h-4" />
                <span>الصلاحيات الموحدة الأولية (للصيرفة والأرشفة معاً):</span>
              </div>
              <button
                type="button"
                onClick={() => setShowCreatePermissions((v) => !v)}
                className="px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 text-[11px] font-bold cursor-pointer transition"
              >
                {showCreatePermissions ? 'إخفاء مصفوفة الصلاحيات اليدوية' : 'تخصيص الأقسام والمجلدات يدوياً'}
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-[11px]">
              {(
                [
                  { id: 'default', label: 'أساسي (حوالات + أرشفة)' },
                  { id: 'full', label: 'منح جميع الأقسام' },
                  { id: 'exchange_only', label: 'الصيرفة والحوالات فقط' },
                  { id: 'archive_only', label: 'الأرشفة والمستندات فقط' },
                  { id: 'view_only', label: 'عرض وطباعة فقط' },
                ] as const
              ).map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyCreatePreset(preset.id)}
                  className={`px-3 py-1.5 rounded-lg font-bold border transition cursor-pointer ${
                    newPresetKey === preset.id
                      ? 'bg-amber-500 text-slate-950 border-amber-500'
                      : 'bg-[#142238] text-slate-200 border-slate-700 hover:border-amber-500/60'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
              <span className="text-[11px] text-slate-400 mr-auto">
                مفعّل حالياً:{' '}
                <strong className="text-amber-400 font-mono tabular-nums">
                  {UNIFIED_PERMISSION_SECTIONS.filter((s) => Boolean(newSectionMatrix[s.id]?.view)).length}
                </strong>{' '}
                قسم ·{' '}
                <strong className="text-amber-400 font-mono tabular-nums">
                  {newAllowedFolderIds.length}
                </strong>{' '}
                مجلد
              </span>
            </div>

            {showCreatePermissions && (
              <div className="pt-3 border-t border-slate-800 space-y-3">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {GROUP_LABELS.map((grp) => (
                    <div
                      key={grp.id}
                      className="rounded-xl bg-[#142238] border border-slate-800 p-3 space-y-2"
                    >
                      <div className="text-[11px] font-black text-amber-400 border-b border-slate-800 pb-1.5">
                        {grp.title}
                      </div>
                      <div className="space-y-1.5 max-h-56 overflow-y-auto pl-1">
                        {UNIFIED_PERMISSION_SECTIONS.filter((s) => s.group === grp.id).map((sec) => {
                          const row = newSectionMatrix[sec.id] || EMPTY_SECTION_PERMS;
                          return (
                            <div
                              key={sec.id}
                              className="p-2 rounded-lg bg-[#0a121e] border border-slate-800/80 space-y-1.5"
                            >
                              <div className="text-[11px] font-bold text-slate-100">{sec.label}</div>
                              <div className="flex flex-wrap items-center gap-2.5 text-[10px] text-slate-300">
                                {ACTION_COLUMNS.filter((c) => sec.supportedActions.includes(c.key)).map(
                                  (col) => (
                                    <label
                                      key={col.key}
                                      className="inline-flex items-center gap-1 cursor-pointer"
                                    >
                                      <input
                                        type="checkbox"
                                        checked={Boolean(row[col.key])}
                                        onChange={() => toggleNewSectionAction(sec.id, col.key)}
                                        className="w-3.5 h-3.5 accent-amber-500 cursor-pointer"
                                      />
                                      <span>{col.label}</span>
                                    </label>
                                  )
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>

                {flattenedCentralFolders.length > 0 && (
                  <div className="p-3 rounded-xl bg-[#142238] border border-slate-800 space-y-2">
                    <div className="flex items-center justify-between text-[11px] font-black text-amber-400">
                      <span>المجلدات المسموحة في الأرشيف:</span>
                      <button
                        type="button"
                        onClick={() =>
                          setNewAllowedFolderIds(
                            newAllowedFolderIds.length === flattenedCentralFolders.length
                              ? []
                              : flattenedCentralFolders.map(({ dept }) => dept.id)
                          )
                        }
                        className="text-amber-300 hover:underline cursor-pointer"
                      >
                        {newAllowedFolderIds.length === flattenedCentralFolders.length
                          ? 'إلغاء الكل'
                          : 'تحديد الكل'}
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {flattenedCentralFolders.map(({ dept }) => (
                        <label
                          key={dept.id}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#0a121e] border border-slate-800 text-[11px] text-slate-200 cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={newAllowedFolderIds.includes(dept.id)}
                            onChange={() => toggleNewFolderId(dept.id)}
                            className="w-3.5 h-3.5 accent-amber-500 cursor-pointer"
                          />
                          <span>{dept.name}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={isCreating}
            className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-slate-950 font-black text-xs transition flex items-center gap-2 cursor-pointer"
          >
            <UserPlus className="w-4 h-4" />
            <span>{isCreating ? 'جاري الإنشاء...' : 'إضافة المستخدم الموحد وصلاحياته'}</span>
          </button>
        </div>
      </form>
      )}

      {/* 2. Users Table with Per-Row Actions */}
      {(() => {
        const uq = userFilterQuery.trim().toLowerCase();
        const visibleUsers = uq
          ? users.filter((u) => {
              const isAg = u.accountKind === 'agent' || Boolean(u.linkedAgentId);
              const roleLabel = u.role === 'admin' ? 'مدير النظام' : isAg ? 'وكيل حوالات' : 'موظف';
              return (
                u.username.toLowerCase().includes(uq) ||
                u.displayName.toLowerCase().includes(uq) ||
                (u.linkedAgentName || '').toLowerCase().includes(uq) ||
                roleLabel.includes(uq)
              );
            })
          : users;

        const permissionsModalUser = permissionsModalUserId
          ? users.find((u) => u.id === permissionsModalUserId) || null
          : null;

        const modalSectionMatrix = permissionsModalUser
          ? deriveSectionPermissionsFromUser(permissionsModalUser)
          : {};
        const modalFolderIds = permissionsModalUser?.permissions.allowedFolderIds || [];
        const modalFoldersAllOn =
          Boolean(permissionsModalUser) &&
          (permissionsModalUser?.role === 'admin' ||
            (flattenedCentralFolders.length > 0 &&
              flattenedCentralFolders.every(({ dept }) =>
                modalFolderIds.includes(dept.id)
              )));

        return (
          <>
            <div className="p-6 rounded-2xl bg-[#142238] border border-slate-800 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3.5">
                <div>
                  <h3 className="text-xs font-bold text-amber-400 flex items-center gap-2">
                    <Users className="w-4 h-4" />
                    <span>جدول المستخدمين والصلاحيات</span>
                  </h3>
                  <p className="text-[11px] text-slate-400 mt-1">
                    استعرض جميع المستخدمين وتحكم بقفل/تفعيل الحساب، الصلاحيات، وتغيير كلمة السر مباشرة لكل سطر.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <div className="relative w-56">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={userFilterQuery}
                      onChange={(e) => setUserFilterQuery(e.target.value)}
                      placeholder="بحث باسم المستخدم أو النوع..."
                      className="w-full pr-8 pl-3 py-1.5 rounded-xl bg-[#0a121e] border border-slate-700 text-xs text-white focus:outline-none focus:border-amber-500"
                    />
                  </div>
                  <span className="text-[11px] text-slate-400 tabular-nums">
                    إجمالي الحسابات: {users.length}
                  </span>
                </div>
              </div>

              <div className="rounded-xl bg-[#0a121e] border border-slate-800 overflow-x-auto">
                <table className="w-full table-fixed text-right text-xs min-w-[720px]">
                  <thead className="bg-[#0e192a] text-slate-400 border-b border-slate-800 text-[11px]">
                    <tr>
                      <th className="py-3 px-4 w-[24%]">اسم المستخدم</th>
                      <th className="py-3 px-4 text-center w-[18%]">نوع المستخدم</th>
                      <th className="py-3 px-4 text-center w-[14%]">الحالة</th>
                      <th className="py-3 px-4 text-center w-[44%]">الإجراءات</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/80 text-slate-200">
                    {visibleUsers.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-8 px-4 text-center text-xs text-slate-500">
                          لا يوجد مستخدمون مطابقون للبحث.
                        </td>
                      </tr>
                    ) : (
                      visibleUsers.map((u) => {
                        const isAgentUser = u.accountKind === 'agent' || Boolean(u.linkedAgentId);
                        const isSelf = u.id === currentUser.id;
                        const cannotModifyAdminTarget =
                          currentUser.role !== 'admin' && u.role === 'admin';
                        const matrix = deriveSectionPermissionsFromUser(u);
                        const activeSectionsCount =
                          u.role === 'admin'
                            ? UNIFIED_PERMISSION_SECTIONS.length
                            : isAgentUser
                            ? AGENT_ALLOWED_SECTION_IDS.filter((id) => Boolean(matrix[id]?.view)).length
                            : UNIFIED_PERMISSION_SECTIONS.filter((s) => Boolean(matrix[s.id]?.view)).length;
                        const folderCount =
                          u.role === 'admin'
                            ? flattenedCentralFolders.length
                            : isAgentUser
                            ? 0
                            : (u.permissions.allowedFolderIds || []).length;

                        return (
                          <React.Fragment key={u.id}>
                            <tr className="hover:bg-slate-800/35 transition">
                              {/* اسم المستخدم */}
                              <td className="py-3 px-4 whitespace-nowrap">
                                <div className="flex items-center gap-2">
                                  <span className="font-extrabold text-slate-100">
                                    {u.username}
                                  </span>
                                  {isSelf && (
                                    <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 text-[10px] font-bold">
                                      أنت
                                    </span>
                                  )}
                                </div>
                                {u.displayName !== u.username && (
                                  <div className="text-[10px] text-slate-400 mt-0.5">
                                    {u.displayName}
                                  </div>
                                )}
                                {isAgentUser ? (
                                  <div className="text-[10px] text-sky-300 mt-0.5 font-bold">
                                    مربوط بالوكيل: {u.linkedAgentName || 'وكيل'}
                                  </div>
                                ) : (
                                  u.branchName && (
                                    <div className="text-[10px] text-amber-300/80 mt-0.5">
                                      {u.branchName}{u.linkedCashBoxName ? ` · ${u.linkedCashBoxName}` : ''}
                                    </div>
                                  )
                                )}
                              </td>

                              {/* نوع المستخدم */}
                              <td className="py-3 px-4 text-center whitespace-nowrap">
                                <span
                                  className={`px-2.5 py-1 rounded-lg text-[11px] font-black inline-block ${
                                    u.role === 'admin'
                                      ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                                      : isAgentUser
                                      ? 'bg-sky-500/15 text-sky-300 border border-sky-500/40'
                                      : 'bg-slate-700/70 text-slate-200 border border-slate-600'
                                  }`}
                                >
                                  {u.role === 'admin'
                                    ? 'مدير النظام'
                                    : isAgentUser
                                    ? 'وكيل حوالات'
                                    : 'موظف'}
                                </span>
                              </td>

                              {/* الحالة */}
                              <td className="py-3 px-4 text-center whitespace-nowrap">
                                <span
                                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold ${
                                    u.active
                                      ? 'bg-emerald-500/15 text-emerald-300'
                                      : 'bg-rose-500/15 text-rose-300'
                                  }`}
                                >
                                  <span
                                    className={`w-1.5 h-1.5 rounded-full ${
                                      u.active ? 'bg-emerald-400' : 'bg-rose-400'
                                    }`}
                                  />
                                  <span>{u.active ? 'مفعّل' : 'مقفل'}</span>
                                </span>
                              </td>

                              {/* الإجراءات: قفل/تفعيل - صلاحيات - تغيير كلمة السر - حذف */}
                              <td className="py-3 px-4 text-center whitespace-nowrap">
                                <div className="inline-flex items-center justify-center gap-2 flex-wrap">
                                  {/* قفل / تفعيل */}
                                  {canEditUsers && !cannotModifyAdminTarget && (
                                    <button
                                      type="button"
                                      disabled={isSelf}
                                      onClick={() => void toggleActive(u)}
                                      title={
                                        isSelf
                                          ? 'لا يمكن قفل الحساب الحالي'
                                          : u.active
                                          ? 'قفل وتعطيل الحساب'
                                          : 'تفعيل وفتح الحساب'
                                      }
                                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1.5 transition disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer ${
                                        u.active
                                          ? 'bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30'
                                          : 'bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/30'
                                      }`}
                                    >
                                      {u.active ? (
                                        <>
                                          <Lock className="w-3.5 h-3.5" />
                                          <span>قفل</span>
                                        </>
                                      ) : (
                                        <>
                                          <Unlock className="w-3.5 h-3.5" />
                                          <span>تفعيل</span>
                                        </>
                                      )}
                                    </button>
                                  )}

                                  {/* صلاحيات */}
                                  <button
                                    type="button"
                                    onClick={() => setPermissionsModalUserId(u.id)}
                                    className="px-2.5 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/40 text-[11px] font-bold inline-flex items-center gap-1.5 transition cursor-pointer"
                                  >
                                    <ShieldCheck className="w-3.5 h-3.5 text-amber-400" />
                                    <span>{isAgentUser ? 'صلاحيات الوكيل' : 'الصلاحيات الموحدة'}</span>
                                    <span className="text-[10px] font-bold text-amber-400 tabular-nums">
                                      (
                                      {u.role === 'admin'
                                        ? 'كاملة'
                                        : isAgentUser
                                        ? `${activeSectionsCount} أقسام`
                                        : `${activeSectionsCount} قسم · ${folderCount} مجلد`}
                                      )
                                    </span>
                                  </button>

                                  {/* تغيير كلمة السر */}
                                  {canEditUsers && !cannotModifyAdminTarget && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setResetPassUserId(resetPassUserId === u.id ? null : u.id);
                                        setResetPassValue('');
                                        setConfirmDeleteUserId(null);
                                      }}
                                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1.5 transition border cursor-pointer ${
                                        resetPassUserId === u.id
                                          ? 'bg-slate-700 text-white border-amber-500/50'
                                          : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
                                      }`}
                                    >
                                      <KeyRound className="w-3.5 h-3.5 text-amber-400" />
                                      <span>تغيير كلمة السر</span>
                                    </button>
                                  )}

                                  {/* حذف الحساب */}
                                  {!isSelf &&
                                    canDeleteUsers &&
                                    !cannotModifyAdminTarget &&
                                    (confirmDeleteUserId === u.id ? (
                                      <div className="inline-flex items-center gap-1">
                                        <button
                                          type="button"
                                          onClick={() => void handleDeleteUser(u.id)}
                                          className="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold cursor-pointer"
                                        >
                                          تأكيد الحذف
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => setConfirmDeleteUserId(null)}
                                          className="px-2 py-1.5 rounded-lg bg-slate-800 text-slate-300 text-[11px] cursor-pointer"
                                        >
                                          إلغاء
                                        </button>
                                      </div>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setConfirmDeleteUserId(u.id);
                                          setResetPassUserId(null);
                                        }}
                                        className="p-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/25 cursor-pointer"
                                        title="حذف الحساب"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    ))}
                                </div>
                              </td>
                            </tr>

                            {/* سطر تغيير كلمة السر المدمج أسفل المستخدم */}
                            {resetPassUserId === u.id && (
                              <tr className="bg-[#0e192a]">
                                <td colSpan={4} className="py-3 px-4">
                                  <div className="flex flex-wrap items-center gap-2.5">
                                    <span className="text-[11px] font-bold text-amber-300 flex items-center gap-1.5">
                                      <KeyRound className="w-3.5 h-3.5" />
                                      <span>كلمة السر الجديدة للمستخدم ({u.username}):</span>
                                    </span>
                                    <input
                                      type="password"
                                      value={resetPassValue}
                                      onChange={(e) => setResetPassValue(e.target.value)}
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter') {
                                          e.preventDefault();
                                          void handleResetPassword(u.id);
                                        }
                                      }}
                                      placeholder="4 أحرف على الأقل"
                                      className="px-3 py-1.5 rounded-lg bg-[#0a121e] border border-slate-700 text-xs text-white focus:outline-none focus:border-amber-500"
                                    />
                                    <button
                                      type="button"
                                      onClick={() => void handleResetPassword(u.id)}
                                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold"
                                    >
                                      حفظ كلمة السر
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setResetPassUserId(null);
                                        setResetPassValue('');
                                      }}
                                      className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs"
                                    >
                                      إلغاء
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            )}
                          </React.Fragment>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* نافذة تعديل الصلاحيات الموحدة للمستخدم المختار */}
            {permissionsModalUser && (() => {
              const isAgentModalUser =
                permissionsModalUser.accountKind === 'agent' ||
                Boolean(permissionsModalUser.linkedAgentId);

              const modalGroups = isAgentModalUser
                ? GROUP_LABELS.filter((g) => g.id === 'exchange')
                : GROUP_LABELS;

              return (
              <div
                onClick={() => setPermissionsModalUserId(null)}
                className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
              >
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="bg-[#142238] border border-slate-700 rounded-2xl w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden shadow-2xl"
                >
                  <div className="p-4 bg-[#0e192a] border-b border-slate-800 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <ShieldCheck className="w-5 h-5 text-amber-400 shrink-0" />
                      <div>
                        <div className="text-sm font-extrabold text-white flex items-center gap-2">
                          <span>
                            {isAgentModalUser
                              ? `صلاحيات بوابة الوكيل: ${permissionsModalUser.username}`
                              : `المصفوفة الموحدة لصلاحيات المستخدم: ${permissionsModalUser.username}`}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-black ${
                              permissionsModalUser.role === 'admin'
                                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                                : isAgentModalUser
                                ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
                                : 'bg-slate-700/80 text-slate-200 border border-slate-600'
                            }`}
                          >
                            {permissionsModalUser.role === 'admin'
                              ? 'مدير النظام'
                              : isAgentModalUser
                              ? `وكيل: ${permissionsModalUser.linkedAgentName || ''}`
                              : 'موظف'}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          {isAgentModalUser
                            ? 'حساب الوكيل محصور حصراً بإصدار الحوالات وتسليم الحوالات الواردة إليه وكشف حسابه فقط.'
                            : 'إدارة مركزية موحدة لجميع أقسام الصيرفة والحوالات والأرشفة والمستندات — تُحفظ فورياً في SQLite وتنعكس على كل الشاشات وواجهات API.'}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setPermissionsModalUserId(null)}
                      className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 transition cursor-pointer"
                      title="إغلاق"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="p-5 overflow-y-auto space-y-5">
                    {isAgentModalUser ? (
                      <div className="p-4 rounded-xl bg-[#0a121e] border border-sky-500/30 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                        <div>
                          <label className="block text-[11px] font-bold text-sky-300 mb-1">
                            الوكيل المرتبط بهذا الحساب:
                          </label>
                          <select
                            disabled={!canEditUsers}
                            value={permissionsModalUser.linkedAgentId || ''}
                            onChange={(e) =>
                              void updateUserBranchAndBox(
                                permissionsModalUser,
                                permissionsModalUser.branchName || 'الفرع الرئيسي',
                                '',
                                e.target.value
                              )
                            }
                            className="w-full px-3 py-1.5 rounded-lg bg-[#142238] border border-slate-700 text-white disabled:opacity-60"
                          >
                            {agentAccounts.map((ag) => (
                              <option key={ag.id} value={ag.id}>
                                {ag.code ? `[#${ag.code}] ` : ''}{ag.name}{ag.city ? ` (${ag.city})` : ''}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="flex items-end pb-1 text-[11px] text-slate-400">
                          هذا الحساب معزول تلقائياً عن الأرشفة المركزية وخزائن وصناديق الشركة وحسابات باقي الوكلاء.
                        </div>
                      </div>
                    ) : (
                      /* ربط الفرع والصندوق الموحد */
                      <div className="p-4 rounded-xl bg-[#0a121e] border border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                        <div>
                          <label className="block text-[11px] font-bold text-amber-300 mb-1">
                            الفرع المرتبط بالمستخدم (من الإعدادات العامة):
                          </label>
                          <select
                            disabled={!canEditUsers || (currentUser.role !== 'admin' && permissionsModalUser.role === 'admin')}
                            value={permissionsModalUser.branchName || 'الفرع الرئيسي'}
                            onChange={(e) =>
                              void updateUserBranchAndBox(
                                permissionsModalUser,
                                e.target.value,
                                permissionsModalUser.linkedCashBoxId || ''
                              )
                            }
                            className="w-full px-3 py-1.5 rounded-lg bg-[#142238] border border-slate-700 text-white disabled:opacity-60"
                          >
                            {!branches.some(
                              (b) => b.name === (permissionsModalUser.branchName || 'الفرع الرئيسي')
                            ) && (
                              <option value={permissionsModalUser.branchName || 'الفرع الرئيسي'}>
                                {permissionsModalUser.branchName || 'الفرع الرئيسي'}
                              </option>
                            )}
                            {branches.map((br) => (
                              <option key={br.id} value={br.name}>
                                {br.name}{br.isDefault ? ' (الافتراضي)' : ''}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-amber-300 mb-1 flex items-center gap-1.5">
                            <Wallet className="w-3.5 h-3.5" />
                            <span>الصندوق المرتبط (الكوّة):</span>
                          </label>
                          <select
                            disabled={!canEditUsers || (currentUser.role !== 'admin' && permissionsModalUser.role === 'admin')}
                            value={permissionsModalUser.linkedCashBoxId || ''}
                            onChange={(e) =>
                              void updateUserBranchAndBox(
                                permissionsModalUser,
                                permissionsModalUser.branchName || 'الفرع الرئيسي',
                                e.target.value
                              )
                            }
                            className="w-full px-3 py-1.5 rounded-lg bg-[#142238] border border-slate-700 text-white disabled:opacity-60"
                          >
                            <option value="">— جميع الصناديق / غير محدد —</option>
                            {cashBoxes.map((b) => (
                              <option key={b.id} value={b.id}>
                                {b.name}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    )}

                    {permissionsModalUser.role === 'admin' ? (
                      <div className="p-6 rounded-xl bg-[#0a121e] border border-amber-500/30 flex items-center gap-3 text-xs text-amber-200">
                        <CheckCircle className="w-5 h-5 text-amber-400 shrink-0" />
                        <span>
                          حساب <strong>{permissionsModalUser.username}</strong> يمتلك صلاحية{' '}
                          <strong>مدير النظام</strong> (صلاحية كاملة وتلقائية على جميع أقسام الصيرفة والأرشفة والإعدادات وكافة المجلدات).
                        </span>
                      </div>
                    ) : (
                      <>
                        {/* أزرار القوالب السريعة للصلاحيات */}
                        {canEditUsers && !isAgentModalUser && (
                          <div className="p-3.5 rounded-xl bg-[#0a121e] border border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                            <span className="font-bold text-slate-300">قوالب صلاحيات سريعة:</span>
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() => void applyPresetToUser(permissionsModalUser, 'full')}
                                className="px-3 py-1.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/35 text-emerald-300 border border-emerald-500/35 font-bold cursor-pointer transition"
                              >
                                منح الكل
                              </button>
                              <button
                                type="button"
                                onClick={() => void applyPresetToUser(permissionsModalUser, 'exchange_only')}
                                className="px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/35 text-amber-300 border border-amber-500/35 font-bold cursor-pointer transition"
                              >
                                الصيرفة فقط
                              </button>
                              <button
                                type="button"
                                onClick={() => void applyPresetToUser(permissionsModalUser, 'archive_only')}
                                className="px-3 py-1.5 rounded-lg bg-[#1b3a4b] hover:bg-[#23495e] text-white border border-slate-600 font-bold cursor-pointer transition"
                              >
                                الأرشفة فقط
                              </button>
                              <button
                                type="button"
                                onClick={() => void applyPresetToUser(permissionsModalUser, 'view_only')}
                                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-bold cursor-pointer transition"
                              >
                                عرض وطباعة فقط
                              </button>
                              <button
                                type="button"
                                onClick={() => void applyPresetToUser(permissionsModalUser, 'none')}
                                className="px-3 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/30 text-rose-300 border border-rose-500/35 font-bold cursor-pointer transition"
                              >
                                إلغاء الكل
                              </button>
                            </div>
                          </div>
                        )}

                        {/* مصفوفة الصلاحيات التفصيلية لكل أقسام النظام */}
                        {modalGroups.map((grp) => {
                          const groupSections = UNIFIED_PERMISSION_SECTIONS.filter((s) =>
                            s.group === grp.id &&
                            (!isAgentModalUser ||
                              (AGENT_ALLOWED_SECTION_IDS as readonly string[]).includes(s.id))
                          );
                          if (groupSections.length === 0) return null;
                          return (
                            <div
                              key={grp.id}
                              className="rounded-xl bg-[#0a121e] border border-slate-800 overflow-hidden"
                            >
                              <div className="px-4 py-3 bg-[#0e192a] border-b border-slate-800 flex items-center justify-between gap-2">
                                <span className="font-bold text-amber-400 text-xs flex items-center gap-2">
                                  <ShieldCheck className="w-4 h-4" />
                                  <span>{isAgentModalUser ? 'صلاحيات بوابة الوكيل المسموحة' : grp.title}</span>
                                </span>
                                <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 text-[10px] font-bold">
                                  {isAgentModalUser ? 'حساب وكيل' : grp.badge}
                                </span>
                              </div>

                              <div className="overflow-x-auto">
                                <table className="w-full text-right text-xs min-w-[640px]">
                                  <thead className="bg-[#0a121e] text-slate-400 border-b border-slate-800/80 text-[11px]">
                                    <tr>
                                      <th className="py-2.5 px-4 w-[38%]">القسم والوصف</th>
                                      {ACTION_COLUMNS.map((col) => (
                                        <th key={col.key} className="py-2.5 px-2 text-center w-[10%]">
                                          {col.label}
                                        </th>
                                      ))}
                                      <th className="py-2.5 px-3 text-center w-[12%]">السطر</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-slate-800/70">
                                    {groupSections.map((sec) => {
                                      const row = modalSectionMatrix[sec.id] || EMPTY_SECTION_PERMS;
                                      const allowedCols = isAgentModalUser
                                        ? sec.supportedActions.filter((a) => a === 'view' || a === 'create' || a === 'print')
                                        : sec.supportedActions;
                                      const allRowChecked = allowedCols.every((a) => Boolean(row[a]));
                                      return (
                                        <tr key={sec.id} className="hover:bg-slate-800/35 transition">
                                          <td className="py-2.5 px-4">
                                            <div className="font-bold text-slate-100">{sec.label}</div>
                                            <div className="text-[10px] text-slate-400 mt-0.5">{sec.description}</div>
                                          </td>
                                          {ACTION_COLUMNS.map((col) => {
                                            const supported = allowedCols.includes(col.key);
                                            const checked = Boolean(row[col.key]);
                                            return (
                                              <td key={col.key} className="py-2.5 px-2 text-center">
                                                {supported ? (
                                                  <input
                                                    type="checkbox"
                                                    disabled={!canEditUsers}
                                                    checked={checked}
                                                    onChange={() =>
                                                      void toggleSectionAction(
                                                        permissionsModalUser,
                                                        sec.id,
                                                        col.key
                                                      )
                                                    }
                                                    className="w-4 h-4 accent-amber-500 cursor-pointer disabled:opacity-50 align-middle"
                                                  />
                                                ) : (
                                                  <span className="text-slate-600 text-[11px]">—</span>
                                                )}
                                              </td>
                                            );
                                          })}
                                          <td className="py-2.5 px-3 text-center">
                                            {canEditUsers && (
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  void toggleSectionWholeRow(
                                                    permissionsModalUser,
                                                    sec.id,
                                                    allowedCols,
                                                    !allRowChecked
                                                  )
                                                }
                                                className={`px-2 py-1 rounded text-[10px] font-bold cursor-pointer transition ${
                                                  allRowChecked
                                                    ? 'bg-emerald-500/15 text-emerald-300 hover:bg-rose-500/20 hover:text-rose-300'
                                                    : 'bg-slate-800 text-amber-300 hover:bg-amber-500/20'
                                                }`}
                                              >
                                                {allRowChecked ? 'إلغاء' : 'تحديد'}
                                              </button>
                                            )}
                                          </td>
                                        </tr>
                                      );
                                    })}
                                  </tbody>
                                </table>
                              </div>
                            </div>
                          );
                        })}

                        {/* جدول صلاحيات المجلدات المركزية في الأرشيف */}
                        {!isAgentModalUser && (
                        <div className="rounded-xl bg-[#0a121e] border border-slate-800 overflow-hidden flex flex-col">
                          <div className="px-4 py-3 bg-[#0e192a] border-b border-slate-800 flex items-center justify-between gap-2">
                            <span className="font-bold text-amber-400 text-xs flex items-center gap-1.5">
                              <Folder className="w-4 h-4" />
                              <span>نطاق المجلدات المسموحة في الأرشيف المركزي</span>
                            </span>
                            {flattenedCentralFolders.length > 0 && canEditUsers && (
                              <button
                                type="button"
                                onClick={() =>
                                  void toggleAllUserFolders(
                                    permissionsModalUser,
                                    !modalFoldersAllOn
                                  )
                                }
                                className="text-[11px] font-bold text-amber-300 hover:text-amber-200 transition cursor-pointer"
                              >
                                {modalFoldersAllOn ? 'إلغاء الكل' : 'تحديد الكل'}
                              </button>
                            )}
                          </div>

                          {flattenedCentralFolders.length === 0 ? (
                            <div className="p-6 text-center text-[11px] text-slate-500">
                              لا توجد مجلدات مضافة بعد — أنشئ الأقسام والمجلدات من شاشة «إدارة الأقسام».
                            </div>
                          ) : (
                            <table className="w-full table-fixed text-right text-xs">
                              <thead className="bg-[#0a121e] text-slate-400 border-b border-slate-800/80 text-[11px]">
                                <tr>
                                  <th className="py-2.5 px-4">اسم المجلد</th>
                                  <th className="py-2.5 px-3 text-center w-24">الحالة</th>
                                  <th className="py-2.5 px-3 text-center w-20">تفعيل</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-800/70">
                                {groupedCentralFolders.map((group) => {
                                  const groupIds = group.folders.map((f) => f.dept.id);
                                  const allGroupChecked =
                                    groupIds.length > 0 &&
                                    groupIds.every((id) => modalFolderIds.includes(id));

                                  return (
                                    <React.Fragment key={group.orgDept?.id || '__unassigned__'}>
                                      <tr className="bg-[#0e192a]/90">
                                        <td colSpan={2} className="py-2 px-4">
                                          <div className="flex items-center gap-2 text-[11px] font-bold text-amber-300">
                                            <Building2 className="w-3.5 h-3.5 shrink-0" />
                                            <span>
                                              {group.orgDept
                                                ? `القسم: ${group.orgDept.name}`
                                                : 'مجلدات عامة غير مصنفة بقسم'}
                                            </span>
                                            <span className="text-[10px] text-slate-400 font-normal">
                                              ({group.folders.length})
                                            </span>
                                          </div>
                                        </td>
                                        <td className="py-2 px-3 text-center">
                                          {canEditUsers && (
                                            <button
                                              type="button"
                                              onClick={() =>
                                                void toggleOrgGroupFolders(
                                                  permissionsModalUser,
                                                  groupIds,
                                                  !allGroupChecked
                                                )
                                              }
                                              className="text-[10px] font-bold text-amber-300 hover:text-amber-200 transition whitespace-nowrap cursor-pointer"
                                            >
                                              {allGroupChecked ? 'إلغاء' : 'تحديد'}
                                            </button>
                                          )}
                                        </td>
                                      </tr>
                                      {group.folders.map(({ dept, depth }) => {
                                        const checked = modalFolderIds.includes(dept.id);
                                        return (
                                          <tr
                                            key={dept.id}
                                            onClick={() =>
                                              canEditUsers &&
                                              void toggleUserFolder(
                                                permissionsModalUser,
                                                dept.id
                                              )
                                            }
                                            className="hover:bg-slate-800/35 cursor-pointer transition"
                                          >
                                            <td className="py-2.5 px-4 font-bold text-slate-100 truncate">
                                              <span className="inline-flex items-center gap-1.5 max-w-full pr-2">
                                                <Folder className="w-3.5 h-3.5 shrink-0 text-amber-400" />
                                                <span className="truncate">
                                                  {depth > 0
                                                    ? `${'— '.repeat(depth)}↳ ${dept.name}`
                                                    : dept.name}
                                                </span>
                                              </span>
                                            </td>
                                            <td className="py-2.5 px-3 text-center">
                                              <span
                                                className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                                  checked
                                                    ? 'bg-emerald-500/15 text-emerald-300'
                                                    : 'bg-slate-800 text-slate-400'
                                                }`}
                                              >
                                                {checked ? 'مسموح' : 'مغلق'}
                                              </span>
                                            </td>
                                            <td
                                              className="py-2.5 px-3 text-center"
                                              onClick={(e) => e.stopPropagation()}
                                            >
                                              <input
                                                type="checkbox"
                                                disabled={!canEditUsers}
                                                checked={checked}
                                                onChange={() =>
                                                  void toggleUserFolder(
                                                    permissionsModalUser,
                                                    dept.id
                                                  )
                                                }
                                                className="w-4 h-4 accent-amber-500 cursor-pointer disabled:opacity-50 align-middle"
                                              />
                                            </td>
                                          </tr>
                                        );
                                      })}
                                    </React.Fragment>
                                  );
                                })}
                              </tbody>
                            </table>
                          )}
                        </div>
                        )}
                      </>
                    )}
                  </div>

                  <div className="px-5 py-3 bg-[#0e192a] border-t border-slate-800 flex justify-end">
                    <button
                      type="button"
                      onClick={() => setPermissionsModalUserId(null)}
                      className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black transition cursor-pointer"
                    >
                      إغلاق
                    </button>
                  </div>
                </div>
              </div>
              );
            })()}
          </>
        );
      })()}
        </>
      )}

      </div>
    </div>
  );
};
