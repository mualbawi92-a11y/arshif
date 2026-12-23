import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  ArrowDownCircle,
  ArrowLeftRight,
  ArrowUpCircle,
  BarChart3,
  Bell,
  BookOpen,
  ChevronDown,
  ClipboardList,
  CreditCard,
  Eye,
  EyeOff,
  Inbox,
  Megaphone,
  Palette,
  RefreshCw,
  Send,
  Settings,
  Users,
} from 'lucide-react';
import { CFThemeName, CFThemePalette, CF_THEMES_LIST } from '../theme';
import { Account, AppNotification, CURRENCIES, Transaction, formatCurrency } from '../types';
import { CFAppSettings } from '../store';
import { CFCard, CountryFlag } from '../components/MobileUI';

export type CFRoute =
  | 'dashboard'
  | 'accounts'
  | 'account_details'
  | 'account_management'
  | 'transactions'
  | 'transaction_details'
  | 'new_transaction'
  | 'transfers'
  | 'new_transfer'
  | 'bank_deposits'
  | 'new_bank_deposit'
  | 'cash'
  | 'cash_receipts'
  | 'cash_payments'
  | 'new_cash'
  | 'exchange_list'
  | 'new_exchange'
  | 'journal_entries'
  | 'new_journal'
  | 'new_accounting'
  | 'commissions'
  | 'trial_balance'
  | 'network_agents'
  | 'network_incoming'
  | 'network_new_transfer'
  | 'notifications'
  | 'settings';

interface Props {
  theme: CFThemePalette;
  themeName: CFThemeName;
  onChangeTheme: (t: CFThemeName) => void;
  settings: CFAppSettings;
  accounts: Account[];
  transactions: Transaction[];
  announcements: AppNotification[];
  pendingNetworkCount: number;
  onNavigate: (route: CFRoute, params?: any) => void;
}

const QUICK_ACTIONS: Array<{
  key: string;
  label: string;
  icon: React.FC<{ className?: string }>;
  route: CFRoute;
  params?: any;
}> = [
  { key: 'transfer', label: 'حوالات', icon: Send, route: 'transfers' },
  { key: 'deposit', label: 'إيداع', icon: CreditCard, route: 'bank_deposits' },
  { key: 'journal', label: 'قيد مزدوج', icon: BookOpen, route: 'journal_entries' },
  { key: 'network', label: 'تسليم حوالات', icon: Inbox, route: 'network_incoming' },
  { key: 'accounting', label: 'قيد محاسبي', icon: ClipboardList, route: 'new_accounting' },
  { key: 'exchange', label: 'صيرفة', icon: RefreshCw, route: 'exchange_list' },
  { key: 'cash', label: 'إيداع وسحب', icon: ArrowLeftRight, route: 'cash' },
  { key: 'trialBalance', label: 'ميزان مراجعة', icon: BarChart3, route: 'trial_balance' },
  { key: 'accounts', label: 'أرصدة الحسابات', icon: Users, route: 'accounts' },
  { key: 'transactions', label: 'المعاملات', icon: Activity, route: 'transactions' },
  { key: 'accountMgmt', label: 'إدارة الحسابات', icon: Settings, route: 'account_management' },
];

