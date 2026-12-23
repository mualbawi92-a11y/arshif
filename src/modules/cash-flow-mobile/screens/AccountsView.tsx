import React, { useMemo, useState } from 'react';
import {
  ArrowDownCircle,
  ArrowUpCircle,
  Lock,
  Plus,
  Search,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { CFThemePalette } from '../theme';
import {
  ACCOUNT_TYPES,
  Account,
  AccountType,
  Transaction,
  formatCurrency,
  getAccountTypeName,
} from '../types';
import {
  CFAppSettings,
  deleteAccount,
  generateId,
  getTransactionsForAccount,
  saveAccount,
} from '../store';
import {
  CFCard,
  CFConfirmDialog,
  CFEmptyState,
  CFHeaderBar,
  CFTransactionCard,
  CountryFlag,
  CurrencyPickerBar,
} from '../components/MobileUI';
import type { CFRoute } from './DashboardView';

export const AccountsListView: React.FC<{
  theme: CFThemePalette;
  settings: CFAppSettings;
  accounts: Account[];
  managementMode?: boolean;
  onRefresh: () => void;
  onBack?: () => void;
  onOpenDetails: (acc: Account) => void;
}> = ({ theme, settings, accounts, managementMode = false, onRefresh, onBack, onOpenDetails }) => {
  const [search, setSearch] = useState('');
  const [filterType, setFilterType] = useState<string>('all');
  const [showAdd, setShowAdd] = useState(false);
  const [editAcc, setEditAcc] = useState<Account | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Account | null>(null);

  const [name, setName] = useState('');
  const [type, setType] = useState<AccountType>('client');
  const [currency, setCurrency] = useState(settings.defaultCurrency || 'USD');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return accounts.filter((a) => {
      if (filterType !== 'all' && a.type !== filterType) return false;
      if (!q) return true;
      return a.name.toLowerCase().includes(q) || (a.phone || '').includes(q);
    });
  }, [accounts, filterType, search]);

  const openNew = () => {
    setEditAcc(null);
    setName('');
    setType('client');
    setCurrency(settings.defaultCurrency || 'USD');
    setPhone('');
    setAddress('');
    setShowAdd(true);
  };

  const openEdit = (acc: Account) => {
    setEditAcc(acc);
    setName(acc.name);
    setType(acc.type);
    setCurrency(acc.currency);
    setPhone(acc.phone || '');
    setAddress(acc.address || '');
    setShowAdd(true);
  };

  const handleSave = () => {
    if (!name.trim()) return;
    saveAccount({
      id: editAcc?.id || generateId('acc'),
      name: name.trim(),
      type: editAcc?.type === 'system' ? 'system' : type,
      systemType: editAcc?.systemType,
      currency,
      phone: phone.trim(),
      address: address.trim(),
      balance: editAcc?.balance || 0,
      balances: editAcc?.balances || {},
      isEssential: editAcc?.isEssential,
      createdAt: editAcc?.createdAt || new Date().toISOString(),
    });
    setShowAdd(false);
    onRefresh();
  };

  return (
    <div className="flex flex-col min-h-full pb-28">
      <CFHeaderBar
        title={managementMode ? 'إدارة الحسابات' : 'أرصدة الحسابات'}
        subtitle={`${filtered.length} حساب`}
        theme={theme}
        onBack={onBack}
        rightSlot={
          <button
            type="button"
            onClick={openNew}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold text-white"
            style={{ background: theme.headerGradient }}
          >
            <Plus className="w-4 h-4" />
            جديد
          </button>
        }
      />

      <div className="p-4 space-y-3">
        {/* Search */}
        <div className="relative">
          <Search className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 opacity-60" style={{ color: theme.textSecondary }} />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="بحث باسم الحساب أو الهاتف..."
            className="w-full rounded-xl border pr-9 pl-3 py-2.5 text-xs outline-none"
            style={{ backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }}
          />
        </div>

        {/* Type Filter */}
        <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
          {[{ code: 'all', name: 'الكل' }, ...ACCOUNT_TYPES, { code: 'system', name: 'نظامي' }].map((t) => {
            const active = filterType === t.code;
            return (
              <button
                key={t.code}
                type="button"
                onClick={() => setFilterType(t.code)}
                className="px-3 py-1.5 rounded-xl text-[11px] font-bold whitespace-nowrap shrink-0 border"
                style={{
                  background: active ? theme.headerGradient : theme.surface,
                  color: active ? '#fff' : theme.textSecondary,
                  borderColor: active ? 'transparent' : theme.border,
                }}
              >
                {t.name}
              </button>
            );
          })}
        </div>

        {filtered.length === 0 ? (
          <CFEmptyState
            theme={theme}
            title="لا توجد حسابات مطابقة"
            actionLabel="إضافة حساب جديد"
            onAction={openNew}
          />
        ) : (
          <div className="space-y-2">
            {filtered.map((acc) => {
              const entries = Object.entries(acc.balances || {}).filter(([, v]) => Math.abs(v) > 0.001);
              return (
                <CFCard
                  key={acc.id}
                  theme={theme}
                  onClick={() => (managementMode ? openEdit(acc) : onOpenDetails(acc))}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-sm font-extrabold truncate" style={{ color: theme.text }}>
                          {acc.name}
                        </span>
                        {acc.type === 'system' && (
                          <Lock className="w-3.5 h-3.5 shrink-0 opacity-70" style={{ color: theme.primary }} />
                        )}
                      </div>
                      <div className="text-[11px] mt-0.5" style={{ color: theme.textSecondary }}>
                        {getAccountTypeName(acc.type, acc.systemType)}
                        {acc.phone ? ` • ${acc.phone}` : ''}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {managementMode && acc.type !== 'system' && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setDeleteTarget(acc);
                          }}
                          className="p-2 rounded-xl bg-rose-500/15 text-rose-400"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5 mt-2.5">
                    {entries.length === 0 ? (
                      <span className="text-[11px] font-bold" style={{ color: theme.textSecondary }}>
                        الرصيد: 0
                      </span>
                    ) : (
                      entries.map(([cur, val]) => (
                        <span
                          key={cur}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-extrabold tabular-nums"
                          style={{
                            backgroundColor: val >= 0 ? `${theme.success}18` : `${theme.error}18`,
                            color: val >= 0 ? theme.success : theme.error,
                          }}
                        >
                          <CountryFlag code={cur} size={13} />
                          {formatCurrency(Math.abs(val), cur)} {val >= 0 ? '(له)' : '(عليه)'}
                        </span>
                      ))
                    )}
                  </div>
                </CFCard>
              );
            })}
          </div>
        )}
      </div>

      {/* Add / Edit Account Modal */}
      {showAdd && (
        <div className="fixed inset-0 z-[90] bg-black/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-3">
          <div
            className="w-full max-w-sm rounded-3xl border p-4 space-y-3"
            style={{ backgroundColor: theme.surfaceElevated, borderColor: theme.border }}
          >
            <div className="flex items-center gap-2 text-sm font-extrabold" style={{ color: theme.text }}>
              <UserPlus className="w-4 h-4" style={{ color: theme.primary }} />
              {editAcc ? 'تعديل الحساب' : 'إضافة حساب جديد'}
            </div>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="اسم الحساب / العميل *"
              className="w-full rounded-xl border px-3 py-2.5 text-xs outline-none"
              style={{ backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }}
            />
            {editAcc?.type !== 'system' && (
              <div className="grid grid-cols-3 gap-1.5">
                {ACCOUNT_TYPES.map((t) => (
                  <button
                    key={t.code}
                    type="button"
                    onClick={() => setType(t.code)}
                    className="py-2 rounded-xl text-[11px] font-bold border"
                    style={{
                      background: type === t.code ? theme.headerGradient : theme.inputBg,
                      color: type === t.code ? '#fff' : theme.text,
                      borderColor: type === t.code ? 'transparent' : theme.border,
                    }}
                  >
                    {t.name}
                  </button>
                ))}
              </div>
            )}
            <CurrencyPickerBar
              value={currency}
              activeCurrencies={settings.activeCurrencies}
              theme={theme}
              onChange={setCurrency}
            />
            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="رقم الهاتف (اختياري)"
              className="w-full rounded-xl border px-3 py-2.5 text-xs outline-none"
              style={{ backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }}
            />
            <input
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="العنوان (اختياري)"
              className="w-full rounded-xl border px-3 py-2.5 text-xs outline-none"
              style={{ backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }}
            />
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="flex-1 py-2.5 rounded-xl text-xs font-bold border"
                style={{ color: theme.text, borderColor: theme.border, backgroundColor: theme.inputBg }}
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={handleSave}
                className="flex-1 py-2.5 rounded-xl text-xs font-bold text-white"
                style={{ background: theme.headerGradient }}
              >
                حفظ الحساب
              </button>
            </div>
          </div>
        </div>
      )}

      <CFConfirmDialog
        open={Boolean(deleteTarget)}
        title="حذف الحساب"
        message={`هل تريد حذف الحساب "${deleteTarget?.name || ''}"؟`}
        confirmLabel="حذف"
        danger
        theme={theme}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            deleteAccount(deleteTarget.id);
            onRefresh();
          }
          setDeleteTarget(null);
        }}
      />
    </div>
  );
};

