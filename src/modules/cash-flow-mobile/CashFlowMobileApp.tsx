import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  ArrowLeftRight,
  ArrowRight,
  BarChart3,
  Bell,
  BookOpen,
  CreditCard,
  Globe,
  Home,
  Maximize2,
  RefreshCw,
  Send,
  Settings,
  Smartphone,
  Users,
  WifiOff,
} from 'lucide-react';
import { useMobilePwaInstall } from './hooks/useMobilePwaInstall';
import { CFThemeName, CF_THEMES } from './theme';
import { Account, AppNotification, Transaction } from './types';
import {
  fetchIncomingNetworkTransfers,
  fetchIncomingPairRequests,
  fetchServerAnnouncements,
  getAccounts,
  getCFTheme,
  getNotifications,
  getSettings,
  getTransactions,
  registerPeerOnServer,
  saveCFTheme,
} from './store';
import { CFReceiptModal } from './components/MobileUI';
import { CFRoute, DashboardView } from './screens/DashboardView';
import { AccountDetailsView, AccountsListView } from './screens/AccountsView';
import {
  NewTransactionHubView,
  TransactionDetailsView,
  TransactionsListView,
} from './screens/TransactionsView';
import { NewTransferView, TransfersListView } from './screens/TransfersView';
import {
  BankDepositsListView,
  CashHubView,
  CashTransactionsListView,
  NewBankDepositView,
  NewCashTransactionView,
} from './screens/BankAndCashView';
import {
  CurrencyExchangeListView,
  JournalEntriesListView,
  NewAccountingEntryView,
  NewCurrencyExchangeView,
  NewJournalEntryView,
  TrialBalanceView,
} from './screens/ExchangeAndAccountingView';
import {
  IncomingNetworkTransfersView,
  NetworkAgentsView,
  NewNetworkTransferView,
} from './screens/NetworkView';
import { CFSettingsView, NotificationsView } from './screens/SettingsAndNotificationsView';

interface CashFlowMobileAppProps {
  onExit?: () => void;
  standalone?: boolean;
}

interface NavEntry {
  route: CFRoute;
  params?: any;
}

export const BOTTOM_BAR_SHORTCUT_CATALOG: Array<{
  id: CFRoute;
  label: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: 'accounts', label: 'الحسابات', icon: Users },
  { id: 'transactions', label: 'المعاملات', icon: Activity },
  { id: 'transfers', label: 'الحوالات', icon: Send },
  { id: 'bank_deposits', label: 'الإيداعات', icon: CreditCard },
  { id: 'cash', label: 'إيداع وسحب', icon: ArrowLeftRight },
  { id: 'exchange_list', label: 'الصيرفة', icon: RefreshCw },
  { id: 'journal_entries', label: 'القيود', icon: BookOpen },
  { id: 'trial_balance', label: 'ميزان المراجعة', icon: BarChart3 },
  { id: 'network_agents', label: 'الشبكة', icon: Globe },
  { id: 'notifications', label: 'الإشعارات', icon: Bell },
];

const HOME_TAB = { id: 'dashboard' as CFRoute, label: 'الرئيسية', icon: Home };
const SETTINGS_TAB = { id: 'settings' as CFRoute, label: 'الإعدادات', icon: Settings };

