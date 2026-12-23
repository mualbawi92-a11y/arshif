import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  HandCoins,
  Lock,
  RefreshCw,
  SendHorizontal,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { SystemUser } from '../types';
import { AuthArchiveService } from '../services/authArchive';
import { AccountItem, CurrencyCode, TransactionRecord } from '../modules/smart-ledger/types';
import { TransactionReceiptModal } from '../modules/smart-ledger/components/web/TransactionReceiptModal';
import { WebTransfersScreen } from '../modules/smart-ledger/components/web/screens/WebTransfersScreen';
import { WebAccountStatementScreen } from '../modules/smart-ledger/components/web/screens/WebAccountStatementScreen';
import { DashboardOptionItem, OptionsShell } from './OptionsHubDashboard';
import { AgentIssueTransferScreen, AgentScreenProfile } from './agent/AgentIssueTransferScreen';
import { AgentPayoutTransferScreen } from './agent/AgentPayoutTransferScreen';
import { formatAmountWithCommas } from '../utils/numberFormat';

interface AgentPortalViewProps {
  currentUser: SystemUser;
  onLogout: () => void;
}

type AgentScreenId = 'home' | 'issue_transfer' | 'payout_transfer' | 'transfers' | 'statement';

interface AgentPortalPerms {
  canIssue: boolean;
  canPayout: boolean;
  canViewTransfers: boolean;
  canViewStatement: boolean;
  canPrint: boolean;
}

const SCREEN_LABELS: Record<AgentScreenId, string> = {
  home: 'سطح المكتب',
  issue_transfer: 'إصدار الحوالات',
  payout_transfer: 'تسليم الحوالات النقدية',
  transfers: 'استعلام الحوالات',
  statement: 'كشف حساب الوكيل',
};

