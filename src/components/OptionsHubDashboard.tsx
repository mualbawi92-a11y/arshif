import React, { useState } from 'react';
import {
  ArrowRight,
  FileText,
  FolderArchive,
  Home,
  LogOut,
  User,
} from 'lucide-react';
import archivalBackdrop from '../assets/images/archival_office_backdrop_1794988056185.jpg';

export type DashboardIconKind =
  | 'archive_book'
  | 'books_log'
  | 'transactions_log'
  | 'folders_manage'
  | 'template_pdf'
  | 'users_perms'
  | 'scanner_docs'
  | 'settings';

export interface DashboardOptionItem {
  id: string;
  label: string;
  iconKind: DashboardIconKind;
  count?: number;
}

interface OptionsShellProps {
  currentUser: {
    username: string;
    displayName: string;
    role: 'admin' | 'employee';
  };
  options: DashboardOptionItem[];
  activeId: string; // 'home' or one of option ids
  totalSystemDocs: number;
  onSelect: (id: string) => void;
  onBack?: () => void;
  fullBleed?: boolean;
  onLogout: () => void;
  children?: React.ReactNode;
}

/**
 * أيقونات ثنائية اللون (كحلي داكن + كهرماني دافئ) مطابقة لبطاقات الخيارات في التصميم المرجعي
 */
