import React, { useState, useMemo } from 'react';
import { 
  Search, 
  Plus, 
  Trash2,
  Lock,
  Unlock,
  Pencil,
  X,
  Check,
  Building2,
  Users,
  Wallet,
  TrendingDown,
  TrendingUp,
  AlertTriangle,
  FolderTree,
  RotateCcw,
  Vault,
  ArrowRightLeft,
  CheckCircle2,
  Coins,
  Printer,
  Save,
  FilePlus2
} from 'lucide-react';
import { AccountItem, AccountType, CurrencyCode, CurrencyRate, TransactionRecord } from '../../../types';
import { ALL_WORLD_CURRENCIES, SystemCurrencyItem } from '../../../data/allCurrenciesData';
import { SearchableSelect } from '../../common/SearchableSelect';
import { WindowActionBar } from '../../common/WindowActionBar';
import { canUserDoAction } from '../../../utils/permissions';
import { formatAmountWithCommas, parseFormattedNumber } from '../../../../../utils/numberFormat';

interface WebAccountsScreenProps {
  accounts: AccountItem[];
  currencies?: CurrencyRate[];
  onAddAccount: (acc: AccountItem) => void;
  onUpdateAccount?: (acc: AccountItem) => void;
  onDeleteAccount?: (id: string) => void;
  onToggleLockAccount?: (id: string) => void;
  onClearAllAccounts?: () => void;
  onCreateTransaction?: (tx: TransactionRecord) => void;
  onOpenNewTransaction: () => void;
  onClose?: () => void;
  onNavigateToBankAccounts?: () => void;
}

