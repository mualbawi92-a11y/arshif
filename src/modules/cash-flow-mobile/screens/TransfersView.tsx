import React, { useMemo, useState } from 'react';
import { Plus, Search } from 'lucide-react';
import { CFThemePalette } from '../theme';
import {
  Account,
  COMMISSION_TYPES,
  CommissionType,
  Transaction,
  formatAmountInput,
  parseAmountInput,
} from '../types';
import {
  CFAppSettings,
  generateId,
  generateTransferNumber,
  saveCommission,
  saveTransaction,
} from '../store';
import {
  CFCard,
  CFDropdownSelect,
  CFEmptyState,
  CFHeaderBar,
  CFTransactionCard,
  CurrencyPickerBar,
} from '../components/MobileUI';

export const TransfersListView: React.FC<{
  theme: CFThemePalette;
  transactions: Transaction[];
  onBack?: () => void;
  onNew: () => void;
  onSelectTx: (tx: Transaction) => void;
}> = ({ theme, transactions, onBack, onNew, onSelectTx }) => {
  const [tab, setTab] = useState<'all' | 'outgoing_transfer' | 'transfer'>('all');
  const [search, setSearch] = useState('');

  const list = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions.filter((t) => {
      if (t.type !== 'transfer' && t.type !== 'outgoing_transfer') return false;
      if (tab !== 'all' && t.type !== tab) return false;
      if (!q) return true;
      return (
        (t.senderName || '').toLowerCase().includes(q) ||
        (t.beneficiaryName || '').toLowerCase().includes(q) ||
        (t.transferNumber || '').includes(q) ||
        (t.receivingCity || '').toLowerCase().includes(q)
      );
    });
  }, [transactions, tab, search]);

  return (
    <div className="flex flex-col min-h-full pb-28">
      <CFHeaderBar
        title="الحوالات"
        subtitle={`${list.length} حوالة`}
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
            جديدة
          </button>
        }
      />
      <div className="p-4 space-y-3">
        <div className="grid grid-cols-3 gap-1.5">
          {[
            { id: 'all', label: 'الكل' },
            { id: 'outgoing_transfer', label: 'صادرة' },
            { id: 'transfer', label: 'واردة' },
          ].map((x) => (
            <button
              key={x.id}
              type="button"
              onClick={() => setTab(x.id as any)}
              className="py-2 rounded-xl text-xs font-bold border"
              style={{
                background: tab === x.id ? theme.headerGradient : theme.surface,
                color: tab === x.id ? '#fff' : theme.textSecondary,
                borderColor: tab === x.id ? 'transparent' : theme.border,
              }}
            >
              {x.label}
            </button>
          ))}
        </div>
        <div className="relative">
          <Search className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 opacity-60" style={{ color: theme.textSecondary }} />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="بحث برقم الحوالة أو المرسل أو المستفيد..."
            className="w-full rounded-xl border pr-9 pl-3 py-2.5 text-xs outline-none"
            style={{ backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }}
          />
        </div>
        {list.length === 0 ? (
          <CFEmptyState theme={theme} title="لا توجد حوالات" actionLabel="إضافة حوالة جديدة" onAction={onNew} />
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

export const NewTransferView: React.FC<{
  theme: CFThemePalette;
  settings: CFAppSettings;
  accounts: Account[];
  onBack: () => void;
  onSaved: (tx: Transaction) => void;
}> = ({ theme, settings, accounts, onBack, onSaved }) => {
  const [txType, setTxType] = useState<'outgoing_transfer' | 'transfer'>('outgoing_transfer');
  const [paymentMode, setPaymentMode] = useState<'cash' | 'account'>('cash');
  const [currency, setCurrency] = useState(settings.defaultCurrency || 'USD');
  const [amountText, setAmountText] = useState('');
  const [senderName, setSenderName] = useState('');
  const [beneficiaryName, setBeneficiaryName] = useState('');
  const [receivingCity, setReceivingCity] = useState(settings.cities[0] || 'بغداد');
  const [accountId, setAccountId] = useState('');
  const [toAccountId, setToAccountId] = useState('');
  const [commissionType, setCommissionType] = useState<CommissionType>('earned');
  const [commissionText, setCommissionText] = useState('');
  const [entryDate, setEntryDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');

  const selectableAccounts = accounts.filter((a) => a.type !== 'system');

  const submit = () => {
    const amount = parseAmountInput(amountText);
    if (amount <= 0) {
      setError('أدخل مبلغاً صحيحاً');
      return;
    }
    if (paymentMode === 'account' && !accountId) {
      setError('اختر حساب العميل');
      return;
    }
    const fromAcc = accounts.find((a) => a.id === accountId);
    const toAcc = accounts.find((a) => a.id === toAccountId);
    const commAmount = parseAmountInput(commissionText);
    const createdAt = `${entryDate}T${new Date().toTimeString().slice(0, 8)}.000Z`;
    const tx: Transaction = {
      id: generateId('trf'),
      type: txType,
      amount,
      currency,
      senderName: paymentMode === 'cash' ? senderName.trim() || 'نقدي' : senderName.trim(),
      beneficiaryName: beneficiaryName.trim(),
      receivingCity: receivingCity.trim(),
      accountId: paymentMode === 'account' ? accountId : undefined,
      accountName: paymentMode === 'account' ? fromAcc?.name : 'الصندوق الرئيسي',
      toAccountId: toAccountId || undefined,
      toAccountName: toAcc?.name,
      commissionType,
      commissionAmount: commAmount > 0 && commissionType !== 'none' ? commAmount : undefined,
      transferNumber: generateTransferNumber(),
      notes: notes.trim(),
      status: 'completed',
      createdAt,
    };
    saveTransaction(tx);
    if (commAmount > 0 && commissionType !== 'none') {
      saveCommission({
        id: generateId('com'),
        type: commissionType,
        amount: commAmount,
        currency,
        description: `عمولة حوالة ${tx.transferNumber}`,
        accountId: paymentMode === 'account' ? accountId : undefined,
        accountName: fromAcc?.name,
        transactionId: tx.id,
        status: 'completed',
        createdAt,
      });
    }
    onSaved(tx);
  };

  return (
    <div className="flex flex-col min-h-full pb-28">
      <CFHeaderBar title="حوالة جديدة" theme={theme} onBack={onBack} />
      <div className="p-4 space-y-3">
        <CFCard theme={theme} className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            {[
              { id: 'outgoing_transfer', label: 'حوالة صادرة' },
              { id: 'transfer', label: 'حوالة واردة' },
            ].map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setTxType(m.id as any)}
                className="py-2.5 rounded-xl text-xs font-bold border"
                style={{
                  background: txType === m.id ? theme.headerGradient : theme.inputBg,
                  color: txType === m.id ? '#fff' : theme.text,
                  borderColor: txType === m.id ? 'transparent' : theme.border,
                }}
              >
                {m.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-[minmax(110px,0.38fr)_1fr] gap-2">
            <CFDropdownSelect
              label="طريقة الدفع"
              value={paymentMode}
              options={[
                { value: 'cash', label: 'نقدي (صندوق)' },
                { value: 'account', label: 'آجل (على حساب)' },
              ]}
              theme={theme}
              onChange={(v) => setPaymentMode(v as 'cash' | 'account')}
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
            className="w-full rounded-xl border px-3 py-3 text-base font-extrabold outline-none text-center tabular-nums"
            style={{ backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.primary }}
          />

          {paymentMode === 'account' && (
            <select
              value={accountId}
              onChange={(e) => setAccountId(e.target.value)}
              className="w-full rounded-xl border px-3 py-2.5 text-xs outline-none"
              style={{ backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }}
            >
              <option value="">اختر حساب العميل *</option>
              {selectableAccounts.map((a) => (
                <option key={a.id} value={a.id}>{a.name}</option>
              ))}
            </select>
          )}

          <select
            value={toAccountId}
            onChange={(e) => setToAccountId(e.target.value)}
            className="w-full rounded-xl border px-3 py-2.5 text-xs outline-none"
            style={{ backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }}
          >
            <option value="">حساب الوكيل / المكتب المسلّم (اختياري)</option>
            {selectableAccounts.map((a) => (
              <option key={a.id} value={a.id}>{a.name}</option>
            ))}
          </select>

          <input
            value={senderName}
            onChange={(e) => setSenderName(e.target.value)}
            placeholder="اسم المرسل"
            className="w-full rounded-xl border px-3 py-2.5 text-xs outline-none"
            style={{ backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }}
          />
          <input
            value={beneficiaryName}
            onChange={(e) => setBeneficiaryName(e.target.value)}
            placeholder="اسم المستفيد"
            className="w-full rounded-xl border px-3 py-2.5 text-xs outline-none"
            style={{ backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }}
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              list="cf-cities"
              value={receivingCity}
              onChange={(e) => setReceivingCity(e.target.value)}
              placeholder="المدينة"
              className="w-full rounded-xl border px-3 py-2.5 text-xs outline-none"
              style={{ backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }}
            />
            <datalist id="cf-cities">
              {settings.cities.map((c) => <option key={c} value={c} />)}
            </datalist>
            <input
              type="date"
              value={entryDate}
              onChange={(e) => setEntryDate(e.target.value)}
              className="w-full rounded-xl border px-3 py-2.5 text-xs outline-none"
              style={{ backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }}
            />
          </div>

          <div className="grid grid-cols-3 gap-1.5">
            {COMMISSION_TYPES.map((ct) => (
              <button
                key={ct.code}
                type="button"
                onClick={() => setCommissionType(ct.code)}
                className="py-2 rounded-xl text-[10px] font-bold border"
                style={{
                  background: commissionType === ct.code ? `${theme.warning}25` : theme.inputBg,
                  color: commissionType === ct.code ? theme.warning : theme.textSecondary,
                  borderColor: commissionType === ct.code ? theme.warning : theme.border,
                }}
              >
                {ct.name}
              </button>
            ))}
          </div>
          {commissionType !== 'none' && (
            <input
              value={commissionText}
              onChange={(e) => setCommissionText(formatAmountInput(e.target.value))}
              placeholder="مبلغ العمولة (اختياري)"
              inputMode="decimal"
              className="w-full rounded-xl border px-3 py-2.5 text-xs outline-none"
              style={{ backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }}
            />
          )}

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
            className="w-full py-3 rounded-xl text-sm font-extrabold text-white active:scale-[0.99] transition"
            style={{ background: theme.headerGradient }}
          >
            حفظ الحوالة وإصدار الإيصال
          </button>
        </CFCard>
      </div>
    </div>
  );
};