const TileTwoToneIcon: React.FC<{ kind: DashboardIconKind }> = ({ kind }) => {
  switch (kind) {
    case 'archive_book':
      // أيقونة مجلد/ورقة مع علامة إضافة كهرمانية
      return (
        <svg viewBox="0 0 48 48" className="w-12 h-12" fill="none" aria-hidden="true">
          <path
            d="M11 8h16l7 7v23a3 3 0 0 1-3 3H11a3 3 0 0 1-3-3V11a3 3 0 0 1 3-3Z"
            stroke="#1b3a4b"
            strokeWidth="2.6"
            strokeLinejoin="round"
          />
          <path d="M27 8v7h7" stroke="#1b3a4b" strokeWidth="2.6" strokeLinejoin="round" />
          <path d="M14 19h11M14 25h8" stroke="#1b3a4b" strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="33.5" cy="32.5" r="8.5" fill="#f59e0b" />
          <path d="M33.5 28.5v8M29.5 32.5h8" stroke="#ffffff" strokeWidth="2.4" strokeLinecap="round" />
        </svg>
      );

    case 'books_log':
      // مجلدات أرشيف متجاورة بعمود كهرماني وعمود كحلي
      return (
        <svg viewBox="0 0 48 48" className="w-12 h-12" fill="none" aria-hidden="true">
          <rect x="8" y="10" width="12" height="28" rx="2" fill="#f59e0b" />
          <rect x="11" y="14" width="6" height="5" rx="1" fill="#ffffff" />
          <circle cx="14" cy="31" r="2.2" fill="#ffffff" />
          <rect x="24" y="10" width="13" height="28" rx="2" fill="#1b3a4b" />
          <rect x="27.5" y="14" width="6" height="5" rx="1" fill="#ffffff" />
          <circle cx="30.5" cy="31" r="2.2" fill="#ffffff" />
          <path d="M6 40h34" stroke="#1b3a4b" strokeWidth="2.4" strokeLinecap="round" />
        </svg>
      );

    case 'transactions_log':
      // عدسة بحث زجاجية بمقبض كهرماني
      return (
        <svg viewBox="0 0 48 48" className="w-12 h-12" fill="none" aria-hidden="true">
          <circle cx="21" cy="20" r="11.5" stroke="#1b3a4b" strokeWidth="3" />
          <circle cx="21" cy="20" r="6" stroke="#1b3a4b" strokeWidth="2" strokeOpacity="0.28" />
          <path d="M29.5 28.5 39 38" stroke="#f59e0b" strokeWidth="4.2" strokeLinecap="round" />
        </svg>
      );

    case 'folders_manage':
      // شبكة مربعات منظمة (أربعة أقسام مع مربع كهرماني بارز)
      return (
        <svg viewBox="0 0 48 48" className="w-12 h-12" fill="none" aria-hidden="true">
          <rect x="9" y="10" width="13" height="13" rx="3" fill="#1b3a4b" />
          <rect x="26" y="10" width="13" height="13" rx="3" fill="#f59e0b" />
          <rect x="9" y="27" width="13" height="13" rx="3" fill="#1b3a4b" />
          <rect x="26" y="27" width="13" height="13" rx="3" stroke="#1b3a4b" strokeWidth="2.8" />
        </svg>
      );

    case 'template_pdf':
      // حافظة وثيقة رسمية بأعمدة كهرمانية
      return (
        <svg viewBox="0 0 48 48" className="w-12 h-12" fill="none" aria-hidden="true">
          <rect x="11" y="10" width="26" height="30" rx="3" stroke="#1b3a4b" strokeWidth="2.6" />
          <rect x="18" y="6" width="12" height="6" rx="2" fill="#1b3a4b" />
          <rect x="17" y="25" width="3.5" height="9" rx="1" fill="#f59e0b" />
          <rect x="22.5" y="20" width="3.5" height="14" rx="1" fill="#1b3a4b" />
          <rect x="28" y="23" width="3.5" height="11" rx="1" fill="#f59e0b" />
        </svg>
      );

    case 'users_perms':
      // أدوات الإدارة والصلاحيات (مفتاح وقلم متقاطعان)
      return (
        <svg viewBox="0 0 48 48" className="w-12 h-12" fill="none" aria-hidden="true">
          <path
            d="M14 34 33 15a5.5 5.5 0 0 0 3.5-8.5l-4 4-3-3 4-4A5.5 5.5 0 0 0 25 10L11 24l-2 9 9-2Z"
            fill="#1b3a4b"
            fillOpacity="0.14"
            stroke="#1b3a4b"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          <path
            d="m16 14 18 18 4 4-4-1-19-19a4 4 0 0 1 1-2Z"
            fill="#f59e0b"
            stroke="#f59e0b"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <circle cx="34" cy="34" r="3" fill="#1b3a4b" />
        </svg>
      );

    case 'scanner_docs':
      // شاشة/سكنر مسح المستمسكات بهوية واضحة وخط مسح كهرماني
      return (
        <svg viewBox="0 0 48 48" className="w-12 h-12" fill="none" aria-hidden="true">
          <rect x="8" y="11" width="32" height="22" rx="3" stroke="#1b3a4b" strokeWidth="2.6" />
          <circle cx="17" cy="21" r="3.2" fill="#1b3a4b" />
          <path d="M24 19h10M24 24h7" stroke="#1b3a4b" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M6 27h36" stroke="#f59e0b" strokeWidth="3" strokeLinecap="round" />
          <path d="M18 39h12M24 33v6" stroke="#1b3a4b" strokeWidth="2.6" strokeLinecap="round" />
        </svg>
      );

    case 'settings':
      // مؤشرات الإعدادات والتخصيص
      return (
        <svg viewBox="0 0 48 48" className="w-12 h-12" fill="none" aria-hidden="true">
          <path d="M10 15h28M10 24h28M10 33h28" stroke="#1b3a4b" strokeWidth="2.6" strokeLinecap="round" />
          <circle cx="18" cy="15" r="4" fill="#f59e0b" stroke="#ffffff" strokeWidth="1.5" />
          <circle cx="31" cy="24" r="4" fill="#1b3a4b" stroke="#ffffff" strokeWidth="1.5" />
          <circle cx="21" cy="33" r="4" fill="#f59e0b" stroke="#ffffff" strokeWidth="1.5" />
        </svg>
      );
  }
};

