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
} from 'lucide-react';
import {
  Department,
  OrgDepartment,
  SystemUser,
  UserPermissions,
  UserRole,
} from '../types';
import { AuthArchiveService } from '../services/authArchive';
import { ArchiveStorage } from '../services/storage';
import {
  flattenDepartmentsTree,
  groupFoldersByOrgDepartment,
} from '../utils/departmentTree';

interface AdminUsersViewProps {
  currentUser: SystemUser;
}

const DEFAULT_EMP_PERMS: UserPermissions = {
  canAccessTransfers: false,
  canAccessTravelers: false,
  allowedFolderIds: [],
  canArchiveBooks: false,
  canArchiveDocuments: true,
  canScan: true,
  canSearchSharedArchive: true,
};

type WindowPermKey =
  | 'canArchiveDocuments'
  | 'canArchiveBooks'
  | 'canScan'
  | 'canSearchSharedArchive';

const WINDOW_PERMISSION_DEFS: Array<{
  key: WindowPermKey;
  title: string;
  shortTitle: string;
  description: string;
}> = [
  {
    key: 'canArchiveDocuments',
    title: 'أرشفة مستمسكات (السكنر)',
    shortTitle: 'أرشفة مستمسكات',
    description: 'سحب السكنر وحفظ الوثائق في السجل',
  },
  {
    key: 'canArchiveBooks',
    title: 'أرشفة كتب (المجلدات)',
    shortTitle: 'أرشفة كتب',
    description: 'أرشفة الكتب والاطلاع عليها في السجل',
  },
  {
    key: 'canScan',
    title: 'تنفيذ السكنر والحفظ',
    shortTitle: 'السكنر والحفظ',
    description: 'السحب الضوئي والحفظ بالأرشيف',
  },
  {
    key: 'canSearchSharedArchive',
    title: 'البحث في الأرشيف المشترك',
    shortTitle: 'البحث المشترك',
    description: 'البحث وفتح الهويات بالقاعدة',
  },
];

