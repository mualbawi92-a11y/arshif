import React, { useMemo, useState } from 'react';
import { ArrowDownCircle, ArrowUpCircle, CreditCard, Plus } from 'lucide-react';
import { CFThemePalette } from '../theme';
import { Account, Transaction, formatAmountInput, parseAmountInput } from '../types';
import { CFAppSettings, generateId, saveTransaction } from '../store';
import {
  CFCard,
  CFDropdownSelect,
  CFEmptyState,
  CFHeaderBar,
  CFTransactionCard,
  CurrencyPickerBar,
} from '../components/MobileUI';
import type { CFRoute } from './DashboardView';

export const BankDepositsListView: React.FC<{
  theme: CFThemePalette;
  transactions: Transaction[];
  onBack?: () => void;
  onNew: () => void;
  onSelectTx: (tx: Transaction) => void;
}> = ({ theme, transactions, onBack, onNew, onSelectTx }) => {
  const list = useMemo(
    () => transactions.filter((t) => t.type === 'bank_deposit'),
    [transactions]
  );

  return (
    <div className="flex flex-col min-h-full pb-28">
      <CFHeaderBar
        title="الإيداعات البنكية"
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
          <CFEmptyState theme={theme} title="لا توجد إيداعات بنكية" actionLabel="إيداع جديد" onAction={onNew} />
        ) : (
          list.map((tx) => <CFTransactionCard key={tx.id} tx={tx} theme={theme} onClick={() => onSelectTx(tx)} />)
        )}
      </div>
    </div>
  );
};