export const WebAccountsScreen: React.FC<WebAccountsScreenProps> = ({
  accounts,
  currencies = [],
  onAddAccount,
  onUpdateAccount,
  onDeleteAccount,
  onToggleLockAccount,
  onClearAllAccounts,
  onCreateTransaction,
  onClose,
  onNavigateToBankAccounts,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  
  // Modal states
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingAccountId, setEditingAccountId] = useState<string | null>(null);

  // Sweep Modal state (تصفير وتوريد الصندوق إلى الخزنة)
  const [isSweepModalOpen, setIsSweepModalOpen] = useState(false);
  const [sweepCashBoxId, setSweepCashBoxId] = useState('');
  const [sweepVaultId, setSweepVaultId] = useState('');
  const [sweepCurrency, setSweepCurrency] = useState<CurrencyCode>('USD');
  const [sweepAmountStr, setSweepAmountStr] = useState('');
  const [sweepSuccessMessage, setSweepSuccessMessage] = useState<string | null>(null);
  const [sweepErrorMessage, setSweepErrorMessage] = useState<string | null>(null);

  const canCreateAccount = canUserDoAction(null, 'accounts', 'create');
  const canEditAccount = canUserDoAction(null, 'accounts', 'edit');
  const canDeleteAccount = canUserDoAction(null, 'accounts', 'delete');
  const canPrintAccounts = canUserDoAction(null, 'accounts', 'print');

  // Delete confirmations
  const [accountToDelete, setAccountToDelete] = useState<AccountItem | null>(null);
  const [showClearAllModal, setShowClearAllModal] = useState(false);

  // Form states
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [type, setType] = useState<AccountType>('cash_box');
  const [linkedVaultId, setLinkedVaultId] = useState<string>('');
  const [selectedCurrencies, setSelectedCurrencies] = useState<CurrencyCode[]>(['IQD']);
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('بغداد');
  const [notes, setNotes] = useState('');
  const [isLocked, setIsLocked] = useState(false);

  // قائمة حسابات الخزائن والصناديق
  const availableVaults = useMemo(() => {
    return accounts.filter(a => a.type === 'vault');
  }, [accounts]);

  const availableCashBoxes = useMemo(() => {
    return accounts.filter(a => a.type === 'cash_box');
  }, [accounts]);

  // Auto-generate next code
  const getNextSuggestedCode = () => {
    if (accounts.length === 0) return '1';
    const numericCodes = accounts
      .map(a => parseInt(a.code || '', 10))
      .filter(n => !isNaN(n));
    if (numericCodes.length === 0) return String(accounts.length + 1);
    return String(Math.max(...numericCodes) + 1);
  };

  // جلب العملات المفعلة فعلياً بالبرنامج
  const activeProgramCurrencies = useMemo(() => {
    const savedSystem = localStorage.getItem('smart_ledger_system_currencies');
    if (savedSystem) {
      try {
        const parsed: SystemCurrencyItem[] = JSON.parse(savedSystem);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const active = parsed.filter((c) => c.isActive);
          if (active.length > 0) {
            return active.map((c) => ({
              code: c.code as CurrencyCode,
              nameAr: c.nameAr,
              symbol: c.symbol || c.code,
              flag: c.flag || '🌐',
            }));
          }
        }
      } catch {}
    }
    if (currencies && currencies.length > 0) {
      return currencies.map((c) => ({
        code: c.code,
        nameAr: c.nameAr,
        symbol: c.code === 'IQD' ? 'د.ع' : c.code === 'USD' ? '$' : c.code,
        flag: c.flag || '🌐',
      }));
    }
    return ALL_WORLD_CURRENCIES.filter((c) => c.isActive).map((c) => ({
      code: c.code as CurrencyCode,
      nameAr: c.nameAr,
      symbol: c.symbol || c.code,
      flag: c.flag || '🌐',
    }));
  }, [currencies, isModalOpen]);

  const resetAccountModalFields = () => {
    setEditingAccountId(null);
    setCode(getNextSuggestedCode());
    setName('');
    setType('cash_box');
    setLinkedVaultId(availableVaults[0]?.id || '');
    const firstActive = activeProgramCurrencies[0]?.code || 'IQD';
    setSelectedCurrencies([firstActive]);
    setPhone('');
    setAddress('');
    setCity('بغداد');
    setNotes('');
    setIsLocked(false);
  };

  const closeAccountModal = () => {
    setIsModalOpen(false);
    setEditingAccountId(null);
    setCode('');
    setName('');
    setType('cash_box');
    setLinkedVaultId('');
    setSelectedCurrencies(['IQD']);
    setPhone('');
    setAddress('');
    setCity('بغداد');
    setNotes('');
    setIsLocked(false);
  };

  const closeSweepModal = () => {
    setIsSweepModalOpen(false);
    setSweepCashBoxId('');
    setSweepVaultId('');
    setSweepCurrency('USD');
    setSweepAmountStr('');
    setSweepSuccessMessage(null);
    setSweepErrorMessage(null);
  };

  const openAddModal = () => {
    setEditingAccountId(null);
    setCode(getNextSuggestedCode());
    setName('');
    setType('cash_box');
    setLinkedVaultId(availableVaults[0]?.id || '');
    setSelectedCurrencies(['IQD']);
    setPhone('');
    setAddress('');
    setCity('بغداد');
    setNotes('');
    setIsLocked(false);
    setIsModalOpen(true);
  };

  const openEditModal = (acc: AccountItem) => {
    setEditingAccountId(acc.id);
    setCode(acc.code || '');
    setName(acc.name);
    setType(acc.type);
    setLinkedVaultId(acc.linkedVaultId || '');
    setSelectedCurrencies(acc.currencies && acc.currencies.length > 0 ? acc.currencies : ['IQD']);
    setPhone(acc.phone || '');
    setAddress(acc.address || '');
    setCity(acc.city || 'بغداد');
    setNotes(acc.notes || '');
    setIsLocked(!!acc.isLocked);
    setIsModalOpen(true);
  };

  // فتح نافذة تصفير الصندوق وتوريد النقد إلى الخزنة
  const openSweepModal = () => {
    const firstBox = availableCashBoxes[0];
    const defaultBoxId = firstBox?.id || '';
    setSweepCashBoxId(defaultBoxId);

    // اختيار الخزنة المرتبطة بالصندوق أو أول خزنة متاحة
    const linked = firstBox?.linkedVaultId;
    const defaultVaultId = linked && availableVaults.some(v => v.id === linked)
      ? linked
      : (availableVaults[0]?.id || '');
    setSweepVaultId(defaultVaultId);

    setSweepCurrency('USD');
    setSweepAmountStr('');
    setSweepSuccessMessage(null);
    setSweepErrorMessage(null);
    setIsSweepModalOpen(true);
  };

  // الصندوق المختار في نافذة التصفير
  const selectedSweepCashBox = useMemo(() => {
    return accounts.find(a => a.id === sweepCashBoxId);
  }, [accounts, sweepCashBoxId]);

  // الخزنة المختارة في نافذة التصفير
  const selectedSweepVault = useMemo(() => {
    return accounts.find(a => a.id === sweepVaultId);
  }, [accounts, sweepVaultId]);

  // تحديث الخزنة تلقائياً عند تغيير الصندوق المختار
  const handleSweepCashBoxChange = (boxId: string) => {
    setSweepCashBoxId(boxId);
    const box = accounts.find(a => a.id === boxId);
    if (box?.linkedVaultId && availableVaults.some(v => v.id === box.linkedVaultId)) {
      setSweepVaultId(box.linkedVaultId);
    }
  };

  // زر تصفير كامل الرصيد للعملة المحددة
  const handleFillFullBalance = () => {
    if (!selectedSweepCashBox) return;
    const bal = sweepCurrency === 'USD' 
      ? selectedSweepCashBox.balanceUSD 
      : selectedSweepCashBox.balanceIQD;
    const positiveBal = Math.max(0, bal);
    setSweepAmountStr(formatAmountWithCommas(positiveBal));
  };

  // تنفيذ وتثبيت قيد تصفير وتوريد الصندوق إلى الخزنة
  const handleConfirmSweep = (e: React.FormEvent) => {
    e.preventDefault();
    setSweepErrorMessage(null);
    if (!canCreateAccount) {
      setSweepErrorMessage('ليس لديك صلاحية إنشاء قيود أو تعديل الحسابات');
      return;
    }
    if (!selectedSweepCashBox || !selectedSweepVault) return;

    const cleanAmount = parseFormattedNumber(sweepAmountStr);
    if (isNaN(cleanAmount) || cleanAmount <= 0) {
      setSweepErrorMessage('يرجى كتابة مبلغ صحيح أكبر من الصفر');
      return;
    }

    if (onCreateTransaction) {
      const now = new Date();
      const timeStr = `${now.getHours()}:${String(now.getMinutes()).padStart(2, '0')}`;
      const dateFormatted = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')} ${timeStr}`;

      const sweepTx: TransactionRecord = {
        id: `tx-sweep-${Date.now()}`,
        code: `SW-${Date.now().toString().slice(-4)}`,
        type: 'journal',
        titleAr: `قيد تصفير وتوريد نقدية إلى الخزنة (${selectedSweepVault.name})`,
        senderName: selectedSweepCashBox.name, // الطرف الدائن: الصندوق ينقص رصيده ويتصفر
        receiverName: selectedSweepVault.name,  // الطرف المدين: الخزنة تستلم النقدية ويزيد رصيدها
        accountId: selectedSweepVault.id,
        accountName: selectedSweepVault.name,
        amount: cleanAmount,
        currency: sweepCurrency,
        fee: 0,
        commissionType: 'none',
        transferSettlementType: 'credit',
        settlementCurrency: sweepCurrency,
        settlementAmount: cleanAmount,
        status: 'completed',
        createdBy: 'المدير المالي',
        notes: `تصفير رصيد الصندوق (${selectedSweepCashBox.name}) وتوريد المبلغ إلى الخزنة (${selectedSweepVault.name}) [القيد: الصندوق دائن • الخزنة مدين]`,
        createdAt: dateFormatted,
        completedAt: dateFormatted,
      };

      onCreateTransaction(sweepTx);
      setSweepSuccessMessage(`تم ترحيل مبلغ ${cleanAmount.toLocaleString()} ${sweepCurrency === 'USD' ? '$' : 'د.ع'} من (${selectedSweepCashBox.name}) إلى (${selectedSweepVault.name}) بنجاح!`);
      setSweepAmountStr('');
      setTimeout(() => {
        closeSweepModal();
      }, 1800);
    } else {
      closeSweepModal();
    }
  };

  // Currency selection toggle
  const toggleCurrency = (curr: CurrencyCode) => {
    if (selectedCurrencies.includes(curr)) {
      if (selectedCurrencies.length === 1) return;
      setSelectedCurrencies(selectedCurrencies.filter(c => c !== curr));
    } else {
      setSelectedCurrencies([...selectedCurrencies, curr]);
    }
  };

  const handleSaveAccount = (e: React.FormEvent) => {
    e.preventDefault();
    if (editingAccountId ? !canEditAccount : !canCreateAccount) return;
    if (!name.trim()) return;

    if (editingAccountId) {
      const existing = accounts.find(a => a.id === editingAccountId);
      if (existing && onUpdateAccount) {
        onUpdateAccount({
          ...existing,
          code: code.trim() || existing.code,
          name: name.trim(),
          type,
          linkedVaultId: type === 'cash_box' ? (linkedVaultId || undefined) : undefined,
          currencies: selectedCurrencies,
          phone,
          address: address.trim() || undefined,
          city,
          notes,
          isLocked,
        });
      }
    } else {
      const newAcc: AccountItem = {
        id: `acc-${Date.now()}`,
        code: code.trim() || getNextSuggestedCode(),
        name: name.trim(),
        type,
        linkedVaultId: type === 'cash_box' ? (linkedVaultId || undefined) : undefined,
        currencies: selectedCurrencies,
        phone: phone || '07700000000',
        address: address.trim() || undefined,
        city: city || 'بغداد',
        balanceIQD: 0,
        balanceUSD: 0,
        notes,
        isLocked,
      };
      onAddAccount(newAcc);
    }

    closeAccountModal();
  };

  const confirmDelete = () => {
    if (accountToDelete && onDeleteAccount) {
      onDeleteAccount(accountToDelete.id);
      setAccountToDelete(null);
    }
  };

  const confirmClearAll = () => {
    if (onClearAllAccounts) {
      onClearAllAccounts();
    }
    setShowClearAllModal(false);
  };

  const filteredAccounts = useMemo(() => {
    return accounts.filter(acc => {
      const searchLower = searchTerm.trim().toLowerCase();
      const matchesSearch = 
        !searchLower ||
        acc.name.toLowerCase().includes(searchLower) ||
        (acc.code && acc.code.toLowerCase().includes(searchLower)) ||
        (acc.phone && acc.phone.includes(searchLower)) ||
        (acc.city && acc.city.toLowerCase().includes(searchLower));

      const matchesType = 
        typeFilter === 'all' ? true :
        typeFilter === 'locked' ? !!acc.isLocked :
        acc.type === typeFilter;

      return matchesSearch && matchesType;
    });
  }, [accounts, searchTerm, typeFilter]);

  const getTypeLabel = (accType: AccountType) => {
    switch (accType) {
      case 'bank': return 'بنك';
      case 'client': return 'عميل';
      case 'expenses': return 'مصروفات';
      case 'revenues': return 'ايرادات';
      case 'cash_box': return 'صندوق';
      case 'vault': return 'خزنة';
      case 'supplier': return 'مورد';
      case 'temporary': return 'حساب مؤقت / نظام';
      default: return accType;
    }
  };

  const getTypeBadge = (accType: AccountType, isSystem?: boolean) => {
    switch (accType) {
      case 'cash_box':
        return (
          <span className="inline-flex items-center gap-1 bg-amber-50 text-amber-800 border border-amber-300 px-3 py-1 rounded-md text-xs font-bold shadow-2xs">
            <Wallet className="w-3.5 h-3.5 text-amber-600" />
            <span>صندوق</span>
          </span>
        );
      case 'vault':
        return (
          <span className="inline-flex items-center gap-1 bg-purple-50 text-purple-900 border border-purple-300 px-3 py-1 rounded-md text-xs font-bold shadow-2xs">
            <Vault className="w-3.5 h-3.5 text-purple-700" />
            <span>خزنة</span>
          </span>
        );
      case 'bank':
        return (
          <span className="inline-flex items-center gap-1 bg-emerald-50 text-emerald-800 border border-emerald-300 px-3 py-1 rounded-md text-xs font-bold shadow-2xs">
            <Building2 className="w-3.5 h-3.5 text-emerald-600" />
            <span>بنك</span>
          </span>
        );
      case 'client':
        return (
          <span className="inline-flex items-center gap-1 bg-blue-50 text-blue-800 border border-blue-300 px-3 py-1 rounded-md text-xs font-bold shadow-2xs">
            <Users className="w-3.5 h-3.5 text-blue-600" />
            <span>عميل</span>
          </span>
        );
      case 'expenses':
        return (
          <span className="inline-flex items-center gap-1 bg-rose-50 text-rose-800 border border-rose-300 px-3 py-1 rounded-md text-xs font-bold shadow-2xs">
            <TrendingDown className="w-3.5 h-3.5 text-rose-600" />
            <span>مصروفات</span>
          </span>
        );
      case 'revenues':
        return (
          <span className="inline-flex items-center gap-1 bg-teal-50 text-teal-800 border border-teal-300 px-3 py-1 rounded-md text-xs font-bold shadow-2xs">
            <TrendingUp className="w-3.5 h-3.5 text-teal-600" />
            <span>ايرادات</span>
          </span>
        );
      case 'supplier':
        return (
          <span className="inline-flex items-center gap-1 bg-slate-100 text-slate-800 border border-slate-300 px-3 py-1 rounded-md text-xs font-bold shadow-2xs">
            <span>مورد</span>
          </span>
        );
      case 'temporary':
        return (
          <span className={`inline-flex items-center gap-1 px-3 py-1 rounded-md text-xs font-bold shadow-2xs border ${
            isSystem
              ? 'bg-[#102027] text-[#2ee6d5] border-[#008e86]/60'
              : 'bg-amber-50 text-amber-800 border-amber-300'
          }`}>
            <span>{isSystem ? 'حساب نظام' : 'حساب مؤقت'}</span>
          </span>
        );
      default:
        return (
          <span className="bg-slate-100 text-slate-800 px-3 py-1 rounded-md text-xs font-bold">
            {accType}
          </span>
        );
    }
  };

  return (
    <div className="w-full flex-1 flex flex-col items-center justify-center min-h-0 text-[#071115]" dir="rtl">
      <div className="fin-window w-full max-w-[1160px] max-h-[calc(100dvh-76px)] mx-auto my-auto flex flex-col overflow-hidden">

      {/* 1. TOP HEADER 3D */}
      <div className="fin-window-header px-5 py-3 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3">
          <div className="fin-header-badge w-9 h-9 rounded-xl flex items-center justify-center shrink-0">
            <FolderTree className="w-5 h-5 stroke-[2.4]" />
          </div>
          <div>
            <h1 className="text-base font-black tracking-tight text-white flex items-center gap-2">
              <span>دليل الحسابات والمجموعات المالية</span>
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {onClose && (
            <button
              onClick={onClose}
              className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer border border-white/15"
              title="إغلاق والعودة للرئيسية (ESC)"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* جسم النافذة الفضي القابل للتمرير */}
      <div className="p-3.5 sm:p-4 space-y-3 bg-[#e5ebef] flex-1 min-h-0 overflow-y-auto">

      {/* 2. شريط البحث والتصفية السريعة */}
      <div className="fin-panel p-3.5 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
        <div className="relative flex-1 flex items-center">
          <button 
            type="button"
            className="fin-btn-dark w-10 h-9 flex items-center justify-center rounded-r-xl cursor-pointer shrink-0"
            title="بحث"
          >
            <Search className="w-4 h-4 text-[#2ee6d5]" />
          </button>
          <input
            type="text"
            placeholder="بحث برقم الحساب، اسم الحساب، أو نوع الحساب..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="flex-1 h-9 px-3 bg-[#fffef0] border border-slate-300 border-r-0 rounded-l-xl text-xs sm:text-sm font-semibold text-slate-800 focus:outline-none focus:border-[#1b3a4b] shadow-inner"
          />
          {searchTerm && (
            <button
              onClick={() => setSearchTerm('')}
              className="absolute left-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* فلاتر النوع السريعة تشمل الخزنة */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 text-xs font-bold text-slate-600 shrink-0">
          <button
            onClick={() => setTypeFilter('all')}
            className={`px-3 py-1.5 rounded-xl transition-colors cursor-pointer whitespace-nowrap ${
              typeFilter === 'all' ? 'bg-[#1b3a4b] text-white border border-amber-400/30 shadow-2xs' : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
            }`}
          >
            الكل ({accounts.length})
          </button>
          <button
            onClick={() => setTypeFilter('cash_box')}
            className={`px-3 py-1.5 rounded-xl transition-colors cursor-pointer whitespace-nowrap ${
              typeFilter === 'cash_box' ? 'bg-[#1b3a4b] text-white border border-amber-400/30 shadow-2xs' : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
            }`}
          >
            صندوق ({accounts.filter(a => a.type === 'cash_box').length})
          </button>
          <button
            onClick={() => setTypeFilter('vault')}
            className={`px-3 py-1.5 rounded-xl transition-colors cursor-pointer whitespace-nowrap ${
              typeFilter === 'vault' ? 'bg-purple-700 text-white shadow-2xs' : 'bg-purple-50 hover:bg-purple-100 text-purple-900 border border-purple-200'
            }`}
          >
            🏛️ خزنة ({accounts.filter(a => a.type === 'vault').length})
          </button>
          <button
            onClick={() => setTypeFilter('bank')}
            className={`px-3 py-1.5 rounded-xl transition-colors cursor-pointer whitespace-nowrap ${
              typeFilter === 'bank' ? 'bg-[#1b3a4b] text-white border border-amber-400/30 shadow-2xs' : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
            }`}
          >
            بنك
          </button>
          <button
            onClick={() => setTypeFilter('client')}
            className={`px-3 py-1.5 rounded-xl transition-colors cursor-pointer whitespace-nowrap ${
              typeFilter === 'client' ? 'bg-[#1b3a4b] text-white border border-amber-400/30 shadow-2xs' : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
            }`}
          >
            عميل
          </button>
          <button
            onClick={() => setTypeFilter('expenses')}
            className={`px-3 py-1.5 rounded-xl transition-colors cursor-pointer whitespace-nowrap ${
              typeFilter === 'expenses' ? 'bg-[#1b3a4b] text-white border border-amber-400/30 shadow-2xs' : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
            }`}
          >
            مصروفات
          </button>
          <button
            onClick={() => setTypeFilter('revenues')}
            className={`px-3 py-1.5 rounded-xl transition-colors cursor-pointer whitespace-nowrap ${
              typeFilter === 'revenues' ? 'bg-[#1b3a4b] text-white border border-amber-400/30 shadow-2xs' : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
            }`}
          >
            ايرادات
          </button>
          {accounts.some(a => a.isLocked) && (
            <button
              onClick={() => setTypeFilter('locked')}
              className={`px-3 py-1.5 rounded-xl transition-colors cursor-pointer whitespace-nowrap ${
                typeFilter === 'locked' ? 'bg-amber-600 text-white shadow-2xs' : 'bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200'
              }`}
            >
              🔒 مقفلة ({accounts.filter(a => a.isLocked).length})
            </button>
          )}
        </div>
      </div>

      {/* 3. شريط عمليات الدليل */}
      <div className="fin-panel px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-xs font-mono bg-white px-2.5 py-1 rounded-lg border border-[#b0bcc6] text-[#071115] font-bold">
            عدد الحسابات المعروضة: {filteredAccounts.length}
          </span>
          {accounts.length > 0 && onClearAllAccounts && canDeleteAccount && (
            <button
              onClick={() => setShowClearAllModal(true)}
              className="fin-btn-danger text-xs px-2.5 py-1 rounded-lg flex items-center gap-1 cursor-pointer"
              title="مسح جميع الحسابات"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>مسح الكل</span>
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onNavigateToBankAccounts && (
            <button
              type="button"
              onClick={onNavigateToBankAccounts}
              className="fin-btn-emerald inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs cursor-pointer"
              title="إدارة بيانات وعناوين الوكلاء (حسابات البنوك)"
            >
              <Building2 className="w-3.5 h-3.5" />
              <span>إدارة الوكلاء</span>
            </button>
          )}

          {canPrintAccounts && (
            <button
              type="button"
              onClick={() => window.print()}
              className="fin-btn-silver inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs cursor-pointer"
              title="طباعة دليل الحسابات (F6)"
            >
              <Printer className="w-3.5 h-3.5 text-[#102027]" />
              <span>طباعة .F6</span>
            </button>
          )}

          {canCreateAccount && (
            <button
              onClick={openSweepModal}
              className="fin-btn-dark inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs cursor-pointer"
              title="تصفير الصندوق وتوريد النقدية إلى الخزنة (الصندوق دائن • الخزنة مدين)"
            >
              <Vault className="w-3.5 h-3.5 text-[#2ee6d5]" />
              <span>تصفير وتوريد للخزنة</span>
            </button>
          )}

          {canCreateAccount && (
            <button
              onClick={openAddModal}
              className="fin-btn-gold inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>إضافة حساب .F2</span>
            </button>
          )}
        </div>
      </div>

      {/* 4. ترويسة الأعمدة الأربعة + قائمة الصفوف */}
      <div className="fin-panel overflow-hidden">
      <div className="fin-section-head px-4 py-2.5 text-xs font-bold grid grid-cols-12 gap-3 items-center select-none">
        <div className="col-span-2 sm:col-span-2 text-right flex items-center gap-1.5">
          <span className="bg-[#2ee6d5] text-[#071115] rounded-md px-2 py-0.5 text-[11px] font-mono font-black">ت</span>
          <span>رقم الحساب</span>
        </div>
        <div className="col-span-5 sm:col-span-5 text-right">
          <span>اسم الحساب</span>
        </div>
        <div className="col-span-3 sm:col-span-3 text-center sm:text-right">
          <span>نوع الحساب</span>
        </div>
        <div className="col-span-2 sm:col-span-2 text-left sm:text-center pl-1">
          <span>الإجراءات</span>
        </div>
      </div>

      {/* 4. قائمة صفوف الحسابات */}
      <div className="bg-[#f4f6f9] p-2 sm:p-3 space-y-2 min-h-[240px]">
        {filteredAccounts.length === 0 ? (
          <div className="bg-white rounded-lg border border-dashed border-slate-300 p-10 text-center text-slate-500 space-y-4 my-2">
            <div className="w-14 h-14 bg-amber-50 border border-amber-200 rounded-full flex items-center justify-center mx-auto text-[#1b3a4b]">
              <FolderTree className="w-7 h-7" />
            </div>
            <div>
              <p className="text-base font-bold text-slate-800">الدليل فارغ ولا توجد حسابات حالياً</p>
              <p className="text-xs text-slate-500 mt-1">
                يمكنك البدء بإضافة حساباتك الجديدة (صندوق، خزنة، بنك، عميل، مصروفات، ايرادات) مباشرة
              </p>
            </div>
            <button
              onClick={openAddModal}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#1b3a4b] hover:bg-[#142238] text-white border border-amber-400/30 rounded-lg text-sm font-bold transition-all shadow-sm cursor-pointer"
            >
              <Plus className="w-4 h-4 stroke-[3] text-amber-300" />
              <span>إضافة حساب جديد الآن</span>
            </button>
          </div>
        ) : (
          filteredAccounts.map((acc, index) => {
            const rowNumber = acc.code || String(index + 1);

            return (
              <div
                key={acc.id}
                className={`bg-white rounded-md border transition-all duration-150 p-2.5 grid grid-cols-12 gap-3 items-center shadow-2xs hover:shadow-xs hover:border-slate-400 ${
                  acc.isLocked ? 'border-amber-300 bg-amber-50/20' : 'border-slate-300'
                }`}
              >
                {/* 1. عمود: عدد الحسابات (رقم الحساب / التسلسل) - من اليمين */}
                <div className="col-span-2 sm:col-span-2 flex items-center gap-2 text-right">
                  <div className="bg-[#f0fcfa] border border-[#e5dfc5] text-slate-800 font-bold text-xs sm:text-sm font-mono px-2.5 py-1 rounded min-w-[36px] text-center shadow-2xs shrink-0 select-text">
                    {rowNumber}
                  </div>
                  <span className="text-[11px] text-slate-500 font-mono hidden sm:inline">
                    #{index + 1}
                  </span>
                </div>

                {/* 2. عمود: اسم الحساب (بدون رصيد وبدون عملة) */}
                <div className="col-span-5 sm:col-span-5 flex items-center gap-2 text-right overflow-hidden">
                  <span className="font-bold text-slate-900 text-sm sm:text-base truncate select-text">
                    {acc.name}
                  </span>
                  {acc.type === 'cash_box' && acc.linkedVaultId && (
                    <span className="hidden md:inline-flex items-center gap-1 bg-purple-50 text-purple-800 border border-purple-200 px-1.5 py-0.5 rounded text-[10px] font-bold shrink-0">
                      <Vault className="w-3 h-3 text-purple-600" />
                      <span>مرتبط بخزنة</span>
                    </span>
                  )}
                  {acc.isLocked && (
                    <span className="inline-flex items-center gap-1 bg-amber-100 text-amber-900 border border-amber-300 px-1.5 py-0.5 rounded text-[10px] font-bold shrink-0">
                      <Lock className="w-3 h-3 text-amber-700" />
                      <span>مقفل</span>
                    </span>
                  )}
                </div>

                {/* 3. عمود: نوع الحساب */}
                <div className="col-span-3 sm:col-span-3 flex items-center justify-start">
                  {getTypeBadge(acc.type, Boolean(acc.isSystem || acc.id === 'sys_unpaid_incoming' || acc.systemType === 'unpaid_incoming'))}
                </div>

                {/* 4. عمود: الاجرائات (أزرار: حذف - قفل - تعديل وبدون +) - من اليسار */}
                <div className="col-span-2 sm:col-span-2 flex items-center justify-end sm:justify-center gap-1.5 shrink-0">
                  {!(acc.isSystem || acc.id === 'sys_unpaid_incoming' || acc.systemType === 'unpaid_incoming') ? (
                    <>
                      {/* زر التعديل (أخضر زمردي) */}
                      {canEditAccount && (
                        <button
                          onClick={() => openEditModal(acc)}
                          className="w-8 h-8 bg-[#ebfbee] hover:bg-[#d3f9d8] text-[#2b8a3e] border border-[#b2f2bb] rounded flex items-center justify-center transition-colors shadow-2xs cursor-pointer"
                          title="تعديل بيانات الحساب"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                      )}

                      {/* زر القفل (أصفر/رمادي لتبديل حالة قفل الحساب) */}
                      {canEditAccount && (
                        <button
                          onClick={() => onToggleLockAccount && onToggleLockAccount(acc.id)}
                          className={`w-8 h-8 rounded flex items-center justify-center transition-colors shadow-2xs cursor-pointer border ${
                            acc.isLocked
                              ? 'bg-[#fff8e6] hover:bg-[#ffecb3] text-[#b78103] border-[#ffe082]'
                              : 'bg-slate-50 hover:bg-slate-100 text-slate-600 border-slate-300'
                          }`}
                          title={acc.isLocked ? 'الحساب مقفل - انقر لفك القفل' : 'قفل الحساب'}
                        >
                          {acc.isLocked ? <Lock className="w-4 h-4 text-amber-700" /> : <Unlock className="w-4 h-4" />}
                        </button>
                      )}

                      {/* زر الحذف (أحمر نبيذي) */}
                      {canDeleteAccount && (
                        <button
                          onClick={() => setAccountToDelete(acc)}
                          className="w-8 h-8 bg-[#fdf2f2] hover:bg-[#fae1e3] text-[#b02a37] border border-[#f5c6cb] rounded flex items-center justify-center transition-colors shadow-2xs cursor-pointer"
                          title="حذف الحساب"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </>
                  ) : (
                    <span className="text-[10px] font-bold text-slate-500 bg-slate-100 border border-slate-200 px-2 py-1 rounded">
                      تلقائي
                    </span>
                  )}

                </div>

              </div>
            );
          })
        )}
      </div>
      </div>

      </div>

      </div>

      {/* 5. نافذة إنشاء / تعديل الحساب المحاسبي */}
      {isModalOpen && (
        <div 
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs" 
          dir="rtl"
          onKeyDown={(e) => {
            if (e.key === 'Escape') closeAccountModal();
          }}
        >
          <div className="fin-window max-w-xl w-full overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            
            {/* ترويسة النافذة بالنسق الموحد */}
            <div className="fin-window-header px-5 py-3.5 flex items-center justify-between select-none">
              <div className="flex items-center gap-2.5">
                <div className="fin-header-badge w-8 h-8 rounded-lg flex items-center justify-center">
                  <Building2 className="w-4 h-4" />
                </div>
                <span className="font-black text-sm text-white">
                  {editingAccountId ? 'تعديل بيانات الحساب' : 'إنشاء حساب جديد'}
                </span>
              </div>
              <button 
                type="button"
                onClick={closeAccountModal} 
                className="p-1 rounded-xl text-white/80 hover:text-white hover:bg-white/15 cursor-pointer transition-colors"
                title="إغلاق (ESC)"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveAccount} className="flex flex-col">
              <div className="p-5 space-y-3.5 text-xs bg-[#e5ebef] max-h-[75vh] overflow-y-auto">
              
              {/* الصف الأول: رقم الحساب + اسم الحساب */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-1">
                  <label className="block text-slate-700 font-bold mb-1">
                    رقم الحساب *
                  </label>
                  <input
                    type="text"
                    required
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded font-mono font-bold text-center text-sm text-slate-900 focus:outline-none focus:border-[#1b3a4b] focus:ring-1 focus:ring-[#1b3a4b]"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-slate-700 font-bold mb-1">
                    اسم الحساب *
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded font-bold text-sm text-slate-900 focus:outline-none focus:border-[#1b3a4b] focus:ring-1 focus:ring-[#1b3a4b]"
                  />
                </div>
              </div>

              {/* الصف الثاني: نوع الحساب + الخزنة المرتبطة في حال كان صندوق */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-bold mb-1">
                    نوع الحساب *
                  </label>
                  <select
                    value={type}
                    onChange={(e) => setType(e.target.value as AccountType)}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded font-bold text-xs text-slate-900 focus:outline-none focus:border-[#1b3a4b] focus:ring-1 focus:ring-[#1b3a4b]"
                  >
                    <option value="cash_box">صندوق</option>
                    <option value="vault">خزنة</option>
                    <option value="bank">بنك</option>
                    <option value="client">عميل</option>
                    <option value="expenses">مصروفات</option>
                    <option value="revenues">ايرادات</option>
                  </select>
                </div>

                {type === 'cash_box' ? (
                  <div>
                    <label className="block text-slate-700 font-bold mb-1">
                      الخزنة المرتبطة
                    </label>
                    <select
                      value={linkedVaultId}
                      onChange={(e) => setLinkedVaultId(e.target.value)}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded font-bold text-xs text-slate-900 focus:outline-none focus:border-[#1b3a4b] focus:ring-1 focus:ring-[#1b3a4b]"
                    >
                      <option value="">-- بدون ربط --</option>
                      {availableVaults.map(v => (
                        <option key={v.id} value={v.id}>
                          {v.name} ({v.code || '-'})
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div>
                    <label className="block text-slate-700 font-bold mb-1">
                      المدينة
                    </label>
                    <input
                      type="text"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded font-bold text-xs text-slate-900 focus:outline-none focus:border-[#1b3a4b] focus:ring-1 focus:ring-[#1b3a4b]"
                    />
                  </div>
                )}
              </div>

              {/* في حال كان بنك، نعرض عنوان البنك ورقم الهاتف */}
              {type === 'bank' && (
                <>
                  <div>
                    <label className="block text-slate-700 font-bold mb-1">
                      عنوان البنك *
                    </label>
                    <input
                      type="text"
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded font-bold text-xs text-slate-900 focus:outline-none focus:border-[#1b3a4b] focus:ring-1 focus:ring-[#1b3a4b]"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-700 font-bold mb-1">
                      رقم الهاتف *
                    </label>
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded font-mono text-xs text-slate-900 focus:outline-none focus:border-[#1b3a4b] focus:ring-1 focus:ring-[#1b3a4b]"
                    />
                  </div>
                </>
              )}

              {/* في حال كان صندوق، نعرض المدينة ورقم الهاتف في صف مستقل */}
              {type === 'cash_box' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-700 font-bold mb-1">
                      المدينة
                    </label>
                    <input
                      type="text"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded font-bold text-xs text-slate-900 focus:outline-none focus:border-[#1b3a4b] focus:ring-1 focus:ring-[#1b3a4b]"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-700 font-bold mb-1">
                      رقم الهاتف
                    </label>
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded font-mono text-xs text-slate-900 focus:outline-none focus:border-[#1b3a4b] focus:ring-1 focus:ring-[#1b3a4b]"
                    />
                  </div>
                </div>
              )}

              {/* إذا لم يكن صندوق ولا بنك، نعرض رقم الهاتف هنا */}
              {type !== 'cash_box' && type !== 'bank' && (
                <div>
                  <label className="block text-slate-700 font-bold mb-1">
                    رقم الهاتف
                  </label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded font-mono text-xs text-slate-900 focus:outline-none focus:border-[#1b3a4b] focus:ring-1 focus:ring-[#1b3a4b]"
                  />
                </div>
              )}

              {/* جدول العملات حسب العملات المفعلة بالبرنامج */}
              <div>
                <label className="block text-slate-700 font-bold mb-1.5">
                  العملات
                </label>
                <div className="fin-panel overflow-hidden border border-slate-300 rounded-xl max-h-44 overflow-y-auto">
                  <table className="fin-table w-full text-xs text-right border-collapse">
                    <thead className="sticky top-0 h-8 bg-[#102027] text-white">
                      <tr>
                        <th className="px-3 py-1.5 text-center w-12">تحديد</th>
                        <th className="px-3 py-1.5">العملة</th>
                        <th className="px-3 py-1.5 text-center">الرمز</th>
                        <th className="px-3 py-1.5 text-center">الحالة</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 bg-white">
                      {activeProgramCurrencies.map((curr) => {
                        const isChecked = selectedCurrencies.includes(curr.code);
                        return (
                          <tr
                            key={curr.code}
                            onClick={() => toggleCurrency(curr.code)}
                            className={`cursor-pointer transition-colors ${
                              isChecked ? 'bg-emerald-50/70' : 'hover:bg-slate-50'
                            }`}
                          >
                            <td className="px-3 py-1.5 text-center" onClick={(e) => e.stopPropagation()}>
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => toggleCurrency(curr.code)}
                                className="w-4 h-4 accent-emerald-600 rounded cursor-pointer"
                              />
                            </td>
                            <td className="px-3 py-1.5 font-bold text-[#071115]">
                              <span className="inline-flex items-center gap-1.5">
                                <span>{curr.flag}</span>
                                <span>{curr.nameAr}</span>
                              </span>
                            </td>
                            <td className="px-3 py-1.5 text-center font-mono font-bold text-slate-700">
                              {curr.code}
                            </td>
                            <td className="px-3 py-1.5 text-center">
                              <span
                                className={`inline-block px-2 py-0.5 rounded text-[10px] font-black ${
                                  isChecked
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : 'bg-slate-100 text-slate-500'
                                }`}
                              >
                                {isChecked ? 'مفعل' : 'غير محدد'}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* ملاحظات */}
              <div>
                <label className="block text-slate-700 font-bold mb-1">
                  ملاحظات
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded text-xs text-slate-900 focus:outline-none focus:border-[#1b3a4b] focus:ring-1 focus:ring-[#1b3a4b]"
                />
              </div>

              {/* خيار تجميد الحساب */}
              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="lockAccountCheckbox"
                  checked={isLocked}
                  onChange={(e) => setIsLocked(e.target.checked)}
                  className="w-4 h-4 text-[#1b3a4b] rounded border-slate-300 focus:ring-[#1b3a4b] cursor-pointer"
                />
                <label htmlFor="lockAccountCheckbox" className="text-xs font-bold text-slate-700 cursor-pointer select-none">
                  قفل الحساب
                </label>
              </div>
              </div>

              {/* أزرار حفظ، جديد، إلغاء فقط */}
              <div className="fin-footer-bar no-print px-4 py-2.5 flex flex-wrap items-center justify-start gap-2.5 shrink-0">
                <button
                  type="submit"
                  data-enter-submit="true"
                  className="fin-btn-gold h-9 px-5 rounded-lg text-xs font-black flex items-center gap-1.5 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5 text-[#071115]" />
                  <span>{editingAccountId ? 'حفظ التعديل' : 'حفظ'}</span>
                </button>

                <button
                  type="button"
                  onClick={resetAccountModalFields}
                  className="fin-btn-silver h-9 px-5 rounded-lg text-xs font-black flex items-center gap-1.5 cursor-pointer"
                >
                  <FilePlus2 className="w-3.5 h-3.5 text-[#102027]" />
                  <span>جديد</span>
                </button>

                <button
                  type="button"
                  onClick={closeAccountModal}
                  className="fin-btn-danger h-9 px-5 rounded-lg text-xs font-black flex items-center gap-1.5 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>إلغاء</span>
                </button>
              </div>

            </form>
          </div>
        </div>
      )}

      {/* 6. نافذة تصفير الصندوق وتوريد النقد إلى الخزنة */}
      {isSweepModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-xs overflow-y-auto" dir="rtl">
          <div className="bg-white rounded-xl max-w-lg w-full shadow-2xl border-2 border-purple-400 overflow-hidden my-6 animate-in fade-in zoom-in-95 duration-150">
            
            {/* رأس النافذة */}
            <div className="bg-gradient-to-r from-purple-800 via-purple-700 to-indigo-800 text-white px-5 py-3.5 flex items-center justify-between shadow-sm">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-white/15 flex items-center justify-center border border-white/20">
                  <Vault className="w-5 h-5 text-purple-200" />
                </div>
                <div>
                  <h3 className="font-bold text-base">تصفير الصندوق وتوريد النقد إلى الخزنة</h3>
                </div>
              </div>
              <button 
                onClick={closeSweepModal} 
                className="p-1 rounded text-white/80 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {sweepSuccessMessage ? (
              <div className="p-8 text-center space-y-3">
                <div className="w-14 h-14 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-8 h-8" />
                </div>
                <h4 className="text-base font-bold text-slate-900">تم ترحيل القيد بنجاح!</h4>
                <p className="text-xs text-slate-600 font-medium">{sweepSuccessMessage}</p>
              </div>
            ) : (
              <form onSubmit={handleConfirmSweep} className="p-5 space-y-4 text-xs">
                {sweepErrorMessage && (
                  <div className="p-2.5 bg-rose-50 border border-rose-300 text-rose-800 rounded-xl flex items-center justify-between gap-2 font-bold">
                    <span>{sweepErrorMessage}</span>
                    <button type="button" onClick={() => setSweepErrorMessage(null)} className="text-rose-600 hover:text-rose-900">
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
                
                {/* تنبيه إذا لم تكن هناك خزائن مضافة بعد */}
                {availableVaults.length === 0 ? (
                  <div className="bg-amber-50 border border-amber-300 p-4 rounded-xl text-amber-900 space-y-2 text-center">
                    <AlertTriangle className="w-6 h-6 text-amber-600 mx-auto" />
                    <p className="font-bold text-sm">لا توجد حسابات من نوع "خزنة" حالياً في الدليل</p>
                    <p className="text-xs text-amber-800">
                      يرجى أولاً إنشاء حساب جديد وتحديد نوعه كـ <strong>خزنة</strong> (مثل: الخزنة المركزية، أو خزنة الإدارة) لتتمكن من تصفير الصناديق إليها.
                    </p>
                    <div className="pt-2">
                      <button
                        type="button"
                        onClick={() => {
                          setIsSweepModalOpen(false);
                          openAddModal();
                          setType('vault');
                          setName('الخزنة المركزية');
                        }}
                        className="px-4 py-2 bg-purple-700 hover:bg-purple-800 text-white rounded-lg font-bold text-xs cursor-pointer shadow-sm"
                      >
                        إضافة "الخزنة المركزية" الآن
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    {/* اختيار الصندوق المراد تصفيره */}
                    <div>
                      <label className="block text-slate-800 font-bold mb-1 flex items-center justify-between">
                        <span className="flex items-center gap-1.5">
                          <Wallet className="w-4 h-4 text-amber-600" />
                          <span>الصندوق المسلّم (الطرف الدائن - ينقص رصيده):</span>
                        </span>
                        {selectedSweepCashBox && (
                          <span className="text-[11px] font-mono font-bold text-slate-600">
                            الرصيد: {selectedSweepCashBox.balanceUSD.toLocaleString()} $ | {selectedSweepCashBox.balanceIQD.toLocaleString()} د.ع
                          </span>
                        )}
                      </label>
                      <select
                        value={sweepCashBoxId}
                        onChange={(e) => handleSweepCashBoxChange(e.target.value)}
                        required
                        className="w-full px-3 py-2 bg-[#fffef0] border border-slate-300 rounded-lg font-bold text-slate-900 text-xs focus:outline-none focus:border-purple-600"
                      >
                        {availableCashBoxes.length === 0 && (
                          <option value="">لا توجد صناديق مضافة</option>
                        )}
                        {availableCashBoxes.map(b => (
                          <option key={b.id} value={b.id}>
                            {b.name} (رقم: {b.code || '-'}) [رصيده: {b.balanceUSD.toLocaleString()} $ / {b.balanceIQD.toLocaleString()} د.ع]
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* سهم الانتقال البصري */}
                    <div className="flex items-center justify-center py-0.5">
                      <div className="w-8 h-8 rounded-full bg-purple-100 text-purple-700 flex items-center justify-center border border-purple-300 shadow-2xs">
                        <ArrowRightLeft className="w-4 h-4" />
                      </div>
                    </div>

                    {/* اختيار الخزنة المستلمة */}
                    <div>
                      <label className="block text-slate-800 font-bold mb-1 flex items-center justify-between">
                        <span className="flex items-center gap-1.5">
                          <Vault className="w-4 h-4 text-purple-700" />
                          <span>الخزنة المستلمة (الطرف المدين - يزيد رصيدها):</span>
                        </span>
                        {selectedSweepVault && (
                          <span className="text-[11px] font-mono font-bold text-purple-800">
                            الرصيد: {selectedSweepVault.balanceUSD.toLocaleString()} $ | {selectedSweepVault.balanceIQD.toLocaleString()} د.ع
                          </span>
                        )}
                      </label>
                      <select
                        value={sweepVaultId}
                        onChange={(e) => setSweepVaultId(e.target.value)}
                        required
                        className="w-full px-3 py-2 bg-[#fffef0] border border-purple-300 rounded-lg font-bold text-slate-900 text-xs focus:outline-none focus:border-purple-600"
                      >
                        {availableVaults.map(v => (
                          <option key={v.id} value={v.id}>
                            {v.name} (رقم: {v.code || '-'}) [رصيده: {v.balanceUSD.toLocaleString()} $ / {v.balanceIQD.toLocaleString()} د.ع]
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* نوع العملة والمبلغ وزر تصفير كامل الرصيد */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                      <div>
                        <label className="block text-slate-700 font-bold mb-1">العملة</label>
                        <select
                          value={sweepCurrency}
                          onChange={(e) => setSweepCurrency(e.target.value as CurrencyCode)}
                          className="w-full px-3 py-2 bg-[#fffef0] border border-slate-300 rounded-lg font-bold text-slate-900 text-xs"
                        >
                          <option value="USD">دولار أمريكي ($)</option>
                          <option value="IQD">دينار عراقي (د.ع)</option>
                          <option value="EUR">يورو (€)</option>
                          <option value="TRY">ليرة تركية (TL)</option>
                          <option value="AED">درهم إماراتي (AED)</option>
                        </select>
                      </div>

                      <div className="sm:col-span-2">
                        <div className="flex items-center justify-between mb-1">
                          <label className="text-slate-700 font-bold">المبلغ المراد ترحيله *</label>
                          <button
                            type="button"
                            onClick={handleFillFullBalance}
                            className="text-[11px] text-purple-700 hover:text-purple-900 bg-purple-50 hover:bg-purple-100 border border-purple-200 px-2 py-0.5 rounded font-bold cursor-pointer transition-colors"
                          >
                            تصفير كامل رصيد الصندوق
                          </button>
                        </div>
                        <div className="relative">
                          <input
                            type="text"
                            inputMode="decimal"
                            required
                            value={sweepAmountStr}
                            onChange={(e) => setSweepAmountStr(formatAmountWithCommas(e.target.value))}
                            placeholder="مثال: 1,000"
                            className="w-full px-3 py-2 bg-[#fffef0] border border-slate-300 rounded-lg font-mono font-bold text-sm text-slate-900 focus:outline-none focus:border-purple-600 shadow-inner"
                          />
                          <span className="absolute left-3 top-1/2 -translate-y-1/2 font-bold text-xs text-slate-500 font-mono">
                            {sweepCurrency}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* البطاقة الإيضاحية للقيد المحاسبي المولد كما طلبه المستخدم بالتمام */}
                    <div className="bg-[#102938] text-white p-3.5 rounded-xl border border-[#1b3a4b] space-y-2 shadow-inner">
                      <div className="flex items-center justify-between border-b border-slate-700/80 pb-1.5">
                        <span className="text-[11px] font-bold text-amber-300 flex items-center gap-1">
                          <Coins className="w-3.5 h-3.5" />
                          <span>القيد المحاسبي المزدوج الناتج عن هذه العملية:</span>
                        </span>
                        <span className="text-[10px] font-mono text-slate-300">قيد يومية معتمد</span>
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-xs">
                        {/* الطرف المدين (أحمر) */}
                        <div className="bg-rose-950/40 p-2 rounded-lg border border-rose-700/50">
                          <span className="block text-[10px] font-bold text-rose-400">الطرف المدين (Debit) 🔴</span>
                          <span className="font-bold text-slate-100 block truncate">
                            {selectedSweepVault ? selectedSweepVault.name : 'الخزنة'}
                          </span>
                          <span className="text-[11px] text-rose-200 font-mono">
                            +{parseFormattedNumber(sweepAmountStr).toLocaleString()} {sweepCurrency}
                          </span>
                          <p className="text-[9px] text-slate-400 mt-0.5">استلام النقدية في الخزنة</p>
                        </div>

                        {/* الطرف الدائن (أخضر) */}
                        <div className="bg-emerald-950/40 p-2 rounded-lg border border-emerald-700/50">
                          <span className="block text-[10px] font-bold text-emerald-400">الطرف الدائن (Credit) 🟢</span>
                          <span className="font-bold text-slate-100 block truncate">
                            {selectedSweepCashBox ? selectedSweepCashBox.name : 'الصندوق'}
                          </span>
                          <span className="text-[11px] text-emerald-200 font-mono">
                            -{parseFormattedNumber(sweepAmountStr).toLocaleString()} {sweepCurrency}
                          </span>
                          <p className="text-[9px] text-slate-400 mt-0.5">تصفير ونقصان نقدية الصندوق</p>
                        </div>
                      </div>
                    </div>

                    {/* الأزرار */}
                    <div className="pt-2 flex justify-end gap-2 border-t border-slate-200">
                      <button
                        type="button"
                        onClick={closeSweepModal}
                        className="px-4 py-2 text-slate-600 hover:text-slate-800 font-bold cursor-pointer"
                      >
                        إلغاء
                      </button>
                      <button
                        type="submit"
                        disabled={!selectedSweepCashBox || !selectedSweepVault}
                        className="px-5 py-2 rounded-lg bg-purple-700 hover:bg-purple-800 text-white font-bold text-xs shadow-sm transition-all cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                      >
                        <Vault className="w-3.5 h-3.5" />
                        <span>تأكيد القيد وتصفير الصندوق</span>
                      </button>
                    </div>
                  </>
                )}

              </form>
            )}

          </div>
        </div>
      )}

      {/* 7. نافذة تأكيد حذف الحساب */}
      {accountToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-xs" dir="rtl">
          <div className="bg-white rounded-xl max-w-sm w-full shadow-2xl border border-slate-300 p-5 space-y-4">
            <div className="flex items-center gap-3 text-rose-600">
              <div className="w-10 h-10 rounded-full bg-rose-100 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5 text-rose-600" />
              </div>
              <div>
                <h3 className="font-bold text-sm text-slate-900">تأكيد حذف الحساب المحاسبي</h3>
                <p className="text-[11px] text-slate-500">هذا الإجراء لا يمكن التراجع عنه</p>
              </div>
            </div>

            <div className="bg-slate-50 p-3 rounded-lg border border-slate-200 text-xs space-y-1">
              <div className="flex justify-between font-bold text-slate-800">
                <span>اسم الحساب:</span>
                <span>{accountToDelete.name}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>رقم الحساب:</span>
                <span className="font-mono">{accountToDelete.code || '-'}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>النوع:</span>
                <span>{getTypeLabel(accountToDelete.type)}</span>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setAccountToDelete(null)}
                className="px-3.5 py-1.5 text-xs text-slate-600 hover:text-slate-800 font-bold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={confirmDelete}
                className="px-4 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-sm transition-colors cursor-pointer"
              >
                نعم، احذف الحساب
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 8. نافذة تأكيد مسح كافة الحسابات */}
      {showClearAllModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-xs" dir="rtl">
          <div className="bg-white rounded-xl max-w-sm w-full shadow-2xl border border-slate-300 p-5 space-y-4">
            <div className="flex items-center gap-3 text-rose-600">
              <div className="w-10 h-10 rounded-full bg-rose-100 flex items-center justify-center shrink-0">
                <RotateCcw className="w-5 h-5 text-rose-600" />
              </div>
              <div>
                <h3 className="font-bold text-sm text-slate-900">مسح كافة الحسابات من الدليل</h3>
                <p className="text-[11px] text-slate-500">سيتم تفريغ دليل الحسابات بالكامل والبدء من جديد</p>
              </div>
            </div>

            <p className="text-xs text-slate-700 bg-rose-50 p-3 rounded border border-rose-200 font-medium">
              هل أنت متأكد من رغبتك في حذف جميع الحسابات ({accounts.length} حساب) من الدليل؟
            </p>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowClearAllModal(false)}
                className="px-3.5 py-1.5 text-xs text-slate-600 hover:text-slate-800 font-bold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={confirmClearAll}
                className="px-4 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-sm transition-colors cursor-pointer"
              >
                تأكيد مسح الكل
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
