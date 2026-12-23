import React, { useState, useMemo, useEffect, useRef } from 'react';
import { 
  Coins, 
  ArrowRightLeft, 
  CheckCircle2, 
  Printer, 
  Save,
  FilePlus2,
  X, 
  Wallet, 
  CreditCard, 
  Search, 
  ArrowDownToLine, 
  ArrowUpFromLine,
  Calendar,
  Filter,
  Receipt,
  Ban,
  FileText,
  AlertTriangle,
  Edit3,
  Undo2,
  Plus
} from 'lucide-react';
import { 
  CurrencyRate, 
  TransactionRecord, 
  CurrencyCode, 
  AccountItem 
} from '../../../types';
import { canUserDoAction } from '../../../utils/permissions';
import { PortalDropdown } from '../../common/PortalDropdown';
import { getLocalTodayIso, normalizeToIsoDate, buildEntryTimestamp } from '../../../utils/entryDate';

interface WebExchangeScreenProps {
  accounts: AccountItem[];
  currencies: CurrencyRate[];
  transactions: TransactionRecord[];
  onCreateTransaction: (newTx: TransactionRecord) => void;
  onUpdateTransaction?: (updatedTx: TransactionRecord) => void;
  initialEditingTx?: TransactionRecord | null;
  onClearEditingTx?: () => void;
  onCancelTransaction?: (id: string, reason?: string) => void;
  onViewReceipt: (tx: TransactionRecord) => void;
  companyName?: string;
  systemUser?: string;
  onClose?: () => void;
}

// دالة التفقيط باللغة العربية
function tafqeetArabic(amount: number, currency: CurrencyCode): string {
  if (amount <= 0 || isNaN(amount)) return '';

  const ones = ['', 'واحد', 'اثنان', 'ثلاثة', 'أربعة', 'خمسة', 'ستة', 'سبعة', 'ثمانية', 'تسعة', 'عشرة', 'أحد عشر', 'اثنا عشر', 'ثلاثة عشر', 'أربعة عشر', 'خمسة عشر', 'ستة عشر', 'سبعة عشر', 'ثمانية عشر', 'تسعة عشر'];
  const tens = ['', '', 'عشرون', 'ثلاثون', 'أربعون', 'خمسون', 'ستون', 'سبعون', 'ثمانون', 'تسعون'];
  const hundreds = ['', 'مائة', 'مئتان', 'ثلاثمائة', 'أربعمائة', 'خمسمائة', 'ستمائة', 'سبعمائة', 'ثمانمائة', 'تسعمائة'];

  function convertChunk(num: number): string {
    let str = '';
    const h = Math.floor(num / 100);
    const remainder = num % 100;
    if (h > 0) str += hundreds[h];
    if (h > 0 && remainder > 0) str += ' و';
    if (remainder > 0) {
      if (remainder < 20) {
        str += ones[remainder];
      } else {
        const o = remainder % 10;
        const t = Math.floor(remainder / 10);
        if (o > 0) str += ones[o] + ' و';
        str += tens[t];
      }
    }
    return str.trim();
  }

  const billions = Math.floor(amount / 1000000000);
  let rem = amount % 1000000000;
  const millions = Math.floor(rem / 1000000);
  rem %= 1000000;
  const thousands = Math.floor(rem / 1000);
  const units = Math.floor(rem % 1000);

  const parts: string[] = [];

  if (billions > 0) {
    if (billions === 1) parts.push('مليار');
    else if (billions === 2) parts.push('ملياران');
    else if (billions >= 3 && billions <= 10) parts.push(convertChunk(billions) + ' مليارات');
    else parts.push(convertChunk(billions) + ' مليار');
  }

  if (millions > 0) {
    if (millions === 1) parts.push('مليون');
    else if (millions === 2) parts.push('مليونان');
    else if (millions >= 3 && millions <= 10) parts.push(convertChunk(millions) + ' ملايين');
    else parts.push(convertChunk(millions) + ' مليون');
  }

  if (thousands > 0) {
    if (thousands === 1) parts.push('ألف');
    else if (thousands === 2) parts.push('ألفان');
    else if (thousands >= 3 && thousands <= 10) parts.push(convertChunk(thousands) + ' آلاف');
    else parts.push(convertChunk(thousands) + ' ألف');
  }

  if (units > 0) {
    parts.push(convertChunk(units));
  }

  let currName = '';
  switch (currency) {
    case 'USD': currName = 'دولار أمريكي'; break;
    case 'IQD': currName = 'دينار عراقي'; break;
    case 'EUR': currName = 'يورو'; break;
    case 'TRY': currName = 'ليرة تركية'; break;
    case 'AED': currName = 'درهم إماراتي'; break;
    case 'GBP': currName = 'باوند إسترليني'; break;
    default: currName = currency;
  }

  const fullText = parts.join(' و ');
  return fullText ? `فقط ${fullText} ${currName} لا غير` : '';
}