export const AgentPortalView: React.FC<AgentPortalViewProps> = ({ currentUser, onLogout }) => {
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [loadError, setLoadError] = useState('');

  const [company, setCompany] = useState<{ name: string; phone: string; address: string; logo: string }>({
    name: '',
    phone: '',
    address: '',
    logo: '',
  });
  const [agent, setAgent] = useState<AgentScreenProfile | null>(null);
  const [transactions, setTransactions] = useState<TransactionRecord[]>([]);
  const [permissions, setPermissions] = useState<AgentPortalPerms>({
    canIssue: true,
    canPayout: true,
    canViewTransfers: true,
    canViewStatement: true,
    canPrint: true,
  });

  const [history, setHistory] = useState<AgentScreenId[]>(['home']);
  const [receiptTx, setReceiptTx] = useState<TransactionRecord | null>(null);
  const isMutatingRef = useRef(false);

  const activeId: AgentScreenId = history[history.length - 1] || 'home';

  const isScreenAllowed = useCallback(
    (id: AgentScreenId, perms: AgentPortalPerms = permissions) => {
      if (id === 'home') return true;
      if (id === 'issue_transfer') return perms.canIssue;
      if (id === 'payout_transfer') return perms.canPayout;
      if (id === 'transfers') return perms.canViewTransfers;
      if (id === 'statement') return perms.canViewStatement;
      return false;
    },
    [permissions]
  );

  const navigateTo = useCallback(
    (id: string) => {
      const target = id as AgentScreenId;
      if (!isScreenAllowed(target)) return;
      if (target === 'home') {
        setHistory(['home']);
        return;
      }
      setHistory((prev) => {
        if (prev[prev.length - 1] === target) return prev;
        return [...prev, target];
      });
    },
    [isScreenAllowed]
  );

  const goBack = useCallback(() => {
    setHistory((prev) => {
      if (prev.length <= 1) return ['home'];
      return prev.slice(0, -1);
    });
  }, []);

  const fetchPortal = useCallback(async (opts?: { silent?: boolean }) => {
    if (isMutatingRef.current && opts?.silent) return;
    if (!opts?.silent) {
      setIsRefreshing(true);
    }
    try {
      const data = await AuthArchiveService.getAgentPortalData();
      setCompany(data.company);
      setAgent(data.agent);
      setTransactions(data.transactions || []);
      setPermissions(data.permissions);
      setLoadError('');

      setHistory((prev) => {
        const current = prev[prev.length - 1] || 'home';
        const allowed =
          current === 'home' ||
          (current === 'issue_transfer' && data.permissions.canIssue) ||
          (current === 'payout_transfer' && data.permissions.canPayout) ||
          (current === 'transfers' && data.permissions.canViewTransfers) ||
          (current === 'statement' && data.permissions.canViewStatement);
        return allowed ? prev : ['home'];
      });
    } catch (err: any) {
      if (!opts?.silent) {
        setLoadError(err?.message || 'تعذر الاتصال ببوابة الوكيل');
      }
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void fetchPortal();
    const timer = window.setInterval(() => {
      void fetchPortal({ silent: true });
    }, 8000);
    return () => window.clearInterval(timer);
  }, [fetchPortal]);

  const incomingForAgent = useMemo(() => {
    if (!agent) return [];
    const cleanName = agent.name.trim();
    return transactions.filter((t) => {
      const assigned =
        t.agentBankId === agent.id || (Boolean(cleanName) && (t.agentName || '').trim() === cleanName);
      return assigned && t.originAgentId !== agent.id;
    });
  }, [transactions, agent]);

  const pendingIncomingCount = useMemo(
    () => incomingForAgent.filter((t) => t.status !== 'completed' && t.status !== 'canceled').length,
    [incomingForAgent]
  );

  const issuedByAgentCount = useMemo(() => {
    if (!agent) return 0;
    const cleanName = agent.name.trim();
    return transactions.filter(
      (t) =>
        t.originAgentId === agent.id ||
        (Boolean(cleanName) && (t.originAgentName || '').trim() === cleanName)
    ).length;
  }, [transactions, agent]);

  const agentOptions = useMemo<DashboardOptionItem[]>(() => {
    const items: DashboardOptionItem[] = [];
    if (permissions.canIssue) {
      items.push({
        id: 'issue_transfer',
        label: 'إصدار الحوالات',
        iconKind: 'issue_transfer',
      });
    }
    if (permissions.canPayout) {
      items.push({
        id: 'payout_transfer',
        label: 'تسليم الحوالات النقدية',
        iconKind: 'payout_transfer',
        count: pendingIncomingCount,
      });
    }
    if (permissions.canViewTransfers) {
      items.push({
        id: 'transfers',
        label: 'الحوالات',
        iconKind: 'transfers_log',
        count: transactions.length,
      });
    }
    if (permissions.canViewStatement) {
      items.push({
        id: 'statement',
        label: 'كشف حساب',
        iconKind: 'account_statement',
      });
    }
    return items;
  }, [permissions, pendingIncomingCount, transactions.length]);

  const agentAccountItem = useMemo<AccountItem | null>(() => {
    if (!agent) return null;
    return {
      id: agent.id,
      code: agent.code,
      name: agent.name,
      phone: agent.phone,
      address: agent.address,
      city: agent.city,
      type: 'bank',
      balanceIQD: agent.balanceIQD,
      balanceUSD: agent.balanceUSD,
      isLocked: agent.isLocked,
      currencies: (agent.currencies?.length ? agent.currencies : ['USD', 'IQD']) as CurrencyCode[],
    };
  }, [agent]);

  const handleIssued = useCallback(
    (tx: TransactionRecord, updatedAgent: Partial<AgentScreenProfile>) => {
      setAgent((prev) =>
        prev
          ? {
              ...prev,
              balanceIQD: Number(updatedAgent?.balanceIQD ?? prev.balanceIQD),
              balanceUSD: Number(updatedAgent?.balanceUSD ?? prev.balanceUSD),
            }
          : prev
      );
      setTransactions((prev) => [tx, ...prev.filter((item) => item.id !== tx.id)]);
    },
    []
  );

  const handlePaidOut = useCallback(
    (tx: TransactionRecord, updatedAgent: Partial<AgentScreenProfile>) => {
      setAgent((prev) =>
        prev
          ? {
              ...prev,
              balanceIQD: Number(updatedAgent?.balanceIQD ?? prev.balanceIQD),
              balanceUSD: Number(updatedAgent?.balanceUSD ?? prev.balanceUSD),
            }
          : prev
      );
      setTransactions((prev) => prev.map((item) => (item.id === tx.id ? tx : item)));
    },
    []
  );

  const handleMutationStateChange = useCallback((mutating: boolean) => {
    isMutatingRef.current = mutating;
  }, []);

  if (isLoading) {
    return (
      <div
        dir="rtl"
        lang="ar"
        className="fin-theme min-h-[100dvh] w-full bg-[#070c10] text-white font-['Cairo',sans-serif] flex items-center justify-center p-6"
      >
        <div className="fin-window w-full max-w-md p-6 text-center space-y-3 bg-[#e5ebef] text-[#071115]">
          <RefreshCw className="w-8 h-8 mx-auto text-[#1b3a4b] animate-spin" />
          <div className="text-sm font-black">جاري تحميل بوابة الوكيل المعتمد...</div>
        </div>
      </div>
    );
  }

  if (loadError || !agent) {
    return (
      <div
        dir="rtl"
        lang="ar"
        className="fin-theme min-h-[100dvh] w-full bg-[#070c10] text-white font-['Cairo',sans-serif] flex items-center justify-center p-4"
      >
        <div className="fin-window w-full max-w-md overflow-hidden">
          <div className="fin-window-header px-5 py-3.5 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-5 h-5 text-amber-400" />
              <span className="font-bold text-sm">تعذر فتح بوابة الوكيل</span>
            </div>
          </div>
          <div className="p-5 bg-[#e5ebef] text-[#071115] space-y-4 text-xs">
            <p className="font-bold text-rose-800">{loadError || 'حساب الوكيل غير متاح حالياً.'}</p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => void fetchPortal()}
                className="fin-btn-gold h-9 px-4 rounded-lg font-black cursor-pointer"
              >
                إعادة المحاولة
              </button>
              <button
                type="button"
                onClick={onLogout}
                className="fin-btn-danger h-9 px-4 rounded-lg font-black cursor-pointer"
              >
                تسجيل الخروج
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const hasAnyPortalPermission = agentOptions.length > 0;

  // من منظور الوكيل: عندما يكون رصيد الوكيل عند الشركة موجباً (له عند الشركة)،
  // تظهر الشركة الرئيسية في دفاتر الوكيل «مدين / عليه»، والعكس صحيح.
  const usdDirLabel = agent.balanceUSD > 0 ? 'مدين / عليه' : agent.balanceUSD < 0 ? 'دائن / له' : 'متعادل';
  const usdDirCls =
    agent.balanceUSD > 0
      ? 'text-rose-400'
      : agent.balanceUSD < 0
      ? 'text-emerald-400'
      : 'text-slate-300';

  const iqdDirLabel = agent.balanceIQD > 0 ? 'مدين / عليه' : agent.balanceIQD < 0 ? 'دائن / له' : 'متعادل';
  const iqdDirCls =
    agent.balanceIQD > 0
      ? 'text-rose-400'
      : agent.balanceIQD < 0
      ? 'text-emerald-400'
      : 'text-slate-300';

  const homeSummaryContent = (
    <div className="w-full flex flex-col items-center gap-2.5">
      {agent.isLocked && (
        <div className="px-4 py-2 rounded-xl bg-amber-950/90 border border-amber-400/60 text-amber-200 text-xs font-bold flex items-center gap-2 shadow-lg">
          <Lock className="w-4 h-4 text-amber-300 shrink-0" />
          <span>تم إيقاف عمليات هذا الوكيل مؤقتاً من قبل الإدارة — لا يمكن إصدار أو تسليم حوالات حالياً.</span>
        </div>
      )}

      <div className="fin-total-dark rounded-2xl px-5 sm:px-8 py-2.5 flex flex-wrap items-center justify-center gap-4 sm:gap-6 shadow-[0_14px_30px_rgba(0,0,0,0.45)]">
        <div className="flex items-center gap-2.5">
          <div className="fin-header-badge w-8 h-8 rounded-lg flex items-center justify-center shrink-0">
            <Wallet className="w-4 h-4 text-[#071115] stroke-[2.3]" />
          </div>
          <div>
            <div className="text-[10px] font-bold text-slate-300">حساب {company.name || 'الشركة'} (USD)</div>
            <div className="flex items-center gap-1.5">
              <span className="text-base sm:text-lg font-black text-[#2ee6d5] font-mono tabular-nums" dir="ltr">
                {formatAmountWithCommas(Math.abs(agent.balanceUSD))} $
              </span>
              <span className={`text-[11px] font-black ${usdDirCls}`}>({usdDirLabel})</span>
            </div>
          </div>
        </div>

        <span className="hidden sm:block w-px h-7 bg-[#00d2be]/35 shrink-0" aria-hidden="true" />

        <div className="flex items-center gap-2.5">
          <div>
            <div className="text-[10px] font-bold text-slate-300">حساب {company.name || 'الشركة'} (IQD)</div>
            <div className="flex items-center gap-1.5">
              <span className="text-base sm:text-lg font-black text-[#2ee6d5] font-mono tabular-nums" dir="ltr">
                {formatAmountWithCommas(Math.abs(agent.balanceIQD))} د.ع
              </span>
              <span className={`text-[11px] font-black ${iqdDirCls}`}>({iqdDirLabel})</span>
            </div>
          </div>
        </div>

        <span className="hidden sm:block w-px h-7 bg-[#00d2be]/35 shrink-0" aria-hidden="true" />

        <div className="flex items-center gap-2">
          <HandCoins className="w-4 h-4 text-[#2ee6d5] shrink-0" />
          <span className="text-xs font-bold text-slate-200">واردة للتسليم:</span>
          <span className="text-base font-black text-white font-mono tabular-nums">{pendingIncomingCount}</span>
        </div>

        <span className="hidden sm:block w-px h-7 bg-[#00d2be]/35 shrink-0" aria-hidden="true" />

        <div className="flex items-center gap-2">
          <SendHorizontal className="w-4 h-4 text-emerald-400 shrink-0" />
          <span className="text-xs font-bold text-slate-200">صادرة:</span>
          <span className="text-base font-black text-white font-mono tabular-nums">{issuedByAgentCount}</span>
        </div>
      </div>

      {!hasAnyPortalPermission && (
        <div className="mt-2 px-6 py-5 rounded-2xl bg-[#1a1e26]/95 border border-[#00d2be]/40 text-center space-y-2 max-w-md shadow-xl">
          <ShieldCheck className="w-9 h-9 mx-auto text-[#2ee6d5]" />
          <div className="text-sm font-black text-white">لا توجد أقسام مفعلة لحسابك حالياً</div>
          <p className="text-xs text-slate-300">
            يرجى مراجعة إدارة الشركة لتفعيل صلاحيات إصدار أو تسليم الحوالات لحسابك.
          </p>
        </div>
      )}
    </div>
  );

  const headerRightExtra = (
    <button
      type="button"
      onClick={() => void fetchPortal()}
      disabled={isRefreshing}
      title="تحديث بيانات البوابة والأرصدة"
      className="h-9 px-3 rounded-lg bg-[#243947] hover:bg-[#30495a] border border-white/20 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60 transition shrink-0"
    >
      <RefreshCw className={`w-3.5 h-3.5 text-[#2ee6d5] ${isRefreshing ? 'animate-spin' : ''}`} />
      <span className="hidden sm:inline">تحديث</span>
    </button>
  );

  return (
    <div dir="rtl" lang="ar" className="min-h-[100dvh] w-full font-['Cairo',sans-serif]">
      <OptionsShell
        currentUser={currentUser}
        options={agentOptions}
        activeId={activeId}
        activeLabelOverride={SCREEN_LABELS[activeId]}
        brandTitleOverride={company.name || 'بوابة الوكلاء والحوالات'}
        brandLogoOverride={company.logo}
        userSubtitleOverride={`الوكيل: ${agent.name} · ${agent.city || 'العراق'} · #${agent.code || '-'}`}
        homeSummaryContent={homeSummaryContent}
        headerRightExtra={headerRightExtra}
        footerTextOverride="بوابة الوكلاء والحوالات المعتمدة · مزامنة فورية مع النظام الرئيسي"
        totalSystemDocs={transactions.length}
        onSelect={navigateTo}
        onBack={goBack}
        fullBleed={activeId !== 'home'}
        disableGlassContent={activeId !== 'home'}
        onLogout={onLogout}
      >
        {activeId === 'issue_transfer' && permissions.canIssue && (
          <AgentIssueTransferScreen
            agent={agent}
            companyName={company.name}
            systemUser={currentUser.displayName || currentUser.username}
            transactions={transactions}
            canPrint={permissions.canPrint}
            onIssued={handleIssued}
            onViewReceipt={(tx) => {
              if (permissions.canPrint) setReceiptTx(tx);
            }}
            onClose={() => navigateTo('home')}
            onMutationStateChange={handleMutationStateChange}
          />
        )}

        {activeId === 'payout_transfer' && permissions.canPayout && (
          <AgentPayoutTransferScreen
            agent={agent}
            companyName={company.name}
            systemUser={currentUser.displayName || currentUser.username}
            transactions={transactions}
            canPrint={permissions.canPrint}
            onPaidOut={handlePaidOut}
            onViewReceipt={(tx) => {
              if (permissions.canPrint) setReceiptTx(tx);
            }}
            onClose={() => navigateTo('home')}
            onMutationStateChange={handleMutationStateChange}
          />
        )}

        {activeId === 'transfers' && permissions.canViewTransfers && (
          <WebTransfersScreen
            transactions={transactions}
            canCreateOverride={permissions.canIssue}
            canPrintOverride={permissions.canPrint}
            canDeleteOverride={false}
            allowEditOrigin={false}
            fallbackAccountId={agent.id}
            canAddTransferDocs={true}
            canViewSensitiveDocs={true}
            canDeleteSensitiveDocs={false}
            onOpenNewTransaction={() => navigateTo(permissions.canIssue ? 'issue_transfer' : 'home')}
            onNavigateToIssue={permissions.canIssue ? () => navigateTo('issue_transfer') : undefined}
            onNavigateToPayout={permissions.canPayout ? () => navigateTo('payout_transfer') : undefined}
            onViewReceipt={(tx) => {
              if (permissions.canPrint) setReceiptTx(tx);
            }}
            onPayout={() => {
              if (permissions.canPayout) navigateTo('payout_transfer');
            }}
            onClose={() => navigateTo('home')}
          />
        )}

        {activeId === 'statement' && permissions.canViewStatement && agentAccountItem && (
          <WebAccountStatementScreen
            accounts={[agentAccountItem]}
            transactions={transactions}
            initialAccountId={agent.id}
            initialCurrency={
              (transactions.find((t) => t.payoutAgentId === agent.id && t.status === 'completed')?.currency) ||
              transactions[0]?.currency ||
              agent.currencies?.[0] ||
              'USD'
            }
            lockAccountSelection={true}
            canPrintOverride={permissions.canPrint}
            companyName={company.name}
            companyPhone={company.phone}
            companyAddress={company.address}
            companyLogo={company.logo}
            systemUser={currentUser.displayName || currentUser.username}
            counterpartyPerspective={true}
            onClose={() => navigateTo('home')}
          />
        )}
      </OptionsShell>

      {receiptTx && (
        <TransactionReceiptModal
          transaction={receiptTx}
          onClose={() => setReceiptTx(null)}
          companyName={company.name}
          companyPhone={company.phone}
          companyAddress={company.address}
          companyLogo={company.logo}
        />
      )}
    </div>
  );
};