export const AccountDetailsView: React.FC<{
  account: Account;
  theme: CFThemePalette;
  onBack: () => void;
  onNavigate: (route: CFRoute, params?: any) => void;
  onSelectTx: (tx: Transaction) => void;
}> = ({ account, theme, onBack, onNavigate, onSelectTx }) => {
  const txns = useMemo(() => getTransactionsForAccount(account.id), [account.id]);
  const balances = Object.entries(account.balances || {});

  return (
    <div className="flex flex-col min-h-full pb-28">
      <CFHeaderBar
        title={account.name}
        subtitle={getAccountTypeName(account.type, account.systemType)}
        theme={theme}
        onBack={onBack}
      />
      <div className="p-4 space-y-3">
        <CFCard theme={theme} gradient className="text-white">
          <div className="text-xs font-bold opacity-85 mb-2">ملخص الأرصدة</div>
          {balances.length === 0 ? (
            <div className="text-lg font-extrabold">0.00</div>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              {balances.map(([cur, val]) => (
                <div key={cur} className="rounded-xl bg-black/20 p-2.5">
                  <div className="flex items-center gap-1.5 text-[11px] opacity-85">
                    <CountryFlag code={cur} size={14} />
                    {cur}
                  </div>
                  <div className="text-sm font-extrabold tabular-nums mt-0.5">
                    {formatCurrency(Math.abs(val), cur)} {val >= 0 ? 'له' : 'عليه'}
                  </div>
                </div>
              ))}
            </div>
          )}
          <div className="grid grid-cols-2 gap-2 mt-3">
            <button
              type="button"
              onClick={() => onNavigate('new_cash', { mode: 'receipt', accountId: account.id })}
              className="flex items-center justify-center gap-1.5 py-2 rounded-xl bg-white/20 text-xs font-bold"
            >
              <ArrowDownCircle className="w-4 h-4" />
              إيداع
            </button>
            <button
              type="button"
              onClick={() => onNavigate('new_cash', { mode: 'payment', accountId: account.id })}
              className="flex items-center justify-center gap-1.5 py-2 rounded-xl bg-white/20 text-xs font-bold"
            >
              <ArrowUpCircle className="w-4 h-4" />
              سحب
            </button>
          </div>
        </CFCard>

        <div className="text-xs font-extrabold px-1" style={{ color: theme.text }}>
          كشف حركة الحساب ({txns.length})
        </div>
        {txns.length === 0 ? (
          <CFEmptyState theme={theme} title="لا توجد حركات لهذا الحساب بعد" />
        ) : (
          <div className="space-y-2">
            {txns.map((tx) => (
              <CFTransactionCard key={tx.id} tx={tx} theme={theme} onClick={() => onSelectTx(tx)} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