export const WebExchangeScreen: React.FC<WebExchangeScreenProps> = ({
  accounts,
  currencies,
  transactions,
  onCreateTransaction,
  onUpdateTransaction,
  initialEditingTx = null,
  onClearEditingTx,
  onCancelTransaction,
  onViewReceipt,
  companyName: initialCompanyName = '',
  systemUser: initialSystemUser = 'المدير العام',
  onClose,
}) => {
  const formatWithCommas = (val: string | number | undefined | null): string => {
    if (val === undefined || val === null || val === '') return '';
    const clean = String(val).replace(/,/g, '').replace(/[^0-9.]/g, '');
    if (!clean) return '';
    const parts = clean.split('.');
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return parts.join('.');
  };

  const parseNum = (val: string | number | undefined | null): number => {
    if (typeof val === 'number') return val;
    if (!val) return 0;
    const clean = String(val).replace(/,/g, '').trim();
    const parsed = parseFloat(clean);
    return isNaN(parsed) ? 0 : parsed;
  };

  // التبويب المدمج النشط (صرافة | الحركات) كما في أنظمة المحاسبة الكلاسيكية
  const [activeTab, setActiveTab] = useState<'exchange' | 'history'>('exchange');

  // وضع تعديل أصل الحركة: عند النقر على "أصل الحركة" يتم تحميل القيد الأصلي وتفعيله للتعديل
  const [editingTx, setEditingTx] = useState<TransactionRecord | null>(null);

  // نوع العملية والتسوية
  const [operationType, setOperationType] = useState<'buy' | 'sell'>('buy'); // شراء | بيع
  const [settlementType, setSettlementType] = useState<'cash' | 'credit'>('cash'); // نقدي | آجل

  // الحقول الأساسية المطلوبة: التاريخ، العملة، المبلغ، سعر الصرف، الناتج، التفاصيل
  const [entryDate, setEntryDate] = useState<string>(() => getLocalTodayIso());
  const [currency, setCurrency] = useState<CurrencyCode>('USD'); // 1. العملة
  const [amountStr, setAmountStr] = useState<string>('10,000'); // 2. المبلغ
  const [rateStr, setRateStr] = useState<string>('1,520'); // 3. سعر الصرف
  const [details, setDetails] = useState<string>(''); // 5. التفاصيل

  // أطراف العملية (الصندوق أو حساب العميل)
  const [selectedCashBoxId, setSelectedCashBoxId] = useState<string>('');
  const [selectedAccountId, setSelectedAccountId] = useState<string>('');
  const [customerName, setCustomerName] = useState<string>('');
  const [accountQuery, setAccountQuery] = useState<string>('');
  const [isAccountDropdownOpen, setIsAccountDropdownOpen] = useState<boolean>(false);
  const accountDropdownAnchorRef = useRef<HTMLDivElement>(null);

  // فلترة سجل الحركات
  const [historySearchQuery, setHistorySearchQuery] = useState<string>('');
  const [historyTypeFilter, setHistoryTypeFilter] = useState<'all' | 'buy' | 'sell'>('all');

  // نافذة تأكيد الإلغاء
  const [cancellingTx, setCancellingTx] = useState<TransactionRecord | null>(null);
  const [cancelReasonInput, setCancelReasonInput] = useState<string>('');

  // إشعار نجاح وأخطاء
  const [showSuccessToast, setShowSuccessToast] = useState<string | null>(null);
  const [errorToast, setErrorToast] = useState<string | null>(null);
  const [lastCreatedTx, setLastCreatedTx] = useState<TransactionRecord | null>(null);

  const canCreateExchange = canUserDoAction(null, 'exchange', 'create');
  const canEditExchange = canUserDoAction(null, 'exchange', 'edit');
  const canDeleteExchange = canUserDoAction(null, 'exchange', 'delete');
  const canPrintExchange = canUserDoAction(null, 'exchange', 'print');

  // الصناديق النقدية (الخزنة معزولة تماماً)
  const cashBoxes = useMemo(() => {
    return accounts.filter(a => a.type === 'cash_box');
  }, [accounts]);

  useEffect(() => {
    if (cashBoxes.length > 0 && !selectedCashBoxId) {
      setSelectedCashBoxId(cashBoxes[0].id);
    }
  }, [cashBoxes, selectedCashBoxId]);

  // تحديث سعر الصرف الافتراضي عند تغيير العملة أو نوع العملية (فقط في حال عدم وجود وضع تعديل قائم)
  useEffect(() => {
    if (editingTx) return; // عند التعديل نلتزم بسعر القيد الأصلي ولا نفرض السعر الافتراضي
    const cur = currencies.find(c => c.code === currency) || currencies.find(c => c.code === 'USD');
    if (cur) {
      setRateStr(formatWithCommas(operationType === 'buy' ? cur.buyRate : cur.sellRate));
    }
  }, [currency, operationType, currencies, editingTx]);

  // الحسابات الآجلة
  const clientAccounts = useMemo(() => {
    return accounts.filter(
      a => a.type !== 'cash_box' && a.type !== 'vault' && a.id !== 'sys_unpaid_incoming' && a.systemType !== 'unpaid_incoming'
    );
  }, [accounts]);

  const filteredClientAccounts = useMemo(() => {
    if (!accountQuery.trim()) return clientAccounts.slice(0, 10);
    const q = accountQuery.trim().toLowerCase();
    return clientAccounts.filter(a => 
      a.name.toLowerCase().includes(q) || 
      (a.code && a.code.toLowerCase().includes(q)) ||
      (a.phone && a.phone.includes(q))
    ).slice(0, 10);
  }, [clientAccounts, accountQuery]);

  const selectedAccount = useMemo(() => {
    return accounts.find(a => a.id === selectedAccountId);
  }, [accounts, selectedAccountId]);

  const selectedCashBox = useMemo(() => {
    return accounts.find(a => a.id === selectedCashBoxId);
  }, [accounts, selectedCashBoxId]);

  // 4. الناتج (احتساب لحظي)
  const parsedAmount = parseNum(amountStr);
  const parsedRate = parseNum(rateStr);
  const calculatedTotal = Math.round(parsedAmount * parsedRate);
  const tafqeetText = tafqeetArabic(calculatedTotal, 'IQD');

  // تحديث التفاصيل تلقائياً عند تغيير الحقول إذا لم تكن مخصصة يدوياً أو عند إنشاء جديد
  useEffect(() => {
    if (editingTx) return; // الحفاظ على بيان أصل الحركة عند التعديل إلا إذا عدله المستخدم
    if (parsedAmount <= 0) {
      setDetails('');
      return;
    }
    const op = operationType === 'buy' ? 'شراء' : 'بيع';
    const sett = settlementType === 'cash' ? 'نقداً' : 'آجل';
    const party = settlementType === 'cash' 
      ? (customerName.trim() ? `الزبون: ${customerName}` : (selectedCashBox ? selectedCashBox.name : '')) 
      : (selectedAccount ? `حساب: ${selectedAccount.name}` : '');
    
    setDetails(`${op} ${formatWithCommas(parsedAmount)} ${currency} بسعر ${formatWithCommas(parsedRate)} د.ع (${sett}) ${party}`.trim());
  }, [operationType, settlementType, parsedAmount, parsedRate, currency, customerName, selectedCashBox, selectedAccount, editingTx]);

  // الضغط على "أصل الحركة": يعيد المستخدم إلى القيد مع تحميل كامل بياناته للتعديل
  const handleOpenOriginalTransaction = (tx: TransactionRecord) => {
    setEditingTx(tx);
    setActiveTab('exchange');

    // تحميل كافة بيانات القيد الأصلي للحقول مباشرة
    const isBuy = tx.exchangeOperationType === 'buy' || tx.titleAr.includes('شراء');
    const isCredit = tx.exchangeSettlementType === 'credit' || tx.transferSettlementType === 'credit';

    setOperationType(isBuy ? 'buy' : 'sell');
    setSettlementType(isCredit ? 'credit' : 'cash');
    setEntryDate(normalizeToIsoDate(tx.createdAt));
    if (tx.currency) setCurrency(tx.currency);
    setAmountStr(formatWithCommas(tx.amount));
    setRateStr(formatWithCommas(tx.exchangeRate || 0));
    setDetails(tx.notes || '');

    if (tx.cashBoxId) setSelectedCashBoxId(tx.cashBoxId);
    if (tx.accountId) {
      setSelectedAccountId(tx.accountId);
      if (tx.accountName) setAccountQuery(tx.accountName);
    } else if (tx.accountName) {
      const found = accounts.find(a => a.name === tx.accountName);
      if (found) {
        setSelectedAccountId(found.id);
        setAccountQuery(found.name);
      }
    }

    if (isCredit) {
      setCustomerName('');
    } else {
      const cust = isBuy ? (tx.senderName !== selectedCashBox?.name ? tx.senderName : '') : (tx.receiverName !== selectedCashBox?.name ? tx.receiverName : '');
      setCustomerName(cust || '');
    }

    setShowSuccessToast(`تم فتح أصل الحركة (${tx.code}). يمكنك الآن تعديل أي بيان وحفظ التعديلات.`);
  };

  useEffect(() => {
    if (initialEditingTx) {
      handleOpenOriginalTransaction(initialEditingTx);
    }
  }, [initialEditingTx]);

  useEffect(() => {
    return () => {
      onClearEditingTx?.();
    };
  }, []);

  // تفريغ الحقول والبدء بسند جديد فارغ
  const handleResetToNew = () => {
    setEditingTx(null);
    onClearEditingTx?.();
    setEntryDate(getLocalTodayIso());
    setAmountStr('');
    setCustomerName('');
    setSelectedAccountId('');
    setAccountQuery('');
    setDetails('');
    setErrorToast(null);
  };

  const handleCloseWindow = () => {
    handleResetToNew();
    if (onClose) onClose();
  };

  const handleCancelAction = () => {
    if (editingTx) {
      handleResetToNew();
      setActiveTab('history');
    } else {
      handleCloseWindow();
    }
  };

  // حفظ وقيد الحركة (جديدة أو معدلة)
  const handleSave = () => {
    setErrorToast(null);
    if (editingTx ? !canEditExchange : !canCreateExchange) {
      setErrorToast('ليس لديك صلاحية تنفيذ أو تعديل حركات الصرافة');
      return;
    }
    if (parsedAmount <= 0) {
      setErrorToast('يرجى كتابة مبلغ صحيح');
      return;
    }
    if (parsedRate <= 0) {
      setErrorToast('يرجى كتابة سعر صرف صحيح');
      return;
    }
    if (settlementType === 'credit' && !selectedAccountId) {
      setErrorToast('يرجى اختيار حساب العميل للعملية الآجلة');
      return;
    }
    if (settlementType === 'cash' && !selectedCashBoxId) {
      setErrorToast('يرجى اختيار الصندوق النقدي');
      return;
    }

    const opTitle = operationType === 'buy' ? 'شراء عملة' : 'بيع عملة';
    const settTitle = settlementType === 'cash' ? 'نقدي' : 'آجل';

    const sender = settlementType === 'cash' 
      ? (operationType === 'buy' ? (customerName.trim() || 'عميل نقدي') : (selectedCashBox?.name || 'الصندوق الرئيسي'))
      : (operationType === 'buy' ? (selectedAccount?.name || 'حساب العميل') : 'حساب الصرافة');

    const receiver = settlementType === 'cash'
      ? (operationType === 'buy' ? (selectedCashBox?.name || 'الصندوق الرئيسي') : (customerName.trim() || 'عميل نقدي'))
      : (operationType === 'buy' ? 'حساب الصرافة' : (selectedAccount?.name || 'حساب العميل'));

    const opTimestamp = buildEntryTimestamp(entryDate, editingTx?.createdAt);

    // إذا كنا في وضع تعديل أصل حركة قائم
    if (editingTx) {
      const updatedTx: TransactionRecord = {
        ...editingTx,
        exchangeOperationType: operationType,
        exchangeSettlementType: settlementType,
        transferSettlementType: settlementType,
        titleAr: `${opTitle} ${currency} (${settTitle}) [معدل]`,
        senderName: sender,
        receiverName: receiver,
        accountId: settlementType === 'credit' ? selectedAccountId : undefined,
        accountName: settlementType === 'credit' ? selectedAccount?.name : undefined,
        cashBoxId: settlementType === 'cash' ? selectedCashBoxId : undefined,
        cashBoxName: settlementType === 'cash' ? selectedCashBox?.name : undefined,
        amount: parsedAmount,
        currency: currency,
        targetAmount: calculatedTotal,
        targetCurrency: 'IQD',
        exchangeRate: parsedRate,
        notes: details.trim(),
        createdAt: opTimestamp,
        completedAt: opTimestamp,
      };

      if (onUpdateTransaction) {
        onUpdateTransaction(updatedTx);
      } else {
        onCreateTransaction(updatedTx);
      }

      setLastCreatedTx(updatedTx);
      setShowSuccessToast(`تم حفظ وتعديل أصل حركة الصرافة (${editingTx.code}) بنجاح وتحديث القيود المحاسبية.`);
      handleResetToNew();
      setActiveTab('history');
      return;
    }

    // سند جديد أصلي
    const newTx: TransactionRecord = {
      id: `ex-${Date.now()}`,
      code: `EX-${Math.floor(100000 + Math.random() * 900000)}`,
      type: 'exchange',
      exchangeOperationType: operationType,
      exchangeSettlementType: settlementType,
      transferSettlementType: settlementType,
      titleAr: `${opTitle} ${currency} (${settTitle})`,
      senderName: sender,
      receiverName: receiver,
      accountId: settlementType === 'credit' ? selectedAccountId : undefined,
      accountName: settlementType === 'credit' ? selectedAccount?.name : undefined,
      cashBoxId: settlementType === 'cash' ? selectedCashBoxId : undefined,
      cashBoxName: settlementType === 'cash' ? selectedCashBox?.name : undefined,
      amount: parsedAmount,
      currency: currency,
      targetAmount: calculatedTotal,
      targetCurrency: 'IQD',
      exchangeRate: parsedRate,
      fee: 0,
      status: 'completed',
      createdBy: initialSystemUser,
      createdAt: opTimestamp,
      completedAt: opTimestamp,
      notes: details.trim(),
    };

    onCreateTransaction(newTx);
    setLastCreatedTx(newTx);
    setShowSuccessToast(`تم تثبيت عملية ${opTitle} ${formatWithCommas(parsedAmount)} ${currency} بنجاح وترحيل القيد.`);
    handleResetToNew();
  };

  // تأكيد الإلغاء الفعلي للحركة
  const handleConfirmCancel = () => {
    if (!cancellingTx) return;
    if (onCancelTransaction) {
      onCancelTransaction(cancellingTx.id, cancelReasonInput.trim() || 'إلغاء حركة الصرافة');
    }
    setShowSuccessToast(`تم إلغاء حركة الصرافة ${cancellingTx.code} بنجاح وعكس الأثر المالي.`);
    setCancellingTx(null);
    setCancelReasonInput('');
  };

  // اختصارات لوحة المفاتيح
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (cancellingTx) {
          setCancellingTx(null);
          return;
        }
        if (editingTx) {
          handleResetToNew();
          return;
        }
        handleCloseWindow();
      } else if (e.key === 'F9' || e.key === 'F2') {
        if (activeTab === 'exchange' && (editingTx ? canEditExchange : canCreateExchange)) {
          e.preventDefault();
          handleSave();
        }
      } else if (e.key === 'F3') {
        e.preventDefault();
        handleResetToNew();
      } else if (e.key === 'F6' && canPrintExchange) {
        e.preventDefault();
        if (lastCreatedTx) onViewReceipt(lastCreatedTx);
        else setErrorToast('يرجى حفظ عملية الصيرفة أو اختيار حركة من السجل أولاً لطباعة الإيصال.');
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose, lastCreatedTx, parsedAmount, parsedRate, settlementType, selectedAccountId, selectedCashBoxId, details, activeTab, cancellingTx, editingTx, entryDate]);

  // سجل العمليات السابقة
  const exchangeHistory = useMemo(() => {
    return transactions.filter(t => t.type === 'exchange');
  }, [transactions]);

  // تصفية سجل الحركات للبحث
  const filteredHistory = useMemo(() => {
    return exchangeHistory.filter(item => {
      const isBuy = item.exchangeOperationType === 'buy' || item.titleAr.includes('شراء');
      if (historyTypeFilter === 'buy' && !isBuy) return false;
      if (historyTypeFilter === 'sell' && isBuy) return false;

      if (!historySearchQuery.trim()) return true;
      const q = historySearchQuery.trim().toLowerCase();
      return (
        item.code.toLowerCase().includes(q) ||
        (item.notes && item.notes.toLowerCase().includes(q)) ||
        (item.senderName && item.senderName.toLowerCase().includes(q)) ||
        (item.receiverName && item.receiverName.toLowerCase().includes(q)) ||
        (item.accountName && item.accountName.toLowerCase().includes(q))
      );
    });
  }, [exchangeHistory, historyTypeFilter, historySearchQuery]);

  // إجماليات سجل الحركات
  const historyTotals = useMemo(() => {
    let totalBuyUSD = 0;
    let totalSellUSD = 0;
    let totalIQD = 0;

    filteredHistory.forEach(item => {
      if (item.status === 'canceled') return; // استبعاد الملغاة من الإجماليات
      const isBuy = item.exchangeOperationType === 'buy' || item.titleAr.includes('شراء');
      if (item.currency === 'USD') {
        if (isBuy) totalBuyUSD += item.amount;
        else totalSellUSD += item.amount;
      }
      totalIQD += item.targetAmount || 0;
    });

    return { totalBuyUSD, totalSellUSD, totalIQD };
  }, [filteredHistory]);

  return (
    <div className="w-full flex-1 flex flex-col items-center justify-center min-h-0 text-[#071115] font-sans select-none" dir="rtl">
      <div className="fin-window w-full max-w-[1060px] max-h-[calc(100dvh-76px)] mx-auto my-auto flex flex-col">
      
      {/* الترويسة 3D باللون الفحمي والذهبي */}
      <div className="fin-window-header px-5 py-3 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3">
          <div className="fin-header-badge w-9 h-9 rounded-xl flex items-center justify-center shrink-0">
            <Coins className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-sm sm:text-base font-black tracking-wide text-white">صرافة - بيع وشراء العملات</h1>
              {editingTx && (
                <span className="bg-[#00d2be] text-[#071115] text-[10px] px-2.5 py-0.5 rounded-md font-black">
                  وضع تعديل: {editingTx.code}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* محدد شراء / بيع في شاشة الصرافة */}
          {activeTab === 'exchange' && (
            <>
              <div className="flex items-center bg-[#070c10] p-1 rounded-xl border border-[#3a414e] text-xs shadow-inner">
                <button
                  type="button"
                  onClick={() => setOperationType('buy')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-extrabold transition-all cursor-pointer ${
                    operationType === 'buy'
                      ? 'bg-gradient-to-b from-emerald-400 to-emerald-600 text-white shadow-sm'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <ArrowDownToLine className="w-3.5 h-3.5" />
                  <span>شراء</span>
                </button>
                <button
                  type="button"
                  onClick={() => setOperationType('sell')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-extrabold transition-all cursor-pointer ${
                    operationType === 'sell'
                      ? 'bg-gradient-to-b from-[#5ef7e8] to-[#00d2be] text-[#071115] shadow-sm'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <ArrowUpFromLine className="w-3.5 h-3.5" />
                  <span>بيع</span>
                </button>
              </div>

              {/* محدد نقدي / آجل */}
              <div className="flex items-center bg-[#070c10] p-1 rounded-xl border border-[#3a414e] text-xs shadow-inner">
                <button
                  type="button"
                  onClick={() => setSettlementType('cash')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-extrabold transition-all cursor-pointer ${
                    settlementType === 'cash'
                      ? 'bg-white text-[#071115] shadow-sm'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Wallet className="w-3.5 h-3.5" />
                  <span>نقدي</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSettlementType('credit')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-extrabold transition-all cursor-pointer ${
                    settlementType === 'credit'
                      ? 'bg-gradient-to-b from-[#5ef7e8] to-[#00d2be] text-[#071115] shadow-sm'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <CreditCard className="w-3.5 h-3.5" />
                  <span>آجل</span>
                </button>
              </div>
            </>
          )}

          {onClose && (
            <button
              type="button"
              onClick={handleCloseWindow}
              className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer mr-1"
              title="إغلاق (ESC)"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* شريط التبويبات المدمجة */}
      <div className="bg-[#192a34] px-4 pt-2.5 border-b border-[#c2c9d6] shrink-0">
        <div className="flex items-end gap-1.5">
          <button
            type="button"
            onClick={() => setActiveTab('exchange')}
            className={`px-6 py-2 text-xs font-extrabold rounded-t-xl transition-all cursor-pointer border-t-2 border-x flex items-center gap-2 ${
              activeTab === 'exchange'
                ? 'bg-[#edf0f5] text-[#071115] border-[#c2c9d6] border-t-[#00d2be] relative z-10 -mb-[1px] pb-2.5 shadow-sm'
                : 'bg-[#0f1a21] text-slate-300 hover:text-white border-[#343a46] hover:bg-[#2a2f3a]'
            }`}
          >
            <Coins className={`w-3.5 h-3.5 ${activeTab === 'exchange' ? 'text-[#008e86]' : 'text-[#00d2be]'}`} />
            <span>صرافة</span>
            {editingTx && (
              <span className="w-2 h-2 rounded-full bg-[#00d2be]" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('history')}
            className={`px-6 py-2 text-xs font-extrabold rounded-t-xl transition-all cursor-pointer border-t-2 border-x flex items-center gap-2 ${
              activeTab === 'history'
                ? 'bg-[#edf0f5] text-[#071115] border-[#c2c9d6] border-t-[#00d2be] relative z-10 -mb-[1px] pb-2.5 shadow-sm'
                : 'bg-[#0f1a21] text-slate-300 hover:text-white border-[#343a46] hover:bg-[#2a2f3a]'
            }`}
          >
            <Receipt className={`w-3.5 h-3.5 ${activeTab === 'history' ? 'text-[#008e86]' : 'text-[#00d2be]'}`} />
            <span>الحركات</span>
            {exchangeHistory.length > 0 && (
              <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono font-bold ${
                activeTab === 'history' ? 'bg-[#102027] text-[#2ee6d5]' : 'bg-[#263c4b] text-slate-200'
              }`}>
                {exchangeHistory.length}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* جسم النافذة الفضي الموحّد */}
      <div className="p-3.5 sm:p-4 space-y-2.5 bg-[#e5ebef] flex-1 min-h-0 overflow-y-auto">
      {errorToast && (
        <div className="bg-rose-50 border border-rose-300 text-rose-900 px-3.5 py-2.5 rounded-xl flex items-center justify-between text-xs font-bold shadow-xs">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{errorToast}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorToast(null)}
            className="text-rose-700 hover:text-rose-950 text-xs px-1 cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {showSuccessToast && (
        <div className="bg-emerald-50 border border-emerald-300 text-emerald-950 px-3.5 py-2.5 rounded-xl flex items-center justify-between text-xs font-bold shadow-xs">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{showSuccessToast}</span>
          </div>
          <div className="flex items-center gap-2">
            {lastCreatedTx && canPrintExchange && (
              <button
                type="button"
                onClick={() => onViewReceipt(lastCreatedTx)}
                className="fin-btn-emerald px-3 py-1 rounded-lg text-xs flex items-center gap-1 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>طباعة السند</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowSuccessToast(null)}
              className="text-emerald-700 hover:text-emerald-900 text-xs px-1 cursor-pointer"
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {activeTab === 'exchange' && (
        <div className="space-y-3.5">
          {editingTx && (
            <div className="fin-total-gold px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
              <div className="flex items-center gap-2">
                <Edit3 className="w-4 h-4 text-[#071115] shrink-0" />
                <div>
                  <span className="text-[#071115]">
                    أنت تقوم الآن بتعديل أصل الحركة رقم: <strong className="font-mono font-black">({editingTx.code})</strong>
                  </span>
                  <p className="text-[11px] text-[#3b424f] font-medium">
                    تاريخ الإنشاء الأصلي: {editingTx.createdAt} — يمكنك تعديل الحقول وحفظ التعديل مباشرة.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleResetToNew}
                className="fin-btn-dark px-3 py-1.5 rounded-lg text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 text-[#2ee6d5]" />
                <span>إلغاء التعديل وسند جديد</span>
              </button>
            </div>
          )}

          {/* بطاقة بيانات الصرافة الرئيسية */}
          <div className="fin-panel p-4 space-y-4">
            <div className="fin-section-head -mx-4 -mt-4 px-4 py-2 rounded-t-xl flex items-center justify-between text-xs font-extrabold">
              <span>بيانات عملية الصرافة والحساب المالي</span>
              <span className="font-mono text-[#2ee6d5]">
                {operationType === 'buy' ? 'عملية شراء عملة' : 'عملية بيع عملة'} • {settlementType === 'cash' ? 'نقدي' : 'آجل'}
              </span>
            </div>

            {/* السطر الأول: التاريخ | العملة | المبلغ | سعر الصرف | الناتج */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5 items-end pt-1">
              {/* 0. تاريخ القيد (يدعم التواريخ السابقة) */}
              <div className="space-y-1.5">
                <label className="flex items-center gap-1.5 text-xs font-extrabold text-[#102027]">
                  <Calendar className="w-3.5 h-3.5 text-[#008f83]" />
                  <span>التاريخ</span>
                </label>
                <input
                  type="date"
                  value={entryDate}
                  onChange={(e) => setEntryDate(e.target.value)}
                  className="w-full h-10 px-3 bg-white border border-[#b0bcc6] rounded-xl font-mono text-xs font-black text-[#071115] text-center cursor-pointer"
                  title="يمكنك اختيار تاريخ سابق لتسجيل القيد"
                />
              </div>

              {/* 1. العملة */}
              <div className="space-y-1.5">
                <label className="block text-xs font-extrabold text-[#102027]">العملة</label>
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                  className="w-full h-10 px-3 bg-white border border-[#b0bcc6] rounded-xl font-bold text-[#071115] text-sm cursor-pointer"
                >
                  <option value="USD">USD 🇺🇸 دولار أمريكي</option>
                  <option value="EUR">EUR 🇪🇺 يورو</option>
                  <option value="TRY">TRY 🇹🇷 ليرة تركية</option>
                  <option value="AED">AED 🇦🇪 درهم إماراتي</option>
                  <option value="GBP">GBP 🇬🇧 باوند إسترليني</option>
                  <option value="IQD">IQD 🇮🇶 دينار عراقي</option>
                </select>
              </div>

              {/* 2. المبلغ */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-extrabold text-[#102027]">المبلغ</label>
                  <span className="text-[10px] text-[#4b5563] font-mono font-bold">{currency}</span>
                </div>
                <input
                  type="text"
                  value={amountStr}
                  onChange={(e) => setAmountStr(formatWithCommas(e.target.value))}
                  placeholder="0"
                  className="w-full h-10 px-3 bg-white border border-[#b0bcc6] rounded-xl font-mono tabular-nums text-base font-black text-[#071115]"
                />
              </div>

              {/* 3. سعر الصرف */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-extrabold text-[#102027]">سعر الصرف</label>
                  <span className="text-[10px] text-[#4b5563] font-mono">1 {currency}</span>
                </div>
                <div className="relative">
                  <input
                    type="text"
                    value={rateStr}
                    onChange={(e) => {
                      const val = e.target.value.replace(/,/g, '');
                      if (Number(val) > 10000) {
                        setRateStr(formatWithCommas(Math.round(Number(val) / 100)));
                      } else {
                        setRateStr(formatWithCommas(e.target.value));
                      }
                    }}
                    placeholder="1,520"
                    className="w-full h-10 px-3 pl-9 bg-white border border-[#b0bcc6] rounded-xl font-mono tabular-nums text-base font-black text-[#071115]"
                  />
                  <span className="absolute left-2.5 top-2.5 text-[11px] font-bold text-[#4b5563] pointer-events-none">
                    د.ع
                  </span>
                </div>
              </div>

              {/* 4. الناتج الإجمالي البارز */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-extrabold text-[#102027]">الناتج الإجمالي</label>
                  <span className="text-[10px] text-[#007673] font-extrabold">المعادل بالدينار</span>
                </div>
                <div className="fin-total-dark h-10 px-3 font-mono tabular-nums text-base font-black flex items-center justify-between">
                  <span className="text-[#2ee6d5]">{formatWithCommas(calculatedTotal)}</span>
                  <span className="text-xs font-bold text-slate-300 font-sans">د.ع</span>
                </div>
              </div>
            </div>

            {tafqeetText && (
              <div className="fin-total-gold text-[11px] px-3.5 py-2 font-extrabold flex items-center justify-between">
                <span>المبلغ كتابةً: {tafqeetText}</span>
              </div>
            )}

            {/* السطر الثاني: الطرف المحاسبي + الاسم + التفاصيل */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-start pt-1 border-t border-[#e1e5ed]">
              <div className="lg:col-span-4 space-y-1.5">
                {settlementType === 'cash' ? (
                  <div>
                    <label className="block text-xs font-extrabold text-[#102027] mb-1.5">الصندوق النقدي</label>
                    <select
                      value={selectedCashBoxId}
                      onChange={(e) => setSelectedCashBoxId(e.target.value)}
                      className="w-full h-10 px-3 bg-white border border-[#b0bcc6] rounded-xl font-bold text-[#071115] text-xs cursor-pointer"
                    >
                      {cashBoxes.map((box) => (
                        <option key={box.id} value={box.id}>
                          {box.name} ({formatWithCommas(box.balanceIQD)} د.ع | ${formatWithCommas(box.balanceUSD)})
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div className="relative">
                    <label className="block text-xs font-extrabold text-[#102027] mb-1.5">
                      حساب العميل (دليل الحسابات) <span className="text-rose-600">*</span>
                    </label>
                    <div className="relative" ref={accountDropdownAnchorRef}>
                      <input
                        type="text"
                        value={accountQuery}
                        onChange={(e) => {
                          setAccountQuery(e.target.value);
                          setIsAccountDropdownOpen(true);
                        }}
                        onFocus={() => setIsAccountDropdownOpen(true)}
                        placeholder="اختر أو ابحث عن اسم العميل..."
                        className="w-full h-10 pr-8 pl-3 bg-white border border-[#b0bcc6] rounded-xl font-bold text-[#071115] text-xs"
                      />
                      <Search className="w-3.5 h-3.5 text-[#4b5563] absolute right-2.5 top-3.5 pointer-events-none" />
                    </div>

                    <PortalDropdown
                      isOpen={isAccountDropdownOpen}
                      anchorRef={accountDropdownAnchorRef}
                      onClose={() => setIsAccountDropdownOpen(false)}
                      align="match"
                      minWidth={240}
                      maxWidth={420}
                      maxHeight={220}
                    >
                      <div className="max-h-48 overflow-y-auto divide-y divide-white/10">
                        {filteredClientAccounts.length === 0 ? (
                          <div className="p-3 text-center text-xs text-slate-300">لا توجد حسابات مطابقة</div>
                        ) : (
                          filteredClientAccounts.map((acc) => (
                            <button
                              key={acc.id}
                              type="button"
                              onClick={() => {
                                setSelectedAccountId(acc.id);
                                setAccountQuery(acc.name);
                                setIsAccountDropdownOpen(false);
                              }}
                              className="w-full p-2.5 text-right hover:bg-white/10 flex items-center justify-between text-xs cursor-pointer text-white transition-colors"
                            >
                              <span className="font-bold text-white">{acc.name}</span>
                              <div className="text-left font-mono text-[11px]">
                                <span className={acc.balanceIQD >= 0 ? 'text-emerald-300 font-bold block' : 'text-rose-300 font-bold block'}>
                                  {formatWithCommas(acc.balanceIQD)} د.ع {acc.balanceIQD >= 0 ? '(له)' : '(عليه)'}
                                </span>
                              </div>
                            </button>
                          ))
                        )}
                      </div>
                    </PortalDropdown>
                  </div>
                )}
              </div>

              {settlementType === 'cash' ? (
                <div className="lg:col-span-3 space-y-1.5">
                  <label className="block text-xs font-extrabold text-[#102027]">اسم الزبون (للطباعة)</label>
                  <input
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="عميل نقدي"
                    className="w-full h-10 px-3 bg-white border border-[#b0bcc6] rounded-xl text-xs font-medium text-[#071115]"
                  />
                </div>
              ) : (
                <div className="lg:col-span-3 space-y-1.5">
                  <label className="block text-xs font-extrabold text-[#102027]">رصيد العميل الحالي</label>
                  <div className="h-10 px-3 bg-[#f2f5f7] border border-[#bcc7cf] rounded-xl flex items-center text-xs font-mono">
                    {selectedAccount ? (
                      <span className={selectedAccount.balanceIQD >= 0 ? 'text-emerald-700 font-bold' : 'text-rose-700 font-bold'}>
                        {formatWithCommas(selectedAccount.balanceIQD)} د.ع {selectedAccount.balanceIQD >= 0 ? '(له)' : '(عليه)'}
                      </span>
                    ) : (
                      <span className="text-[#4b5563]">حدد العميل</span>
                    )}
                  </div>
                </div>
              )}

              <div className="lg:col-span-5 space-y-1.5">
                <label className="block text-xs font-extrabold text-[#102027]">التفاصيل / البيان</label>
                <input
                  type="text"
                  value={details}
                  onChange={(e) => setDetails(e.target.value)}
                  placeholder="بيان العملية..."
                  className="w-full h-10 px-3 bg-white border border-[#b0bcc6] rounded-xl text-xs font-medium text-[#071115]"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'history' && (
        <div className="space-y-3.5">
          <div className="fin-panel-silver p-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 flex-1 min-w-[240px]">
              <div className="relative w-full">
                <input
                  type="text"
                  value={historySearchQuery}
                  onChange={(e) => setHistorySearchQuery(e.target.value)}
                  placeholder="بحث في الحركات برقم السند، العميل، البيان..."
                  className="w-full h-9 pr-8 pl-3 bg-white border border-[#b0bcc6] rounded-lg text-xs font-medium text-[#071115]"
                />
                <Search className="w-3.5 h-3.5 text-[#4b5563] absolute right-2.5 top-2.5 pointer-events-none" />
              </div>
            </div>

            <div className="flex items-center gap-1.5 text-xs">
              <span className="text-[#3f4652] font-bold">النوع:</span>
              <button
                type="button"
                onClick={() => setHistoryTypeFilter('all')}
                className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer ${
                  historyTypeFilter === 'all' ? 'fin-btn-gold' : 'fin-btn-silver'
                }`}
              >
                الكل ({exchangeHistory.length})
              </button>
              <button
                type="button"
                onClick={() => setHistoryTypeFilter('buy')}
                className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer ${
                  historyTypeFilter === 'buy' ? 'fin-btn-emerald' : 'fin-btn-silver'
                }`}
              >
                شراء
              </button>
              <button
                type="button"
                onClick={() => setHistoryTypeFilter('sell')}
                className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer ${
                  historyTypeFilter === 'sell' ? 'fin-btn-dark text-[#2ee6d5]' : 'fin-btn-silver'
                }`}
              >
                بيع
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="fin-total-dark p-3 flex items-center justify-between">
              <span className="text-slate-200 font-bold">إجمالي شراء USD:</span>
              <span className="font-mono font-black text-emerald-400 text-sm">
                ${formatWithCommas(historyTotals.totalBuyUSD)}
              </span>
            </div>
            <div className="fin-total-gold p-3 flex items-center justify-between">
              <span className="text-[#071115] font-extrabold">إجمالي بيع USD:</span>
              <span className="font-mono font-black text-[#071115] text-sm">
                ${formatWithCommas(historyTotals.totalSellUSD)}
              </span>
            </div>
            <div className="fin-panel p-3 flex items-center justify-between">
              <span className="text-[#3f4652] font-bold">المقابل الإجمالي (IQD):</span>
              <span className="font-mono font-black text-[#071115] text-sm">
                {formatWithCommas(historyTotals.totalIQD)} د.ع
              </span>
            </div>
          </div>

          <div className="fin-panel overflow-hidden">
            <div className="overflow-x-auto max-h-80">
              <table className="fin-table w-full text-right text-xs">
                <thead className="sticky top-0 z-10">
                  <tr>
                    <th className="py-2.5 px-3">رقم السند</th>
                    <th className="py-2.5 px-3">التاريخ والوقت</th>
                    <th className="py-2.5 px-3">النوع</th>
                    <th className="py-2.5 px-3">التسوية</th>
                    <th className="py-2.5 px-3">المبلغ</th>
                    <th className="py-2.5 px-3">سعر الصرف</th>
                    <th className="py-2.5 px-3">الناتج (د.ع)</th>
                    <th className="py-2.5 px-3">البيان / الحساب</th>
                    <th className="py-2.5 px-3 text-center min-w-[210px]">الإجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e1e5ed]">
                  {filteredHistory.length > 0 ? (
                    filteredHistory.map((item) => {
                      const isBuy = item.exchangeOperationType === 'buy' || item.titleAr.includes('شراء');
                      const isCredit = item.exchangeSettlementType === 'credit' || item.transferSettlementType === 'credit';
                      const isCanceled = item.status === 'canceled';

                      return (
                        <tr
                          key={item.id}
                          className={isCanceled ? 'bg-rose-50/40 text-slate-400' : ''}
                        >
                          <td className="py-2.5 px-3 font-mono font-bold text-[#071115]">
                            <div className="flex items-center gap-1.5">
                              <span>{item.code}</span>
                              {isCanceled && (
                                <span className="text-[9px] px-1.5 py-0.2 bg-rose-100 text-rose-700 rounded-md font-bold">
                                  ملغى
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-[#4b5563] font-mono text-[11px] whitespace-nowrap">
                            {item.createdAt ? item.createdAt.slice(0, 16) : '-'}
                          </td>
                          <td className="py-2.5 px-3">
                            <span className={`px-2 py-0.5 rounded-md font-bold text-[10px] ${
                              isCanceled
                                ? 'bg-slate-200 text-slate-600'
                                : isBuy ? 'bg-emerald-100 text-emerald-900' : 'bg-[#fef3c7] text-[#071115]'
                            }`}>
                              {isBuy ? 'شراء' : 'بيع'} {item.currency}
                            </span>
                          </td>
                          <td className="py-2.5 px-3">
                            <span className={`px-2 py-0.5 rounded-md font-bold text-[10px] ${
                              isCredit ? 'bg-[#fef3c7] text-[#071115]' : 'bg-[#e1e7ec] text-[#102027]'
                            }`}>
                              {isCredit ? 'آجل' : 'نقدي'}
                            </span>
                          </td>
                          <td className={`py-2.5 px-3 font-mono font-bold whitespace-nowrap ${isCanceled ? 'line-through text-slate-400' : 'text-[#071115]'}`}>
                            {formatWithCommas(item.amount)} {item.currency}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-[#3f4652]">
                            {formatWithCommas(item.exchangeRate || 0)}
                          </td>
                          <td className={`py-2.5 px-3 font-mono font-bold whitespace-nowrap ${isCanceled ? 'line-through text-slate-400' : 'text-emerald-800'}`}>
                            {formatWithCommas(item.targetAmount || 0)}
                          </td>
                          <td className="py-2.5 px-3 text-[#4b5563] text-[11px] truncate max-w-[170px]" title={item.notes || ''}>
                            {item.accountName || item.senderName || item.notes || '-'}
                          </td>

                          <td className="py-2 px-3 text-center whitespace-nowrap">
                            <div className="flex items-center justify-center gap-1.5">
                              {isCanceled ? (
                                <span className="px-2 py-1 bg-slate-100 text-slate-400 text-[10px] font-bold rounded-lg border border-slate-200">
                                  ملغى
                                </span>
                              ) : canDeleteExchange ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setCancellingTx(item);
                                    setCancelReasonInput('');
                                  }}
                                  className="px-2.5 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                                  title="إلغاء حركة الصرافة وعكس الأثر المالي"
                                >
                                  <Ban className="w-3 h-3 text-rose-600" />
                                  <span>إلغاء</span>
                                </button>
                              ) : null}

                              {canEditExchange && (
                                <button
                                  type="button"
                                  onClick={() => handleOpenOriginalTransaction(item)}
                                  className="fin-btn-gold px-2.5 py-1 rounded-lg text-[11px] flex items-center gap-1 cursor-pointer"
                                  title="العودة للقيد وإجراء التعديلات عليه"
                                >
                                  <FileText className="w-3 h-3" />
                                  <span>أصل الحركه</span>
                                </button>
                              )}

                              {canPrintExchange && (
                                <button
                                  type="button"
                                  onClick={() => onViewReceipt(item)}
                                  className="fin-btn-silver px-2.5 py-1 rounded-lg text-[11px] flex items-center gap-1 cursor-pointer"
                                  title="طباعة سند الصرافة"
                                >
                                  <Printer className="w-3 h-3" />
                                  <span>طباعة</span>
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan={9} className="py-8 text-center text-[#4b5563]">
                        لا توجد حركات مطابقة للبحث أو التصفية الحالية.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
      </div>

      {/* شريط الأزرار السفلية: حفظ، جديد، إلغاء فقط */}
      {activeTab === 'exchange' && (
        <div className="fin-footer-bar no-print px-4 py-2.5 flex flex-wrap items-center justify-start gap-2.5 shrink-0">
          <button
            type="button"
            data-enter-submit="true"
            disabled={editingTx ? !canEditExchange : !canCreateExchange}
            onClick={handleSave}
            className="fin-btn-gold h-9 px-5 rounded-lg text-xs font-black flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5 text-[#071115]" />
            <span>{editingTx ? 'حفظ التعديل' : 'حفظ'}</span>
          </button>

          <button
            type="button"
            onClick={handleResetToNew}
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
      )}

      </div>

      {/* نافذة منبثقة: تأكيد إلغاء حركة الصرافة وعكس القيد المحاسبي */}
      {cancellingTx && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-150"
          onClick={() => setCancellingTx(null)}
        >
          <div
            className="fin-window w-full max-w-md"
            onClick={(e) => e.stopPropagation()}
            dir="rtl"
          >
            <div className="fin-window-header px-5 py-3.5 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="fin-header-badge w-8 h-8 rounded-lg flex items-center justify-center">
                  <AlertTriangle className="w-4 h-4" />
                </div>
                <h3 className="text-sm font-black text-white">تأكيد إلغاء حركة الصرافة</h3>
              </div>
              <button
                type="button"
                onClick={() => setCancellingTx(null)}
                className="text-white/80 hover:text-white p-1 rounded-lg hover:bg-white/15 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3 text-xs bg-[#e5ebef]">
              <p className="text-[#071115] font-bold leading-relaxed">
                هل أنت متأكد من إلغاء حركة الصرافة رقم <strong className="font-mono">({cancellingTx.code})</strong>؟
              </p>

              <div className="fin-panel p-3 space-y-1.5 font-bold text-[#071115]">
                <div className="flex justify-between">
                  <span className="text-[#4b5563]">المبلغ:</span>
                  <span className="font-mono font-black">{formatWithCommas(cancellingTx.amount)} {cancellingTx.currency}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#4b5563]">الناتج بالدينار:</span>
                  <span className="font-mono font-black">{formatWithCommas(cancellingTx.targetAmount || 0)} د.ع</span>
                </div>
                <div className="text-[11px] text-rose-700 pt-1.5 border-t border-[#e1e5ed]">
                  سيتم عكس المبلغ وإرجاع الرصيد في الصندوق أو الحساب تلقائياً.
                </div>
              </div>

              <div className="space-y-1 pt-1">
                <label className="block text-xs font-extrabold text-[#102027]">سبب الإلغاء (اختياري):</label>
                <input
                  type="text"
                  value={cancelReasonInput}
                  onChange={(e) => setCancelReasonInput(e.target.value)}
                  placeholder="اكتب سبب إلغاء السند هنا..."
                  className="w-full h-9 px-3 bg-white border border-[#b0bcc6] rounded-xl text-xs font-medium text-[#071115]"
                />
              </div>
            </div>

            <div className="fin-footer-bar p-3.5 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={handleConfirmCancel}
                className="fin-btn-danger px-4 py-2 rounded-xl text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <Ban className="w-3.5 h-3.5" />
                <span>تأكيد الإلغاء وعكس القيد</span>
              </button>

              <button
                type="button"
                onClick={() => setCancellingTx(null)}
                className="fin-btn-silver px-4 py-2 rounded-xl text-xs cursor-pointer"
              >
                تراجع (ESC)
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
