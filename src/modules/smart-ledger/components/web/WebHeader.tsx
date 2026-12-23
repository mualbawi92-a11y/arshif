import React from 'react';
import { 
  Bell, 
  Search, 
  TrendingUp, 
  ShieldCheck, 
  Plus, 
  User,
  ExternalLink,
  Settings,
  LogOut,
  Shield,
  Sun,
  Moon,
  Download
} from 'lucide-react';
import { CurrencyRate } from '../../types';
import { WebScreenTab } from './WebSidebar';
import { AuthSessionUser } from './LoginScreen';
import { canUserAccessScreen } from '../../utils/permissions';

interface WebHeaderProps {
  currentTab: WebScreenTab;
  currencies: CurrencyRate[];
  onOpenNewTransaction: () => void;
  onOpenTrackModal: () => void;
  onOpenSettings?: () => void;
  onLogout?: () => void;
  userName?: string;
  userRole?: string;
  currentUser?: AuthSessionUser | null;
  companyName?: string;
  companyLogo?: string;
  appTheme?: string;
  isDarkMode?: boolean;
  onToggleTheme?: () => void;
}

export const WebHeader: React.FC<WebHeaderProps> = ({
  currentTab,
  currencies,
  onOpenNewTransaction,
  onOpenTrackModal,
  onOpenSettings,
  onLogout,
  userName = 'محمد علي الباوي',
  userRole = 'مدير',
  currentUser,
  companyName,
  companyLogo,
  appTheme,
  isDarkMode = true,
  onToggleTheme,
}) => {
  const getTabTitle = (tab: WebScreenTab) => {
    switch (tab) {
      case 'dashboard': return 'لوحة التحكم الرئيسية والملخص المالي';
      case 'issue_transfer': return 'إصدار حوالة مالية جديدة';
      case 'payout_transfer': return 'تسليم الحوالات الواردة النقدية';
      case 'deposit_withdrawal': return 'إضافة قبض وصرف العملاء';
      case 'fund_transfer': return 'مناقلة بين الصناديق';
      case 'double_entry': return 'سند قيد مزدوج يدوي';
      case 'accounts': return 'دليل وإدارة الحسابات';
      case 'transfers': return 'استعلام الحوالات وأرصدة العملاء';
      case 'statement': return 'كشوفات حسابات العملاء';
      case 'exchange': return 'صرف العملات وحاسبة التحويل السريع';
      case 'network': return 'شبكة الحوالات بين المكاتب';
      case 'deposits': return 'الإيداعات البنكية والقيود المحاسبية';
      case 'cash_flow': return 'المقبوضات والمدفوعات النقدية';
      case 'report_designer': return 'مصمم الجداول والتقارير';
      case 'users': return 'إدارة المستخدمين وتوصيف المجموعات';
      case 'settings': return 'إعدادات البرنامج';
    }
  };

  const usdRate = currencies.find(c => c.code === 'USD');

  return (
    <header className="f1-carbon-chrome relative h-16 px-6 flex items-center justify-between shrink-0 z-10 transition-colors duration-200 text-white shadow-md">
      <span aria-hidden="true" className="f1-racing-border absolute bottom-0 left-0 right-0 h-[3px] pointer-events-none" />
      
      {/* Title & Section Breadcrumb */}
      <div className="flex items-center gap-3">
        {companyLogo && (
          <img src={companyLogo} alt="Logo" className="w-9 h-9 object-contain rounded-lg border border-[#00d2be]/50 bg-[#091015] p-0.5" />
        )}
        <div>
          <h2 className="text-base font-black tracking-tight text-white">
            {getTabTitle(currentTab)}
          </h2>
          {companyName && (
            <div className="text-[11px] font-semibold text-slate-200">
              {companyName}
            </div>
          )}
        </div>
      </div>

      {/* Right Controls */}
      <div className="flex items-center gap-3 text-xs">
        
        {/* Live Currency Ticker */}
        <div className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-lg font-semibold border bg-[#091015] border-white/15 text-slate-200">
          <TrendingUp className="w-3.5 h-3.5 text-[#2ee6d5]" />
          <span>سعر السوق الموازي:</span>
          <span className="font-mono tabular-nums px-2 py-0.5 rounded bg-[#192a34] text-[#2ee6d5] border border-[#00d2be]/40 font-black">
            100$ = {usdRate ? (usdRate.sellRate * 100).toLocaleString() : '152,500'} د.ع
          </span>
        </div>

        {/* Global Mode Toggle */}
        {onToggleTheme && (
          <button
            type="button"
            onClick={onToggleTheme}
            className="fin-btn-dark px-3 py-1.5 rounded-lg flex items-center gap-1.5 text-xs cursor-pointer"
            title={isDarkMode ? 'التحويل إلى الوضع الفاتح' : 'التحويل إلى الوضع الداكن'}
          >
            {isDarkMode ? <Sun className="w-3.5 h-3.5 text-[#2ee6d5]" /> : <Moon className="w-3.5 h-3.5 text-[#2ee6d5]" />}
            <span className="text-[11px]">{isDarkMode ? 'نهاري' : 'ليلي'}</span>
          </button>
        )}

        {/* Quick MTCN Search */}
        <button
          onClick={onOpenTrackModal}
          className="fin-btn-dark flex items-center gap-1.5 px-3 py-1.5 rounded-lg cursor-pointer"
        >
          <Search className="w-3.5 h-3.5 text-[#2ee6d5]" />
          <span className="hidden sm:inline">تتبع حوالة (MTCN)</span>
        </button>

        {/* New Transaction shortcut */}
        {canUserAccessScreen(currentUser || null, 'issue_transfer') && (
          <button
            onClick={onOpenNewTransaction}
            className="fin-btn-gold flex items-center gap-1 px-3 py-1.5 rounded-lg cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 stroke-[3]" />
            <span className="hidden sm:inline">إضافة قيد / حوالة</span>
          </button>
        )}

        {/* Settings button */}
        {onOpenSettings && canUserAccessScreen(currentUser || null, 'settings') && (
          <button
            onClick={onOpenSettings}
            className={`p-2 rounded-lg border transition-all cursor-pointer ${
              currentTab === 'settings'
                ? 'bg-[#00d2be] border-[#007673] text-[#071115]'
                : 'bg-[#2a303b] hover:bg-[#2a4151] border-white/15 text-[#2ee6d5]'
            }`}
            title="إعدادات البرنامج"
          >
            <Settings className="w-4 h-4" />
          </button>
        )}

        {/* User Avatar & Info */}
        <div 
          onClick={onOpenSettings}
          className="flex items-center gap-2 pr-2 border-r border-white/15 cursor-pointer group"
          title="الملف الشخصي والإعدادات"
        >
          <div className="w-8 h-8 rounded-lg bg-gradient-to-b from-[#5ef7e8] to-[#00d2be] text-[#071115] flex items-center justify-center font-black text-xs shadow-xs group-hover:scale-105 transition-transform">
            {userName ? userName.slice(0, 2) : 'م.ع'}
          </div>
          <div className="hidden lg:block text-right">
            <span className="block text-xs font-bold text-white group-hover:text-[#2ee6d5] transition-colors">
              {userName || 'محمد علي الباوي'}
            </span>
            <span className="inline-flex items-center gap-1 text-[10px] font-bold">
              <span className="px-1.5 py-0.2 rounded bg-[#091015] border border-[#00d2be]/30 text-[#2ee6d5]">
                {userRole === 'مدير' || userRole === 'الادارة'
                  ? 'مدير (صلاحيات كاملة)'
                  : userRole === 'مدير فرع'
                  ? 'مدير فرع'
                  : 'موظف'}
              </span>
            </span>
          </div>
        </div>

        {/* Logout Button */}
        {onLogout && (
          <button
            type="button"
            onClick={onLogout}
            className="fin-btn-danger flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs cursor-pointer"
            title="تسجيل الخروج من البرنامج والعودة لشاشة الدخول"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">خروج</span>
          </button>
        )}

      </div>

    </header>
  );
};
