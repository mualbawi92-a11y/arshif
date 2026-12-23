import React, { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  CheckCircle2,
  Clock,
  Lock,
  Plus,
  Search,
  Sparkles,
  Unlock,
  Save,
  FilePlus2,
  X,
} from 'lucide-react';
import { AccountItem, CurrencyCode, TransactionRecord } from '../../../types';
import { WindowActionBar } from '../../common/WindowActionBar';
import { canUserDoAction } from '../../../utils/permissions';
import { getLocalTodayIso, buildEntryTimestamp } from '../../../utils/entryDate';
import { formatAmountWithCommas, parseFormattedNumber } from '../../../../../utils/numberFormat';

interface WebTemporaryAccountsScreenProps {
  accounts: AccountItem[];
  transactions: TransactionRecord[];
  onAddAccount: (acc: AccountItem) => void;
  onUpdateAccount: (acc: AccountItem) => void;
  onCreateTransaction: (tx: TransactionRecord) => void;
  onNavigateToStatement?: (accountId: string) => void;
  onClose?: () => void;
  systemUser?: string;
}

export const WebTemporaryAccountsScreen: React.FC<WebTemporaryAccountsScreenProps> = ({
  accounts,
  transactions,
  onAddAccount,
  onUpdateAccount,
  onCreateTransaction,
  onNavigateToStatement,
  onClose,
  systemUser = 'المدير العام',
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [settleAccount, setSettleAccount] = useState<AccountItem | null>(null);

  // Create form
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newNotes, setNewNotes] = useState('');
  const [newBalIQD, setNewBalIQD] = useState('0');
  const [newBalUSD, setNewBalUSD] = useState('0');

  // Settlement form
  const [settleType, setSettleType] = useState<'cash_in' | 'cash_out'>('cash_in');
  const [settleCurrency, setSettleCurrency] = useState<CurrencyCode>('USD');
  const [settleAmount, setSettleAmount] = useState('');
  const [settleCashBoxId, setSettleCashBoxId] = useState('');
  const [settleDate, setSettleDate] = useState(() => getLocalTodayIso());
  const [settleNotes, setSettleNotes] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const canCreateTemp = canUserDoAction(null, 'temporary_accounts', 'create');
  const canEditTemp = canUserDoAction(null, 'temporary_accounts', 'edit');

  const cashBoxes = useMemo(
    () => accounts.filter((a) => a.type === 'cash_box' || a.systemType === 'cash_box'),
    [accounts]
  );

  const temporaryAccounts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return accounts
      .filter((a) => a.type === 'temporary' || a.isTemporary)
      .filter(
        (a) =>
          !q ||
          a.name.toLowerCase().includes(q) ||
          (a.phone || '').toLowerCase().includes(q) ||
          (a.notes || '').toLowerCase().includes(q) ||
          (a.code || '').toLowerCase().includes(q)
      );
  }, [accounts, searchQuery]);

  const totals = useMemo(() => {
    return temporaryAccounts.reduce(
      (acc, item) => {
        acc.iqd += item.balanceIQD || 0;
        acc.usd += item.balanceUSD || 0;
        if (Math.abs(item.balanceIQD || 0) > 0 || Math.abs(item.balanceUSD || 0) > 0) {
          acc.openCount += 1;
        }
        return acc;
      },
      { iqd: 0, usd: 0, openCount: 0 }
    );
  }, [temporaryAccounts]);

  const resetCreateFields = () => {
    setNewName('');
    setNewPhone('');
    setNewNotes('');
    setNewBalIQD('');
    setNewBalUSD('');
  };

  const closeCreateModal = () => {
    setShowCreateModal(false);
    resetCreateFields();
  };

  const resetSettleFields = () => {
    setSettleType('cash_in');
    setSettleCurrency('USD');
    setSettleAmount('');
    setSettleCashBoxId(cashBoxes[0]?.id || '');
    setSettleDate(getLocalTodayIso());
    setSettleNotes('');
  };

  const closeSettleModal = () => {
    setSettleAccount(null);
    resetSettleFields();
    setSettleCashBoxId('');
  };

  const handleCreateTemporary = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canCreateTemp) return;
    if (!newName.trim()) return;

    const created: AccountItem = {
      id: `tmp-${Date.now()}`,
      code: `TMP-${Math.floor(100 + Math.random() * 899)}`,
      name: newName.trim(),
      phone: newPhone.trim(),
      type: 'temporary',
      isTemporary: true,
      balanceIQD: parseFormattedNumber(newBalIQD),
      balanceUSD: parseFormattedNumber(newBalUSD),
      notes: newNotes.trim() || 'حساب مؤقت / معلق',
      currencies: ['IQD', 'USD'],
    };
    onAddAccount(created);
    closeCreateModal();
    setFeedback(`تم إنشاء الحساب المؤقت "${created.name}" بنجاح`);
    setTimeout(() => setFeedback(null), 3500);
  };

  const openSettleModal = (acc: AccountItem) => {
    setSettleAccount(acc);
    const defaultCurr: CurrencyCode = Math.abs(acc.balanceUSD) > 0 ? 'USD' : 'IQD';
    const rawBal = defaultCurr === 'USD' ? acc.balanceUSD : acc.balanceIQD;
    setSettleCurrency(defaultCurr);
    // إذا كان رصيده سالباً (مدين/عليه) فالتسوية تكون قبض cash_in، وإذا كان موجباً (له) فالتسوية صرف cash_out
    setSettleType(rawBal < 0 ? 'cash_in' : 'cash_out');
    setSettleAmount(rawBal !== 0 ? formatAmountWithCommas(Math.abs(rawBal)) : '');
    setSettleCashBoxId(cashBoxes[0]?.id || '');
    setSettleDate(getLocalTodayIso());
    setSettleNotes(`قيد تسوية وإقفال رصيد الحساب المؤقت (${acc.name})`);
  };

  const handleConfirmSettlement = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditTemp && !canCreateTemp) return;
    if (!settleAccount) return;
    const amt = parseFormattedNumber(settleAmount);
    if (!amt || amt <= 0) return;

    const targetBox = cashBoxes.find((b) => b.id === settleCashBoxId) || cashBoxes[0];
    const nowStr = buildEntryTimestamp(settleDate);

    const tx: TransactionRecord = {
      id: `tx-tmp-${Date.now()}`,
      code: `TMP-SET-${Math.floor(1000 + Math.random() * 8999)}`,
      type: settleType,
      titleAr:
        settleType === 'cash_in'
          ? `تسوية حساب مؤقت (قبض) - ${settleAccount.name}`
          : `تسوية حساب مؤقت (صرف) - ${settleAccount.name}`,
      senderName: settleType === 'cash_in' ? settleAccount.name : targetBox?.name || 'صندوق النقد',
      receiverName: settleType === 'cash_in' ? targetBox?.name || 'صندوق النقد' : settleAccount.name,
      accountId: settleAccount.id,
      accountName: settleAccount.name,
      cashBoxId: targetBox?.id,
      cashBoxName: targetBox?.name,
      amount: amt,
      currency: settleCurrency,
      fee: 0,
      status: 'completed',
      createdBy: systemUser,
      createdAt: nowStr,
      completedAt: nowStr,
      notes: settleNotes.trim(),
    };

    onCreateTransaction(tx);
    const settledName = settleAccount.name;
    closeSettleModal();
    setFeedback(`تم تنفيذ قيد التسوية على الحساب المؤقت "${settledName}" بنجاح`);
    setTimeout(() => setFeedback(null), 4000);
  };

  return (
    <div className="w-full flex-1 flex flex-col items-center justify-center min-h-0 text-[#071115]" dir="rtl">
      <div className="fin-window w-full max-w-[1180px] max-h-[calc(100dvh-76px)] mx-auto my-auto flex flex-col overflow-hidden">

      {/* Header Banner 3D */}
      <div className="fin-window-header px-5 py-3 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3">
          <div className="fin-header-badge w-9 h-9 rounded-xl flex items-center justify-center shrink-0">
            <Clock className="w-5 h-5 stroke-[2.4]" />
          </div>
          <div>
            <h2 className="text-base font-black tracking-tight text-white flex items-center gap-2">
              <span>الحسابات المؤقتة والمعلقة</span>
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {canCreateTemp && (
            <button
              type="button"
              onClick={() => setShowCreateModal(true)}
              className="fin-btn-gold h-8 px-3.5 rounded-lg text-xs flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>فتح حساب مؤقت</span>
            </button>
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

      {/* Summary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <div className="fin-panel p-3.5">
          <div className="text-xs font-bold text-slate-500">إجمالي الحسابات المؤقتة</div>
          <div className="text-2xl font-black text-[#142238] mt-1">{temporaryAccounts.length}</div>
          <div className="text-[11px] font-semibold text-amber-600 mt-1">
            {totals.openCount} حساب برصيد مفتوح غير مُسوّى
          </div>
        </div>
        <div className="fin-panel p-3.5">
          <div className="text-xs font-bold text-slate-500">صافي الأرصدة المؤقتة (USD)</div>
          <div
            className={`text-2xl font-black mt-1 font-mono ${
              totals.usd >= 0 ? 'text-emerald-700' : 'text-rose-700'
            }`}
          >
            ${totals.usd.toLocaleString()}
          </div>
          <div className="text-[11px] text-slate-400 mt-1">بالدولار الأمريكي</div>
        </div>
        <div className="fin-panel p-3.5">
          <div className="text-xs font-bold text-slate-500">صافي الأرصدة المؤقتة (IQD)</div>
          <div
            className={`text-2xl font-black mt-1 font-mono ${
              totals.iqd >= 0 ? 'text-emerald-700' : 'text-rose-700'
            }`}
          >
            {totals.iqd.toLocaleString()} د.ع
          </div>
          <div className="text-[11px] text-slate-400 mt-1">بالدينار العراقي</div>
        </div>
      </div>

      {/* Search Bar */}
      <div className="fin-panel p-3 flex items-center gap-3">
        <Search className="w-5 h-5 text-slate-400 shrink-0 mr-1" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="ابحث باسم الحساب المؤقت، الرمز، رقم الهاتف، أو الملاحظات..."
          className="flex-1 bg-transparent text-sm font-semibold text-slate-800 placeholder:text-slate-400 focus:outline-none"
        />
      </div>

      {/* Table */}
      <div className="fin-panel overflow-hidden">
        {temporaryAccounts.length === 0 ? (
          <div className="p-10 text-center">
            <Clock className="w-12 h-12 text-slate-300 mx-auto mb-3" />
            <h3 className="text-base font-black text-slate-700">لا توجد حسابات مؤقتة حالياً</h3>
            <p className="text-xs text-slate-500 mt-1 mb-4">
              يمكنك فتح حساب مؤقت لأي مبلغ معلق أو أمانة لحين إتمام التسوية النهائية.
            </p>
            {canCreateTemp && (
              <button
                type="button"
                onClick={() => setShowCreateModal(true)}
                className="fin-btn-gold px-4 py-2 rounded-xl text-xs cursor-pointer"
              >
                إضافة أول حساب مؤقت
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto h-[clamp(220px,38dvh,450px)] overflow-y-auto">
            <table className="fin-table w-full text-right border-collapse">
              <thead className="sticky top-0 z-10">
                <tr className="text-xs font-black">
                  <th className="py-3 px-4">الرمز</th>
                  <th className="py-3 px-4">اسم الحساب المؤقت</th>
                  <th className="py-3 px-4">الهاتف / البيان</th>
                  <th className="py-3 px-4">رصيد الدولار (USD)</th>
                  <th className="py-3 px-4">رصيد الدينار (IQD)</th>
                  <th className="py-3 px-4">الحالة</th>
                  <th className="py-3 px-4 text-center">إجراءات التسوية</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {temporaryAccounts.map((acc) => {
                  const isSettled = acc.balanceIQD === 0 && acc.balanceUSD === 0;
                  const relatedTxs = transactions.filter((t) => t.accountId === acc.id).length;
                  return (
                    <tr key={acc.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-4 font-mono text-xs font-bold text-slate-500">
                        {acc.code || acc.id.slice(0, 8)}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-black text-[#142238]">{acc.name}</div>
                        <div className="text-[11px] text-slate-400">{relatedTxs} حركة مسجلة</div>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600">
                        {acc.phone && <div className="font-mono font-bold">{acc.phone}</div>}
                        {acc.notes && <div className="text-slate-500 truncate max-w-[220px]">{acc.notes}</div>}
                      </td>
                      <td
                        className={`py-3 px-4 font-mono font-black ${
                          acc.balanceUSD > 0
                            ? 'text-emerald-700'
                            : acc.balanceUSD < 0
                            ? 'text-rose-700'
                            : 'text-slate-400'
                        }`}
                      >
                        ${acc.balanceUSD.toLocaleString()}
                      </td>
                      <td
                        className={`py-3 px-4 font-mono font-black ${
                          acc.balanceIQD > 0
                            ? 'text-emerald-700'
                            : acc.balanceIQD < 0
                            ? 'text-rose-700'
                            : 'text-slate-400'
                        }`}
                      >
                        {acc.balanceIQD.toLocaleString()} د.ع
                      </td>
                      <td className="py-3 px-4">
                        {isSettled ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            مصفّر / مُسوّى
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                            <Sparkles className="w-3.5 h-3.5" />
                            رصيد معلق
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-center gap-1.5">
                          {!(acc.isSystem || acc.id === 'sys_unpaid_incoming' || acc.systemType === 'unpaid_incoming') && (canEditTemp || canCreateTemp) && (
                            <button
                              type="button"
                              onClick={() => openSettleModal(acc)}
                              className="px-3 py-1.5 rounded-lg bg-[#1b3a4b] hover:bg-[#142238] text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                            >
                              <ArrowLeftRight className="w-3.5 h-3.5" />
                              <span>قيد تسوية</span>
                            </button>
                          )}
                          {onNavigateToStatement && (
                            <button
                              type="button"
                              onClick={() => onNavigateToStatement(acc.id)}
                              className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
                            >
                              كشف
                            </button>
                          )}
                          {!(acc.isSystem || acc.id === 'sys_unpaid_incoming' || acc.systemType === 'unpaid_incoming') && canEditTemp && (
                            <button
                              type="button"
                              onClick={() => onUpdateAccount({ ...acc, isLocked: !acc.isLocked })}
                              title={acc.isLocked ? 'فتح الحساب' : 'قفل الحساب'}
                              className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 cursor-pointer"
                            >
                              {acc.isLocked ? <Lock className="w-3.5 h-3.5 text-rose-600" /> : <Unlock className="w-3.5 h-3.5" />}
                            </button>
                          )}
                          {(acc.isSystem || acc.id === 'sys_unpaid_incoming' || acc.systemType === 'unpaid_incoming') && (
                            <span className="px-2 py-1 rounded-md bg-[#102027] text-[#2ee6d5] text-[10px] font-black">
                              تلقائي (قيد عكسي)
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      </div>

      </div>

      {/* Create Temporary Account Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateTemporary}
            className="fin-window w-full max-w-md overflow-hidden"
          >
            <div className="fin-window-header px-5 py-3.5 flex items-center justify-between">
              <h3 className="font-black text-sm text-white">فتح حساب مؤقت جديد</h3>
              <button
                type="button"
                onClick={closeCreateModal}
                className="text-white/80 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">اسم الحساب المؤقت *</label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="مثال: أمانة تسوية حوالة معلقة - زبون"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-amber-400 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">رقم الهاتف</label>
                <input
                  type="text"
                  value={newPhone}
                  onChange={(e) => setNewPhone(e.target.value)}
                  placeholder="07xxxxxxxxx"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono focus:ring-2 focus:ring-amber-400 focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">رصيد افتتاحي USD</label>
                  <input
                    type="text"
                    inputMode="decimal"
                    placeholder="0"
                    value={newBalUSD}
                    onChange={(e) => setNewBalUSD(formatAmountWithCommas(e.target.value, { allowNegative: true }))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">رصيد افتتاحي IQD</label>
                  <input
                    type="text"
                    inputMode="decimal"
                    placeholder="0"
                    value={newBalIQD}
                    onChange={(e) => setNewBalIQD(formatAmountWithCommas(e.target.value, { allowNegative: true }))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">ملاحظات / سبب التعليق</label>
                <textarea
                  rows={2}
                  value={newNotes}
                  onChange={(e) => setNewNotes(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none"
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
                onClick={resetCreateFields}
                className="fin-btn-silver h-9 px-5 rounded-lg text-xs font-black flex items-center gap-1.5 cursor-pointer"
              >
                <FilePlus2 className="w-3.5 h-3.5 text-[#102027]" />
                <span>جديد</span>
              </button>

              <button
                type="button"
                onClick={closeCreateModal}
                className="fin-btn-danger h-9 px-5 rounded-lg text-xs font-black flex items-center gap-1.5 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>إلغاء</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Settlement Modal */}
      {settleAccount && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmSettlement}
            className="fin-window w-full max-w-md overflow-hidden"
          >
            <div className="fin-window-header px-5 py-3.5 flex items-center justify-between">
              <div>
                <h3 className="font-black text-sm text-white">قيد تسوية حساب مؤقت — {settleAccount.name}</h3>
              </div>
              <button
                type="button"
                onClick={closeSettleModal}
                className="text-white/80 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 space-y-3.5">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setSettleType('cash_in')}
                  className={`py-2.5 rounded-xl text-xs font-black border cursor-pointer ${
                    settleType === 'cash_in'
                      ? 'bg-emerald-600 text-white border-emerald-700'
                      : 'bg-slate-50 text-slate-700 border-slate-200'
                  }`}
                >
                  سند قبض (إيداع للصندوق)
                </button>
                <button
                  type="button"
                  onClick={() => setSettleType('cash_out')}
                  className={`py-2.5 rounded-xl text-xs font-black border cursor-pointer ${
                    settleType === 'cash_out'
                      ? 'bg-rose-600 text-white border-rose-700'
                      : 'bg-slate-50 text-slate-700 border-slate-200'
                  }`}
                >
                  سند صرف (دفع من الصندوق)
                </button>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">العملة</label>
                  <select
                    value={settleCurrency}
                    onChange={(e) => setSettleCurrency(e.target.value as CurrencyCode)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-bold bg-white"
                  >
                    <option value="USD">دولار أمريكي (USD)</option>
                    <option value="IQD">دينار عراقي (IQD)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">المبلغ *</label>
                  <input
                    type="text"
                    inputMode="decimal"
                    required
                    placeholder="0"
                    value={settleAmount}
                    onChange={(e) => setSettleAmount(formatAmountWithCommas(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono font-bold"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">التاريخ</label>
                  <input
                    type="date"
                    value={settleDate}
                    onChange={(e) => setSettleDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono font-bold bg-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">الصندوق النقدي</label>
                  <select
                    value={settleCashBoxId}
                    onChange={(e) => setSettleCashBoxId(e.target.value)}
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
                <label className="block text-xs font-bold text-slate-700 mb-1">بيان التسوية</label>
                <input
                  type="text"
                  value={settleNotes}
                  onChange={(e) => setSettleNotes(e.target.value)}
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
                onClick={resetSettleFields}
                className="fin-btn-silver h-9 px-5 rounded-lg text-xs font-black flex items-center gap-1.5 cursor-pointer"
              >
                <FilePlus2 className="w-3.5 h-3.5 text-[#102027]" />
                <span>جديد</span>
              </button>

              <button
                type="button"
                onClick={closeSettleModal}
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
