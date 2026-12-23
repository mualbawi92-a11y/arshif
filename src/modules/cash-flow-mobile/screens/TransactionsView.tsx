import React, { useMemo, useState } from 'react';
import {
  ArrowDownCircle,
  ArrowUpCircle,
  BookOpen,
  CheckCircle2,
  ClipboardList,
  CreditCard,
  Globe,
  Printer,
  RefreshCw,
  Search,
  Send,
  Trash2,
  XCircle,
} from 'lucide-react';
import { CFThemePalette } from '../theme';
import {
  Transaction,
  formatCurrency,
  formatShortDate,
  getTransactionTypeName,
} from '../types';
import { deleteTransaction, updateTransaction } from '../store';
import {
  CFCard,
  CFConfirmDialog,
  CFEmptyState,
  CFHeaderBar,
  CFTransactionCard,
  StatusBadge,
} from '../components/MobileUI';
import type { CFRoute } from './DashboardView';

export const TransactionsListView: React.FC<{
  theme: CFThemePalette;
  transactions: Transaction[];
  onBack?: () => void;
  onSelectTx: (tx: Transaction) => void;
  onNew: () => void;
}> = ({ theme, transactions, onBack, onSelectTx, onNew }) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'completed' | 'pending' | 'cancelled'>('all');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions.filter((t) => {
      if (statusFilter !== 'all' && t.status !== statusFilter) return false;
      if (!q) return true;
      return (
        getTransactionTypeName(t.type).toLowerCase().includes(q) ||
        (t.senderName || '').toLowerCase().includes(q) ||
        (t.beneficiaryName || '').toLowerCase().includes(q) ||
        (t.accountName || '').toLowerCase().includes(q) ||
        (t.transferNumber || '').includes(q) ||
        (t.notes || '').toLowerCase().includes(q)
      );
    });
  }, [transactions, search, statusFilter]);

  return (
    <div className="flex flex-col min-h-full pb-28">
      <CFHeaderBar
        title="جميع المعاملات"
        subtitle={`${filtered.length} معاملة`}
        theme={theme}
        onBack={onBack}
        rightSlot={
          <button
            type="button"
            onClick={onNew}
            className="px-3 py-1.5 rounded-xl text-xs font-bold text-white"
            style={{ background: theme.headerGradient }}
          >
            + جديد
          </button>
        }
      />
      <div className="p-4 space-y-3">
        <div className="relative">
          <Search className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 opacity-60" style={{ color: theme.textSecondary }} />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="بحث برقم الحوالة، الاسم، أو الملاحظات..."
            className="w-full rounded-xl border pr-9 pl-3 py-2.5 text-xs outline-none"
            style={{ backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }}
          />
        </div>
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {[
            { id: 'all', label: 'الكل' },
            { id: 'completed', label: 'مكتمل' },
            { id: 'pending', label: 'معلق' },
            { id: 'cancelled', label: 'ملغي' },
          ].map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setStatusFilter(s.id as any)}
              className="px-3 py-1.5 rounded-xl text-[11px] font-bold border whitespace-nowrap"
              style={{
                background: statusFilter === s.id ? theme.headerGradient : theme.surface,
                color: statusFilter === s.id ? '#fff' : theme.textSecondary,
                borderColor: statusFilter === s.id ? 'transparent' : theme.border,
              }}
            >
              {s.label}
            </button>
          ))}
        </div>

        {filtered.length === 0 ? (
          <CFEmptyState theme={theme} title="لا توجد معاملات" actionLabel="إضافة معاملة" onAction={onNew} />
        ) : (
          <div className="space-y-2">
            {filtered.map((tx) => (
              <CFTransactionCard key={tx.id} tx={tx} theme={theme} onClick={() => onSelectTx(tx)} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export const TransactionDetailsView: React.FC<{
  tx: Transaction;
  theme: CFThemePalette;
  onBack: () => void;
  onRefresh: () => void;
  onOpenReceipt: (tx: Transaction) => void;
}> = ({ tx, theme, onBack, onRefresh, onOpenReceipt }) => {
  const [confirmDelete, setConfirmDelete] = useState(false);

  return (
    <div className="flex flex-col min-h-full pb-28">
      <CFHeaderBar
        title="تفاصيل المعاملة"
        subtitle={getTransactionTypeName(tx.type)}
        theme={theme}
        onBack={onBack}
        rightSlot={
          <button
            type="button"
            onClick={() => onOpenReceipt(tx)}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold text-white"
            style={{ background: theme.headerGradient }}
          >
            <Printer className="w-3.5 h-3.5" />
            إيصال
          </button>
        }
      />
      <div className="p-4 space-y-3">
        <CFCard theme={theme} gradient className="text-center text-white">
          <div className="text-xs opacity-85 mb-1">{getTransactionTypeName(tx.type)}</div>
          <div className="text-2xl font-extrabold tabular-nums">
            {formatCurrency(tx.amount, tx.currency)}
          </div>
          <div className="mt-2">
            <StatusBadge status={tx.status} theme={theme} />
          </div>
        </CFCard>

        <CFCard theme={theme} className="space-y-2 text-xs">
          {[
            ['رقم الحوالة', tx.transferNumber],
            ['المرسل', tx.senderName],
            ['المستفيد', tx.beneficiaryName],
            ['الحساب', tx.accountName],
            ['إلى حساب', tx.toAccountName],
            ['المدينة', tx.receivingCity],
            ['المقابل', tx.toAmount && tx.toCurrency ? formatCurrency(tx.toAmount, tx.toCurrency) : undefined],
            ['سعر الصرف', tx.exchangeRate ? String(tx.exchangeRate) : undefined],
            ['العمولة', tx.commissionAmount ? formatCurrency(tx.commissionAmount, tx.currency) : undefined],
            ['التاريخ', formatShortDate(tx.createdAt)],
            ['ملاحظات', tx.notes],
          ]
            .filter(([, v]) => Boolean(v))
            .map(([label, val]) => (
              <div
                key={String(label)}
                className="flex items-center justify-between py-1.5 border-b last:border-b-0"
                style={{ borderColor: theme.border }}
              >
                <span style={{ color: theme.textSecondary }}>{label}</span>
                <span className="font-bold max-w-[65%] text-left" style={{ color: theme.text }}>
                  {val}
                </span>
              </div>
            ))}
        </CFCard>

        <div className="grid grid-cols-2 gap-2">
          {tx.status !== 'completed' && (
            <button
              type="button"
              onClick={() => {
                updateTransaction(tx.id, { status: 'completed' });
                onRefresh();
                onBack();
              }}
              className="flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-bold text-white bg-emerald-600"
            >
              <CheckCircle2 className="w-4 h-4" />
              اعتماد / إكمال
            </button>
          )}
          {tx.status !== 'cancelled' && (
            <button
              type="button"
              onClick={() => {
                updateTransaction(tx.id, { status: 'cancelled' });
                onRefresh();
                onBack();
              }}
              className="flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-bold text-white bg-amber-600"
            >
              <XCircle className="w-4 h-4" />
              إلغاء القيد
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => setConfirmDelete(true)}
          className="w-full flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-bold bg-rose-500/15 text-rose-400 border border-rose-500/30"
        >
          <Trash2 className="w-4 h-4" />
          حذف المعاملة نهائياً
        </button>
      </div>

      <CFConfirmDialog
        open={confirmDelete}
        title="حذف المعاملة"
        message="هل أنت متأكد من حذف هذه المعاملة وإعادة احتساب الأرصدة؟"
        confirmLabel="حذف"
        danger
        theme={theme}
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => {
          deleteTransaction(tx.id);
          onRefresh();
          setConfirmDelete(false);
          onBack();
        }}
      />
    </div>
  );
};

export const NewTransactionHubView: React.FC<{
  theme: CFThemePalette;
  onBack: () => void;
  onNavigate: (route: CFRoute, params?: any) => void;
}> = ({ theme, onBack, onNavigate }) => {
  const options: Array<{ title: string; desc: string; icon: React.FC<{ className?: string }>; route: CFRoute; params?: any }> = [
    { title: 'حوالة جديدة (صادرة / واردة)', desc: 'نقدي أو على حساب عميل مع عمولة وإيصال', icon: Send, route: 'new_transfer' },
    { title: 'حوالة عبر الشبكة (P2P)', desc: 'إرسال حوالة مباشرة لمكتب مرتبط بالنظام', icon: Globe, route: 'network_new_transfer' },
    { title: 'إيداع وسحب', desc: 'إيداع إلى الصندوق أو سحب منه', icon: ArrowDownCircle, route: 'new_cash', params: { mode: 'receipt' } },
    { title: 'إيداع بنكي', desc: 'إيداع نقدي أو تحويل إلى حساب بنكي', icon: CreditCard, route: 'new_bank_deposit' },
    { title: 'بيع / شراء عملات (صيرفة)', desc: 'تحويل عملات مع سعر صرف وفروقات', icon: RefreshCw, route: 'new_exchange' },
    { title: 'قيد مزدوج', desc: 'مدين ودائن مباشر بين حسابين', icon: BookOpen, route: 'new_journal' },
    { title: 'قيد محاسبي متعدد الأطراف', desc: 'إدخال عدة أسطر مدينة ودائنة متوازنة', icon: ClipboardList, route: 'new_accounting' },
  ];

  return (
    <div className="flex flex-col min-h-full pb-28">
      <CFHeaderBar title="إضافة معاملة جديدة" theme={theme} onBack={onBack} />
      <div className="p-4 space-y-2.5">
        {options.map((opt) => {
          const Icon = opt.icon;
          return (
            <CFCard
              key={opt.title}
              theme={theme}
              onClick={() => onNavigate(opt.route, opt.params)}
              className="flex items-center gap-3"
            >
              <div
                className="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0"
                style={{ backgroundColor: `${theme.primary}20`, color: theme.primary }}
              >
                <Icon className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-extrabold" style={{ color: theme.text }}>
                  {opt.title}
                </div>
                <div className="text-[11px]" style={{ color: theme.textSecondary }}>
                  {opt.desc}
                </div>
              </div>
            </CFCard>
          );
        })}
      </div>
    </div>
  );
};
