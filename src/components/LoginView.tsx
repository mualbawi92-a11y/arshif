import React, { useState } from 'react';
import { FolderArchive, Lock, User, LogIn, AlertCircle } from 'lucide-react';
import { SystemUser } from '../types';
import { AuthArchiveService } from '../services/authArchive';

interface LoginViewProps {
  onLoginSuccess: (user: SystemUser) => void;
}

export const LoginView: React.FC<LoginViewProps> = ({ onLoginSuccess }) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);
    try {
      const user = await AuthArchiveService.login(username.trim(), password);
      onLoginSuccess(user);
    } catch (err: any) {
      setError(err?.message || 'تعذر تسجيل الدخول');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div
      dir="rtl"
      lang="ar"
      className="fin-theme f1-studio-backdrop relative min-h-screen overflow-hidden text-white font-['Cairo',sans-serif] flex items-center justify-center p-4"
    >
      <div
        aria-hidden="true"
        className="f1-studio-horizon-line absolute left-0 right-0 top-[44%] h-[3px] pointer-events-none"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(ellipse 75% 24% at 68% 44%, rgba(234, 239, 236, 0.25) 0%, rgba(189, 249, 242, 0.14) 36%, transparent 72%)',
        }}
      />

      <div className="fin-window relative z-10 w-full max-w-md rounded-2xl border border-[#7c8890]/60 shadow-2xl overflow-hidden">
        <div className="fin-window-header px-6 py-6 flex flex-col items-center text-center gap-3">
          <div className="fin-header-badge w-14 h-14 rounded-2xl flex items-center justify-center">
            <FolderArchive className="w-7 h-7 stroke-[2.2]" />
          </div>
          <div>
            <h1 className="text-xl font-black text-white">نظام الصيرفة والحوالات والأرشفة</h1>
            <p className="text-xs text-[#2ee6d5] font-bold mt-1">
              تسجيل الدخول الموحد للمنظومة
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-6 sm:p-7 space-y-4 text-[#071115]">
          <div>
            <label className="block text-xs font-black text-[#071115] mb-1.5">
              اسم المستخدم
            </label>
            <div className="relative">
              <User className="w-4 h-4 text-[#006967] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="أدخل اسم المستخدم"
                required
                autoFocus
                className="fin-input w-full pr-10 pl-3 py-2.5 rounded-xl text-sm font-bold"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-black text-[#071115] mb-1.5">
              كلمة المرور
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-[#006967] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="أدخل كلمة المرور"
                required
                className="fin-input w-full pr-10 pl-3 py-2.5 rounded-xl text-sm font-bold"
              />
            </div>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-[#fff1f2] border border-[#fda4af] text-[#9f1239] text-xs font-bold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-[#be123c] shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={isLoading}
            className="fin-btn-gold w-full py-3 rounded-xl disabled:opacity-60 text-sm transition flex items-center justify-center gap-2 cursor-pointer"
          >
            <LogIn className="w-4 h-4" />
            <span>{isLoading ? 'جاري التحقق من الجلسة...' : 'تسجيل الدخول'}</span>
          </button>
        </form>
      </div>
    </div>
  );
};