export const NewBankDepositView: React.FC<{
  theme: CFThemePalette;
  settings: CFAppSettings;
  accounts: Account[];
  onBack: () => void;
  onSaved: (tx: Transaction) => void;
}> = ({ theme, settings, accounts, onBack, onSaved }) => {
  const [currency, setCurrency] = useState(settings.defaultCurrency || 'USD');
  const [amountText, setAmountText] = useState('');
  const [isCash, setIsCash] = useState(true);
  const [fromAccountId, setFromAccountId] = useState('');
  const [bankAccountId, setBankAccountId] = useState('');
  const [senderName, setSenderName] = useState('');
  const [entryDate, setEntryDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');

  const selectable = accounts.filter((a) => a.type !== 'system');
  const bankList = selectable.filter((a) => a.type === 'bank');
  const targetOptions = bankList.length > 0 ? bankList : selectable;

  const submit = () => {
    const amount = parseAmountInput(amountText);
    if (amount <= 0) return setError('أدخل مبلغاً صحيحاً');
    if (!bankAccountId) return setError('اختر الحساب البنكي المستلم');
    const fromAcc = accounts.find((a) => a.id === fromAccountId);
    const toAcc = accounts.find((a) => a.id === bankAccountId);
    const tx: Transaction = {
      id: generateId('dep'),
      type: 'bank_deposit',
      amount,
      currency,
      senderName: isCash ? senderName.trim() || 'إيداع نقدي' : senderName.trim(),
      accountId: isCash ? undefined : fromAccountId || undefined,
      accountName: isCash ? 'الصندوق الرئيسي' : fromAcc?.name,
      toAccountId: bankAccountId,
      toAccountName: toAcc?.name,
      bankName: toAcc?.name,
      notes: notes.trim(),
      status: 'completed',
      createdAt: `${entryDate}T${new Date().toTimeString().slice(0, 8)}.000Z`,
    };
    saveTransaction(tx);
    onSaved(tx);
  };

  return (
    <div className="flex flex-col min-h-full pb-28">
      <CFHeaderBar title="إيداع بنكي جديد" theme={theme} onBack={onBack} />
      <div className="p-4">
        <CFCard theme={theme} className="space-y-3">
          <div className="grid grid-cols-[minmax(112px,0.38fr)_1fr] gap-2">
            <CFDropdownSelect
              label="طريقة الإيداع"
              value={isCash ? 'cash' : 'account'}
              options={[
                { value: 'cash', label: 'نقدي (من الصندوق)' },
                { value: 'account', label: 'آجل (من حساب عميل)' },
              ]}
              theme={theme}
              onChange={(v) => setIsCash(v === 'cash')}
            />
            <CurrencyPickerBar
              label="العملة"
              value={currency}
              activeCurrencies={settings.activeCurrencies}
              theme={theme}
              onChange={setCurrency}
            />
          </div>
          <input
            value={amountText}
            onChange={(e) => setAmountText(formatAmountInput(e.target.value))}
            placeholder={`مبلغ الإيداع (${currency}) *`}
            inputMode="decimal"
            className="w-full rounded-xl border px-3 py-3 text-base font-extrabold text-center outline-none tabular-nums"
            style={{ backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.primary }}
          />
          {!isCash && (
            <select
              value={fromAccountId}
              onChange={(e) => setFromAccountId(e.target.value)}
              className="w-full rounded-xl border px-3 py-2.5 text-xs outline-none"
              style={{ backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }}
            >
              <option value="">اختر حساب المودع</option>
              {selectable.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          )}
          <select
            value={bankAccountId}
            onChange={(e) => setBankAccountId(e.target.value)}
            className="w-full rounded-xl border px-3 py-2.5 text-xs outline-none"
            style={{ backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }}
          >
            <option value="">اختر حساب البنك *</option>
            {targetOptions.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
          <input
            value={senderName}
            onChange={(e) => setSenderName(e.target.value)}
            placeholder="اسم المودع"
            className="w-full rounded-xl border px-3 py-2.5 text-xs outline-none"
            style={{ backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }}
          />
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
            <CreditCard className="w-4 h-4 inline ml-1" />
            حفظ الإيداع البنكي
          </button>
        </CFCard>
      </div>
    </div>
  );
};

export const CashHubView: React.FC<{
  theme: CFThemePalette;
  transactions: Transaction[];
  onNavigate: (route: CFRoute, params?: any) => void;
  onSelectTx: (tx: Transaction) => void;
  onBack?: () => void;
}> = ({ theme, transactions, onNavigate, onSelectTx, onBack }) => {
  const [filter, setFilter] = useState<'all' | 'receipt' | 'payment'>('all');
  const list = useMemo(
    () =>
      transactions.filter((t) => {
        if (t.type !== 'receipt' && t.type !== 'payment') return false;
        if (filter !== 'all' && t.type !== filter) return false;
        return true;
      }),
    [transactions, filter]
  );

  return (
    <div className="flex flex-col min-h-full pb-28">
      <CFHeaderBar
        title="إيداع وسحب"
        subtitle={`${list.length} عملية`}
        theme={theme}
        onBack={onBack}
        rightSlot={
          <button
            type="button"
            onClick={() =>
              onNavigate('new_cash', { mode: filter === 'payment' ? 'payment' : 'receipt' })
            }
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold text-white"
            style={{ background: theme.headerGradient }}
          >
            <Plus className="w-4 h-4" />
            جديد
          </button>
        }
      />
      <div className="p-4 space-y-3">
        <div className="grid grid-cols-3 gap-1.5">
          {[
            { id: 'all', label: 'الكل' },
            { id: 'receipt', label: 'إيداع' },
            { id: 'payment', label: 'سحب' },
          ].map((x) => (
            <button
              key={x.id}
              type="button"
              onClick={() => setFilter(x.id as 'all' | 'receipt' | 'payment')}
              className="py-2 rounded-xl text-xs font-bold border"
              style={{
                background: filter === x.id ? theme.headerGradient : theme.surface,
                color: filter === x.id ? '#fff' : theme.textSecondary,
                borderColor: filter === x.id ? 'transparent' : theme.border,
              }}
            >
              {x.label}
            </button>
          ))}
        </div>
        {list.length === 0 ? (
          <CFEmptyState
            theme={theme}
            title="لا توجد عمليات إيداع أو سحب"
            actionLabel="إيداع / سحب جديد"
            onAction={() =>
              onNavigate('new_cash', { mode: filter === 'payment' ? 'payment' : 'receipt' })
            }
          />
        ) : (
          <div className="space-y-2">
            {list.map((tx) => (
              <CFTransactionCard key={tx.id} tx={tx} theme={theme} onClick={() => onSelectTx(tx)} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export const CashTransactionsListView: React.FC<{
  mode: 'receipt' | 'payment';
  theme: CFThemePalette;
  transactions: Transaction[];
  onBack: () => void;
  onNew: () => void;
  onSelectTx: (tx: Transaction) => void;
}> = ({ mode, theme, transactions, onBack, onNew, onSelectTx }) => {
  const list = useMemo(() => transactions.filter((t) => t.type === mode), [transactions, mode]);
  return (
    <div className="flex flex-col min-h-full pb-28">
      <CFHeaderBar
        title={mode === 'receipt' ? 'الإيداعات' : 'السحوبات'}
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
          <CFEmptyState
            theme={theme}
            title={mode === 'receipt' ? 'لا توجد إيداعات' : 'لا توجد سحوبات'}
            actionLabel={mode === 'receipt' ? 'إيداع جديد' : 'سحب جديد'}
            onAction={onNew}
          />
        ) : (
          list.map((tx) => <CFTransactionCard key={tx.id} tx={tx} theme={theme} onClick={() => onSelectTx(tx)} />)
        )}
      </div>
    </div>
  );
};

export const NewCashTransactionView: React.FC<{
  mode: 'receipt' | 'payment';
  defaultAccountId?: string;
  theme: CFThemePalette;
  settings: CFAppSettings;
  accounts: Account[];
  onBack: () => void;
  onSaved: (tx: Transaction) => void;
}> = ({ mode: initialMode, defaultAccountId, theme, settings, accounts, onBack, onSaved }) => {
  const [mode, setMode] = useState<'receipt' | 'payment'>(initialMode);
  const [currency, setCurrency] = useState(settings.defaultCurrency || 'USD');
  const [amountText, setAmountText] = useState('');
  const [accountId, setAccountId] = useState(defaultAccountId || '');
  const [cashAccountId, setCashAccountId] = useState('sys_cash_box');
  const [entryDate, setEntryDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');

  const selectable = accounts.filter((a) => a.type !== 'system');
  const cashBoxes = accounts.filter((a) => a.id === 'sys_cash_box' || a.type === 'cash');

  const submit = () => {
    const amount = parseAmountInput(amountText);
    if (amount <= 0) return setError('أدخل مبلغاً صحيحاً');
    if (!accountId) return setError('اختر الحساب');
    const clientAcc = accounts.find((a) => a.id === accountId);
    const cashAcc = accounts.find((a) => a.id === cashAccountId);
    const tx: Transaction = {
      id: generateId(mode === 'receipt' ? 'rcp' : 'pay'),
      type: mode,
      amount,
      currency,
      accountId: mode === 'receipt' ? accountId : cashAccountId,
      accountName: mode === 'receipt' ? clientAcc?.name : cashAcc?.name,
      toAccountId: mode === 'receipt' ? cashAccountId : accountId,
      toAccountName: mode === 'receipt' ? cashAcc?.name : clientAcc?.name,
      notes: notes.trim(),
      status: 'completed',
      createdAt: `${entryDate}T${new Date().toTimeString().slice(0, 8)}.000Z`,
    };
    saveTransaction(tx);
    onSaved(tx);
  };

  return (
    <div className="flex flex-col min-h-full pb-28">
      <CFHeaderBar title="إيداع وسحب" subtitle={mode === 'receipt' ? 'عملية إيداع' : 'عملية سحب'} theme={theme} onBack={onBack} />
      <div className="p-4">
        <CFCard theme={theme} className="space-y-3">
          <div className="grid grid-cols-[minmax(92px,0.32fr)_1fr] gap-2">
            <CFDropdownSelect
              label="نوع العملية"
              value={mode}
              options={[
                { value: 'receipt', label: 'إيداع' },
                { value: 'payment', label: 'سحب' },
              ]}
              theme={theme}
              onChange={(v) => setMode(v as 'receipt' | 'payment')}
            />
            <CurrencyPickerBar
              label="العملة"
              value={currency}
              activeCurrencies={settings.activeCurrencies}
              theme={theme}
              onChange={setCurrency}
            />
          </div>
          <input
            value={amountText}
            onChange={(e) => setAmountText(formatAmountInput(e.target.value))}
            placeholder={`المبلغ (${currency}) *`}
            inputMode="decimal"
            className="w-full rounded-xl border px-3 py-3 text-base font-extrabold text-center outline-none tabular-nums"
            style={{ backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.primary }}
          />
          <select
            value={accountId}
            onChange={(e) => setAccountId(e.target.value)}
            className="w-full rounded-xl border px-3 py-2.5 text-xs outline-none"
            style={{ backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }}
          >
            <option value="">اختر حساب العميل / الطرف *</option>
            {selectable.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
          <select
            value={cashAccountId}
            onChange={(e) => setCashAccountId(e.target.value)}
            className="w-full rounded-xl border px-3 py-2.5 text-xs outline-none"
            style={{ backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }}
          >
            {cashBoxes.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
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
            {mode === 'receipt' ? 'حفظ الإيداع' : 'حفظ السحب'}
          </button>
        </CFCard>
      </div>
    </div>
  );
};
