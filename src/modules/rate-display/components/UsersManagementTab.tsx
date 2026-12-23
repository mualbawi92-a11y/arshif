import React, { useState } from 'react';
import { AppUser, AppUserPermissions } from '../types';
import { 
  Users, 
  UserPlus, 
  ShieldCheck, 
  UserCheck, 
  KeyRound, 
  Trash2, 
  Edit3, 
  Check, 
  X, 
  AlertCircle, 
  Lock, 
  DollarSign, 
  Globe, 
  Store, 
  Type, 
  History,
  Sparkles,
  Info
} from 'lucide-react';
import { getCurrentTimeArabic } from '../utils/formatters';

interface UsersManagementTabProps {
  users: AppUser[];
  currentUser: AppUser;
  onUpdateUsers: (newUsers: AppUser[]) => void;
  onSaveToBackend?: () => void;
}

const defaultPermissions: AppUserPermissions = {
  canEditUsd: true,
  canEditCurrencies: false,
  canEditShopInfo: false,
  canEditTypography: false,
  canManageUsers: false,
  canViewLogs: true,
};

export const UsersManagementTab: React.FC<UsersManagementTabProps> = ({
  users,
  currentUser,
  onUpdateUsers,
  onSaveToBackend,
}) => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<AppUser | null>(null);

  // Form State
  const [formUsername, setFormUsername] = useState('');
  const [formFullName, setFormFullName] = useState('');
  const [formPassword, setFormPassword] = useState('');
  const [formMustChangePassword, setFormMustChangePassword] = useState(true);
  const [formRole, setFormRole] = useState<'admin' | 'custom'>('custom');
  const [formPermissions, setFormPermissions] = useState<AppUserPermissions>({ ...defaultPermissions });

  const [formError, setFormError] = useState<string | null>(null);
  const [successNotice, setSuccessNotice] = useState<string | null>(null);
  const [userToDelete, setUserToDelete] = useState<AppUser | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Open Create Modal
  const handleOpenCreateModal = () => {
    setEditingUser(null);
    setFormUsername('');
    setFormFullName('');
    setFormPassword('');
    setFormMustChangePassword(true);
    setFormRole('custom');
    setFormPermissions({ ...defaultPermissions });
    setFormError(null);
    setIsModalOpen(true);
  };

  // Open Edit Modal
  const handleOpenEditModal = (user: AppUser) => {
    setEditingUser(user);
    setFormUsername(user.username);
    setFormFullName(user.fullName);
    setFormPassword('');
    setFormMustChangePassword(user.mustChangePassword ?? false);
    setFormRole(user.role);
    setFormPermissions({ ...user.permissions });
    setFormError(null);
    setIsModalOpen(true);
  };

  // Preset Handlers
  const applyPreset = (preset: 'usd_only' | 'currencies_only' | 'all_rates' | 'shop_only' | 'full_admin') => {
    if (preset === 'usd_only') {
      setFormRole('custom');
      setFormPermissions({
        canEditUsd: true,
        canEditCurrencies: false,
        canEditShopInfo: false,
        canEditTypography: false,
        canManageUsers: false,
        canViewLogs: true,
      });
    } else if (preset === 'currencies_only') {
      setFormRole('custom');
      setFormPermissions({
        canEditUsd: false,
        canEditCurrencies: true,
        canEditShopInfo: false,
        canEditTypography: false,
        canManageUsers: false,
        canViewLogs: true,
      });
    } else if (preset === 'all_rates') {
      setFormRole('custom');
      setFormPermissions({
        canEditUsd: true,
        canEditCurrencies: true,
        canEditShopInfo: false,
        canEditTypography: false,
        canManageUsers: false,
        canViewLogs: true,
      });
    } else if (preset === 'shop_only') {
      setFormRole('custom');
      setFormPermissions({
        canEditUsd: false,
        canEditCurrencies: false,
        canEditShopInfo: true,
        canEditTypography: false,
        canManageUsers: false,
        canViewLogs: true,
      });
    } else if (preset === 'full_admin') {
      setFormRole('admin');
      setFormPermissions({
        canEditUsd: true,
        canEditCurrencies: true,
        canEditShopInfo: true,
        canEditTypography: true,
        canManageUsers: true,
        canViewLogs: true,
      });
    }
  };

  // Form Submit Handler
  const handleSaveUser = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const cleanUsername = formUsername.trim().toLowerCase();
    if (!cleanUsername) {
      setFormError('يرجى كتابة اسم المستخدم.');
      return;
    }

    if (!formFullName.trim()) {
      setFormError('يرجى كتابة الاسم الظاهر للمستخدم.');
      return;
    }

    // Check duplicate username if new or changed
    const duplicate = users.find(
      (u) => u.username.toLowerCase() === cleanUsername && u.id !== editingUser?.id
    );
    if (duplicate) {
      setFormError(`اسم المستخدم "${cleanUsername}" مسجل مسبقاً، يرجى اختيار اسم آخر.`);
      return;
    }

    // If password is empty and creating new user, automatically flag mustChangePassword: true
    const shouldMustChange = formMustChangePassword || !formPassword;

    let updatedUsersList: AppUser[] = [];

    if (editingUser) {
      // Edit existing user
      const updated: AppUser = {
        ...editingUser,
        username: cleanUsername,
        fullName: formFullName.trim(),
        role: formRole,
        permissions: formRole === 'admin' ? {
          canEditUsd: true,
          canEditCurrencies: true,
          canEditShopInfo: true,
          canEditTypography: true,
          canManageUsers: true,
          canViewLogs: true,
        } : formPermissions,
        mustChangePassword: formPassword ? formMustChangePassword : editingUser.mustChangePassword,
        password: formPassword ? formPassword : editingUser.password,
      };

      updatedUsersList = users.map((u) => (u.id === editingUser.id ? updated : u));
      setSuccessNotice(`تم تحديث بيانات المستخدم "${updated.fullName}" بنجاح.`);
    } else {
      // Create new user
      const newUser: AppUser = {
        id: `user-${Date.now()}`,
        username: cleanUsername,
        fullName: formFullName.trim(),
        password: formPassword || '',
        mustChangePassword: shouldMustChange,
        role: formRole,
        permissions: formRole === 'admin' ? {
          canEditUsd: true,
          canEditCurrencies: true,
          canEditShopInfo: true,
          canEditTypography: true,
          canManageUsers: true,
          canViewLogs: true,
        } : formPermissions,
        createdAt: getCurrentTimeArabic(),
      };

      updatedUsersList = [...users, newUser];
      setSuccessNotice(`تم إنشاء المستخدم "${newUser.fullName}" بنجاح.`);
    }

    onUpdateUsers(updatedUsersList);
    setIsModalOpen(false);

    if (onSaveToBackend) {
      onSaveToBackend();
    }

    setTimeout(() => {
      setSuccessNotice(null);
    }, 4000);
  };

  // Delete User Handler
  const handleDeleteUser = (user: AppUser) => {
    setActionError(null);
    if (user.id === currentUser.id) {
      setActionError('لا يمكنك حذف حسابك الحالي أثناء تسجيل الدخول منه.');
      setTimeout(() => setActionError(null), 4000);
      return;
    }

    if (user.username === 'admin') {
      setActionError('لا يمكن حذف حساب المدير العام الرئيسي للنظام.');
      setTimeout(() => setActionError(null), 4000);
      return;
    }

    setUserToDelete(user);
  };

  const confirmExecuteDeleteUser = () => {
    if (!userToDelete) return;
    const updatedList = users.filter((u) => u.id !== userToDelete.id);
    onUpdateUsers(updatedList);
    setSuccessNotice(`تم حذف المستخدم "${userToDelete.fullName}" بنجاح.`);
    if (onSaveToBackend) onSaveToBackend();
    setUserToDelete(null);
    setTimeout(() => {
      setSuccessNotice(null);
    }, 4000);
  };

  // Force Password Reset Handler (Must change password upon next login)
  const handleForcePasswordReset = (user: AppUser) => {
    const updatedUser: AppUser = {
      ...user,
      password: '',
      mustChangePassword: true,
    };

    const updatedList = users.map((u) => (u.id === user.id ? updatedUser : u));
    onUpdateUsers(updatedList);
    setSuccessNotice(`تمت إعادة ضبط كلمة المرور للمستخدم "${user.fullName}". سيطلب منه النظام تعيين كلمة مرور جديدة فور محاولة الدخول.`);
    if (onSaveToBackend) onSaveToBackend();
  };

  return (
    <div className="space-y-6 dir-rtl font-fam-cairo">
      
      {/* Top Banner & Action */}
      <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200 shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-[#13212a] border border-[#293f4f] text-[#2ee6d5] flex items-center justify-center text-2xl shrink-0 shadow-2xs">
            <Users className="w-6 h-6 text-[#2ee6d5]" />
          </div>
          <div>
            <h3 className="text-base sm:text-lg font-black text-slate-900">
              إدارة المستخدمين وصلاحيات لوحة التحكم
            </h3>
            <p className="text-xs sm:text-sm text-slate-500 font-bold mt-1">
              أنشئ مستخدمين لكاشيرات الصرف مع صلاحيات مخصصة (مثل تعديل سعر الدينار فقط أو العملات أو بيانات الشركة)
            </p>
          </div>
        </div>

        <button
          onClick={handleOpenCreateModal}
          className="fin-btn-gold px-5 py-2.5 rounded-xl text-xs sm:text-sm flex items-center gap-2 transition shrink-0 cursor-pointer"
        >
          <UserPlus className="w-4 h-4" />
          <span>إنشاء مستخدم جديد</span>
        </button>
      </div>

      {/* Action Error Notification */}
      {actionError && (
        <div className="bg-red-50 border border-red-200 text-red-800 px-4 py-3 rounded-2xl text-xs sm:text-sm font-black flex items-center gap-2 animate-in fade-in">
          <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
          <span>{actionError}</span>
        </div>
      )}

      {/* Success Notification */}
      {successNotice && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-3 rounded-2xl text-xs sm:text-sm font-black flex items-center gap-2 animate-in fade-in">
          <Check className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{successNotice}</span>
        </div>
      )}

      {/* Explanation Guide on the Expired Password Feature */}
      <div className="bg-amber-50/80 border border-amber-200 rounded-2xl p-4 text-amber-950 text-xs font-bold flex items-start gap-3 shadow-2xs">
        <Info className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <div className="font-black text-amber-900">ميزة تعيين كلمة المرور عند أول دخول (كلمة المرور منتهية الصلاحية):</div>
          <p className="text-amber-800 leading-relaxed">
            عند إنشاء مستخدم جديد دون كتابة كلمة مرور (أو تفعيل خيار كلمة المرور منتهية الصلاحية)، يستطيع المستخدم الدخول بكتابة اسمه فقط في شاشة الدخول. سيخبره النظام فوراً بأن كلمة المرور منتهية الصلاحية ويطلب منه تعيين كلمة مرور جديدة وحفظها، ثم تفتح له الشاشة بالصلاحيات المحددة له فقط!
          </p>
        </div>
      </div>

      {/* Users List Grid / Table */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {users.map((user) => {
          const isCurrent = user.id === currentUser.id;
          const isMasterAdmin = user.username === 'admin';

          return (
            <div
              key={user.id}
              className={`bg-white rounded-2xl border p-5 shadow-xs flex flex-col justify-between gap-4 transition hover:shadow-md ${
                isCurrent ? 'border-emerald-500 ring-2 ring-emerald-500/20' : 'border-slate-200'
              }`}
            >
              {/* Card Top: User Identity */}
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center font-black text-base shadow-inner ${
                      user.role === 'admin' 
                        ? 'bg-amber-100 text-amber-800 border border-amber-300' 
                        : 'bg-slate-100 text-slate-700 border border-slate-200'
                    }`}>
                      {user.role === 'admin' ? <ShieldCheck className="w-5 h-5 text-amber-600" /> : <UserCheck className="w-5 h-5 text-slate-600" />}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className="font-black text-slate-900 text-sm">{user.fullName}</h4>
                        {isCurrent && (
                          <span className="bg-emerald-100 text-emerald-800 text-[10px] font-black px-2 py-0.5 rounded-md border border-emerald-300">
                            أنت
                          </span>
                        )}
                      </div>
                      <div className="text-xs font-mono text-slate-400 mt-0.5">
                        @{user.username}
                      </div>
                    </div>
                  </div>

                  <span className={`text-[11px] font-black px-2.5 py-1 rounded-lg border ${
                    user.role === 'admin' 
                      ? 'bg-amber-50 text-amber-800 border-amber-200' 
                      : 'bg-blue-50 text-blue-800 border-blue-200'
                  }`}>
                    {user.role === 'admin' ? 'مدير كامل الصلاحيات' : 'صلاحيات مخصصة'}
                  </span>
                </div>

                {/* Password & Security Status Badge */}
                <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                  <span className="text-slate-500 font-bold">حالة كلمة المرور:</span>
                  {user.mustChangePassword || !user.password ? (
                    <span className="bg-amber-100 text-amber-900 font-black px-2 py-0.5 rounded-md border border-amber-300 text-[10px] flex items-center gap-1">
                      <KeyRound className="w-3 h-3 text-amber-700" />
                      <span>منتهية الصلاحية (يلزم التعيين)</span>
                    </span>
                  ) : (
                    <span className="bg-emerald-50 text-emerald-700 font-bold px-2 py-0.5 rounded-md border border-emerald-200 text-[10px] flex items-center gap-1">
                      <Lock className="w-3 h-3 text-emerald-600" />
                      <span>مفعلة وآمنة</span>
                    </span>
                  )}
                </div>

                {/* Permissions Badges */}
                <div className="mt-3">
                  <div className="text-[11px] font-black text-slate-600 mb-2">الصلاحيات الممنوحة:</div>
                  <div className="flex flex-wrap gap-1.5">
                    {user.role === 'admin' ? (
                      <span className="bg-emerald-50 text-emerald-800 text-[11px] font-black px-2 py-1 rounded-md border border-emerald-200 flex items-center gap-1">
                        <Check className="w-3 h-3 text-emerald-600" />
                        <span>جميع الصلاحيات (وصول كامل)</span>
                      </span>
                    ) : (
                      <>
                        {user.permissions.canEditUsd && (
                          <span className="bg-emerald-50 text-emerald-800 text-[11px] font-black px-2 py-0.5 rounded-md border border-emerald-200 flex items-center gap-1">
                            <DollarSign className="w-3 h-3 text-emerald-600" />
                            <span>تعديل سعر الدينار (USD)</span>
                          </span>
                        )}
                        {user.permissions.canEditCurrencies && (
                          <span className="bg-blue-50 text-blue-800 text-[11px] font-black px-2 py-0.5 rounded-md border border-blue-200 flex items-center gap-1">
                            <Globe className="w-3 h-3 text-blue-600" />
                            <span>تعديل أسعار العملات والذهب</span>
                          </span>
                        )}
                        {user.permissions.canEditShopInfo && (
                          <span className="bg-purple-50 text-purple-800 text-[11px] font-black px-2 py-0.5 rounded-md border border-purple-200 flex items-center gap-1">
                            <Store className="w-3 h-3 text-purple-600" />
                            <span>بيانات الشركة والشريط</span>
                          </span>
                        )}
                        {user.permissions.canEditTypography && (
                          <span className="bg-amber-50 text-amber-800 text-[11px] font-black px-2 py-0.5 rounded-md border border-amber-200 flex items-center gap-1">
                            <Type className="w-3 h-3 text-amber-600" />
                            <span>الخط والمظهر</span>
                          </span>
                        )}
                        {user.permissions.canManageUsers && (
                          <span className="bg-rose-50 text-rose-800 text-[11px] font-black px-2 py-0.5 rounded-md border border-rose-200 flex items-center gap-1">
                            <Users className="w-3 h-3 text-rose-600" />
                            <span>إدارة المستخدمين</span>
                          </span>
                        )}
                        {user.permissions.canViewLogs && (
                          <span className="bg-slate-100 text-slate-700 text-[11px] font-bold px-2 py-0.5 rounded-md border border-slate-200 flex items-center gap-1">
                            <History className="w-3 h-3 text-slate-500" />
                            <span>سجل التحديثات</span>
                          </span>
                        )}
                      </>
                    )}
                  </div>
                </div>
              </div>

              {/* Card Bottom: Action Buttons */}
              <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => handleOpenEditModal(user)}
                    className="p-1.5 hover:bg-slate-100 text-slate-600 rounded-lg transition"
                    title="تعديل المستخدم والصلاحيات"
                  >
                    <Edit3 className="w-4 h-4 text-slate-600" />
                  </button>

                  <button
                    onClick={() => handleForcePasswordReset(user)}
                    className="p-1.5 hover:bg-amber-50 text-amber-600 rounded-lg transition"
                    title="إعادة ضبط كلمة المرور (فرض تغييرها عند الدخول القادم)"
                  >
                    <KeyRound className="w-4 h-4 text-amber-600" />
                  </button>
                </div>

                {!isMasterAdmin && !isCurrent && (
                  <button
                    onClick={() => handleDeleteUser(user)}
                    className="p-1.5 hover:bg-red-50 text-red-600 rounded-lg transition"
                    title="حذف المستخدم"
                  >
                    <Trash2 className="w-4 h-4 text-red-500" />
                  </button>
                )}
              </div>

            </div>
          );
        })}
      </div>

      {/* ========================================================= */}
      {/* MODAL: CREATE / EDIT USER                                 */}
      {/* ========================================================= */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200">
          <div 
            className="bg-white rounded-3xl shadow-2xl border border-slate-200 w-full max-w-xl max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="bg-[#0f172a] text-white p-5 sm:p-6 flex items-center justify-between border-b border-slate-800">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                  {editingUser ? <Edit3 className="w-5 h-5" /> : <UserPlus className="w-5 h-5" />}
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-black text-white">
                    {editingUser ? `تعديل المستخدم (${editingUser.fullName})` : 'إنشاء مستخدم جديد وتحديد الصلاحيات'}
                  </h3>
                  <p className="text-xs text-slate-400">قم بتعيين الصلاحيات المحددة للكاشير بدقة</p>
                </div>
              </div>

              <button
                onClick={() => setIsModalOpen(false)}
                className="w-8 h-8 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white flex items-center justify-center transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body / Form */}
            <form onSubmit={handleSaveUser} className="p-6 space-y-5">
              
              {formError && (
                <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-2xl text-xs font-bold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              {/* Username & Full Name Inputs */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    اسم المستخدم (لتسجيل الدخول) <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={formUsername}
                    onChange={(e) => setFormUsername(e.target.value)}
                    placeholder="مثال: ahmed أو cashier"
                    className="w-full bg-slate-50 border border-slate-300 focus:border-emerald-500 focus:bg-white rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-bold text-slate-800 outline-none transition"
                    required
                  />
                  <span className="text-[10px] text-slate-400 font-bold block mt-1">
                    يكتبه الموظف في شاشة تسجيل الدخول
                  </span>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    الاسم الكامل / المسمى الوظيفي <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={formFullName}
                    onChange={(e) => setFormFullName(e.target.value)}
                    placeholder="مثال: أحمد علي (كاشير الصباح)"
                    className="w-full bg-slate-50 border border-slate-300 focus:border-emerald-500 focus:bg-white rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-bold text-slate-800 outline-none transition"
                    required
                  />
                </div>
              </div>

              {/* Password Option & Must Change Password Flag */}
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-bold text-slate-700">
                      كلمة المرور الأولية (اختياري)
                    </label>
                    <span className="text-[10px] text-amber-700 font-bold">
                      (إذا تُركت فارغة، سيُطلب منه تعيين كلمة مرور جديدة فوراً)
                    </span>
                  </div>
                  <input
                    type="text"
                    value={formPassword}
                    onChange={(e) => setFormPassword(e.target.value)}
                    placeholder={editingUser ? "اتركه فارغاً للإبقاء على كلمة المرور الحالية" : "اتركه فارغاً ليقوم المستخدم بإنشائها بنفسه عند أول دخول"}
                    className="w-full bg-white border border-slate-300 focus:border-emerald-500 rounded-xl px-3.5 py-2 text-xs sm:text-sm font-bold text-slate-800 outline-none"
                  />
                </div>

                <label className="flex items-center gap-2 cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={formMustChangePassword}
                    onChange={(e) => setFormMustChangePassword(e.target.checked)}
                    className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500 border-slate-300"
                  />
                  <span className="text-xs font-bold text-slate-700">
                    فرض تعيين كلمة مرور جديدة عند أول تسجيل دخول (كلمة المرور منتهية الصلاحية)
                  </span>
                </label>
              </div>

              {/* Role Type Selection */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-2">
                  نوع الحساب والصلاحية العامة:
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setFormRole('custom');
                    }}
                    className={`p-3 rounded-xl border text-right transition flex items-center gap-3 ${
                      formRole === 'custom' 
                        ? 'border-blue-500 bg-blue-50 text-blue-900 ring-2 ring-blue-500/20' 
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <div className="w-8 h-8 rounded-lg bg-blue-100 flex items-center justify-center text-blue-700 shrink-0 font-black">
                      <UserCheck className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="text-xs font-black">صلاحيات مخصصة</div>
                      <div className="text-[10px] text-slate-500">تحديد صفحات وأسعار معينة فقط</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setFormRole('admin');
                      applyPreset('full_admin');
                    }}
                    className={`p-3 rounded-xl border text-right transition flex items-center gap-3 ${
                      formRole === 'admin' 
                        ? 'border-amber-500 bg-amber-50 text-amber-900 ring-2 ring-amber-500/20' 
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <div className="w-8 h-8 rounded-lg bg-amber-100 flex items-center justify-center text-amber-700 shrink-0 font-black">
                      <ShieldCheck className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="text-xs font-black">مدير كامل الصلاحيات</div>
                      <div className="text-[10px] text-slate-500">تحكم كامل بكل شيء والمستخدمين</div>
                    </div>
                  </button>
                </div>
              </div>

              {/* Granular Permissions (Active when role === 'custom') */}
              {formRole === 'custom' && (
                <div className="space-y-3 pt-2">
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-black text-slate-800">
                      تحديد الصلاحيات بدقة:
                    </label>

                    {/* Quick Presets */}
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[10px] text-slate-400 font-bold">قوالب سريعة:</span>
                      <button
                        type="button"
                        onClick={() => applyPreset('usd_only')}
                        className="px-2 py-0.5 bg-emerald-100 hover:bg-emerald-200 text-emerald-900 rounded-md text-[10px] font-black transition"
                      >
                        سعر الدينار فقط
                      </button>
                      <button
                        type="button"
                        onClick={() => applyPreset('currencies_only')}
                        className="px-2 py-0.5 bg-blue-100 hover:bg-blue-200 text-blue-900 rounded-md text-[10px] font-black transition"
                      >
                        العملات فقط
                      </button>
                      <button
                        type="button"
                        onClick={() => applyPreset('all_rates')}
                        className="px-2 py-0.5 bg-purple-100 hover:bg-purple-200 text-purple-900 rounded-md text-[10px] font-black transition"
                      >
                        كافة الأسعار
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    
                    {/* Permission 1: USD / Dinar Rate */}
                    <label className={`p-3 rounded-xl border flex items-center gap-3 cursor-pointer transition ${
                      formPermissions.canEditUsd ? 'border-emerald-400 bg-emerald-50/50' : 'border-slate-200 hover:bg-slate-50'
                    }`}>
                      <input
                        type="checkbox"
                        checked={formPermissions.canEditUsd}
                        onChange={(e) => setFormPermissions({ ...formPermissions, canEditUsd: e.target.checked })}
                        className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500 border-slate-300"
                      />
                      <div className="text-right">
                        <div className="text-xs font-black text-slate-900">تغيير سعر الدينار (USD)</div>
                        <div className="text-[10px] text-slate-500">تعديل سعر صرف الدولار شراءً وبيعاً</div>
                      </div>
                    </label>

                    {/* Permission 2: Foreign Currencies */}
                    <label className={`p-3 rounded-xl border flex items-center gap-3 cursor-pointer transition ${
                      formPermissions.canEditCurrencies ? 'border-blue-400 bg-blue-50/50' : 'border-slate-200 hover:bg-slate-50'
                    }`}>
                      <input
                        type="checkbox"
                        checked={formPermissions.canEditCurrencies}
                        onChange={(e) => setFormPermissions({ ...formPermissions, canEditCurrencies: e.target.checked })}
                        className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 border-slate-300"
                      />
                      <div className="text-right">
                        <div className="text-xs font-black text-slate-900">تغيير أسعار العملات والذهب</div>
                        <div className="text-[10px] text-slate-500">تعديل أسعار اليورو والتومان والليرة وغيرها</div>
                      </div>
                    </label>

                    {/* Permission 3: Shop Info & Ticker */}
                    <label className={`p-3 rounded-xl border flex items-center gap-3 cursor-pointer transition ${
                      formPermissions.canEditShopInfo ? 'border-purple-400 bg-purple-50/50' : 'border-slate-200 hover:bg-slate-50'
                    }`}>
                      <input
                        type="checkbox"
                        checked={formPermissions.canEditShopInfo}
                        onChange={(e) => setFormPermissions({ ...formPermissions, canEditShopInfo: e.target.checked })}
                        className="w-4 h-4 rounded text-purple-600 focus:ring-purple-500 border-slate-300"
                      />
                      <div className="text-right">
                        <div className="text-xs font-black text-slate-900">تغيير بيانات الشركة والشريط</div>
                        <div className="text-[10px] text-slate-500">تعديل اسم الشركة، الهاتف، والشريط الإخباري</div>
                      </div>
                    </label>

                    {/* Permission 4: Typography & Styles */}
                    <label className={`p-3 rounded-xl border flex items-center gap-3 cursor-pointer transition ${
                      formPermissions.canEditTypography ? 'border-amber-400 bg-amber-50/50' : 'border-slate-200 hover:bg-slate-50'
                    }`}>
                      <input
                        type="checkbox"
                        checked={formPermissions.canEditTypography}
                        onChange={(e) => setFormPermissions({ ...formPermissions, canEditTypography: e.target.checked })}
                        className="w-4 h-4 rounded text-amber-600 focus:ring-amber-500 border-slate-300"
                      />
                      <div className="text-right">
                        <div className="text-xs font-black text-slate-900">تخصيص الخط والمظهر</div>
                        <div className="text-[10px] text-slate-500">تغيير خطوط وأحجام الشاشة</div>
                      </div>
                    </label>

                    {/* Permission 5: Manage Users */}
                    <label className={`p-3 rounded-xl border flex items-center gap-3 cursor-pointer transition ${
                      formPermissions.canManageUsers ? 'border-rose-400 bg-rose-50/50' : 'border-slate-200 hover:bg-slate-50'
                    }`}>
                      <input
                        type="checkbox"
                        checked={formPermissions.canManageUsers}
                        onChange={(e) => setFormPermissions({ ...formPermissions, canManageUsers: e.target.checked })}
                        className="w-4 h-4 rounded text-rose-600 focus:ring-rose-500 border-slate-300"
                      />
                      <div className="text-right">
                        <div className="text-xs font-black text-slate-900">إدارة المستخدمين والصلاحيات</div>
                        <div className="text-[10px] text-slate-500">إنشاء وتعديل مستخدمين آخرين</div>
                      </div>
                    </label>

                    {/* Permission 6: View Logs */}
                    <label className={`p-3 rounded-xl border flex items-center gap-3 cursor-pointer transition ${
                      formPermissions.canViewLogs ? 'border-slate-400 bg-slate-100/50' : 'border-slate-200 hover:bg-slate-50'
                    }`}>
                      <input
                        type="checkbox"
                        checked={formPermissions.canViewLogs}
                        onChange={(e) => setFormPermissions({ ...formPermissions, canViewLogs: e.target.checked })}
                        className="w-4 h-4 rounded text-slate-700 focus:ring-slate-500 border-slate-300"
                      />
                      <div className="text-right">
                        <div className="text-xs font-black text-slate-900">عرض سجل التحديثات</div>
                        <div className="text-[10px] text-slate-500">مشاهدة أرشيف تغييرات الأسعار</div>
                      </div>
                    </label>

                  </div>
                </div>
              )}

              {/* Modal Actions */}
              <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-bold text-xs sm:text-sm transition"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="fin-btn-gold px-6 py-2.5 rounded-xl text-xs sm:text-sm transition flex items-center gap-1.5 cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                  <span>{editingUser ? 'حفظ التعديلات' : 'إنشاء المستخدم'}</span>
                </button>
              </div>

            </form>
          </div>
        </div>
      )}

      {/* Delete User Confirmation Modal */}
      {userToDelete && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-3xl p-6 max-w-sm w-full shadow-2xl border border-slate-100 text-center space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-red-50 text-red-600 flex items-center justify-center mx-auto border border-red-100 shadow-2xs">
              <Trash2 className="w-7 h-7" />
            </div>
            <div>
              <h4 className="text-base font-black text-slate-900">تأكيد حذف المستخدم</h4>
              <p className="text-xs text-slate-600 mt-1.5 leading-relaxed font-medium">
                هل أنت متأكد من حذف الحساب <strong className="text-slate-900 font-bold">"{userToDelete.fullName}"</strong> (@{userToDelete.username})؟
              </p>
            </div>
            <div className="flex items-center justify-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setUserToDelete(null)}
                className="flex-1 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={confirmExecuteDeleteUser}
                className="flex-1 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 active:scale-95 text-white text-xs font-bold transition cursor-pointer shadow-xs flex items-center justify-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>نعم، حذف الحساب</span>
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