export const OptionsShell: React.FC<OptionsShellProps> = ({
  currentUser,
  options,
  activeId,
  totalSystemDocs,
  onSelect,
  onBack,
  fullBleed = false,
  onLogout,
  children,
}) => {
  const [bgFailed, setBgFailed] = useState(false);
  const isHome = activeId === 'home';
  const activeOption = options.find((o) => o.id === activeId);
  const hasSettingsOption = options.some((o) => o.id === 'settings');

  const handleNavigate = (id: string) => {
    onSelect(id);
  };

  return (
    <div className="min-h-screen flex flex-col print:block">
      {/* مساحة العمل الرئيسية */}
      <div className="flex-1 min-w-0 flex flex-col relative">
        {isHome ? (
          /* واجهة الرئيسية — شبكة بطاقات الخيارات بنفس التصميم المرجعي */
          <div className="options-home-canvas relative flex-1 flex flex-col overflow-hidden bg-gradient-to-br from-[#2a5971] via-[#1f475c] to-[#133040]">
            {!bgFailed && (
              <img
                src={archivalBackdrop}
                alt=""
                aria-hidden="true"
                referrerPolicy="no-referrer"
                onError={() => setBgFailed(true)}
                className="absolute inset-0 w-full h-full object-cover opacity-30 mix-blend-luminosity pointer-events-none select-none"
              />
            )}
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-br from-[#2d627d]/85 via-[#214b63]/88 to-[#132e3f]/94 pointer-events-none"
            />

            {/* الشريط العلوي داخل الرئيسية: شعار النظام يمين + الحساب وتسجيل الخروج يسار */}
            <header className="no-print relative z-10 px-5 sm:px-8 pt-5 pb-2 flex items-center justify-between gap-4">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg border border-amber-400/50 bg-[#183b4e]/85 text-amber-400 flex items-center justify-center shrink-0">
                  <FolderArchive className="w-5 h-5 stroke-[2]" />
                </div>
                <div className="leading-tight">
                  <h1 className="text-base sm:text-lg font-extrabold text-white whitespace-nowrap">
                    محفوظات الأرشفة
                  </h1>
                </div>
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                {hasSettingsOption ? (
                  <button
                    type="button"
                    onClick={() => handleNavigate('settings')}
                    title="الإعدادات والحساب"
                    className="h-10 px-3.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/25 text-white flex items-center gap-2 transition shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
                  >
                    <User className="w-4 h-4 shrink-0" />
                    <span className="text-xs font-bold hidden sm:inline max-w-[140px] truncate">
                      {currentUser.username}
                    </span>
                  </button>
                ) : (
                  <div className="h-10 px-3.5 rounded-full bg-white/10 border border-white/20 text-white flex items-center gap-2 shrink-0">
                    <User className="w-4 h-4 shrink-0" />
                    <span className="text-xs font-bold hidden sm:inline max-w-[140px] truncate">
                      {currentUser.username}
                    </span>
                  </div>
                )}

                <button
                  type="button"
                  onClick={onLogout}
                  title="تسجيل الخروج"
                  className="h-10 px-3.5 rounded-full bg-rose-500/20 hover:bg-rose-500/35 border border-rose-300/35 text-white flex items-center gap-1.5 text-xs font-bold transition whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-300"
                >
                  <LogOut className="w-4 h-4 shrink-0" />
                  <span className="hidden sm:inline">تسجيل الخروج</span>
                </button>
              </div>
            </header>

            {/* المحتوى المركزي: عداد الوثائق + شبكة البطاقات البيضاء */}
            <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-5 sm:px-8 py-8 sm:py-12 max-w-5xl w-full mx-auto space-y-10">
              {/* صندوق عداد الوثائق بالنظام */}
              <div className="border border-white/30 bg-white/[0.06] backdrop-blur-sm rounded-2xl px-7 sm:px-10 py-3.5 flex items-center gap-5 shadow-lg shadow-black/15">
                <span className="text-sm sm:text-lg font-bold text-white whitespace-nowrap">
                  عدد الوثائق بالنظام
                </span>
                <span className="w-px h-8 bg-white/30 shrink-0" aria-hidden="true" />
                <span className="text-2xl sm:text-3xl font-black text-white font-mono tabular-nums">
                  {totalSystemDocs}
                </span>
                <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-amber-400 text-[#173a4c] flex items-center justify-center shrink-0 shadow-md">
                  <FileText className="w-5 h-5 stroke-[2.2]" />
                </div>
              </div>

              {/* شبكة بطاقات الأوبشنات البيضاء */}
              <div className="flex flex-wrap items-center justify-center gap-4 sm:gap-5 max-w-4xl w-full">
                {options.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavigate(item.id)}
                    className="group w-[142px] sm:w-[158px] h-[142px] sm:h-[150px] bg-white hover:bg-[#f8fafc] rounded-tr-2xl rounded-bl-2xl rounded-tl-[6px] rounded-br-[6px] shadow-[0_10px_28px_rgba(7,20,30,0.28)] hover:shadow-[0_14px_34px_rgba(7,20,30,0.38)] hover:-translate-y-1 active:translate-y-0 transition-all duration-150 p-4 flex flex-col items-center justify-center gap-3 text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
                  >
                    <div className="transform transition-transform duration-150 group-hover:scale-105">
                      <TileTwoToneIcon kind={item.iconKind} />
                    </div>
                    <span className="text-xs sm:text-[13px] font-extrabold text-[#1b3a4b] leading-snug">
                      {item.label}
                    </span>
                  </button>
                ))}
              </div>
            </main>

            <footer className="no-print relative z-10 py-3.5 text-center text-[11px] text-white/60">
              نظام الأرشفة الإلكترونية · إدارة الأقسام والسجل الموحد
            </footer>
          </div>
        ) : (
          /* عرض الصفحة الفرعية بنفس خلفية الشاشة الرئيسية تماماً (بدون إطار أبيض وبدون إعادة تحميل المكوّن) */
          <div className="relative flex-1 flex flex-col overflow-hidden bg-gradient-to-br from-[#2a5971] via-[#1f475c] to-[#133040]">
            {!bgFailed && (
              <img
                src={archivalBackdrop}
                alt=""
                aria-hidden="true"
                referrerPolicy="no-referrer"
                onError={() => setBgFailed(true)}
                className="no-print absolute inset-0 w-full h-full object-cover opacity-30 mix-blend-luminosity pointer-events-none select-none"
              />
            )}
            <div
              aria-hidden="true"
              className="no-print absolute inset-0 bg-gradient-to-br from-[#2d627d]/85 via-[#214b63]/88 to-[#132e3f]/94 pointer-events-none"
            />

            {!fullBleed && (
              <header className="options-home-chrome no-print relative z-20 border-b border-white/15 bg-[#102938]/80 backdrop-blur-md sticky top-0 px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs font-bold min-w-0">
                  <button
                    type="button"
                    onClick={() => (onBack ? onBack() : handleNavigate('home'))}
                    title="رجوع للصفحة السابقة"
                    className="px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/25 text-white transition flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <ArrowRight className="w-3.5 h-3.5" />
                    <span>رجوع</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleNavigate('home')}
                    className="text-white/80 hover:text-amber-300 transition flex items-center gap-1 whitespace-nowrap shrink-0"
                  >
                    <Home className="w-3.5 h-3.5" />
                    <span>الرئيسية</span>
                  </button>
                  <span className="text-white/40 select-none">/</span>
                  <span className="text-amber-300 truncate">
                    {activeOption?.label || 'مساحة العمل'}
                  </span>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleNavigate('home')}
                    className="px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/25 text-amber-300 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition"
                  >
                    <Home className="w-3.5 h-3.5" />
                    <span>الرئيسية</span>
                  </button>
                  <button
                    type="button"
                    onClick={onLogout}
                    title="تسجيل الخروج"
                    className="px-3 py-1.5 rounded-full bg-rose-500/20 hover:bg-rose-500/35 border border-rose-300/35 text-white text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">تسجيل الخروج</span>
                  </button>
                </div>
              </header>
            )}

            <main
              className={
                fullBleed
                  ? 'relative z-10 flex-1 flex flex-col print:p-0'
                  : 'relative z-10 flex-1 max-w-5xl w-full mx-auto p-5 md:p-7 print:p-0 print:max-w-none'
              }
            >
              {children}
            </main>

            {!fullBleed && (
              <footer className="options-home-chrome no-print relative z-10 border-t border-white/10 py-3.5 text-center text-[11px] text-white/60">
                نظام الأرشفة الإلكترونية · إدارة الأقسام والسجل الموحد
              </footer>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
