import React, { useState, useMemo, useEffect, useRef } from 'react';
import { 
  X, 
  CheckCircle2, 
  Printer, 
  Building2, 
  Calendar, 
  User, 
  FileText, 
  Search, 
  HandCoins, 
  ArrowDownToLine, 
  ArrowUpFromLine, 
  ChevronDown, 
  AlertCircle,
  Wallet,
  Coins,
  History,
  Save,
  FilePlus2,
  FileEdit
} from 'lucide-react';
import { 
  TransactionRecord, 
  AccountItem, 
  CurrencyCode 
} from '../../../types';
import { SearchableSelect } from '../../common/SearchableSelect';
import { PortalDropdown } from '../../common/PortalDropdown';
import { canUserDoAction } from '../../../utils/permissions';
import { getLocalTodayIso, normalizeToIsoDate, buildEntryTimestamp } from '../../../utils/entryDate';

interface WebDepositWithdrawalScreenProps {
  isOpen?: boolean;
  isEmbedded?: boolean;
  onClose?: () => void;
  accounts: AccountItem[];
  transactions: TransactionRecord[];
  onCreateTransaction: (newTx: TransactionRecord) => void;
  onUpdateTransaction?: (updatedTx: TransactionRecord) => void;
  onViewReceipt: (tx: TransactionRecord) => void;
  companyName?: string;
  systemUser?: string;
}