export const AdminUsersView: React.FC<AdminUsersViewProps> = ({ currentUser }) => {
  const [users, setUsers] = useState<SystemUser[]>([]);
  const [orgDepartments, setOrgDepartments] = useState<OrgDepartment[]>([]);
  const [centralFolders, setCentralFolders] = useState<Department[]>([]);
  const [permissionsModalUserId, setPermissionsModalUserId] = useState<string | null>(null);
  const [userFilterQuery, setUserFilterQuery] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Create user form
  const [newUsername, setNewUsername] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState<UserRole>('employee');
  const [isCreating, setIsCreating] = useState(false);

  // Confirm delete inline (no window.confirm)
  const [confirmDeleteUserId, setConfirmDeleteUserId] = useState<string | null>(null);

  // Password reset inline row
  const [resetPassUserId, setResetPassUserId] = useState<string | null>(null);
  const [resetPassValue, setResetPassValue] = useState('');

  const loadAll = async () => {
    setIsLoading(true);
    setError('');
    try {
      const [usersList, orgDeptList, deptList] = await Promise.all([
        AuthArchiveService.getUsers(),
        ArchiveStorage.getOrgDepartments(),
        ArchiveStorage.getDepartments(),
      ]);
      setUsers(usersList);
      setPermissionsModalUserId((prev) =>
        prev && usersList.some((u) => u.id === prev) ? prev : null
      );
      setOrgDepartments(orgDeptList);
      setCentralFolders(deptList);
    } catch (err: any) {
      setError(err?.message || 'تعذر تحميل بيانات المستخدمين والصلاحيات');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setIsCreating(true);
    try {
      const cleanUsername = newUsername.trim();
      await AuthArchiveService.createUser({
        username: cleanUsername,
        displayName: cleanUsername,
        password: newPassword,
        role: newRole,
        permissions: DEFAULT_EMP_PERMS,
      });
      setNewUsername('');
      setNewPassword('');
      setNewRole('employee');
      setSuccess('تم إنشاء الحساب بنجاح، ويمكنك الآن تحديد صلاحياته من جدول المستخدمين.');
      setTimeout(() => setSuccess(''), 4000);
      await loadAll();
    } catch (err: any) {
      setError(err?.message || 'تعذر إنشاء الحساب');
    } finally {
      setIsCreating(false);
    }
  };

  const togglePermission = async (
    target: SystemUser,
    key: 'canArchiveBooks' | 'canArchiveDocuments' | 'canScan' | 'canSearchSharedArchive'
  ) => {
    setError('');
    try {
      const updated = await AuthArchiveService.updateUser(target.id, {
        permissions: {
          ...target.permissions,
          [key]: !target.permissions[key],
        },
      });
      setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
      setSuccess(`تم تحديث صلاحيات (${updated.displayName}) على مستوى الخادم.`);
      setTimeout(() => setSuccess(''), 3000);
    } catch (err: any) {
      setError(err?.message || 'تعذر تحديث الصلاحيات');
    }
  };

  const toggleUserFolder = async (target: SystemUser, folderId: string) => {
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
      setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
      setSuccess(`تم تحديث المجلدات المفعّلة للمستخدم (${updated.displayName}).`);
      setTimeout(() => setSuccess(''), 3000);
    } catch (err: any) {
      setError(err?.message || 'تعذر تحديث صلاحيات المجلدات');
    }
  };

  const toggleAllUserFolders = async (target: SystemUser, enableAll: boolean) => {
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
      setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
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
      setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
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

  const toggleAllUserWindows = async (target: SystemUser, enableAll: boolean) => {
    setError('');
    try {
      const updated = await AuthArchiveService.updateUser(target.id, {
        permissions: {
          ...target.permissions,
          canArchiveDocuments: enableAll,
          canArchiveBooks: enableAll,
          canScan: enableAll,
          canSearchSharedArchive: enableAll,
        },
      });
      setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
      setSuccess(
        enableAll
          ? `تم تفعيل جميع صلاحيات النوافذ للمستخدم (${updated.displayName}).`
          : `تم إلغاء جميع صلاحيات النوافذ للمستخدم (${updated.displayName}).`
      );
      setTimeout(() => setSuccess(''), 3000);
    } catch (err: any) {
      setError(err?.message || 'تعذر تحديث صلاحيات النوافذ');
    }
  };

  const toggleActive = async (target: SystemUser) => {
    setError('');
    try {
      const updated = await AuthArchiveService.updateUser(target.id, {
        active: !target.active,
      });
      setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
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
    <div className="space-y-6 text-right">
      <div className="no-print space-y-6">
      {/* Header */}
      <div className="p-5 rounded-2xl bg-[#142238] border border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <Users className="w-5 h-5 text-amber-400" />
            <span>إدارة المستخدمين والصلاحيات</span>
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            إنشاء حسابات الموظفين وتحديد صلاحيات الوصول للنوافذ والمجلدات
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadAll()}
          disabled={isLoading}
          className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1.5 transition"
        >
          <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
          <span>تحديث البيانات</span>
        </button>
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

      {/* 1. Create Employee Account */}
      <form
        onSubmit={handleCreateUser}
        className="p-6 rounded-2xl bg-[#142238] border border-slate-800 space-y-4"
      >
        <h3 className="text-xs font-bold text-amber-400 flex items-center gap-2 border-b border-slate-800 pb-3">
          <UserPlus className="w-4 h-4" />
          <span>إنشاء حساب مستخدم جديد:</span>
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-[11px] font-bold text-slate-300 mb-1">
              اسم المستخدم (اليوزر)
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
              كلمة المرور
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
              value={newRole}
              onChange={(e) => setNewRole(e.target.value as UserRole)}
              className="w-full px-3 py-2 rounded-xl bg-[#0a121e] border border-slate-700 text-xs text-white focus:outline-none focus:border-amber-500"
            >
              <option value="employee">موظف</option>
              <option value="admin">مدير نظام (صلاحية كاملة)</option>
            </select>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={isCreating}
            className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-slate-950 font-black text-xs transition flex items-center gap-2"
          >
            <UserPlus className="w-4 h-4" />
            <span>{isCreating ? 'جاري الإنشاء...' : 'إضافة المستخدم'}</span>
          </button>
        </div>
      </form>

      {/* 2. Users Table with Per-Row Actions */}
      {(() => {
        const uq = userFilterQuery.trim().toLowerCase();
        const visibleUsers = uq
          ? users.filter((u) => {
              const roleLabel = u.role === 'admin' ? 'مدير النظام' : 'موظف';
              return (
                u.username.toLowerCase().includes(uq) ||
                u.displayName.toLowerCase().includes(uq) ||
                roleLabel.includes(uq)
              );
            })
          : users;

        const permissionsModalUser = permissionsModalUserId
          ? users.find((u) => u.id === permissionsModalUserId) || null
          : null;

        const modalWinAllOn =
          Boolean(permissionsModalUser) &&
          (permissionsModalUser?.role === 'admin' ||
            WINDOW_PERMISSION_DEFS.every((def) =>
              Boolean(permissionsModalUser?.permissions[def.key])
            ));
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
                        const isSelf = u.id === currentUser.id;
                        const winCount =
                          u.role === 'admin'
                            ? WINDOW_PERMISSION_DEFS.length
                            : WINDOW_PERMISSION_DEFS.filter((d) =>
                                Boolean(u.permissions[d.key])
                              ).length;
                        const folderCount =
                          u.role === 'admin'
                            ? flattenedCentralFolders.length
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
                              </td>

                              {/* نوع المستخدم */}
                              <td className="py-3 px-4 text-center whitespace-nowrap">
                                <span
                                  className={`px-2.5 py-1 rounded-lg text-[11px] font-black inline-block ${
                                    u.role === 'admin'
                                      ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                                      : 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
                                  }`}
                                >
                                  {u.role === 'admin' ? 'مدير النظام' : 'موظف'}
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
                                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1.5 transition disabled:opacity-40 disabled:cursor-not-allowed ${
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

                                  {/* صلاحيات */}
                                  <button
                                    type="button"
                                    onClick={() => setPermissionsModalUserId(u.id)}
                                    className="px-2.5 py-1.5 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 border border-sky-500/30 text-[11px] font-bold inline-flex items-center gap-1.5 transition"
                                  >
                                    <ShieldCheck className="w-3.5 h-3.5" />
                                    <span>الصلاحيات</span>
                                    <span className="text-[10px] text-sky-200/80 tabular-nums">
                                      ({u.role === 'admin' ? 'كاملة' : `${winCount} / ${folderCount}`})
                                    </span>
                                  </button>

                                  {/* تغيير كلمة السر */}
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setResetPassUserId(resetPassUserId === u.id ? null : u.id);
                                      setResetPassValue('');
                                      setConfirmDeleteUserId(null);
                                    }}
                                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1.5 transition border ${
                                      resetPassUserId === u.id
                                        ? 'bg-slate-700 text-white border-amber-500/50'
                                        : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
                                    }`}
                                  >
                                    <KeyRound className="w-3.5 h-3.5 text-amber-400" />
                                    <span>تغيير كلمة السر</span>
                                  </button>

                                  {/* حذف الحساب */}
                                  {!isSelf &&
                                    (confirmDeleteUserId === u.id ? (
                                      <div className="inline-flex items-center gap-1">
                                        <button
                                          type="button"
                                          onClick={() => void handleDeleteUser(u.id)}
                                          className="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold"
                                        >
                                          تأكيد الحذف
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => setConfirmDeleteUserId(null)}
                                          className="px-2 py-1.5 rounded-lg bg-slate-800 text-slate-300 text-[11px]"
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
                                        className="p-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/25"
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

            {/* نافذة تعديل الصلاحيات للمستخدم المختار */}
            {permissionsModalUser && (
              <div
                onClick={() => setPermissionsModalUserId(null)}
                className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
              >
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="bg-[#142238] border border-slate-700 rounded-2xl w-full max-w-4xl max-h-[88vh] flex flex-col overflow-hidden shadow-2xl"
                >
                  <div className="p-4 bg-[#0e192a] border-b border-slate-800 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <ShieldCheck className="w-5 h-5 text-amber-400 shrink-0" />
                      <div>
                        <div className="text-sm font-extrabold text-white flex items-center gap-2">
                          <span>صلاحيات المستخدم: {permissionsModalUser.username}</span>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-black ${
                              permissionsModalUser.role === 'admin'
                                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                                : 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
                            }`}
                          >
                            {permissionsModalUser.role === 'admin' ? 'مدير النظام' : 'موظف'}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          تُحفظ الصلاحيات مباشرةً في قاعدة البيانات بمجرد التفعيل أو الإلغاء.
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setPermissionsModalUserId(null)}
                      className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 transition"
                      title="إغلاق"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="p-5 overflow-y-auto space-y-4">
                    {permissionsModalUser.role === 'admin' ? (
                      <div className="p-6 rounded-xl bg-[#0a121e] border border-amber-500/30 flex items-center gap-3 text-xs text-amber-200">
                        <CheckCircle className="w-5 h-5 text-amber-400 shrink-0" />
                        <span>
                          حساب <strong>{permissionsModalUser.username}</strong> يمتلك صلاحية{' '}
                          <strong>مدير النظام</strong> (صلاحية كاملة وتلقائية على جميع النوافذ والخيارات وكافة المجلدات).
                        </span>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs items-stretch">
                        {/* جدول صلاحيات النوافذ والخيارات */}
                        <div className="rounded-xl bg-[#0a121e] border border-slate-800 overflow-hidden flex flex-col h-full">
                          <div className="px-4 py-3 bg-[#0e192a] border-b border-slate-800 flex items-center justify-between gap-2">
                            <span className="font-bold text-amber-400 flex items-center gap-1.5">
                              <ShieldCheck className="w-3.5 h-3.5" />
                              <span>جدول صلاحيات النوافذ والخيارات</span>
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                void toggleAllUserWindows(
                                  permissionsModalUser,
                                  !modalWinAllOn
                                )
                              }
                              className="text-[11px] font-bold text-sky-400 hover:text-sky-300 transition"
                            >
                              {modalWinAllOn ? 'إلغاء الكل' : 'تحديد الكل'}
                            </button>
                          </div>

                          <table className="w-full table-fixed text-right text-xs">
                            <thead className="bg-[#0a121e] text-slate-400 border-b border-slate-800/80 text-[11px]">
                              <tr>
                                <th className="py-2.5 px-4">النافذة / الخيار</th>
                                <th className="py-2.5 px-3 text-center w-24">الحالة</th>
                                <th className="py-2.5 px-3 text-center w-20">تفعيل</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-800/70">
                              {WINDOW_PERMISSION_DEFS.map((def) => {
                                const checked = Boolean(
                                  permissionsModalUser.permissions[def.key]
                                );
                                return (
                                  <tr
                                    key={def.key}
                                    onClick={() =>
                                      void togglePermission(
                                        permissionsModalUser,
                                        def.key
                                      )
                                    }
                                    className="hover:bg-slate-800/35 cursor-pointer transition"
                                  >
                                    <td className="py-2.5 px-4 font-bold text-slate-100 truncate">
                                      {def.title}
                                    </td>
                                    <td className="py-2.5 px-3 text-center">
                                      <span
                                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                          checked
                                            ? 'bg-emerald-500/15 text-emerald-300'
                                            : 'bg-slate-800 text-slate-400'
                                        }`}
                                      >
                                        {checked ? 'مفعّل' : 'مغلق'}
                                      </span>
                                    </td>
                                    <td
                                      className="py-2.5 px-3 text-center"
                                      onClick={(e) => e.stopPropagation()}
                                    >
                                      <input
                                        type="checkbox"
                                        checked={checked}
                                        onChange={() =>
                                          void togglePermission(
                                            permissionsModalUser,
                                            def.key
                                          )
                                        }
                                        className="w-4 h-4 accent-amber-500 cursor-pointer align-middle"
                                      />
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>

                        {/* جدول صلاحيات المجلدات */}
                        <div className="rounded-xl bg-[#0a121e] border border-slate-800 overflow-hidden flex flex-col h-full">
                          <div className="px-4 py-3 bg-[#0e192a] border-b border-slate-800 flex items-center justify-between gap-2">
                            <span className="font-bold text-amber-400 flex items-center gap-1.5">
                              <Folder className="w-3.5 h-3.5" />
                              <span>جدول صلاحيات المجلدات</span>
                            </span>
                            {flattenedCentralFolders.length > 0 && (
                              <button
                                type="button"
                                onClick={() =>
                                  void toggleAllUserFolders(
                                    permissionsModalUser,
                                    !modalFoldersAllOn
                                  )
                                }
                                className="text-[11px] font-bold text-sky-400 hover:text-sky-300 transition"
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
                                          <button
                                            type="button"
                                            onClick={() =>
                                              void toggleOrgGroupFolders(
                                                permissionsModalUser,
                                                groupIds,
                                                !allGroupChecked
                                              )
                                            }
                                            className="text-[10px] font-bold text-sky-400 hover:text-sky-300 transition whitespace-nowrap"
                                          >
                                            {allGroupChecked ? 'إلغاء' : 'تحديد'}
                                          </button>
                                        </td>
                                      </tr>
                                      {group.folders.map(({ dept, depth }) => {
                                        const checked = modalFolderIds.includes(dept.id);
                                        return (
                                          <tr
                                            key={dept.id}
                                            onClick={() =>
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
                                                checked={checked}
                                                onChange={() =>
                                                  void toggleUserFolder(
                                                    permissionsModalUser,
                                                    dept.id
                                                  )
                                                }
                                                className="w-4 h-4 accent-amber-500 cursor-pointer align-middle"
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
                      </div>
                    )}
                  </div>

                  <div className="px-5 py-3 bg-[#0e192a] border-t border-slate-800 flex justify-end">
                    <button
                      type="button"
                      onClick={() => setPermissionsModalUserId(null)}
                      className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black transition"
                    >
                      إغلاق
                    </button>
                  </div>
                </div>
              </div>
            )}
          </>
        );
      })()}

      </div>
    </div>
  );
};