export const DashboardView: React.FC<Props> = ({
  theme,
  themeName,
  onChangeTheme,
  settings,
  accounts,
  transactions,
  announcements,
  pendingNetworkCount,
  onNavigate,
}) => {
  const cashBox = accounts.find((a) => a.id === 'sys_cash_box');
  const activeCurrencies = settings.activeCurrencies?.length ? settings.activeCurrencies : ['IQD', 'USD', 'EUR', 'TRY'];

  const [selectedCurrency, setSelectedCurrency] = useState<string>(() => {
    try {
      const saved = localStorage.getItem('cf_mobile_balance_currency');
      if (saved && activeCurrencies.includes(saved)) return saved;
    } catch {
      // ignore
    }
    return settings.defaultCurrency && activeCurrencies.includes(settings.defaultCurrency)
      ? settings.defaultCurrency
      : activeCurrencies[0];
  });
  const [balanceHidden, setBalanceHidden] = useState<boolean>(() => {
    try {
      return localStorage.getItem('cf_mobile_balance_hidden') === '1';
    } catch {
      return false;
    }
  });
  const [currencyMenuOpen, setCurrencyMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!activeCurrencies.includes(selectedCurrency)) {
      setSelectedCurrency(activeCurrencies[0]);
    }
  }, [activeCurrencies, selectedCurrency]);

  useEffect(() => {
    if (!currencyMenuOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setCurrencyMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [currencyMenuOpen]);

  const toggleBalanceHidden = () => {
    setBalanceHidden((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('cf_mobile_balance_hidden', next ? '1' : '0');
      } catch {
        // ignore
      }
      return next;
    });
  };

  const handleSelectCurrency = (code: string) => {
    setSelectedCurrency(code);
    setCurrencyMenuOpen(false);
    try {
      localStorage.setItem('cf_mobile_balance_currency', code);
    } catch {
      // ignore
    }
  };

  const selectedBalance = cashBox?.balances?.[selectedCurrency] || 0;

  const nextTheme = () => {
    const idx = CF_THEMES_LIST.findIndex((x) => x.id === themeName);
    const next = CF_THEMES_LIST[(idx + 1) % CF_THEMES_LIST.length];
    onChangeTheme(next.id);
  };

  const todayStr = new Date().toISOString().slice(0, 10);
  const todayCount = transactions.filter((t) => t.createdAt.slice(0, 10) === todayStr).length;
  const pendingCount = transactions.filter((t) => t.status === 'pending').length;

  return (
    <div className="p-4 pb-28 space-y-4">
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="text-[11px] font-bold" style={{ color: theme.textSecondary }}>
            تطبيق الموبايل • Cash-Flow
          </div>
          <div className="text-lg font-extrabold truncate" style={{ color: theme.text }}>
            {settings.company.name || 'المحاسب الذكي'}
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={nextTheme}
            className="w-9 h-9 rounded-xl flex items-center justify-center border active:scale-95 transition"
            style={{ backgroundColor: theme.surface, borderColor: theme.border, color: theme.primary }}
            title="تغيير الثيم"
          >
            <Palette className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onNavigate('notifications')}
            className="relative w-9 h-9 rounded-xl flex items-center justify-center border active:scale-95 transition"
            style={{ backgroundColor: theme.surface, borderColor: theme.border, color: theme.text }}
            title="الإشعارات"
          >
            <Bell className="w-4 h-4" />
            {(pendingNetworkCount > 0 || announcements.length > 0) && (
              <span className="absolute -top-1 -left-1 w-4 h-4 rounded-full bg-rose-500 text-white text-[9px] font-bold flex items-center justify-center">
                {pendingNetworkCount > 0 ? pendingNetworkCount : announcements.length}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Main Balance Card */}
      <CFCard theme={theme} gradient className="text-white border-white/20 shadow-lg relative z-30 overflow-visible">
        <div className="flex items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
            <span className="text-xs font-extrabold opacity-95">رصيد الصندوق</span>
            <button
              type="button"
              onClick={toggleBalanceHidden}
              className="w-7 h-7 rounded-lg bg-white/15 hover:bg-white/25 flex items-center justify-center transition active:scale-95"
              title={balanceHidden ? 'إظهار الرصيد' : 'إخفاء الرصيد'}
              aria-label={balanceHidden ? 'إظهار الرصيد' : 'إخفاء الرصيد'}
            >
              {balanceHidden ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            </button>
          </div>
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white/15">
            {accounts.filter((a) => a.type !== 'system').length} حساب
          </span>
        </div>

        {/* Amount + Currency Dropdown Row */}
        <div className="rounded-2xl bg-black/20 backdrop-blur-sm px-3.5 py-3 flex items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="text-[10px] opacity-75 mb-0.5">الرصيد المتاح</div>
            <div className="text-xl font-extrabold tabular-nums truncate tracking-wide" dir="ltr" style={{ textAlign: 'right' }}>
              {balanceHidden ? '••••••' : formatCurrency(selectedBalance, selectedCurrency)}
            </div>
          </div>

          <div className="relative shrink-0" ref={menuRef}>
            <button
              type="button"
              onClick={() => setCurrencyMenuOpen((v) => !v)}
              className="flex items-center gap-2 px-3 py-2 rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 text-xs font-extrabold transition active:scale-95"
              aria-haspopup="listbox"
              aria-expanded={currencyMenuOpen}
            >
              <CountryFlag code={selectedCurrency} size={18} />
              <span>{selectedCurrency}</span>
              <ChevronDown className={`w-3.5 h-3.5 transition-transform ${currencyMenuOpen ? 'rotate-180' : ''}`} />
            </button>

            {currencyMenuOpen && (
              <div
                role="listbox"
                className="absolute left-0 mt-1.5 w-48 max-h-56 overflow-y-auto rounded-2xl border shadow-2xl z-40 p-1.5 space-y-0.5"
                style={{
                  backgroundColor: theme.surfaceElevated,
                  borderColor: theme.border,
                  color: theme.text,
                }}
              >
                {activeCurrencies.map((code) => {
                  const meta = CURRENCIES.find((c) => c.code === code);
                  const active = code === selectedCurrency;
                  return (
                    <button
                      key={code}
                      type="button"
                      role="option"
                      aria-selected={active}
                      onClick={() => handleSelectCurrency(code)}
                      className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-xs font-bold transition"
                      style={{
                        backgroundColor: active ? `${theme.primary}25` : 'transparent',
                        color: active ? theme.primary : theme.text,
                      }}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <CountryFlag code={code} size={16} />
                        <span className="truncate">{meta?.name || code}</span>
                      </span>
                      <span className="text-[10px] opacity-80 font-mono shrink-0">{code}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
        <div className="grid grid-cols-3 gap-2 mt-3 pt-3 border-t border-white/15 text-center">
          <div>
            <div className="text-[10px] opacity-80">عمليات اليوم</div>
            <div className="text-sm font-extrabold tabular-nums">{todayCount}</div>
          </div>
          <div>
            <div className="text-[10px] opacity-80">معلقة</div>
            <div className="text-sm font-extrabold tabular-nums text-amber-300">{pendingCount}</div>
          </div>
          <div>
            <div className="text-[10px] opacity-80">حوالات الشبكة</div>
            <div className="text-sm font-extrabold tabular-nums text-emerald-200">{pendingNetworkCount}</div>
          </div>
        </div>
      </CFCard>

      {/* Live Announcements */}
      {announcements.length > 0 && (
        <button
          type="button"
          onClick={() => onNavigate('notifications')}
          className="w-full text-right rounded-2xl border p-3 flex items-start gap-2.5"
          style={{
            backgroundColor: `${theme.warning}18`,
            borderColor: `${theme.warning}50`,
          }}
        >
          <Megaphone className="w-4 h-4 shrink-0 mt-0.5" style={{ color: theme.warning }} />
          <div className="min-w-0 flex-1">
            <div className="text-xs font-extrabold truncate" style={{ color: theme.text }}>
              {announcements[0].title}
            </div>
            <div className="text-[11px] line-clamp-2" style={{ color: theme.textSecondary }}>
              {announcements[0].body}
            </div>
          </div>
        </button>
      )}

      {/* Quick Actions Grid (All 12 authentic Cash-Flow shortcuts) */}
      <div>
        <div className="text-xs font-extrabold mb-2.5 px-1" style={{ color: theme.text }}>
          الوصول السريع
        </div>
        <div className="grid grid-cols-3 gap-2.5">
          {QUICK_ACTIONS.map((item) => {
            const Icon = item.icon;
            const showBadge = item.key === 'network' && pendingNetworkCount > 0;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => onNavigate(item.route, item.params)}
                className="relative rounded-2xl border p-3 flex flex-col items-center justify-center gap-1.5 text-center active:scale-95 transition"
                style={{
                  backgroundColor: theme.surface,
                  borderColor: theme.border,
                  color: theme.text,
                }}
              >
                {showBadge && (
                  <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[9px] font-bold">
                    {pendingNetworkCount}
                  </span>
                )}
                <div
                  className="w-10 h-10 rounded-xl flex items-center justify-center"
                  style={{ backgroundColor: `${theme.primary}20`, color: theme.primary }}
                >
                  <Icon className="w-5 h-5" />
                </div>
                <span className="text-[11px] font-bold leading-tight">{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