export const WebDepositWithdrawalScreen: React.FC<WebDepositWithdrawalScreenProps> = ({
  isOpen = true,
  isEmbedded = false,
  onClose,
  accounts,
  transactions,
  onCreateTransaction,
  onUpdateTransaction,
  onViewReceipt,
  companyName: initialCompanyName = 'شركة الصرافة والتحويل المالي',
  systemUser: initialSystemUser = 'حيدر',
}) => {
  // دالة مساعدة لتنسيق الأرقام مع الفواصل
  const formatWithCommas = (val: string | number | undefined | null): string => {
    if (val === undefined || val === null || val === '') return '';
    const str = String(val);
    const clean = str.replace(/,/g, '').replace(/[^0-9.]/g, '');
    if (!clean) return '';
    const parts = clean.split('.');
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return parts.join('.');
  };

  const getCurrencyNameAr = (code: CurrencyCode): string => {
    switch (code) {
      case 'IQD': return 'دينار عراقي';
      case 'USD': return 'دولار أمريكي';
      case 'EUR': return 'يورو';
      case 'AED': return 'درهم إماراتي';
      case 'TRY': return 'ليرة تركية';
      case 'GBP': return 'باون استرليني';
      default: return code;
    }
  };

  // الحالة الرئيسية لحقول النموذج (مطابقة تماماً للصورة)
  const [company, setCompany] = useState(initialCompanyName);
  const [date, setDate] = useState(() => getLocalTodayIso());
  const [organizer, setOrganizer] = useState(initialSystemUser || 'حيدر');

  // العملة ونوع العملية والمبلغ
  const [currency, setCurrency] = useState<CurrencyCode>('IQD');
  const [operationType, setOperationType] = useState<'deposit' | 'withdrawal'>('deposit'); // 'deposit' = قبض (إيداع), 'withdrawal' = صرف (سحب)
  const [amountStr, setAmountStr] = useState<string>('');

  // الحساب المالي والتفاصيل
  const [accountQuery, setAccountQuery] = useState<string>('');
  const [selectedAccountId, setSelectedAccountId] = useState<string>('');
  const [isAccountDropdownOpen, setIsAccountDropdownOpen] = useState(false);
  const accountDropdownAnchorRef = useRef<HTMLDivElement>(null);
  const [details, setDetails] = useState<string>('');

  // الصندوق المالي المربوط بالحركة (اختياري)
  const [selectedCashBoxId, setSelectedCashBoxId] = useState<string>('');

  // التبويب النشط: نموذج السحب والإيداع أو الحركات اليومية
  const [activeTab, setActiveTab] = useState<'voucher' | 'history'>('voucher');
  const [historySearchQuery, setHistorySearchQuery] = useState('');
  const [historyTypeFilter, setHistoryTypeFilter] = useState<'all' | 'cash_in' | 'cash_out'>('all');
  const getTodayLocalStr = () => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  };
  const [historyFromDate, setHistoryFromDate] = useState<string>(getTodayLocalStr);
  const [historyToDate, setHistoryToDate] = useState<string>(getTodayLocalStr);
  const [selectedHistoryTxId, setSelectedHistoryTxId] = useState<string | null>(null);
  const [editingTx, setEditingTx] = useState<TransactionRecord | null>(null);

  // إشعار النجاح والتنبيهات والسند الأخير
  const [showSuccessBanner, setShowSuccessBanner] = useState(false);
  const [errorNotice, setErrorNotice] = useState<string | null>(null);
  const [lastCreatedTx, setLastCreatedTx] = useState<TransactionRecord | null>(null);
  const canCreateVoucher = canUserDoAction(null, 'deposit_withdrawal', 'create');
  const canEditVoucher = canUserDoAction(null, 'deposit_withdrawal', 'edit');
  const canPrintVoucher = canUserDoAction(null, 'deposit_withdrawal', 'print');

  // استخراج حسابات الصناديق النقدية المتاحة حصراً (الخزائن مستبعدة تماماً وفق القاعدة المحاسبية)
  const cashBoxes = useMemo(() => {
    return accounts.filter(a => a.type === 'cash_box');
  }, [accounts]);

  // تعيين الصندوق النقدي التلقائي
  useEffect(() => {
    if (cashBoxes.length > 0 && !selectedCashBoxId) {
      setSelectedCashBoxId(cashBoxes[0].id);
    }
  }, [cashBoxes, selectedCashBoxId]);

  // دالة توحيد وتطبيع النصوص العربية للبحث الدقيق عن أسماء العملاء أينما ورد الحرف
  const normalizeForSearch = (str: string) => {
    if (!str) return '';
    return str
      .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
      .replace(/\s*\(.*?\)/g, ' ')
      .replace(/[أإآء]/g, 'ا')
      .replace(/ة/g, 'ه')
      .replace(/[ىيئ]/g, 'ي')
      .replace(/ؤ/g, 'و')
      .replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d).toString())
      .replace(/[^\u0621-\u064A0-9a-zA-Z]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
  };

  // تصفية الحسابات عند البحث في حقل "اسم الحساب" (مطابقة الحرف أينما وجد في الاسم، مع استبعاد الصناديق والخزائن وحساب النظام التلقائي)
  const filteredAccounts = useMemo(() => {
    const isSelectable = (acc: AccountItem) =>
      acc.type !== 'cash_box' &&
      acc.type !== 'vault' &&
      acc.id !== 'sys_unpaid_incoming' &&
      acc.systemType !== 'unpaid_incoming';

    const q = accountQuery.trim();
    if (!q) {
      return accounts.filter(isSelectable);
    }
    const normQ = normalizeForSearch(q);
    const qDigits = q.replace(/\D/g, '');

    return accounts.filter(acc => {
      if (!isSelectable(acc)) return false;
      const normName = normalizeForSearch(acc.name);
      const normCity = normalizeForSearch(acc.city || '');
      const rawPhone = acc.phone ? acc.phone.replace(/\D/g, '') : '';

      return (
        normName.includes(normQ) ||
        (qDigits.length > 0 && rawPhone.includes(qDigits)) ||
        normCity.includes(normQ)
      );
    });
  }, [accounts, accountQuery]);

  // الحساب المختار حالياً
  const currentAccount = useMemo(() => {
    return accounts.find(a => a.id === selectedAccountId) || null;
  }, [accounts, selectedAccountId]);

  // تحديد أول حساب تلقائياً إذا كان الاستعلام يطابق
  useEffect(() => {
    if (!selectedAccountId && filteredAccounts.length > 0 && accountQuery) {
      const exact = filteredAccounts.find(a => a.name.trim() === accountQuery.trim());
      if (exact) setSelectedAccountId(exact.id);
    }
  }, [accountQuery, filteredAccounts, selectedAccountId]);

  // حساب الأرصدة قبل وبعد العملية
  const numericAmount = useMemo(() => {
    const clean = amountStr.replace(/,/g, '');
    const num = parseFloat(clean);
    return isNaN(num) ? 0 : num;
  }, [amountStr]);

  // الصندوق النقدي المختار (محصور في نوع الصندوق، والخزنة مستبعدة تماماً)
  const currentCashBox = useMemo(() => {
    if (selectedCashBoxId) {
      const found = cashBoxes.find(a => a.id === selectedCashBoxId);
      if (found) return found;
    }
    return cashBoxes[0] || null;
  }, [selectedCashBoxId, cashBoxes]);

  // تفريغ الحقول وتجهيز سند جديد
  const handleReset = () => {
    setEditingTx(null);
    setDate(getLocalTodayIso());
    setAmountStr('');
    setAccountQuery('');
    setSelectedAccountId('');
    setDetails('');
    setErrorNotice(null);
    setShowSuccessBanner(false);
    setIsAccountDropdownOpen(false);
  };

  const handleCloseWindow = () => {
    handleReset();
    if (onClose) onClose();
  };

  useEffect(() => {
    if (!isOpen && !isEmbedded) {
      handleReset();
    }
  }, [isOpen, isEmbedded]);

  // إلغاء العملية الحالية وإغلاق الشاشة أو الرجوع
  const handleCancelAction = () => {
    if (editingTx) {
      handleReset();
      setActiveTab('history');
      return;
    }
    handleCloseWindow();
  };

  // تحميل حركة من الحركات اليومية للتعديل (أصل الحركة)
  const loadVoucherIntoForm = (tx: TransactionRecord) => {
    setEditingTx(tx);
    setOperationType(tx.type === 'cash_in' ? 'deposit' : 'withdrawal');
    setCurrency(tx.currency);
    setAmountStr(formatWithCommas(tx.amount));
    const resolvedName =
      tx.accountName ||
      (tx.type === 'cash_in' ? tx.senderName : tx.receiverName) ||
      '';
    setAccountQuery(resolvedName);
    setSelectedAccountId(tx.accountId || '');
    if (tx.cashBoxId) setSelectedCashBoxId(tx.cashBoxId);
    setDate(normalizeToIsoDate(tx.createdAt));
    const rawNote = tx.notes ? tx.notes.split('|')[0].trim() : '';
    setDetails(rawNote);
    if (tx.createdBy) setOrganizer(tx.createdBy);
    setErrorNotice(null);
    setShowSuccessBanner(false);
    setActiveTab('voucher');
  };

  // تأكيد وحفظ السند
  const handleSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setErrorNotice(null);

    if (editingTx ? !canEditVoucher : !canCreateVoucher) {
      setErrorNotice(
        editingTx
          ? 'ليس لديك صلاحية تعديل سندات القبض أو الصرف'
          : 'ليس لديك صلاحية تسجيل سندات القبض أو الصرف'
      );
      return;
    }

    if (!numericAmount || numericAmount <= 0) {
      setErrorNotice('يرجى إدخال مبلغ صحيح أكبر من الصفر');
      return;
    }

    if (!accountQuery.trim()) {
      setErrorNotice('يرجى كتابة أو اختيار اسم الحساب (العميل)');
      return;
    }

    let finalAccountId = selectedAccountId;
    let finalAccountName = accountQuery.trim();

    if (currentAccount) {
      finalAccountId = currentAccount.id;
      finalAccountName = currentAccount.name;
    }

    const isDeposit = operationType === 'deposit';
    const txType = isDeposit ? 'cash_in' : 'cash_out';
    const randomCode = Math.floor(100000 + Math.random() * 900000).toString();
    const dateFormatted = buildEntryTimestamp(date, editingTx?.createdAt);

    const defaultTitle = isDeposit
      ? `سند إيداع نقدي (${finalAccountName})`
      : `سند سحب وصرف نقدي (${finalAccountName})`;

    const finalNotes = details.trim()
      ? `${details.trim()} | بواسطة: ${organizer}`
      : `حركة ${isDeposit ? 'قبض نقدي من العميل' : 'صرف نقدي للعميل'} | منظم القيد: ${organizer}`;

    const boxDisplayName = currentCashBox?.name || 'الصندوق الرئيسي (كاش)';

    if (editingTx && onUpdateTransaction) {
      const updatedTx: TransactionRecord = {
        ...editingTx,
        type: txType,
        titleAr: defaultTitle,
        senderName: isDeposit ? finalAccountName : boxDisplayName,
        receiverName: isDeposit ? boxDisplayName : finalAccountName,
        senderPhone: currentAccount?.phone || editingTx.senderPhone || '',
        receiverPhone: currentAccount?.phone || editingTx.receiverPhone || '',
        accountId: finalAccountId || undefined,
        accountName: finalAccountName,
        amount: numericAmount,
        currency,
        settlementCurrency: currency,
        settlementAmount: numericAmount,
        cashBoxId: currentCashBox?.id,
        cashBoxName: boxDisplayName,
        notes: finalNotes,
        createdBy: organizer,
        createdAt: dateFormatted,
        completedAt: dateFormatted,
      };
      onUpdateTransaction(updatedTx);
      setLastCreatedTx(updatedTx);
      setEditingTx(null);
      setAccountQuery('');
      setSelectedAccountId('');
      setAmountStr('');
      setDetails('');
      setIsAccountDropdownOpen(false);
      setShowSuccessBanner(true);
      setActiveTab('history');
      return;
    }

    const newTxRecord: TransactionRecord = {
      id: `tx-voucher-${Date.now()}`,
      code: randomCode,
      type: txType,
      titleAr: defaultTitle,
      senderName: isDeposit ? finalAccountName : boxDisplayName,
      receiverName: isDeposit ? boxDisplayName : finalAccountName,
      senderPhone: currentAccount?.phone || '',
      receiverPhone: currentAccount?.phone || '',
      accountId: finalAccountId || undefined,
      accountName: finalAccountName,
      amount: numericAmount,
      currency: currency,
      fee: 0,
      transferSettlementType: 'cash',
      settlementCurrency: currency,
      settlementAmount: numericAmount,
      cashBoxId: currentCashBox?.id,
      cashBoxName: boxDisplayName,
      status: 'completed',
      notes: finalNotes,
      createdBy: organizer,
      createdAt: dateFormatted,
      completedAt: dateFormatted,
    };

    onCreateTransaction(newTxRecord);
    setLastCreatedTx(newTxRecord);
    setShowSuccessBanner(true);

    setAccountQuery('');
    setSelectedAccountId('');
    setAmountStr('');
    setDetails('');
    setIsAccountDropdownOpen(false);
  };

  // تاريخ اليوم التلقائي لفلتر الحركات اليومية
  const todayDates = useMemo(() => {
    const now = new Date();
    const localStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const isoStr = now.toISOString().slice(0, 10);
    return { localStr, isoStr };
  }, []);

  // سجل حركات السحب والإيداع اليومية المفلتر بالتاريخ (من - إلى)
  const dailyCashHistory = useMemo(() => {
    return transactions.filter((t) => {
      if (t.type !== 'cash_in' && t.type !== 'cash_out') return false;
      const txDate = (t.createdAt || t.completedAt || '').slice(0, 10);
      if (!historyFromDate && !historyToDate) return true;
      if (!txDate) return false;
      const effectiveFrom = historyFromDate || '0000-01-01';
      const effectiveTo = historyToDate || '9999-12-31';
      if (txDate >= effectiveFrom && txDate <= effectiveTo) return true;
      if (
        todayDates.localStr >= effectiveFrom &&
        todayDates.localStr <= effectiveTo &&
        txDate === todayDates.isoStr
      ) {
        return true;
      }
      return false;
    });
  }, [transactions, historyFromDate, historyToDate, todayDates]);

  const filteredDailyHistory = useMemo(() => {
    return dailyCashHistory.filter((item) => {
      if (historyTypeFilter !== 'all' && item.type !== historyTypeFilter) return false;
      if (!historySearchQuery.trim()) return true;
      const q = historySearchQuery.trim().toLowerCase();
      return (
        item.code.toLowerCase().includes(q) ||
        (item.accountName && item.accountName.toLowerCase().includes(q)) ||
        (item.senderName && item.senderName.toLowerCase().includes(q)) ||
        (item.receiverName && item.receiverName.toLowerCase().includes(q)) ||
        (item.cashBoxName && item.cashBoxName.toLowerCase().includes(q)) ||
        (item.notes && item.notes.toLowerCase().includes(q))
      );
    });
  }, [dailyCashHistory, historyTypeFilter, historySearchQuery]);

  // دعم اختصارات لوحة المفاتيح
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!isOpen) return;

      if (e.key === 'Escape') {
        e.preventDefault();
        handleCloseWindow();
      } else if (e.key === 'F9') {
        e.preventDefault();
        if (activeTab === 'voucher') handleSubmit();
      } else if (e.key === 'F3') {
        e.preventDefault();
        if (activeTab === 'voucher') handleReset();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, activeTab, numericAmount, accountQuery, selectedAccountId, currency, operationType, organizer, company, details, editingTx]);

  if (!isOpen && !isEmbedded) return null;

  const cardContent = (
    <div 
      className={`fin-window relative w-full flex flex-col ${
        isEmbedded 
          ? 'w-full max-w-[1040px] max-h-[calc(100dvh-76px)] mx-auto my-auto' 
          : 'w-full max-w-[96vw] lg:max-w-[1040px] max-h-[92dvh] my-auto'
      }`}
      onClick={(e) => e.stopPropagation()}
    >
      {/* شريط رأس النافذة 3D */}
      <div className="fin-window-header px-5 py-3 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
        <div className="flex items-center gap-3">
          <div className="fin-header-badge w-9 h-9 rounded-xl flex items-center justify-center shrink-0">
            <HandCoins className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-black tracking-tight text-white">
              {operationType === 'deposit' ? 'إضافة قبض العملاء' : 'إضافة صرف العملاء'}
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center bg-[#13161b] p-1 rounded-xl border border-white/15 text-xs font-black">
            <button
              type="button"
              onClick={() => setOperationType('deposit')}
              className={`px-3 py-1 rounded-lg transition-all cursor-pointer flex items-center gap-1.5 ${
                operationType === 'deposit'
                  ? 'bg-gradient-to-b from-[#5ef7e8] to-[#00d2be] text-[#071115] shadow-sm'
                  : 'text-slate-300 hover:text-white hover:bg-white/10'
              }`}
            >
              <ArrowDownToLine className="w-3.5 h-3.5" />
              <span>قبض (إيداع)</span>
            </button>
            <button
              type="button"
              onClick={() => setOperationType('withdrawal')}
              className={`px-3 py-1 rounded-lg transition-all cursor-pointer flex items-center gap-1.5 ${
                operationType === 'withdrawal'
                  ? 'bg-gradient-to-b from-rose-500 to-rose-700 text-white shadow-sm'
                  : 'text-slate-300 hover:text-white hover:bg-white/10'
              }`}
            >
              <ArrowUpFromLine className="w-3.5 h-3.5" />
              <span>صرف (سحب)</span>
            </button>
          </div>

          <button
            type="button"
            onClick={handleCloseWindow}
            title="إغلاق وإنهاء (ESC)"
            className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer border border-white/15"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* شريط التبويبات 3D */}
      <div className="bg-[#1b1f26] px-4 pt-2 border-b border-[#293f4f] shrink-0">
        <div className="flex items-end gap-1.5">
          <button
            type="button"
            onClick={() => setActiveTab('voucher')}
            className={`px-5 py-2 text-xs font-black rounded-t-xl transition-all cursor-pointer flex items-center gap-2 ${
              activeTab === 'voucher'
                ? 'bg-[#e5ebef] text-[#071115] border-t-2 border-x border-t-[#00d2be] border-x-[#bcc7cf] relative z-10 -mb-[1px] pb-2.5 shadow-sm'
                : 'bg-[#282e38] text-slate-300 hover:text-white hover:bg-[#323945] border-t-2 border-transparent'
            }`}
          >
            <HandCoins className={`w-3.5 h-3.5 ${activeTab === 'voucher' ? 'text-[#008e86]' : 'text-[#2ee6d5]'}`} />
            <span>{editingTx ? `تعديل السند #${editingTx.code}` : 'سحب وإيداع'}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('history')}
            className={`px-5 py-2 text-xs font-black rounded-t-xl transition-all cursor-pointer flex items-center gap-2 ${
              activeTab === 'history'
                ? 'bg-[#e5ebef] text-[#071115] border-t-2 border-x border-t-[#00d2be] border-x-[#bcc7cf] relative z-10 -mb-[1px] pb-2.5 shadow-sm'
                : 'bg-[#282e38] text-slate-300 hover:text-white hover:bg-[#323945] border-t-2 border-transparent'
            }`}
          >
            <History className={`w-3.5 h-3.5 ${activeTab === 'history' ? 'text-[#008e86]' : 'text-[#2ee6d5]'}`} />
            <span>الحركات (اليومية)</span>
            {dailyCashHistory.length > 0 && (
              <span
                className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono font-black ${
                  activeTab === 'history' ? 'bg-[#102027] text-[#2ee6d5]' : 'bg-[#14161a] text-[#2ee6d5]'
                }`}
              >
                {dailyCashHistory.length}
              </span>
            )}
          </button>
        </div>
      </div>

      {activeTab === 'voucher' ? (
        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          {/* جسم النافذة ومكونات الإدخال */}
          <div className="p-3.5 sm:p-4 space-y-3 bg-[#e5ebef] flex-1 min-h-0 overflow-y-auto">

            {errorNotice && (
              <div className="p-3 bg-rose-50 border border-rose-400 rounded-xl flex items-center justify-between text-xs text-rose-950 shadow-xs">
                <div className="flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-700 shrink-0" />
                  <span className="font-bold">{errorNotice}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setErrorNotice(null)}
                  className="w-6 h-6 rounded-lg text-rose-700 hover:bg-rose-100 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {showSuccessBanner && lastCreatedTx && (
              <div className="p-3 bg-emerald-50 border border-emerald-400 rounded-xl flex items-center justify-between text-xs text-emerald-950 shadow-xs">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />
                  <div>
                    <div className="font-black">
                      تم حفظ سند {lastCreatedTx.type === 'cash_in' ? 'القبض (الإيداع)' : 'الصرف (السحب)'} بنجاح!
                    </div>
                    <div className="text-[11px] text-emerald-800 font-semibold">
                      رقم السند: <span className="font-mono font-bold text-[#071115]">#{lastCreatedTx.code}</span> • الحساب: <span className="font-bold text-[#071115]">{lastCreatedTx.accountName}</span> • المبلغ: <span className="font-mono font-bold text-[#071115]">{lastCreatedTx.amount.toLocaleString()} {getCurrencyNameAr(lastCreatedTx.currency)}</span>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setShowSuccessBanner(false)}
                  className="w-6 h-6 rounded-lg text-emerald-700 hover:bg-emerald-100 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

        {/* السطر الأول: الشركة | الصندوق النقدي | التاريخ | منظم القيد */}
        <div className="fin-panel p-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 text-xs items-center">
            <div className="sm:col-span-3">
              <label className="block text-[11px] font-black text-[#102027] mb-1 flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5 text-[#008e86]" />
                <span>الشركة:</span>
              </label>
              <input
                type="text"
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                placeholder="اسم الشركة أو الفرع"
                className="w-full px-3 py-2 bg-white border border-[#b0bcc6] focus:border-[#008e86] rounded-lg text-xs font-bold text-[#071115] focus:outline-none"
              />
            </div>

              {/* الصندوق النقدي */}
              <div className="sm:col-span-3">
                <label className="block text-[11px] font-black text-[#102027] mb-1 flex items-center justify-between">
                  <span className="flex items-center gap-1.5">
                    <Wallet className="w-3.5 h-3.5 text-[#008e86]" />
                    <span>الصندوق النقدي:</span>
                  </span>
                  <span className="text-[10px] text-emerald-800 font-bold bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                    كاش فقط
                  </span>
                </label>
                {cashBoxes.length > 0 ? (
                  <select
                    value={selectedCashBoxId || cashBoxes[0].id}
                    onChange={(e) => setSelectedCashBoxId(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-[#b0bcc6] focus:border-[#008e86] rounded-lg text-xs font-bold text-[#071115] focus:outline-none cursor-pointer"
                  >
                    {cashBoxes.map(cb => (
                      <option key={cb.id} value={cb.id}>
                        {cb.name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="w-full px-3 py-2 bg-amber-50 border border-amber-300 rounded-lg text-xs font-bold text-amber-900 flex items-center justify-between">
                    <span>الصندوق الرئيسي (افتراضي)</span>
                    <span className="text-[10px] bg-amber-200/70 px-1 rounded">نقدية</span>
                  </div>
                )}
              </div>

              {/* التاريخ */}
              <div className="sm:col-span-3">
                <label className="block text-[11px] font-black text-[#102027] mb-1 flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-[#008e86]" />
                  <span>التاريخ:</span>
                </label>
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-[#b0bcc6] focus:border-[#008e86] rounded-lg text-xs font-mono font-bold text-[#071115] focus:outline-none text-center cursor-pointer"
                  title="يمكنك اختيار تاريخ سابق لتسجيل السند"
                />
              </div>

              {/* منظم القيد */}
              <div className="sm:col-span-3">
                <label className="block text-[11px] font-black text-[#102027] mb-1 flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5 text-[#008e86]" />
                  <span>منظم القيد:</span>
                </label>
                <input
                  type="text"
                  value={organizer}
                  onChange={(e) => setOrganizer(e.target.value)}
                  placeholder="اسم منظم السند"
                  className="w-full px-3 py-2 bg-white border border-[#b0bcc6] focus:border-[#008e86] rounded-lg text-xs font-bold text-[#071115] focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* السطر الثاني: العملة | نوع العملية | المبلغ */}
          <div className="fin-panel p-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 text-xs items-center">
              <div className="sm:col-span-4">
                <label className="block text-[11px] font-black text-[#102027] mb-1 flex items-center gap-1.5">
                  <Coins className="w-3.5 h-3.5 text-[#008e86]" />
                  <span>العملة:</span>
                </label>
                <SearchableSelect
                  value={currency}
                  onChange={(val) => setCurrency(val as CurrencyCode)}
                  options={[
                    { value: 'IQD', label: 'دينار عراقي (IQD)' },
                    { value: 'USD', label: 'دولار أمريكي (USD)' },
                    { value: 'EUR', label: 'يورو (EUR)' },
                    { value: 'AED', label: 'درهم إماراتي (AED)' },
                    { value: 'TRY', label: 'ليرة تركية (TRY)' },
                    { value: 'GBP', label: 'باون استرليني (GBP)' },
                  ]}
                  triggerClassName="py-2"
                  searchPlaceholder="بحث في العملات..."
                />
              </div>

              <div className="sm:col-span-4">
                <label className="block text-[11px] font-black text-[#102027] mb-1 flex items-center gap-1.5">
                  <HandCoins className="w-3.5 h-3.5 text-[#008e86]" />
                  <span>نوع العملية:</span>
                </label>
                <div
                  className={`w-full px-3 py-2 border rounded-xl text-xs font-bold select-none flex items-center justify-between ${
                    operationType === 'deposit'
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                      : 'bg-rose-50 border-rose-300 text-rose-950'
                  }`}
                >
                  <span className="flex items-center gap-1.5 font-black">
                    {operationType === 'deposit' ? (
                      <>
                        <ArrowDownToLine className="w-3.5 h-3.5 text-emerald-700" />
                        <span>قبض (ايداع)</span>
                      </>
                    ) : (
                      <>
                        <ArrowUpFromLine className="w-3.5 h-3.5 text-rose-700" />
                        <span>صرف (سحب)</span>
                      </>
                    )}
                  </span>
                  <span className="text-[10px] text-slate-500 font-medium">ثابتة وفق أعلى الصفحة</span>
                </div>
              </div>

              <div className="sm:col-span-4">
                <label className="block text-[11px] font-black text-[#102027] mb-1 flex items-center justify-between">
                  <span className="flex items-center gap-1.5">
                    <Wallet className="w-3.5 h-3.5 text-[#008e86]" />
                    <span>المبلغ:</span>
                  </span>
                  <span className="text-[10px] text-[#4b5563] font-mono font-bold">
                    {currency === 'IQD' ? 'د.ع' : '$'}
                  </span>
                </label>
                <input
                  type="text"
                  value={amountStr}
                  onChange={(e) => setAmountStr(formatWithCommas(e.target.value))}
                  placeholder="0.000"
                  className="w-full px-3 py-2 bg-white border border-[#b0bcc6] focus:border-[#008e86] rounded-lg text-sm font-mono font-black text-right text-[#071115] focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* السطر الثالث: اسم الحساب | التفاصيل */}
          <div className="fin-panel p-3.5 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 text-xs">
              <div className="sm:col-span-6 relative">
                <label className="block text-[11px] font-black text-[#102027] mb-1 flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5 text-[#008e86]" />
                  <span>اسم الحساب (العميل):</span>
                </label>

                <div className="relative" ref={accountDropdownAnchorRef}>
                  <input
                    type="text"
                    value={accountQuery}
                    onChange={(e) => {
                      setAccountQuery(e.target.value);
                      setIsAccountDropdownOpen(true);
                      if (selectedAccountId && e.target.value !== currentAccount?.name) {
                        setSelectedAccountId('');
                      }
                    }}
                    onFocus={() => setIsAccountDropdownOpen(true)}
                    placeholder="اكتب اسم العميل أو اختر من الدليل..."
                    className="w-full pl-8 pr-3 py-2 bg-white border border-[#b0bcc6] focus:border-[#008e86] rounded-lg text-xs font-bold text-[#071115] focus:outline-none"
                  />
                  <ChevronDown 
                    onClick={() => setIsAccountDropdownOpen(!isAccountDropdownOpen)}
                    className="w-4 h-4 text-slate-500 absolute left-2.5 top-2.5 cursor-pointer hover:text-[#071115]" 
                  />
                </div>

                <PortalDropdown
                  isOpen={isAccountDropdownOpen}
                  anchorRef={accountDropdownAnchorRef}
                  onClose={() => setIsAccountDropdownOpen(false)}
                  align="match"
                  minWidth={240}
                  maxWidth={480}
                  maxHeight={240}
                >
                  <div className="max-h-56 overflow-y-auto divide-y divide-white/10">
                    {filteredAccounts.length === 0 ? (
                      <div className="p-3 text-center text-xs text-slate-300">
                        لا توجد حسابات مطابقة. سيتم اعتماد الاسم كمدفوع/مقبوض مباشر.
                      </div>
                    ) : (
                      filteredAccounts.map((acc) => {
                        const isMatch = selectedAccountId === acc.id;
                        return (
                          <div
                            key={acc.id}
                            onClick={() => {
                              setSelectedAccountId(acc.id);
                              setAccountQuery(acc.name);
                              setIsAccountDropdownOpen(false);
                            }}
                            className={`p-2.5 text-xs flex items-center justify-between cursor-pointer transition-colors ${
                              isMatch ? 'bg-[#2ee6d5] text-[#071115] font-black' : 'hover:bg-white/15 text-white'
                            }`}
                          >
                            <span className="font-bold">{acc.name}</span>
                          </div>
                        );
                      })
                    )}
                  </div>
                </PortalDropdown>
              </div>

              <div className="sm:col-span-6">
                <label className="block text-[11px] font-black text-[#102027] mb-1 flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-[#008e86]" />
                  <span>التفاصيل (البيان / سبب الحركة):</span>
                </label>
                <textarea
                  rows={2}
                  value={details}
                  onChange={(e) => setDetails(e.target.value)}
                  placeholder="اكتب تفاصيل القيد، سبب الإيداع أو الصرف، أو رقم الوصل الخارجي..."
                  className="w-full px-3 py-2 bg-white border border-[#b0bcc6] focus:border-[#008e86] rounded-lg text-xs font-medium text-[#071115] focus:outline-none resize-none"
                />
              </div>
            </div>

          </div>

          </div>

          {/* شريط الأزرار السفلية: حفظ، جديد، إلغاء فقط */}
          <div className="fin-footer-bar no-print px-4 py-2.5 flex flex-wrap items-center justify-start gap-2.5 shrink-0">
            <button
              type="submit"
              data-enter-submit="true"
              disabled={editingTx ? !canEditVoucher : !canCreateVoucher}
              className="fin-btn-gold h-9 px-5 rounded-lg text-xs font-black flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5 text-[#071115]" />
              <span>{editingTx ? 'حفظ التعديل' : 'حفظ'}</span>
            </button>

            <button
              type="button"
              onClick={handleReset}
              className="fin-btn-silver h-9 px-5 rounded-lg text-xs font-black flex items-center gap-1.5 cursor-pointer"
            >
              <FilePlus2 className="w-3.5 h-3.5 text-[#102027]" />
              <span>جديد</span>
            </button>

            <button
              type="button"
              onClick={handleCancelAction}
              className="fin-btn-danger h-9 px-5 rounded-lg text-xs font-black flex items-center gap-1.5 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>إلغاء</span>
            </button>
          </div>
        </form>
      ) : (
        /* تبويب الحركات اليومية للسحب والإيداع */
        <div className="flex flex-col flex-1 min-h-0 bg-[#e5ebef]">
          <div className="p-3 sm:p-4 space-y-3 flex-1 min-h-0 overflow-y-auto flex flex-col">
            {/* شريط البحث والفلترة */}
            <div className="fin-panel-silver p-2.5 flex items-center justify-between gap-3 shrink-0 flex-wrap">
              <div className="flex items-center gap-2 flex-1 min-w-[220px]">
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 absolute right-3 top-1/2 -translate-y-1/2 text-[#4b5563]" />
                  <input
                    type="text"
                    value={historySearchQuery}
                    onChange={(e) => setHistorySearchQuery(e.target.value)}
                    placeholder="بحث في الحركات برقم السند، اسم الحساب، الصندوق، التفاصيل..."
                    className="w-full h-8 pl-7 pr-8 text-xs bg-white border border-[#b0bcc6] rounded-xl font-bold text-[#071115] focus:border-[#008e86] focus:outline-none"
                  />
                  {historySearchQuery && (
                    <button
                      type="button"
                      onClick={() => setHistorySearchQuery('')}
                      className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#4b5563] hover:text-[#071115] text-xs cursor-pointer"
                    >
                      ×
                    </button>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2 text-xs flex-wrap">
                <span className="text-[#3f4652] font-bold flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5 text-[#b45309]" />
                  <span>من:</span>
                </span>
                <input
                  type="date"
                  value={historyFromDate}
                  onChange={(e) => setHistoryFromDate(e.target.value)}
                  title="من تاريخ (يتم اختيار تاريخ اليوم تلقائياً)"
                  className="h-8 px-2.5 bg-white border border-[#b0bcc6] rounded-xl text-xs font-mono font-bold text-[#071115] focus:border-[#008e86] focus:outline-none cursor-pointer"
                />
                <span className="text-[#3f4652] font-bold">إلى:</span>
                <input
                  type="date"
                  value={historyToDate}
                  onChange={(e) => setHistoryToDate(e.target.value)}
                  title="إلى تاريخ (يتم اختيار تاريخ اليوم تلقائياً)"
                  className="h-8 px-2.5 bg-white border border-[#b0bcc6] rounded-xl text-xs font-mono font-bold text-[#071115] focus:border-[#008e86] focus:outline-none cursor-pointer"
                />
              </div>

              <div className="flex items-center gap-1.5 text-xs">
                <span className="text-[#3f4652] font-bold">النوع:</span>
                <button
                  type="button"
                  onClick={() => setHistoryTypeFilter('all')}
                  className={`px-3 py-1 rounded-lg font-bold text-xs cursor-pointer ${
                    historyTypeFilter === 'all' ? 'fin-btn-gold' : 'fin-btn-silver'
                  }`}
                >
                  الكل
                </button>
                <button
                  type="button"
                  onClick={() => setHistoryTypeFilter('cash_in')}
                  className={`px-3 py-1 rounded-lg font-bold text-xs cursor-pointer ${
                    historyTypeFilter === 'cash_in' ? 'fin-btn-emerald' : 'fin-btn-silver'
                  }`}
                >
                  قبض (إيداع)
                </button>
                <button
                  type="button"
                  onClick={() => setHistoryTypeFilter('cash_out')}
                  className={`px-3 py-1 rounded-lg font-bold text-xs cursor-pointer ${
                    historyTypeFilter === 'cash_out' ? 'fin-btn-danger' : 'fin-btn-silver'
                  }`}
                >
                  صرف (سحب)
                </button>
              </div>
            </div>

            {/* جدول الحركات اليومية */}
            <div className="fin-panel overflow-hidden flex-1 flex flex-col min-h-[260px]">
              <div className="overflow-x-auto overflow-y-auto flex-1">
                <table className="fin-table w-full text-right text-xs border-collapse">
                  <thead className="sticky top-0 z-10">
                    <tr>
                      <th className="py-2.5 px-3 whitespace-nowrap">رقم السند</th>
                      <th className="py-2.5 px-3 whitespace-nowrap">التاريخ</th>
                      <th className="py-2.5 px-3 whitespace-nowrap">الوقت</th>
                      <th className="py-2.5 px-3 whitespace-nowrap">نوع الحركة</th>
                      <th className="py-2.5 px-3 whitespace-nowrap">الحساب (العميل)</th>
                      <th className="py-2.5 px-3 whitespace-nowrap">المبلغ</th>
                      <th className="py-2.5 px-3 whitespace-nowrap">العملة</th>
                      <th className="py-2.5 px-3 whitespace-nowrap">الصندوق النقدي</th>
                      <th className="py-2.5 px-3 whitespace-nowrap">التفاصيل / البيان</th>
                      <th className="py-2.5 px-3 whitespace-nowrap">المنظم</th>
                      <th className="py-2.5 px-3 text-center whitespace-nowrap">إجراءات</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e1e5ed]">
                    {filteredDailyHistory.length === 0 ? (
                      <tr>
                        <td colSpan={11} className="py-12 text-center text-[#4b5563]">
                          <History className="w-10 h-10 mx-auto text-[#80909c] mb-2 stroke-1" />
                          <p className="font-bold text-[#102027]">
                            {historyFromDate || historyToDate
                              ? `لا توجد حركات سحب أو إيداع مسجلة في الفترة من ${historyFromDate || 'البداية'} إلى ${historyToDate || 'الآن'}`
                              : 'لا توجد حركات سحب أو إيداع مسجلة حتى الآن'}
                          </p>
                          <p className="text-[11px] text-[#4b5563] mt-1">
                            يمكنك تغيير التاريخ من الفلتر أعلاه أو تسجيل حركة جديدة من تبويب سحب وإيداع
                          </p>
                        </td>
                      </tr>
                    ) : (
                      filteredDailyHistory.map((item) => {
                        const isDeposit = item.type === 'cash_in';
                        const isSelected = selectedHistoryTxId === item.id;
                        const accountDisplay =
                          item.accountName ||
                          (isDeposit ? item.senderName : item.receiverName) ||
                          '—';
                        const rawTimestamp = item.createdAt || item.completedAt || '';
                        const dateDisplay = rawTimestamp ? rawTimestamp.slice(0, 10) : '—';
                        const timeDisplay = rawTimestamp
                          ? rawTimestamp.slice(11, 16) ||
                            new Date(rawTimestamp).toLocaleTimeString('ar-IQ', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })
                          : '—';

                        return (
                          <tr
                            key={item.id}
                            className={`cursor-pointer ${isSelected ? '!bg-[#fef3c7] font-bold' : ''}`}
                            onClick={() => setSelectedHistoryTxId(item.id)}
                            onDoubleClick={() => canPrintVoucher && onViewReceipt(item)}
                          >
                            <td className="py-2.5 px-3 font-mono font-bold text-[#071115] whitespace-nowrap">#{item.code}</td>
                            <td className="py-2.5 px-3 font-mono text-[#4b5563] text-[11px] whitespace-nowrap">
                              {dateDisplay}
                            </td>
                            <td className="py-2.5 px-3 font-mono text-[#4b5563] text-[11px] whitespace-nowrap">
                              {timeDisplay}
                            </td>
                            <td className="py-2.5 px-3 whitespace-nowrap">
                              {isDeposit ? (
                                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                                  <ArrowDownToLine className="w-3 h-3" />
                                  قبض (إيداع)
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-800 bg-rose-50 px-2 py-0.5 rounded-full border border-rose-200">
                                  <ArrowUpFromLine className="w-3 h-3" />
                                  صرف (سحب)
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 px-3 font-bold text-[#071115] whitespace-nowrap">{accountDisplay}</td>
                            <td className="py-2.5 px-3 font-mono font-black text-[#071115] whitespace-nowrap tabular-nums">
                              {item.amount.toLocaleString('en-US')}
                            </td>
                            <td className="py-2.5 px-3 font-bold text-[#3f4652] whitespace-nowrap">
                              {getCurrencyNameAr(item.currency)}
                            </td>
                            <td className="py-2.5 px-3 text-[#3f4652] whitespace-nowrap">
                              {item.cashBoxName || 'الصندوق الرئيسي'}
                            </td>
                            <td className="py-2.5 px-3 text-[#3f4652] max-w-[220px] truncate" title={item.notes}>
                              {item.notes || '—'}
                            </td>
                            <td className="py-2.5 px-3 text-[#4b5563] whitespace-nowrap">
                              {item.createdBy || '—'}
                            </td>
                            <td className="py-2.5 px-3 text-center whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                {canEditVoucher && onUpdateTransaction && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      loadVoucherIntoForm(item);
                                    }}
                                    title="أصل الحركة — فتح السند للتعديل"
                                    className="fin-btn-dark px-2 py-1 rounded-lg cursor-pointer inline-flex items-center gap-1 text-[11px] text-[#2ee6d5] border border-[#00d2be]/50"
                                  >
                                    <FileEdit className="w-3 h-3" />
                                    <span>أصل الحركة</span>
                                  </button>
                                )}
                                {canPrintVoucher && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onViewReceipt(item);
                                    }}
                                    title="معاينة وطباعة السند"
                                    className="fin-btn-gold p-1.5 rounded-lg cursor-pointer inline-flex items-center justify-center"
                                  >
                                    <Printer className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              <div className="bg-[#f2f5f7] border-t border-[#bcc7cf] px-4 py-2 flex items-center justify-between text-xs text-[#3f4652] shrink-0">
                <span className="font-bold">
                  عدد الحركات المعروضة: {filteredDailyHistory.length} من أصل {dailyCashHistory.length}
                </span>
                <span className="text-[11px] text-[#4b5563] font-mono">
                  الفترة: {historyFromDate || '—'} إلى {historyToDate || '—'}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );

  if (isEmbedded) {
    return (
      <div className="w-full flex-1 flex flex-col items-center justify-center min-h-0 text-[#071115]" dir="rtl">
        {cardContent}
      </div>
    );
  }

  return (
    <div 
      className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto" 
      dir="rtl"
      onClick={handleCloseWindow}
    >
      {cardContent}
    </div>
  );
};