export default function CashFlowMobileApp({ onExit, standalone = false }: CashFlowMobileAppProps) {
  const [themeName, setThemeName] = useState<CFThemeName>(() => getCFTheme());
  const theme = CF_THEMES[themeName] || CF_THEMES.dark;
  const { isOnline } = useMobilePwaInstall();

  const [phoneFrame, setPhoneFrame] = useState<boolean>(() => !standalone && typeof window !== 'undefined' && window.innerWidth >= 768);
  const [settings, setSettings] = useState(() => getSettings());
  const [accounts, setAccounts] = useState<Account[]>(() => getAccounts());
  const [transactions, setTransactions] = useState<Transaction[]>(() => getTransactions());
  const [announcements, setAnnouncements] = useState<AppNotification[]>([]);
  const [localNotifications, setLocalNotifications] = useState<AppNotification[]>(() => getNotifications());
  const [pendingNetworkCount, setPendingNetworkCount] = useState(0);
  const [receiptTx, setReceiptTx] = useState<Transaction | null>(null);

  const [stack, setStack] = useState<NavEntry[]>([{ route: 'dashboard' }]);
  const current = stack[stack.length - 1];

  const refreshData = useCallback(() => {
    setAccounts(getAccounts());
    setTransactions(getTransactions());
    setLocalNotifications(getNotifications());
  }, []);

  const refreshSettings = useCallback(() => {
    setSettings(getSettings());
  }, []);

  const refreshNetworkMeta = useCallback(async () => {
    await registerPeerOnServer();
    const [anns, reqs, inc] = await Promise.all([
      fetchServerAnnouncements(),
      fetchIncomingPairRequests(),
      fetchIncomingNetworkTransfers(),
    ]);
    setAnnouncements(anns);
    const pendingIn = inc.filter((t) => t.status === 'pending' || t.status === 'approved').length;
    setPendingNetworkCount(reqs.length + pendingIn);
  }, []);

  useEffect(() => {
    refreshData();
    void refreshNetworkMeta();
  }, [refreshData, refreshNetworkMeta]);

  const changeTheme = (next: CFThemeName) => {
    setThemeName(next);
    saveCFTheme(next);
  };

  const pinnedShortcutIds = (settings.bottomBarShortcuts || []).filter((id) =>
    BOTTOM_BAR_SHORTCUT_CATALOG.some((x) => x.id === id)
  );
  const pinnedItems = pinnedShortcutIds
    .map((id) => BOTTOM_BAR_SHORTCUT_CATALOG.find((x) => x.id === id)!)
    .filter(Boolean);
  const activeBottomTabs = [HOME_TAB, ...pinnedItems, SETTINGS_TAB];

  const isPinned = (route: CFRoute) => activeBottomTabs.some((t) => t.id === route);

  const navigate = (route: CFRoute, params?: any) => {
    if (isPinned(route)) setStack([{ route, params }]);
    else setStack((prev) => [...prev, { route, params }]);
  };

  const goBack = () => {
    setStack((prev) => (prev.length > 1 ? prev.slice(0, -1) : [{ route: 'dashboard' }]));
  };

  const handleSavedAndReceipt = (tx: Transaction) => {
    refreshData();
    setReceiptTx(tx);
    goBack();
  };

  const isRootTab = isPinned(current.route);

  const renderScreen = () => {
    switch (current.route) {
      case 'dashboard':
        return (
          <DashboardView
            theme={theme}
            themeName={themeName}
            onChangeTheme={changeTheme}
            settings={settings}
            accounts={accounts}
            transactions={transactions}
            announcements={announcements}
            pendingNetworkCount={pendingNetworkCount}
            onNavigate={navigate}
          />
        );
      case 'accounts':
        return (
          <AccountsListView
            theme={theme}
            settings={settings}
            accounts={accounts}
            onBack={isPinned('accounts') ? undefined : goBack}
            onRefresh={refreshData}
            onOpenDetails={(acc) => navigate('account_details', { account: acc })}
          />
        );
      case 'account_management':
        return (
          <AccountsListView
            theme={theme}
            settings={settings}
            accounts={accounts}
            managementMode
            onRefresh={refreshData}
            onBack={goBack}
            onOpenDetails={(acc) => navigate('account_details', { account: acc })}
          />
        );
      case 'account_details': {
        const acc = accounts.find((a) => a.id === current.params?.account?.id) || current.params?.account;
        if (!acc) return null;
        return (
          <AccountDetailsView
            account={acc}
            theme={theme}
            onBack={goBack}
            onNavigate={navigate}
            onSelectTx={(tx) => navigate('transaction_details', { tx })}
          />
        );
      }
      case 'transactions':
        return (
          <TransactionsListView
            theme={theme}
            transactions={transactions}
            onBack={isPinned('transactions') ? undefined : goBack}
            onSelectTx={(tx) => navigate('transaction_details', { tx })}
            onNew={() => navigate('new_transaction')}
          />
        );
      case 'transaction_details': {
        const tx = transactions.find((t) => t.id === current.params?.tx?.id) || current.params?.tx;
        if (!tx) return null;
        return (
          <TransactionDetailsView
            tx={tx}
            theme={theme}
            onBack={goBack}
            onRefresh={refreshData}
            onOpenReceipt={(item) => setReceiptTx(item)}
          />
        );
      }
      case 'new_transaction':
        return <NewTransactionHubView theme={theme} onBack={goBack} onNavigate={navigate} />;
      case 'transfers':
        return (
          <TransfersListView
            theme={theme}
            transactions={transactions}
            onBack={isPinned('transfers') ? undefined : goBack}
            onNew={() => navigate('new_transfer')}
            onSelectTx={(tx) => navigate('transaction_details', { tx })}
          />
        );
      case 'new_transfer':
        return (
          <NewTransferView
            theme={theme}
            settings={settings}
            accounts={accounts}
            onBack={goBack}
            onSaved={handleSavedAndReceipt}
          />
        );
      case 'bank_deposits':
        return (
          <BankDepositsListView
            theme={theme}
            transactions={transactions}
            onBack={isPinned('bank_deposits') ? undefined : goBack}
            onNew={() => navigate('new_bank_deposit')}
            onSelectTx={(tx) => navigate('transaction_details', { tx })}
          />
        );
      case 'new_bank_deposit':
        return (
          <NewBankDepositView
            theme={theme}
            settings={settings}
            accounts={accounts}
            onBack={goBack}
            onSaved={handleSavedAndReceipt}
          />
        );
      case 'cash':
        return (
          <CashHubView
            theme={theme}
            transactions={transactions}
            onNavigate={navigate}
            onSelectTx={(tx) => navigate('transaction_details', { tx })}
            onBack={isPinned('cash') ? undefined : goBack}
          />
        );
      case 'cash_receipts':
        return (
          <CashTransactionsListView
            mode="receipt"
            theme={theme}
            transactions={transactions}
            onBack={goBack}
            onNew={() => navigate('new_cash', { mode: 'receipt' })}
            onSelectTx={(tx) => navigate('transaction_details', { tx })}
          />
        );
      case 'cash_payments':
        return (
          <CashTransactionsListView
            mode="payment"
            theme={theme}
            transactions={transactions}
            onBack={goBack}
            onNew={() => navigate('new_cash', { mode: 'payment' })}
            onSelectTx={(tx) => navigate('transaction_details', { tx })}
          />
        );
      case 'new_cash':
        return (
          <NewCashTransactionView
            mode={current.params?.mode || 'receipt'}
            defaultAccountId={current.params?.accountId}
            theme={theme}
            settings={settings}
            accounts={accounts}
            onBack={goBack}
            onSaved={handleSavedAndReceipt}
          />
        );
      case 'exchange_list':
        return (
          <CurrencyExchangeListView
            theme={theme}
            transactions={transactions}
            onBack={goBack}
            onNew={() => navigate('new_exchange')}
            onSelectTx={(tx) => navigate('transaction_details', { tx })}
          />
        );
      case 'new_exchange':
        return (
          <NewCurrencyExchangeView
            theme={theme}
            settings={settings}
            accounts={accounts}
            onBack={goBack}
            onSaved={handleSavedAndReceipt}
          />
        );
      case 'journal_entries':
        return (
          <JournalEntriesListView
            theme={theme}
            transactions={transactions}
            onBack={isPinned('journal_entries') ? undefined : goBack}
            onNewJournal={() => navigate('new_journal')}
            onNewAccounting={() => navigate('new_accounting')}
            onSelectTx={(tx) => navigate('transaction_details', { tx })}
          />
        );
      case 'new_journal':
        return (
          <NewJournalEntryView
            theme={theme}
            settings={settings}
            accounts={accounts}
            onBack={goBack}
            onSaved={handleSavedAndReceipt}
          />
        );
      case 'new_accounting':
        return (
          <NewAccountingEntryView
            theme={theme}
            settings={settings}
            accounts={accounts}
            onBack={goBack}
            onSaved={handleSavedAndReceipt}
          />
        );
      case 'trial_balance':
        return <TrialBalanceView theme={theme} settings={settings} accounts={accounts} onBack={goBack} />;
      case 'network_agents':
        return (
          <NetworkAgentsView
            theme={theme}
            onBack={isPinned('network_agents') ? undefined : goBack}
            onNavigate={navigate}
            onRefreshBadge={() => void refreshNetworkMeta()}
          />
        );
      case 'network_incoming':
        return <IncomingNetworkTransfersView theme={theme} onBack={goBack} onRefresh={refreshData} />;
      case 'network_new_transfer':
        return (
          <NewNetworkTransferView
            theme={theme}
            settings={settings}
            onBack={goBack}
            onSaved={handleSavedAndReceipt}
          />
        );
      case 'notifications':
        return (
          <NotificationsView
            theme={theme}
            announcements={announcements}
            localNotifications={localNotifications}
            onBack={goBack}
            onRefresh={() => void refreshNetworkMeta()}
          />
        );
      case 'settings':
      default:
        return (
          <CFSettingsView
            theme={theme}
            themeName={themeName}
            onChangeTheme={changeTheme}
            settings={settings}
            onSettingsChanged={refreshSettings}
            onRefreshData={refreshData}
          />
        );
    }
  };

  const phoneContent = (
    <div
      dir="rtl"
      lang="ar"
      className={`relative flex flex-col font-['Cairo',sans-serif] overflow-hidden ${
        phoneFrame
          ? 'w-[min(410px,100%)] h-[min(810px,calc(100dvh-135px))] rounded-[40px] border-[10px] border-[#0e171b] shadow-[0_30px_90px_rgba(0,0,0,0.65)]'
          : 'w-full h-full max-w-full'
      }`}
      style={{ background: theme.bgGradient }}
    >
      {/* Subtle top notch when framed */}
      {phoneFrame && (
        <div className="shrink-0 h-5 flex items-center justify-center bg-black/25">
          <div className="w-24 h-3 rounded-full bg-black/75" />
        </div>
      )}

      {/* Scrollable Screen Body — adapts automatically to phone/tablet/landscape */}
      <div
        className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-y-contain relative cf-scroll"
        style={{ WebkitOverflowScrolling: 'touch', touchAction: 'pan-y' }}
      >
        <div className="w-full max-w-3xl mx-auto min-h-full flex flex-col">
          {renderScreen()}
        </div>
      </div>

      {/* Floating Glass Bottom Tab Bar — always pinned inside viewport */}
      {isRootTab && (
        <div
          className="shrink-0 px-2.5 pt-1.5 z-30 w-full max-w-3xl mx-auto"
          style={{ paddingBottom: phoneFrame ? '10px' : 'max(10px, env(safe-area-inset-bottom))' }}
        >
          <div
            className="rounded-3xl border px-1.5 py-1.5 backdrop-blur-xl shadow-2xl flex items-center gap-0.5 overflow-x-auto no-scrollbar"
            style={{ background: theme.tabBarBg, borderColor: theme.border }}
          >
            {activeBottomTabs.map((item) => {
              const Icon = item.icon;
              const active = current.route === item.id;
              const badge =
                item.id === 'network_agents' && pendingNetworkCount > 0 ? pendingNetworkCount : 0;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigate(item.id)}
                  className="relative flex-1 min-w-[52px] flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-2xl transition"
                  style={{
                    backgroundColor: active ? `${theme.primary}25` : 'transparent',
                    color: active ? theme.primary : theme.textSecondary,
                  }}
                >
                  {badge > 0 && (
                    <span className="absolute top-0.5 left-1 w-4 h-4 rounded-full bg-rose-500 text-white text-[9px] font-bold flex items-center justify-center">
                      {badge}
                    </span>
                  )}
                  <Icon className="w-[18px] h-[18px]" />
                  <span className="text-[10px] font-bold whitespace-nowrap">{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {!isOnline && (
        <div
          className="fixed bottom-20 left-1/2 -translate-x-1/2 z-50 flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-bold text-white shadow-lg"
          style={{ backgroundColor: '#d97706' }}
        >
          <WifiOff className="w-3.5 h-3.5" />
          وضع عدم الاتصال — يتم حفظ البيانات محلياً
        </div>
      )}

      <CFReceiptModal tx={receiptTx} settings={settings} theme={theme} onClose={() => setReceiptTx(null)} />
    </div>
  );

  if (standalone) {
    return phoneContent;
  }

  return (
    <div dir="rtl" lang="ar" className="w-full min-h-[calc(100vh-80px)] flex flex-col items-center py-3 px-2 gap-3 font-['Cairo',sans-serif]">
      {/* Compact Workspace Toolbar */}
      <div className="w-full max-w-4xl flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-2xl border border-[#00d2be]/25 bg-[#0c1a1f]/85 backdrop-blur-md">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#00d2be] to-[#007a65] flex items-center justify-center text-[#041414]">
            <Smartphone className="w-4 h-4" />
          </div>
          <div>
            <div className="text-xs font-extrabold text-white">تطبيق الموبايل الكامل — Cash-Flow</div>
            <div className="text-[10px] text-slate-300">
              موجود بالكامل داخل المشروع • مربوط مباشرة بخادم الـ P2P والأجهزة
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPhoneFrame((v) => !v)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-bold border border-[#00d2be]/30 text-[#00d2be] hover:bg-[#00d2be]/15 transition"
          >
            {phoneFrame ? <Maximize2 className="w-3.5 h-3.5" /> : <Smartphone className="w-3.5 h-3.5" />}
            {phoneFrame ? 'ملء الشاشة' : 'إطار موبايل'}
          </button>
          <a
            href="/mobile"
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-bold bg-[#00d2be]/20 text-white hover:bg-[#00d2be]/30 transition"
          >
            فتح برابط مستقل (/mobile)
          </a>
          {onExit && (
            <button
              type="button"
              onClick={onExit}
              className="flex items-center gap-1 px-3 py-1.5 rounded-xl text-[11px] font-bold bg-white/10 text-slate-200 hover:bg-white/20 transition"
            >
              <ArrowRight className="w-3.5 h-3.5" />
              سطح المكتب
            </button>
          )}
        </div>
      </div>

      {/* The actual full Cash-Flow Mobile App */}
      <div className={`w-full flex justify-center ${phoneFrame ? '' : 'max-w-5xl rounded-3xl overflow-hidden border border-[#00d2be]/20 shadow-2xl'}`}>
        {phoneContent}
      </div>
    </div>
  );
}
