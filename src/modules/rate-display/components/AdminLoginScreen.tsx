import React, { useState } from 'react';
import { AppUser, ShopInfo } from '../types';
import { 
  Lock, 
  User, 
  KeyRound, 
  ArrowRight, 
  ShieldCheck, 
  AlertTriangle, 
  Eye, 
  EyeOff, 
  Building2, 
  CheckCircle2,
  Tv
} from 'lucide-react';
import { getCurrentTimeArabic } from '../utils/formatters';

interface AdminLoginScreenProps {
  users: AppUser[];
  onLoginSuccess: (user: AppUser) => void;
  onUpdateUsers: (newUsers: AppUser[]) => void;
  onBackToDisplay: () => void;
  shopInfo: ShopInfo;
}

export const AdminLoginScreen: React.FC<AdminLoginScreenProps> = ({
  users,
  onLoginSuccess,
  onUpdateUsers,
  onBackToDisplay,
  shopInfo,
}) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Expired / First-time Password Setup State
  const [isPasswordExpiredMode, setIsPasswordExpiredMode] = useState(false);
  const [targetUser, setTargetUser] = useState<AppUser | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);

  // Status & Feedback
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successNotice, setSuccessNotice] = useState<string | null>(null);

  // Handle Standard Login Form Submit
  const handleLoginSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessNotice(null);

    const trimmedUsername = username.trim().toLowerCase();
    if (!trimmedUsername) {
      setErrorMsg('يرجى إدخال اسم المستخدم أولاً');
      return;
    }

    // Find the user by username (case-insensitive)
    const user = users.find((u) => u.username.toLowerCase() === trimmedUsername);

    if (!user) {
      setErrorMsg(`اسم المستخدم "${username}" غير موجود في النظام. يرجى التأكد من كتابة الاسم بصورة صحيحة.`);
      return;
    }

    // SPECIAL WORKFLOW:
    // If the user entered their username without entering a password,
    // OR if user.mustChangePassword is true,
    // OR if user.password is empty (""):
    // Show: "كلمة المرور منتهية الصلاحية" and open fields to set the new password!
    const isPasswordEmpty = !password.trim();
    const isUserAccountExpired = user.mustChangePassword === true || !user.password;

    if (isPasswordEmpty || isUserAccountExpired) {
      setTargetUser(user);
      setIsPasswordExpiredMode(true);
      setErrorMsg(null);
      return;
    }

    // Standard password verification
    if (user.password === password) {
      const updatedUser: AppUser = {
        ...user,
        lastLogin: getCurrentTimeArabic(),
      };
      
      // Update user in users list
      const updatedList = users.map((u) => (u.id === user.id ? updatedUser : u));
      onUpdateUsers(updatedList);

      // Successfully log in
      onLoginSuccess(updatedUser);
    } else {
      setErrorMsg('كلمة المرور غير صحيحة، يرجى إعادة المحاولة.');
    }
  };

  // Handle Saving the New Password when expired / newly created
  const handleSetNewPassword = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!targetUser) return;

    if (!newPassword || newPassword.length < 3) {
      setErrorMsg('يجب أن تتكون كلمة المرور الجديدة من 3 أحرف أو أرقام على الأقل.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setErrorMsg('كلمة المرور وتأكيد كلمة المرور غير متطابقين!');
      return;
    }

    // Update user record: set new password and clear mustChangePassword
    const updatedUser: AppUser = {
      ...targetUser,
      password: newPassword,
      mustChangePassword: false,
      lastLogin: getCurrentTimeArabic(),
    };

    const updatedList = users.map((u) => (u.id === targetUser.id ? updatedUser : u));
    onUpdateUsers(updatedList);

    setSuccessNotice('تم حفظ كلمة المرور بنجاح! جاري الدخول للوحة التحكم...');

    setTimeout(() => {
      onLoginSuccess(updatedUser);
    }, 600);
  };

  // Quick helper to fill admin credentials
  const fillAdmin = () => {
    setUsername('admin');
    setPassword('admin');
    setErrorMsg(null);
  };

  // Quick helper to test the "expired password" cashier flow
  const fillCashier = () => {
    setUsername('cashier');
    setPassword('');
    setErrorMsg(null);
  };

  return (
    <div className="w-full h-full min-h-0 bg-slate-900 overflow-y-auto overscroll-y-contain dir-rtl select-none relative font-fam-cairo" style={{ WebkitOverflowScrolling: 'touch', touchAction: 'pan-y' }}>
      <div
        style={{
          paddingTop: 'max(calc(env(safe-area-inset-top, 0px) + 12px), 16px)',
          paddingBottom: 'max(calc(env(safe-area-inset-bottom, 0px) + 12px), 20px)',
        }}
        className="min-h-full w-full flex flex-col justify-center items-center px-4 sm:px-6 relative"
      >
      {/* Background Decorative Rings */}
      <div className="absolute top-0 right-1/4 w-96 h-96 bg-emerald-600/10 rounded-full blur-3xl pointer-events-none"></div>
      <div className="absolute bottom-0 left-1/4 w-96 h-96 bg-blue-600/10 rounded-full blur-3xl pointer-events-none"></div>

      {/* Main Authentication Card */}
      <div className="w-full max-w-md bg-white rounded-3xl shadow-2xl border border-slate-200/80 overflow-hidden z-10 animate-in fade-in zoom-in-95 duration-200">
        
        {/* Card Header */}
        <div className="bg-[#0f172a] text-white p-6 text-center border-b border-slate-800 relative">
          <div className="w-14 h-14 bg-emerald-600/20 border-2 border-emerald-500/40 rounded-2xl mx-auto flex items-center justify-center text-emerald-400 shadow-inner mb-3">
            {isPasswordExpiredMode ? (
              <KeyRound className="w-7 h-7 animate-bounce" />
            ) : (
              <Lock className="w-7 h-7" />
            )}
          </div>
          <h2 className="text-xl font-black text-white">
            {isPasswordExpiredMode ? 'تعيين كلمة مرور جديدة' : 'تسجيل الدخول للوحة التحكم'}
          </h2>
        </div>

        {/* Card Body */}
        <div className="p-6 sm:p-7">

          {/* Feedback messages */}
          {errorMsg && (
            <div className="mb-5 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-2xl text-xs font-bold flex items-start gap-2.5 animate-shake">
              <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <div className="leading-relaxed">{errorMsg}</div>
            </div>
          )}

          {successNotice && (
            <div className="mb-5 bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-3 rounded-2xl text-xs font-black flex items-center gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{successNotice}</span>
            </div>
          )}

          {/* ======================================================== */}
          {/* STATE A: PASSWORD EXPIRED / FIRST TIME SETUP FLOW        */}
          {/* ======================================================== */}
          {isPasswordExpiredMode && targetUser ? (
            <form onSubmit={handleSetNewPassword} className="space-y-4">
              
              {/* Security Alert Banner as requested */}
              <div className="bg-amber-50 border border-amber-300 rounded-2xl p-4 text-amber-950 shadow-2xs">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <h4 className="text-xs sm:text-sm font-black text-amber-900">
                      كلمة المرور منتهية الصلاحية
                    </h4>
                    <p className="text-[11px] sm:text-xs text-amber-800 mt-1 leading-relaxed">
                      مرحباً بك يا <span className="font-black text-amber-950 underline">{targetUser.fullName || targetUser.username}</span>.
                      {targetUser.mustChangePassword
                        ? ' تم إنشاء حسابك حديثاً أو انتهت صلاحية كلمة المرور، يرجى تعيين كلمة مرور جديدة للدخول وتفعيل الصلاحيات المحددة لك.'
                        : ' لم يتم إدخال كلمة مرور لحسابك، يرجى تعيين كلمة مرور الآن لتأمين الحساب والمتابعة.'}
                    </p>
                  </div>
                </div>
              </div>

              {/* Readonly Username Display */}
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1.5">
                  اسم المستخدم
                </label>
                <div className="bg-slate-100 border border-slate-200 px-3.5 py-2.5 rounded-xl text-slate-700 text-sm font-bold flex items-center gap-2">
                  <User className="w-4 h-4 text-slate-400" />
                  <span>{targetUser.username} ({targetUser.fullName})</span>
                </div>
              </div>

              {/* New Password Input */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  كلمة المرور الجديدة <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <input
                    type={showNewPassword ? 'text' : 'password'}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="أدخل كلمة المرور الجديدة (مثال: 1234 أو كود سري)"
                    className="w-full bg-slate-50 focus:bg-white border border-slate-300 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 rounded-xl px-3.5 py-2.5 text-sm font-bold text-slate-800 outline-none transition pr-10"
                    autoFocus
                    required
                  />
                  <KeyRound className="w-4 h-4 text-slate-400 absolute right-3 top-3.5" />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword(!showNewPassword)}
                    className="absolute left-3 top-3 text-slate-400 hover:text-slate-600 p-0.5"
                  >
                    {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* Confirm New Password Input */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  تأكيد كلمة المرور الجديدة <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <input
                    type={showNewPassword ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="أعد كتابة كلمة المرور للتأكيد"
                    className="w-full bg-slate-50 focus:bg-white border border-slate-300 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 rounded-xl px-3.5 py-2.5 text-sm font-bold text-slate-800 outline-none transition pr-10"
                    required
                  />
                  <ShieldCheck className="w-4 h-4 text-slate-400 absolute right-3 top-3.5" />
                </div>
              </div>

              {/* Submit Button */}
              <button
                type="submit"
                className="w-full bg-[#008751] hover:bg-[#007043] text-white py-3 rounded-xl font-black text-sm shadow-md hover:shadow-lg transition active:scale-98 flex items-center justify-center gap-2 mt-4"
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-200" />
                <span>حفظ كلمة المرور والدخول المباشر</span>
              </button>

              {/* Cancel Button */}
              <button
                type="button"
                onClick={() => {
                  setIsPasswordExpiredMode(false);
                  setNewPassword('');
                  setConfirmPassword('');
                  setErrorMsg(null);
                }}
                className="w-full py-2 text-slate-500 hover:text-slate-700 text-xs font-bold transition text-center"
              >
                إلغاء والعودة لشاشة الدخول
              </button>

            </form>
          ) : (
            /* ======================================================== */
            /* STATE B: STANDARD LOGIN FORM                             */
            /* ======================================================== */
            <form onSubmit={handleLoginSubmit} className="space-y-4">
              
              {/* Username Input */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  اسم المستخدم <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="اكتب اسم المستخدم (مثل: admin أو cashier)"
                    className="w-full bg-slate-50 focus:bg-white border border-slate-300 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 rounded-xl px-3.5 py-2.5 text-sm font-bold text-slate-800 outline-none transition pr-10"
                    autoFocus
                    required
                  />
                  <User className="w-4 h-4 text-slate-400 absolute right-3 top-3.5" />
                </div>
              </div>

              {/* Password Input */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-bold text-slate-700">
                    كلمة المرور
                  </label>
                  <span className="text-[10px] text-slate-400 font-normal">
                    (اتركها فارغة إذا كان الحساب جديداً)
                  </span>
                </div>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="أدخل كلمة المرور"
                    className="w-full bg-slate-50 focus:bg-white border border-slate-300 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 rounded-xl px-3.5 py-2.5 text-sm font-bold text-slate-800 outline-none transition pr-10"
                  />
                  <Lock className="w-4 h-4 text-slate-400 absolute right-3 top-3.5" />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute left-3 top-3 text-slate-400 hover:text-slate-600 p-0.5"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* Submit Button */}
              <button
                type="submit"
                className="w-full bg-[#008751] hover:bg-[#007043] text-white py-3 rounded-xl font-black text-sm shadow-md hover:shadow-lg transition active:scale-98 flex items-center justify-center gap-2 mt-4"
              >
                <span>تسجيل الدخول</span>
                <ArrowRight className="w-4 h-4 rotate-180" />
              </button>

              {/* Quick Login Helpers for First-Time Setup */}
              <div className="pt-4 border-t border-slate-100">
                <div className="text-[11px] font-bold text-slate-500 mb-2">حسابات تجريبية سريعة:</div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={fillAdmin}
                    className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-[11px] font-bold transition flex items-center justify-center gap-1"
                  >
                    <ShieldCheck className="w-3 h-3 text-emerald-600" />
                    <span>المدير العام (admin)</span>
                  </button>
                  <button
                    type="button"
                    onClick={fillCashier}
                    className="px-2.5 py-1.5 bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 rounded-lg text-[11px] font-bold transition flex items-center justify-center gap-1"
                    title="لتجربة ميزة كلمة المرور منتهية الصلاحية"
                  >
                    <KeyRound className="w-3 h-3 text-amber-600" />
                    <span>كاشير (بدون باسورد)</span>
                  </button>
                </div>
              </div>

            </form>
          )}

        </div>

        {/* Card Footer */}
        <div className="bg-slate-50 px-6 py-3.5 border-t border-slate-200 text-center text-xs text-slate-500 font-bold flex items-center justify-center gap-2">
          <Building2 className="w-3.5 h-3.5 text-slate-400" />
          <span>نظام إدارة شاشات أسعار الصرف - لوحة التحكم</span>
        </div>

      </div>

      </div>
    </div>
  );
};
