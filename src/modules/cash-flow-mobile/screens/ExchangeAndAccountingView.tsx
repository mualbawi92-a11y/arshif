import React, { useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { CFThemePalette } from '../theme';
import {
  Account,
  JournalLine,
  Transaction,
  formatAmountInput,
  formatCurrency,
  getAccountTypeName,
  parseAmountInput,
} from '../types';
import { CFAppSettings, generateId, saveTransaction } from '../store';
import {
  CFCard,
  CFDropdownSelect,
  CFEmptyState,
  CFHeaderBar,
  CFTransactionCard,
  CountryFlag,
  CurrencyPickerBar,
} from '../components/MobileUI';

export const CurrencyExchangeListView: React.FC<{
  theme: CFThemePalette;
  transactions: Transaction[];
  onBack: () => void;
  onNew: () => void;
  onSelectTx: (tx: Transaction) => void;
}> = ({ theme, transactions, onBack, onNew, onSelectTx }) => {
  const list = useMemo(() => transactions.filter((t) => t.type === 'currency_exchange'), [transactions]);
  return (
    <div className="flex flex-col min-h-full pb-28">
      <CFHeaderBar
        title="الصيرفة (بيع وشراء)"
        subtitle={`${list.length} عملية`}
        theme={theme}
        onBack={onBack}
        rightSlot={
          <button
            type="button"
            onClick={onNew}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold text-white"
            style={{ background: theme.headerGradient }}
          >
            <Plus className="w-4 h-4" />
            جديد
          </button>
        }
      />
      <div className="p-4 space-y-2">
        {list.length === 0 ? (
          <CFEmptyState theme={theme} title="لا توجد عمليات صيرفة" actionLabel="عملية صيرفة جديدة" onAction={onNew} />
        ) : (
          list.map((tx) => <CFTransactionCard key={tx.id} tx={tx} theme={theme} onClick={() => onSelectTx(tx)} />)
        )}
      </div>
    </div>
  );
};

export const NewCurrencyExchangeView: React.FC<{
  theme: CFThemePalette;
  settings: CFAppSettings;
  accounts: Account[];
  onBack: () => void;
  onSaved: (tx: Transaction) => void;
}> = ({ theme, settings, accounts, onBack, onSaved }) => {
  const [op, setOp] = useState<'sell' | 'buy'>('sell');
  const [isCash, setIsCash] = useState(true);
  const [fromCur, setFromCur] = useState('USD');
  const [toCur, setToCur] = useState('IQD');
  const [amountText, setAmountText] = useState('');
  const [rateText, setRateText] = useState('1500');
  const [accountId, setAccountId] = useState('');
  const [entryDate, setEntryDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');

  const amount = parseAmountInput(amountText);
  const rate = parseAmountInput(rateText);
  const toAmount = amount > 0 && rate > 0 ? amount * rate : 0;
  const selectable = accounts.filter((a) => a.type !== 'system');

  const submit = () => {
    if (amount <= 0 || rate <= 0) return setError('أدخل المبلغ وسعر الصرف');
    if (!isCash && !accountId) return setError('اختر حساب العميل');
    const acc = accounts.find((a) => a.id === accountId);
    const label = `${op === 'sell' ? 'بيع' : 'شراء'} ${isCash ? 'نقدي' : 'آجل'}`;
    const tx: Transaction = {
      id: generateId('exc'),
      type: 'currency_exchange',
      amount,
      currency: fromCur,
      toCurrency: toCur,
      toAmount,
      exchangeRate: rate,
      accountId: isCash ? undefined : accountId,
      accountName: isCash ? 'الصندوق الرئيسي' : acc?.name,
      notes: [label, notes.trim()].filter(Boolean).join(' - '),
      status: 'completed',
      createdAt: `${entryDate}T${new Date().toTimeString().slice(0, 8)}.000Z`,
    };
    saveTransaction(tx);
    onSaved(tx);
  };

  return (
    <div className="flex flex-col min-h-full pb-28">
      <CFHeaderBar title="بيع وشراء العملات" theme={theme} onBack={onBack} />
      <div className="p-4">
        <CFCard theme={theme} className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            {[
              { id: 'sell', label: 'بيع عملة' },
              { id: 'buy', label: 'شراء عملة' },
            ].map((x) => (
              <button
                key={x.id}
                type="button"
                onClick={() => setOp(x.id as any)}
                className="py-2.5 rounded-xl text-xs font-bold border"
                style={{
                  background: op === x.id ? theme.headerGradient : theme.inputBg,
                  color: op === x.id ? '#fff' : theme.text,
                  borderColor: op === x.id ? 'transparent' : theme.border,
                }}
              >
                {x.label}
              </button>
            ))}
          </div>
          <CFDropdownSelect
            label="طريقة التعامل"
            value={isCash ? 'cash' : 'credit'}
            options={[
              { value: 'cash', label: 'نقدي (صندوق)' },
              { value: 'credit', label: 'آجل (على حساب)' },
            ]}
            theme={theme}
            onChange={(v) => setIsCash(v === 'cash')}
          />
          <div className="grid grid-cols-2 gap-2">
            <CurrencyPickerBar
              label="العملة الأساسية"
              value={fromCur}
              activeCurrencies={settings.activeCurrencies}
              theme={theme}
              onChange={setFromCur}
            />
            <CurrencyPickerBar
              label="العملة المقابلة"
              value={toCur}
              activeCurrencies={settings.activeCurrencies}
              theme={theme}
              onChange={setToCur}
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input
              value={amountText}
              onChange={(e) => setAmountText(formatAmountInput(e.target.value))}
              placeholder={`المبلغ (${fromCur})`}
              inputMode="decimal"
              className="w-full rounded-xl border px-3 py-2.5 text-sm font-bold text-center outline-none tabular-nums"
              style={{ backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }}
            />
            <input
              value={rateText}
              onChange={(e) => setRateText(formatAmountInput(e.target.value))}
              placeholder="سعر الصرف"
              inputMode="decimal"
              className="w-full rounded-xl border px-3 py-2.5 text-sm font-bold text-center outline-none tabular-nums"
              style={{ backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }}
            />
          </div>
          <div className="rounded-xl p-3 text-center" style={{ backgroundColor: `${theme.primary}20` }}>
            <div className="text-[10px]" style={{ color: theme.textSecondary }}>المبلغ المقابل</div>
            <div className="text-lg font-extrabold tabular-nums" style={{ color: theme.primary }}>
              {formatCurrency(toAmount, toCur)}
            </div>
          </div>
          {!isCash && (
            <select
              value={accountId}
              onChange={(e) => setAccountId(e.target.value)}
              className="w-full rounded-xl border px-3 py-2.5 text-xs outline-none"
              style={{ backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }}
            >
              <option value="">اختر حساب العميل *</option>
              {selectable.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          )}
          <input
            type="date"
            value={entryDate}
            onChange={(e) => setEntryDate(e.target.value)}
            className="w-full rounded-xl border px-3 py-2.5 text-xs outline-none"
            style={{ backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }}
          />
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={2}
            placeholder="ملاحظات..."
            className="w-full rounded-xl border px-3 py-2 text-xs outline-none resize-none"
            style={{ backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }}
          />
          {error && <div className="text-xs font-bold text-rose-400">{error}</div>}
          <button
            type="button"
            onClick={submit}
            className="w-full py-3 rounded-xl text-sm font-extrabold text-white"
            style={{ background: theme.headerGradient }}
          >
            حفظ عملية الصيرفة
          </button>
        </CFCard>
      </div>
    </div>
  );
};

export const JournalEntriesListView: React.FC<{
  theme: CFThemePalette;
  transactions: Transaction[];
  onBack?: () => void;
  onNewJournal: () => void;
  onNewAccounting: () => void;
  onSelectTx: (tx: Transaction) => void;
}> = ({ theme, transactions, onBack, onNewJournal, onNewAccounting, onSelectTx }) => {
  const list = useMemo(
    () => transactions.filter((t) => t.type === 'journal_entry' || t.type === 'accounting_entry'),
    [transactions]
  );
  return (
    <div className="flex flex-col min-h-full pb-28">
      <CFHeaderBar
        title="القيود اليومية والمحاسبية"
        subtitle={`${list.length} قيد`}
        theme={theme}
        onBack={onBack}
        rightSlot={
          <button
            type="button"
            onClick={onNewJournal}
            className="px-2.5 py-1.5 rounded-xl text-xs font-bold text-white"
            style={{ background: theme.headerGradient }}
          >
            + قيد
          </button>
        }
      />
      <div className="p-4 space-y-3">
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onNewJournal}
            className="py-2.5 rounded-xl text-xs font-bold text-white"
            style={{ background: theme.headerGradient }}
          >
            قيد مزدوج بسيط
          </button>
          <button
            type="button"
            onClick={onNewAccounting}
            className="py-2.5 rounded-xl text-xs font-bold border"
            style={{ color: theme.primary, borderColor: theme.primary, backgroundColor: `${theme.primary}15` }}
          >
            قيد محاسبي متعدد
          </button>
        </div>
        {list.length === 0 ? (
          <CFEmptyState theme={theme} title="لا توجد قيود مسجلة" actionLabel="إضافة قيد مزدوج" onAction={onNewJournal} />
        ) : (
          <div className="space-y-2">
            {list.map((tx) => <CFTransactionCard key={tx.id} tx={tx} theme={theme} onClick={() => onSelectTx(tx)} />)}
          </div>
        )}
      </div>
    </div>
  );
};

export const NewJournalEntryView: React.FC<{
  theme: CFThemePalette;
  settings: CFAppSettings;
  accounts: Account[];
  onBack: () => void;
  onSaved: (tx: Transaction) => void;
}> = ({ theme, settings, accounts, onBack, onSaved }) => {
  const [currency, setCurrency] = useState(settings.defaultCurrency || 'USD');
  const [debitId, setDebitId] = useState('');
  const [creditId, setCreditId] = useState('');
  const [amountText, setAmountText] = useState('');
  const [entryDate, setEntryDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');

  const submit = () => {
    const amount = parseAmountInput(amountText);
    if (amount <= 0) return setError('أدخل مبلغاً صحيحاً');
    if (!debitId || !creditId || debitId === creditId) return setError('اختر حسابين مختلفين للمدين والدائن');
    const debitAcc = accounts.find((a) => a.id === debitId);
    const creditAcc = accounts.find((a) => a.id === creditId);
    const tx: Transaction = {
      id: generateId('jrn'),
      type: 'journal_entry',
      amount,
      currency,
      accountId: debitId,
      accountName: debitAcc?.name,
      toAccountId: creditId,
      toAccountName: creditAcc?.name,
      journalLines: [
        { accountId: debitId, accountName: debitAcc?.name || '', debit: amount, credit: 0, currency },
        { accountId: creditId, accountName: creditAcc?.name || '', debit: 0, credit: amount, currency },
      ],
      notes: notes.trim(),
      status: 'completed',
      createdAt: `${entryDate}T${new Date().toTimeString().slice(0, 8)}.000Z`,
    };
    saveTransaction(tx);
    onSaved(tx);
  };

  return (
    <div className="flex flex-col min-h-full pb-28">
      <CFHeaderBar title="قيد مزدوج جديد" theme={theme} onBack={onBack} />
      <div className="p-4">
        <CFCard theme={theme} className="space-y-3">
          <CurrencyPickerBar value={currency} activeCurrencies={settings.activeCurrencies} theme={theme} onChange={setCurrency} />
          <input
            value={amountText}
            onChange={(e) => setAmountText(formatAmountInput(e.target.value))}
            placeholder={`المبلغ (${currency}) *`}
            inputMode="decimal"
            className="w-full rounded-xl border px-3 py-3 text-base font-extrabold text-center outline-none tabular-nums"
            style={{ backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.primary }}
          />
          <select
            value={debitId}
            onChange={(e) => setDebitId(e.target.value)}
            className="w-full rounded-xl border px-3 py-2.5 text-xs outline-none"
            style={{ backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }}
          >
            <option value="">من حساب (المدين / عليه) *</option>
            {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
          <select
            value={creditId}
            onChange={(e) => setCreditId(e.target.value)}
            className="w-full rounded-xl border px-3 py-2.5 text-xs outline-none"
            style={{ backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }}
          >
            <option value="">إلى حساب (الدائن / له) *</option>
            {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
          <input
            type="date"
            value={entryDate}
            onChange={(e) => setEntryDate(e.target.value)}
            className="w-full rounded-xl border px-3 py-2.5 text-xs outline-none"
            style={{ backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }}
          />
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={2}
            placeholder="البيان / ملاحظات..."
            className="w-full rounded-xl border px-3 py-2 text-xs outline-none resize-none"
            style={{ backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }}
          />
          {error && <div className="text-xs font-bold text-rose-400">{error}</div>}
          <button
            type="button"
            onClick={submit}
            className="w-full py-3 rounded-xl text-sm font-extrabold text-white"
            style={{ background: theme.headerGradient }}
          >
            ترحيل القيد المزدوج
          </button>
        </CFCard>
      </div>
    </div>
  );
};

export const NewAccountingEntryView: React.FC<{
  theme: CFThemePalette;
  settings: CFAppSettings;
  accounts: Account[];
  onBack: () => void;
  onSaved: (tx: Transaction) => void;
}> = ({ theme, settings, accounts, onBack, onSaved }) => {
  const [currency, setCurrency] = useState(settings.defaultCurrency || 'USD');
  const [entryDate, setEntryDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');
  const [lines, setLines] = useState<Array<{ accountId: string; debit: string; credit: string }>>([
    { accountId: '', debit: '', credit: '' },
    { accountId: '', debit: '', credit: '' },
  ]);
  const [error, setError] = useState('');

  const totalDebit = lines.reduce((s, l) => s + parseAmountInput(l.debit), 0);
  const totalCredit = lines.reduce((s, l) => s + parseAmountInput(l.credit), 0);
  const balanced = totalDebit > 0 && Math.abs(totalDebit - totalCredit) < 0.01;

  const submit = () => {
    if (!balanced) return setError('يجب أن يتساوى مجموع المدين مع مجموع الدائن');
    const journalLines: JournalLine[] = lines
      .filter((l) => l.accountId && (parseAmountInput(l.debit) > 0 || parseAmountInput(l.credit) > 0))
      .map((l) => ({
        accountId: l.accountId,
        accountName: accounts.find((a) => a.id === l.accountId)?.name || '',
        debit: parseAmountInput(l.debit),
        credit: parseAmountInput(l.credit),
        currency,
      }));
    if (journalLines.length < 2) return setError('أضف طرفين على الأقل');
    const tx: Transaction = {
      id: generateId('acc_e'),
      type: 'accounting_entry',
      amount: totalDebit,
      currency,
      journalLines,
      notes: notes.trim() || 'قيد محاسبي متعدد الأطراف',
      status: 'completed',
      createdAt: `${entryDate}T${new Date().toTimeString().slice(0, 8)}.000Z`,
    };
    saveTransaction(tx);
    onSaved(tx);
  };

  return (
    <div className="flex flex-col min-h-full pb-28">
      <CFHeaderBar title="قيد محاسبي متعدد الأطراف" theme={theme} onBack={onBack} />
      <div className="p-4 space-y-3">
        <CFCard theme={theme} className="space-y-3">
          <CurrencyPickerBar value={currency} activeCurrencies={settings.activeCurrencies} theme={theme} onChange={setCurrency} />
          <input
            type="date"
            value={entryDate}
            onChange={(e) => setEntryDate(e.target.value)}
            className="w-full rounded-xl border px-3 py-2 text-xs outline-none"
            style={{ backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }}
          />
          {lines.map((line, idx) => (
            <div key={idx} className="p-2.5 rounded-xl border space-y-2" style={{ borderColor: theme.border, backgroundColor: theme.inputBg }}>
              <div className="flex items-center gap-2">
                <select
                  value={line.accountId}
                  onChange={(e) => {
                    const next = [...lines];
                    next[idx] = { ...next[idx], accountId: e.target.value };
                    setLines(next);
                  }}
                  className="flex-1 rounded-lg border px-2 py-2 text-xs outline-none"
                  style={{ backgroundColor: theme.surface, borderColor: theme.border, color: theme.text }}
                >
                  <option value="">اختر الحساب #{idx + 1}</option>
                  {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                </select>
                {lines.length > 2 && (
                  <button
                    type="button"
                    onClick={() => setLines(lines.filter((_, i) => i !== idx))}
                    className="p-2 rounded-lg text-rose-400 bg-rose-500/15"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  value={line.debit}
                  onChange={(e) => {
                    const next = [...lines];
                    next[idx] = { ...next[idx], debit: formatAmountInput(e.target.value), credit: '' };
                    setLines(next);
                  }}
                  placeholder="مدين"
                  inputMode="decimal"
                  className="rounded-lg border px-2.5 py-2 text-xs outline-none text-center"
                  style={{ backgroundColor: theme.surface, borderColor: theme.border, color: theme.text }}
                />
                <input
                  value={line.credit}
                  onChange={(e) => {
                    const next = [...lines];
                    next[idx] = { ...next[idx], credit: formatAmountInput(e.target.value), debit: '' };
                    setLines(next);
                  }}
                  placeholder="دائن"
                  inputMode="decimal"
                  className="rounded-lg border px-2.5 py-2 text-xs outline-none text-center"
                  style={{ backgroundColor: theme.surface, borderColor: theme.border, color: theme.text }}
                />
              </div>
            </div>
          ))}
          <button
            type="button"
            onClick={() => setLines([...lines, { accountId: '', debit: '', credit: '' }])}
            className="w-full py-2 rounded-xl text-xs font-bold border border-dashed"
            style={{ color: theme.primary, borderColor: theme.primary }}
          >
            + إضافة سطر جديد
          </button>
          <div className="grid grid-cols-2 gap-2 text-xs font-extrabold text-center">
            <div className="p-2 rounded-xl" style={{ backgroundColor: `${theme.error}18`, color: theme.error }}>
              المدين: {formatCurrency(totalDebit, currency)}
            </div>
            <div className="p-2 rounded-xl" style={{ backgroundColor: `${theme.success}18`, color: theme.success }}>
              الدائن: {formatCurrency(totalCredit, currency)}
            </div>
          </div>
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={2}
            placeholder="بيان القيد..."
            className="w-full rounded-xl border px-3 py-2 text-xs outline-none resize-none"
            style={{ backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }}
          />
          {error && <div className="text-xs font-bold text-rose-400">{error}</div>}
          <button
            type="button"
            onClick={submit}
            className="w-full py-3 rounded-xl text-sm font-extrabold text-white"
            style={{ background: theme.headerGradient }}
          >
            ترحيل القيد المحاسبي
          </button>
        </CFCard>
      </div>
    </div>
  );
};

export const TrialBalanceView: React.FC<{
  theme: CFThemePalette;
  settings: CFAppSettings;
  accounts: Account[];
  onBack: () => void;
}> = ({ theme, settings, accounts, onBack }) => {
  const [currency, setCurrency] = useState(settings.defaultCurrency || 'USD');

  const rows = useMemo(
    () =>
      accounts
        .map((a) => ({ acc: a, val: a.balances?.[currency] || 0 }))
        .filter((r) => Math.abs(r.val) > 0.001),
    [accounts, currency]
  );

  const totalDebit = rows.reduce((s, r) => (r.val < 0 ? s + Math.abs(r.val) : s), 0);
  const totalCredit = rows.reduce((s, r) => (r.val > 0 ? s + r.val : s), 0);
  const isBalanced = Math.abs(totalDebit - totalCredit) < 0.05;

  return (
    <div className="flex flex-col min-h-full pb-28">
      <CFHeaderBar title="ميزان المراجعة" subtitle={currency} theme={theme} onBack={onBack} />
      <div className="p-4 space-y-3">
        <CurrencyPickerBar value={currency} activeCurrencies={settings.activeCurrencies} theme={theme} onChange={setCurrency} />
        <CFCard theme={theme} gradient className="text-white">
          <div className="flex items-center justify-between mb-2">
            <span className="flex items-center gap-1.5 text-xs font-bold">
              <CountryFlag code={currency} size={16} />
              ميزان {currency}
            </span>
            <span
              className="px-2 py-0.5 rounded-full text-[10px] font-bold"
              style={{ backgroundColor: isBalanced ? 'rgba(16,185,129,0.35)' : 'rgba(244,63,94,0.4)' }}
            >
              {isBalanced ? 'متوازن' : 'فرق غير مطابق'}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2 text-center">
            <div className="rounded-xl bg-black/20 p-2.5">
              <div className="text-[10px] opacity-80">مجموع المدين</div>
              <div className="text-sm font-extrabold tabular-nums">{formatCurrency(totalDebit, currency)}</div>
            </div>
            <div className="rounded-xl bg-black/20 p-2.5">
              <div className="text-[10px] opacity-80">مجموع الدائن</div>
              <div className="text-sm font-extrabold tabular-nums">{formatCurrency(totalCredit, currency)}</div>
            </div>
          </div>
        </CFCard>

        {rows.length === 0 ? (
          <CFEmptyState theme={theme} title="لا توجد أرصدة بهذه العملة" />
        ) : (
          <CFCard theme={theme} className="space-y-2">
            <div className="grid grid-cols-3 text-[10px] font-bold pb-1 border-b" style={{ color: theme.textSecondary, borderColor: theme.border }}>
              <span>الحساب</span>
              <span className="text-center">مدين (عليه)</span>
              <span className="text-left">دائن (له)</span>
            </div>
            {rows.map(({ acc, val }) => (
              <div key={acc.id} className="grid grid-cols-3 items-center text-[11px] py-1.5 border-b last:border-b-0" style={{ borderColor: `${theme.border}80` }}>
                <div className="min-w-0">
                  <div className="font-bold truncate" style={{ color: theme.text }}>{acc.name}</div>
                  <div className="text-[9px]" style={{ color: theme.textSecondary }}>{getAccountTypeName(acc.type, acc.systemType)}</div>
                </div>
                <span className="text-center font-bold tabular-nums" style={{ color: theme.error }}>
                  {val < 0 ? formatCurrency(Math.abs(val), currency) : '—'}
                </span>
                <span className="text-left font-bold tabular-nums" style={{ color: theme.success }}>
                  {val > 0 ? formatCurrency(val, currency) : '—'}
                </span>
              </div>
            ))}
          </CFCard>
        )}
      </div>
    </div>
  );
};
