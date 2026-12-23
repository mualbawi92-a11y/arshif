import React, { useMemo, useState } from 'react';
import {
  ArrowDownCircle,
  ArrowUpCircle,
  CheckCircle2,
  Coins,
  Plus,
  Receipt,
  TrendingDown,
  TrendingUp,
  Save,
  FilePlus2,
  X,
} from 'lucide-react';
import { AccountItem, CurrencyCode, TransactionRecord } from '../../../types';
import { WindowActionBar } from '../../common/WindowActionBar';
import { canUserDoAction } from '../../../utils/permissions';
import { getLocalTodayIso, buildEntryTimestamp } from '../../../utils/entryDate';
import { formatAmountWithCommas, parseFormattedNumber } from '../../../../../utils/numberFormat';

interface WebCommissionsExpensesScreenProps {
  accounts: AccountItem[];
  transactions: TransactionRecord[];
  onAddAccount: (acc: AccountItem) => void;
  onCreateTransaction: (tx: TransactionRecord) => void;
  onClose?: () => void;
  systemUser?: string;
}

export const WebCommissionsExpensesScreen: React.FC<WebCommissionsExpensesScreenProps> = ({
  accounts,
  transactions,
  onAddAccount,
  onCreateTransaction,
  onClose,
  systemUser = 'المدير العام',
}) => {
  const [activeFilter, setActiveFilter] = useState<'all' | 'commissions' | 'revenues' | 'expenses'>('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [voucherModal, setVoucherModal] = useState<'expense' | 'revenue' | null>(null);

  // Voucher state
  const [voucherAccountId, setVoucherAccountId] = useState('');
  const [newCategoryName, setNewCategoryName] = useState('');
  const [voucherCashBoxId, setVoucherCashBoxId] = useState('');
  const [voucherCurrency, setVoucherCurrency] = useState<CurrencyCode>('IQD');
  const [voucherAmount, setVoucherAmount] = useState('');
  const [voucherDate, setVoucherDate] = useState(() => getLocalTodayIso());
  const [voucherNotes, setVoucherNotes] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const canCreate = canUserDoAction(null, 'commissions_expenses', 'create');

  const cashBoxes = useMemo(
    () => accounts.filter((a) => a.type === 'cash_box' || a.systemType === 'cash_box'),
    [accounts]
  );
  const expenseAccounts = useMemo(() => accounts.filter((a) => a.type === 'expenses'), [accounts]);
  const revenueAccounts = useMemo(() => accounts.filter((a) => a.type === 'revenues'), [accounts]);

  const filteredRows = useMemo(() => {
    const items: Array<{
      id: string;
      date: string;
      kind: 'commission' | 'revenue' | 'expense';
      title: string;
      code: string;
      amount: number;
      currency: string;
      accountName: string;
      notes?: string;
    }> = [];

    transactions.forEach((tx) => {
      if (tx.status === 'canceled') return;
      const dateStr = (tx.createdAt || '').slice(0, 10);
      if (dateFrom && dateStr && dateStr < dateFrom) return;
      if (dateTo && dateStr && dateStr > dateTo) return;

      // 1. عمولات الحوالات
      const fee = Number(tx.fee || tx.commission || 0);
      if (fee > 0) {
        const isPaidOut = tx.commissionType === 'on_us';
        items.push({
          id: `${tx.id}-fee`,
          date: tx.createdAt || '',
          kind: isPaidOut ? 'expense' : 'commission',
          title: isPaidOut
            ? `عمولة حوالة مدفوعة (علينا) - ${tx.senderName || ''}`
            : `عمولة حوالة محصلة - ${tx.senderName || ''}`,
          code: tx.code,
          amount: fee,
          currency: tx.settlementCurrency || tx.currency || 'USD',
          accountName: tx.cashBoxName || tx.accountName || 'صندوق النقد',
          notes: tx.notes,
        });
      }

      // 2. قيود المصروفات أو الإيرادات المباشرة
      const acc = accounts.find((a) => a.id === tx.accountId || a.name === tx.accountName);
      if (acc?.type === 'expenses' || tx.titleAr?.includes('مصروف')) {
        items.push({
          id: tx.id,
          date: tx.createdAt || '',
          kind: 'expense',
          title: tx.titleAr || `مصروف - ${acc?.name || tx.accountName}`,
          code: tx.code,
          amount: Number(tx.amount || 0),
          currency: tx.currency,
          accountName: acc?.name || tx.accountName || 'حساب المصروفات',
          notes: tx.notes,
        });
      } else if (acc?.type === 'revenues' || tx.titleAr?.includes('إيراد')) {
        items.push({
          id: tx.id,
          date: tx.createdAt || '',
          kind: 'revenue',
          title: tx.titleAr || `إيراد - ${acc?.name || tx.accountName}`,
          code: tx.code,
          amount: Number(tx.amount || 0),
          currency: tx.currency,
          accountName: acc?.name || tx.accountName || 'حساب الإيرادات',
          notes: tx.notes,
        });
      }
    });

    return items
      .filter((r) => {
        if (activeFilter === 'all') return true;
        if (activeFilter === 'commissions') return r.kind === 'commission';
        if (activeFilter === 'revenues') return r.kind === 'revenue';
        if (activeFilter === 'expenses') return r.kind === 'expense';
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [transactions, accounts, activeFilter, dateFrom, dateTo]);

  const summary = useMemo(() => {
    const res = {
      commissionsUSD: 0,
      commissionsIQD: 0,
      revenuesUSD: 0,
      revenuesIQD: 0,
      expensesUSD: 0,
      expensesIQD: 0,
    };
    filteredRows.forEach((r) => {
      const isUSD = r.currency === 'USD';
      if (r.kind === 'commission') {
        if (isUSD) res.commissionsUSD += r.amount;
        else res.commissionsIQD += r.amount;
      } else if (r.kind === 'revenue') {
        if (isUSD) res.revenuesUSD += r.amount;
        else res.revenuesIQD += r.amount;
      } else if (r.kind === 'expense') {
        if (isUSD) res.expensesUSD += r.amount;
        else res.expensesIQD += r.amount;
      }
    });
    return res;
  }, [filteredRows]);

  const openVoucherModal = (kind: 'expense' | 'revenue') => {
    setVoucherModal(kind);
    const list = kind === 'expense' ? expenseAccounts : revenueAccounts;
    setVoucherAccountId(list[0]?.id || '__new__');
    setNewCategoryName('');
    setVoucherCashBoxId(cashBoxes[0]?.id || '');
    setVoucherCurrency('IQD');
    setVoucherAmount('');
    setVoucherDate(getLocalTodayIso());
    setVoucherNotes('');
  };

  const resetVoucherFields = () => {
    const list = voucherModal === 'expense' ? expenseAccounts : revenueAccounts;
    setVoucherAccountId(list[0]?.id || '__new__');
    setNewCategoryName('');
    setVoucherCashBoxId(cashBoxes[0]?.id || '');
    setVoucherCurrency('IQD');
    setVoucherAmount('');
    setVoucherDate(getLocalTodayIso());
    setVoucherNotes('');
  };

  const closeVoucherModal = () => {
    setVoucherModal(null);
    setVoucherAccountId('');
    setNewCategoryName('');
    setVoucherCashBoxId('');
    setVoucherCurrency('IQD');
    setVoucherAmount('');
    setVoucherDate(getLocalTodayIso());
    setVoucherNotes('');
  };

  const handleSaveVoucher = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canCreate) return;
    if (!voucherModal) return;
    const amt = parseFormattedNumber(voucherAmount);
    if (!amt || amt <= 0) return;

    const isExpense = voucherModal === 'expense';
    let targetAccount = accounts.find((a) => a.id === voucherAccountId);
    if (!targetAccount || voucherAccountId === '__new__') {
      const label = newCategoryName.trim() || (isExpense ? 'مصاريف عامة ومكتبية' : 'إيرادات خدمات متنوعة');
      targetAccount = {
        id: `${isExpense ? 'exp' : 'rev'}-${Date.now()}`,
        code: `${isExpense ? 'EXP' : 'REV'}-${Math.floor(100 + Math.random() * 899)}`,
        name: label,
        type: isExpense ? 'expenses' : 'revenues',
        balanceIQD: 0,
        balanceUSD: 0,
        currencies: ['IQD', 'USD'],
      };
      onAddAccount(targetAccount);
    }

    const targetBox = cashBoxes.find((b) => b.id === voucherCashBoxId) || cashBoxes[0];
    const nowStr = buildEntryTimestamp(voucherDate);

    const tx: TransactionRecord = {
      id: `tx-ce-${Date.now()}`,
      code: `${isExpense ? 'EXP' : 'REV'}-${Math.floor(1000 + Math.random() * 8999)}`,
      type: isExpense ? 'cash_out' : 'cash_in',
      titleAr: `${isExpense ? 'سند مصروف' : 'سند إيراد'}: ${targetAccount.name}`,
      senderName: isExpense ? targetBox?.name || 'صندوق النقد' : targetAccount.name,
      receiverName: isExpense ? targetAccount.name : targetBox?.name || 'صندوق النقد',
      accountId: targetAccount.id,
      accountName: targetAccount.name,
      cashBoxId: targetBox?.id,
      cashBoxName: targetBox?.name,
      amount: amt,
      currency: voucherCurrency,
      fee: 0,
      status: 'completed',
      createdBy: systemUser,
      createdAt: nowStr,
      completedAt: nowStr,
      notes: voucherNotes.trim(),
    };

    onCreateTransaction(tx);
    closeVoucherModal();
    setFeedback(`تم قيد ${isExpense ? 'المصروف' : 'الإيراد'} بنجاح في السجل المالي`);
    setTimeout(() => setFeedback(null), 3500);
  };

  return (
    <div className="w-full flex-1 flex flex-col items-center justify-center min-h-0 text-[#071115]" dir="rtl">
      <div className="fin-window w-full max-w-[1180px] max-h-[calc(100dvh-76px)] mx-auto my-auto flex flex-col overflow-hidden">

      {/* Header 3D */}
      <div className="fin-window-header px-5 py-3 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3">
          <div className="fin-header-badge w-9 h-9 rounded-xl flex items-center justify-center shrink-0">
            <Receipt className="w-5 h-5 stroke-[2.4]" />
          </div>
          <div>
            <h2 className="text-base font-black tracking-tight text-white flex items-center gap-2">
              <span>العمولات والإيرادات والمصروفات</span>
            </h2>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canCreate && (
            <>
              <button
                type="button"
                onClick={() => openVoucherModal('revenue')}
                className="fin-btn-emerald h-8 px-3.5 rounded-lg text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>تسجيل إيراد</span>
              </button>
              <button
                type="button"
                onClick={() => openVoucherModal('expense')}
                className="fin-btn-gold h-8 px-3.5 rounded-lg text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>تسجيل مصروف</span>
              </button>
            </>
          )}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer border border-white/15"
              title="إغلاق (ESC)"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* جسم النافذة الفضي القابل للتمرير */}
      <div className="p-3.5 sm:p-4 space-y-3 bg-[#e5ebef] flex-1 min-h-0 overflow-y-auto">

      {feedback && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-3 rounded-xl text-sm font-bold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {/* KPIs */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
        <div className="fin-panel p-3.5">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500">
            <span>عمولات الحوالات المحصلة</span>
            <Coins className="w-4 h-4 text-amber-500" />
          </div>
          <div className="mt-2 flex items-baseline gap-3">
            <span className="text-xl font-black text-[#142238] font-mono">
              ${summary.commissionsUSD.toLocaleString()}
            </span>
            <span className="text-sm font-bold text-slate-500 font-mono">
              / {summary.commissionsIQD.toLocaleString()} د.ع
            </span>
          </div>
        </div>

        <div className="fin-panel p-3.5">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500">
            <span>الإيرادات التشغيلية</span>
            <TrendingUp className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-3">
            <span className="text-xl font-black text-emerald-700 font-mono">
              ${summary.revenuesUSD.toLocaleString()}
            </span>
            <span className="text-sm font-bold text-emerald-600/80 font-mono">
              / {summary.revenuesIQD.toLocaleString()} د.ع
            </span>
          </div>
        </div>

        <div className="fin-panel p-3.5">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500">
            <span>المصروفات والعمولات المدفوعة</span>
            <TrendingDown className="w-4 h-4 text-rose-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-3">
            <span className="text-xl font-black text-rose-700 font-mono">
              ${summary.expensesUSD.toLocaleString()}
            </span>
            <span className="text-sm font-bold text-rose-600/80 font-mono">
              / {summary.expensesIQD.toLocaleString()} د.ع
            </span>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="fin-panel p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'all', label: 'الكل' },
            { id: 'commissions', label: 'عمولات الحوالات' },
            { id: 'revenues', label: 'الإيرادات' },
            { id: 'expenses', label: 'المصروفات' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveFilter(tab.id as any)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-black cursor-pointer transition-colors ${
                activeFilter === tab.id
                  ? 'fin-btn-dark'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-bold text-slate-500">من:</span>
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg border border-slate-300 font-mono text-xs bg-white"
          />
          <span className="font-bold text-slate-500">إلى:</span>
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg border border-slate-300 font-mono text-xs bg-white"
          />
        </div>
      </div>

      {/* Breakdown Table */}
      <div className="fin-panel overflow-hidden">
        {filteredRows.length === 0 ? (
          <div className="p-10 text-center text-slate-500 text-sm font-bold">
            لا توجد حركات عمولات أو إيرادات أو مصروفات ضمن الفلتر المحدد.
          </div>
        ) : (
          <div className="overflow-x-auto h-[clamp(220px,38dvh,450px)] overflow-y-auto">
            <table className="fin-table w-full text-right border-collapse">
              <thead className="sticky top-0 z-10">
                <tr className="text-xs font-black">
                  <th className="py-3 px-4">التاريخ</th>
                  <th className="py-3 px-4">النوع</th>
                  <th className="py-3 px-4">المرجع</th>
                  <th className="py-3 px-4">البيان</th>
                  <th className="py-3 px-4">الحساب / الصندوق</th>
                  <th className="py-3 px-4">المبلغ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredRows.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-mono text-xs text-slate-500 whitespace-nowrap">
                      {row.date}
                    </td>
                    <td className="py-3 px-4">
                      {row.kind === 'commission' && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                          <Coins className="w-3 h-3" /> عمولة
                        </span>
                      )}
                      {row.kind === 'revenue' && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          <ArrowDownCircle className="w-3 h-3" /> إيراد
                        </span>
                      )}
                      {row.kind === 'expense' && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                          <ArrowUpCircle className="w-3 h-3" /> مصروف
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs font-bold text-slate-600">{row.code}</td>
                    <td className="py-3 px-4 font-bold text-[#142238]">
                      <div>{row.title}</div>
                      {row.notes && <div className="text-[11px] text-slate-400 font-normal">{row.notes}</div>}
                    </td>
                    <td className="py-3 px-4 text-xs font-semibold text-slate-600">{row.accountName}</td>
                    <td
                      className={`py-3 px-4 font-mono font-black whitespace-nowrap ${
                        row.kind === 'expense' ? 'text-rose-700' : 'text-emerald-700'
                      }`}
                    >
                      {row.amount.toLocaleString()} {row.currency}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      </div>

      </div>

      {/* Expense / Revenue Modal */}
      {voucherModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveVoucher}
            className="fin-window w-full max-w-md overflow-hidden"
          >
            <div className="fin-window-header px-5 py-3.5 flex items-center justify-between">
              <h3 className="font-black text-sm text-white">
                {voucherModal === 'expense' ? 'تسجيل سند مصروف جديد' : 'تسجيل سند إيراد جديد'}
              </h3>
              <button
                type="button"
                onClick={closeVoucherModal}
                className="text-white/80 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {voucherModal === 'expense' ? 'بند المصروف' : 'بند الإيراد'}
                </label>
                <select
                  value={voucherAccountId}
                  onChange={(e) => setVoucherAccountId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-bold bg-white"
                >
                  {(voucherModal === 'expense' ? expenseAccounts : revenueAccounts).map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name}
                    </option>
                  ))}
                  <option value="__new__">+ إنشاء بند جديد...</option>
                </select>
              </div>
              {voucherAccountId === '__new__' && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">اسم البند الجديد *</label>
                  <input
                    type="text"
                    required
                    value={newCategoryName}
                    onChange={(e) => setNewCategoryName(e.target.value)}
                    placeholder={voucherModal === 'expense' ? 'مثال: إيجار المكتب / رواتب / إنترنت' : 'مثال: أرباح خدمات إدارية'}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">العملة</label>
                  <select
                    value={voucherCurrency}
                    onChange={(e) => setVoucherCurrency(e.target.value as CurrencyCode)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-bold bg-white"
                  >
                    <option value="IQD">دينار عراقي (IQD)</option>
                    <option value="USD">دولار أمريكي (USD)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">المبلغ *</label>
                  <input
                    type="text"
                    inputMode="decimal"
                    required
                    placeholder="0"
                    value={voucherAmount}
                    onChange={(e) => setVoucherAmount(formatAmountWithCommas(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono font-bold"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">التاريخ</label>
                  <input
                    type="date"
                    value={voucherDate}
                    onChange={(e) => setVoucherDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono font-bold bg-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">الصندوق</label>
                  <select
                    value={voucherCashBoxId}
                    onChange={(e) => setVoucherCashBoxId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-bold bg-white"
                  >
                    {cashBoxes.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">ملاحظات</label>
                <input
                  type="text"
                  value={voucherNotes}
                  onChange={(e) => setVoucherNotes(e.target.value)}
                  placeholder="تفاصيل الصرف أو القبض"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
            </div>
            <div className="fin-footer-bar no-print px-4 py-2.5 flex flex-wrap items-center justify-start gap-2.5 shrink-0">
              <button
                type="submit"
                data-enter-submit="true"
                className="fin-btn-gold h-9 px-5 rounded-lg text-xs font-black flex items-center gap-1.5 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5 text-[#071115]" />
                <span>حفظ</span>
              </button>

              <button
                type="button"
                onClick={resetVoucherFields}
                className="fin-btn-silver h-9 px-5 rounded-lg text-xs font-black flex items-center gap-1.5 cursor-pointer"
              >
                <FilePlus2 className="w-3.5 h-3.5 text-[#102027]" />
                <span>جديد</span>
              </button>

              <button
                type="button"
                onClick={closeVoucherModal}
                className="fin-btn-danger h-9 px-5 rounded-lg text-xs font-black flex items-center gap-1.5 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>إلغاء</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
