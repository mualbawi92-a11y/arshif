import React, { useState, useMemo, useEffect, useRef } from 'react';
import { 
  X, 
  RotateCcw, 
  Printer, 
  Eye, 
  CheckCircle2, 
  AlertCircle, 
  HandCoins, 
  Building2, 
  User, 
  Phone, 
  MapPin, 
  Calendar, 
  Clock, 
  Search,
  ArrowDownLeft,
  DollarSign,
  History,
  FileText,
  Ban,
  CheckCircle,
  Coins,
  ChevronDown,
  Landmark,
  Wallet,
  SendHorizontal,
  ArrowLeftRight,
  FileEdit
} from 'lucide-react';
import { TransactionRecord, AccountItem, P2PAgent, CurrencyCode } from '../../../types';
import { SearchableSelect } from '../../common/SearchableSelect';
import { PortalDropdown } from '../../common/PortalDropdown';
import { ExtractedIdentityData, IdArchiveDocument, StagedTransferDocument } from '../../../../../types';
import { AuthArchiveService } from '../../../../../services/authArchive';
import { formatAmountWithCommas } from '../../../../../utils/numberFormat';
import { TransferDocumentsPanel, renderTransferReceiptImage } from '../../../../../components/TransferDocumentsPanel';
import { canUserDoAction } from '../../../utils/permissions';
import { getLocalTodayIso, buildEntryTimestamp } from '../../../utils/entryDate';

interface WebPayoutTransferScreenProps {
  isOpen?: boolean;
  isEmbedded?: boolean;
  onClose?: () => void;
  onNavigateToIssue?: () => void;
  onNavigateToTransfers?: () => void;
  onOpenOriginForEdit?: (tx: TransactionRecord) => void;
  transactions: TransactionRecord[];
  accounts: AccountItem[];
  agents: P2PAgent[];
  onPayout: (txId: string, notes?: string, onAgentAccount?: boolean, targetAccountId?: string, payoutDate?: string) => void;
  onCancelTransfer?: (txId: string, reason?: string) => void;
  onViewReceipt: (tx: TransactionRecord) => void;
  companyName?: string;
  systemUser?: string;
  canAddTransferDocs?: boolean;
  canViewSensitiveDocs?: boolean;
  canDeleteSensitiveDocs?: boolean;
}

export const WebPayoutTransferScreen: React.FC<WebPayoutTransferScreenProps> = ({
  isOpen = true,
  isEmbedded = false,
  onClose,
  onNavigateToIssue,
  onNavigateToTransfers,
  onOpenOriginForEdit,
  transactions,
  accounts,
  agents,
  onPayout,
  onCancelTransfer,
  onViewReceipt,
  companyName = 'شركة الصرافة والتحويل المالي',
  systemUser = 'محمد علي الباوي',
  canAddTransferDocs = true,
  canViewSensitiveDocs = true,
  canDeleteSensitiveDocs = false,
}) => {
  // دالة تحويل رمز العملة إلى نص عربي صريح
  const getCurrencyNameAr = (code: CurrencyCode): string => {
    switch (code) {
      case 'USD': return 'دولار أمريكي';
      case 'IQD': return 'دينار عراقي';
      case 'EUR': return 'يورو';
      case 'AED': return 'درهم إماراتي';
      case 'TRY': return 'ليرة تركية';
      case 'GBP': return 'باون استرليني';
      default: return code;
    }
  };

  // فلاتر البحث العلوية (مطابقة لصورة النموذج القديم)
  const [receiverNameFilter, setReceiverNameFilter] = useState('');
  const [searchAnywhere, setSearchAnywhere] = useState(true);
  const [destinationCityFilter, setDestinationCityFilter] = useState('all');
  const [amountCompareType, setAmountCompareType] = useState<'all' | 'equal' | 'gte' | 'lte'>('all');
  const [amountFilter, setAmountFilter] = useState('');
  const [currencyFilter, setCurrencyFilter] = useState<string>('all');
  const [dateFilter, setDateFilter] = useState<string>(() => {
    const today = new Date();
    const d = String(today.getDate()).padStart(2, '0');
    const m = String(today.getMonth() + 1).padStart(2, '0');
    const y = today.getFullYear();
    return `${d}/${m}/${y}`;
  });

  const [agentFilter, setAgentFilter] = useState('all');
  const [originCityFilter, setOriginCityFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [userFilter, setUserFilter] = useState('all');

  // التبويب النشط: تسليم الحوالات (تسليم) أو الحركات (اليومية)
  const [activeTab, setActiveTab] = useState<'payout' | 'history'>('payout');
  const [historySearchQuery, setHistorySearchQuery] = useState('');
  const [historyStatusFilter, setHistoryStatusFilter] = useState<'all' | 'completed' | 'canceled'>('all');

  // الحوالة المحددة حالياً في الجدول
  const [selectedTxId, setSelectedTxId] = useState<string | null>(null);

  // Pagination State (افتراضي 10 أسطر مع خيارات 10, 25, 50, 100, 1000)
  const [pageSize, setPageSize] = useState<number>(10);
  const [currentPage, setCurrentPage] = useState<number>(1);

  // نافذة تأكيد التسليم المنبثقة
  const [confirmDeliveryModal, setConfirmDeliveryModal] = useState<{
    isOpen: boolean;
    tx: TransactionRecord | null;
    isAgentAccount: boolean;
  }>({
    isOpen: false,
    tx: null,
    isAgentAccount: false,
  });

  const [selectedPayoutAccountId, setSelectedPayoutAccountId] = useState<string>('');
  const [accountSearchQuery, setAccountSearchQuery] = useState<string>('');
  const [isAccountDropdownOpen, setIsAccountDropdownOpen] = useState<boolean>(false);
  const [accountCategoryFilter, setAccountCategoryFilter] = useState<'all' | 'client' | 'bank' | 'other'>('all');

  const [receiverIdNumber, setReceiverIdNumber] = useState('');
  const [deliveryNotes, setDeliveryNotes] = useState('');
  const [payoutDate, setPayoutDate] = useState<string>(() => getLocalTodayIso());
  const [actionSuccessNotice, setActionSuccessNotice] = useState<string | null>(null);
  const [actionErrorNotice, setActionErrorNotice] = useState<string | null>(null);
  const [cancelConfirmTx, setCancelConfirmTx] = useState<TransactionRecord | null>(null);
  const [payoutStagedDocs, setPayoutStagedDocs] = useState<StagedTransferDocument[]>([]);
  const [existingTransferDocs, setExistingTransferDocs] = useState<IdArchiveDocument[]>([]);
  const [isLoadingTransferDocs, setIsLoadingTransferDocs] = useState(false);
  const [docsViewerTx, setDocsViewerTx] = useState<TransactionRecord | null>(null);
  const [viewTransferModalTx, setViewTransferModalTx] = useState<TransactionRecord | null>(null);
  const [openRowDropdownId, setOpenRowDropdownId] = useState<string | null>(null);
  const rowActionAnchorRef = useRef<HTMLElement | null>(null);

  const canCreatePayout = canUserDoAction(null, 'payout_transfer', 'create');
  const canDeletePayout = canUserDoAction(null, 'payout_transfer', 'delete');
  const canPrintPayout = canUserDoAction(null, 'payout_transfer', 'print');

  const notifyPayoutError = (msg: string) => {
    setActionErrorNotice(msg);
    setTimeout(() => setActionErrorNotice(null), 4000);
  };

  // جميع الحسابات المتاحة في دليل الحسابات (عملاء، وكلاء، بنوك، شركات، صناديق...) مع استبعاد الخزنة وحساب النظام
  const availableLedgerAccounts = useMemo(() => {
    return accounts.filter(
      acc =>
        acc.type !== 'vault' &&
        !acc.isSystem &&
        acc.id !== 'sys_unpaid_incoming' &&
        acc.systemType !== 'unpaid_incoming'
    );
  }, [accounts]);

  // الحساب المختار حالياً للتسليم والقيد
  const selectedPayoutAccount = useMemo(() => {
    return availableLedgerAccounts.find(a => a.id === selectedPayoutAccountId) || null;
  }, [availableLedgerAccounts, selectedPayoutAccountId]);

  // تصفية حسابات الدليل المحاسبي بحسب البحث والفئة
  const filteredLedgerAccounts = useMemo(() => {
    let list = availableLedgerAccounts;
    if (accountCategoryFilter === 'client') {
      list = list.filter(a => a.type === 'client');
    } else if (accountCategoryFilter === 'bank') {
      list = list.filter(a => a.type === 'bank');
    } else if (accountCategoryFilter === 'other') {
      list = list.filter(a => a.type !== 'client' && a.type !== 'bank');
    }

    if (!accountSearchQuery.trim()) return list;
    const q = accountSearchQuery.toLowerCase().trim();
    return list.filter(a => 
      a.name.toLowerCase().includes(q) ||
      (a.code && a.code.toLowerCase().includes(q)) ||
      (a.phone && a.phone.includes(q)) ||
      (a.city && a.city.toLowerCase().includes(q))
    );
  }, [availableLedgerAccounts, accountCategoryFilter, accountSearchQuery]);

  // دالة مساعدة لتصنيف وتلوين شارات أنواع الحسابات
  const getAccountTypeLabel = (type: string) => {
    switch (type) {
      case 'bank': return { label: 'بنك / وكيل', color: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
      case 'client': return { label: 'عميل / زبون', color: 'bg-amber-50 text-[#1b3a4b] border-amber-200' };
      case 'supplier': return { label: 'شركة / جهة', color: 'bg-indigo-50 text-indigo-700 border-indigo-200' };
      case 'cash_box': return { label: 'صندوق نقدية', color: 'bg-amber-50 text-amber-700 border-amber-200' };
      case 'expenses': return { label: 'مصروفات', color: 'bg-rose-50 text-rose-700 border-rose-200' };
      case 'revenues': return { label: 'إيرادات', color: 'bg-teal-50 text-teal-700 border-teal-200' };
      default: return { label: 'حساب', color: 'bg-slate-50 text-slate-700 border-slate-200' };
    }
  };

  // دالة مساعدة لتنسيق الرصيد حسب قواعد الدائن (له 🟢 أخضر) والمدين (عليه 🔴 أحمر)
  const renderAccountBalanceBadge = (bal: number, curr: string) => {
    if (bal > 0) {
      return (
        <span className="inline-flex items-center gap-1 font-mono font-bold text-[11px] text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
          <span>{bal.toLocaleString('en-US')} {curr}</span>
          <span className="text-[9px] font-bold text-emerald-800">(له 🟢)</span>
        </span>
      );
    } else if (bal < 0) {
      return (
        <span className="inline-flex items-center gap-1 font-mono font-bold text-[11px] text-rose-700 bg-rose-50 px-1.5 py-0.5 rounded border border-rose-200">
          <span>{Math.abs(bal).toLocaleString('en-US')} {curr}</span>
          <span className="text-[9px] font-bold text-rose-800">(عليه 🔴)</span>
        </span>
      );
    } else {
      return (
        <span className="inline-flex items-center gap-1 font-mono font-bold text-[11px] text-slate-500 bg-slate-50 px-1.5 py-0.5 rounded border border-slate-200">
          <span>0 {curr}</span>
          <span className="text-[9px] text-slate-400">(متزن)</span>
        </span>
      );
    }
  };

  // الرصيد المتوقع لحساب الوكيل بعد تسليم الحوالة (يصبح الوكيل دائناً بالمبلغ +)
  const expectedNewBalanceUSD = selectedPayoutAccount && confirmDeliveryModal.tx
    ? (confirmDeliveryModal.tx.currency === 'USD' ? selectedPayoutAccount.balanceUSD + confirmDeliveryModal.tx.amount : selectedPayoutAccount.balanceUSD)
    : 0;
  const expectedNewBalanceIQD = selectedPayoutAccount && confirmDeliveryModal.tx
    ? (confirmDeliveryModal.tx.currency === 'IQD' ? selectedPayoutAccount.balanceIQD + confirmDeliveryModal.tx.amount : selectedPayoutAccount.balanceIQD)
    : 0;

  // إفراغ شروط البحث (F3)
  const handleResetFilters = () => {
    setReceiverNameFilter('');
    setSearchAnywhere(true);
    setDestinationCityFilter('all');
    setAmountCompareType('all');
    setAmountFilter('');
    setCurrencyFilter('all');
    setAgentFilter('all');
    setOriginCityFilter('all');
    setStatusFilter('all');
    setUserFilter('all');
  };

  // استخراج المدن المتاحة
  const destinationCities = useMemo(() => {
    const cities = new Set<string>();
    transactions.forEach(t => {
      if (t.destinationCity) cities.add(t.destinationCity);
    });
    return Array.from(cities);
  }, [transactions]);

  const originCities = useMemo(() => {
    const cities = new Set<string>();
    transactions.forEach(t => {
      if (t.originCity) cities.add(t.originCity);
    });
    return Array.from(cities);
  }, [transactions]);

  // قائمة الوكلاء المقيدين
  const agentOptions = useMemo(() => {
    const set = new Set<string>();
    transactions.forEach(t => {
      if (t.agentName) set.add(t.agentName);
      if (t.senderName && t.senderName.includes('شركة') || t.senderName.includes('مكتب') || t.senderName.includes('صرافة')) {
        set.add(t.senderName);
      }
    });
    agents.forEach(a => set.add(`${a.officeName} (${a.city})`));
    set.add('(متوقف)احسان تركيا');
    set.add('شركة النور دبي');
    set.add('صرافة الرافدين أربيل');
    return Array.from(set);
  }, [transactions, agents]);

  // تصفية الحوالات المعروضة في الجدول
  const filteredTransactions = useMemo(() => {
    return transactions.filter(tx => {
      // فقط الحوالات القابلة للاستلام أو الواردة
      // 1. اسم المستلم أو أينما وجد
      if (receiverNameFilter.trim()) {
        const q = receiverNameFilter.trim().toLowerCase();
        if (searchAnywhere) {
          const matchReceiver = (tx.receiverName || '').toLowerCase().includes(q);
          const matchSender = (tx.senderName || '').toLowerCase().includes(q);
          const matchPhone = (tx.receiverPhone || '').includes(q) || (tx.senderPhone || '').includes(q);
          const matchCode = (tx.code || '').includes(q);
          if (!matchReceiver && !matchSender && !matchPhone && !matchCode) return false;
        } else {
          if (!(tx.receiverName || '').toLowerCase().includes(q)) return false;
        }
      }

      // 2. مدينة الاستلام
      if (destinationCityFilter !== 'all') {
        if (tx.destinationCity !== destinationCityFilter) return false;
      }

      // 3. المبلغ
      if (amountFilter.trim() && amountCompareType !== 'all') {
        const cleanVal = parseFloat(amountFilter.replace(/,/g, ''));
        if (!isNaN(cleanVal)) {
          if (amountCompareType === 'equal' && tx.amount !== cleanVal) return false;
          if (amountCompareType === 'gte' && tx.amount < cleanVal) return false;
          if (amountCompareType === 'lte' && tx.amount > cleanVal) return false;
        }
      }

      // 4. العملة
      if (currencyFilter !== 'all') {
        if (tx.currency !== currencyFilter) return false;
      }

      // 5. الوكيل
      if (agentFilter !== 'all') {
        const matchAgent = tx.agentName === agentFilter || 
          tx.senderName === agentFilter ||
          (tx.notes || '').includes(agentFilter);
        if (!matchAgent) return false;
      }

      // 6. مدينة الإرسال
      if (originCityFilter !== 'all') {
        if (tx.originCity !== originCityFilter) return false;
      }

      // 7. الحالة
      if (statusFilter !== 'all') {
        if (statusFilter === 'ready' && tx.status !== 'ready_for_pickup' && tx.status !== 'pending') return false;
        if (statusFilter === 'completed' && tx.status !== 'completed') return false;
        if (statusFilter === 'canceled' && tx.status !== 'canceled') return false;
      }

      // 8. المستخدم
      if (userFilter !== 'all') {
        if (tx.createdBy && !tx.createdBy.includes(userFilter)) return false;
      }

      return true;
    });
  }, [
    transactions,
    receiverNameFilter,
    searchAnywhere,
    destinationCityFilter,
    amountCompareType,
    amountFilter,
    currencyFilter,
    agentFilter,
    originCityFilter,
    statusFilter,
    userFilter,
  ]);

  // Reset page to 1 whenever filters or pageSize change
  useEffect(() => {
    setCurrentPage(1);
  }, [
    receiverNameFilter,
    searchAnywhere,
    destinationCityFilter,
    amountCompareType,
    amountFilter,
    currencyFilter,
    agentFilter,
    originCityFilter,
    statusFilter,
    userFilter,
    pageSize,
  ]);

  // Total pages and valid current page
  const totalPages = Math.max(1, Math.ceil(filteredTransactions.length / pageSize));
  const validCurrentPage = Math.min(currentPage, totalPages);

  // Paginated records for current page view
  const paginatedTransactions = useMemo(() => {
    const start = (validCurrentPage - 1) * pageSize;
    return filteredTransactions.slice(start, start + pageSize);
  }, [filteredTransactions, validCurrentPage, pageSize]);

  const startIndex = filteredTransactions.length === 0 ? 0 : (validCurrentPage - 1) * pageSize + 1;
  const endIndex = Math.min(validCurrentPage * pageSize, filteredTransactions.length);

  // تحديد أول حوالة تلقائياً إذا لم تكن محددة ضمن الصفحة الحالية
  useEffect(() => {
    if (paginatedTransactions.length > 0) {
      if (!selectedTxId || !paginatedTransactions.some(t => t.id === selectedTxId)) {
        setSelectedTxId(paginatedTransactions[0].id);
      }
    } else if (filteredTransactions.length === 0) {
      setSelectedTxId(null);
    }
  }, [paginatedTransactions, selectedTxId, filteredTransactions.length]);

  // استخراج كائن الحوالة المحددة حالياً
  const selectedTx = useMemo(() => {
    return filteredTransactions.find(t => t.id === selectedTxId) || null;
  }, [filteredTransactions, selectedTxId]);

  // استخراج معلومات الوكيل (الاسم ورقم الهاتف) للحوالة المحددة حالياً لعرضها في الشريط العلوي
  const selectedTxAgentInfo = useMemo(() => {
    if (!selectedTx) return { name: '—', phone: '—' };
    
    // اسم الوكيل
    const agentName = selectedTx.agentName || selectedTx.accountName || (
      selectedTx.senderName && (selectedTx.senderName.includes('شركة') || selectedTx.senderName.includes('مكتب') || selectedTx.senderName.includes('صرافة'))
        ? selectedTx.senderName
        : '(متوقف)احسان تركيا'
    );
    
    // محاولة مطابقة هاتف الوكيل من قائمة الوكلاء أو هاتف المرسل أو هاتف افتراضي
    const matchedAgent = agents.find(a => 
      (selectedTx.agentName && (a.name === selectedTx.agentName || a.officeName === selectedTx.agentName)) ||
      (agentName && (a.name.includes(agentName) || a.officeName.includes(agentName) || agentName.includes(a.name) || agentName.includes(a.officeName)))
    );

    const phone = matchedAgent?.phone || selectedTx.senderPhone || '+90 532 123 4567';

    return {
      name: agentName,
      phone: phone
    };
  }, [selectedTx, agents]);

  // إجماليات المبالغ للحوالات المفلترة
  const totals = useMemo(() => {
    const count = filteredTransactions.length;
    let sumUSD = 0;
    let sumIQD = 0;

    filteredTransactions.forEach(t => {
      if (t.currency === 'USD') sumUSD += t.amount;
      else if (t.currency === 'IQD') sumIQD += t.amount;
      else sumUSD += t.amount;
    });

    let sumString = '';
    if (currencyFilter === 'USD') {
      sumString = `${sumUSD.toLocaleString('en-US')} دولار أمريكي`;
    } else if (currencyFilter === 'IQD') {
      sumString = `${sumIQD.toLocaleString('en-US')} دينار عراقي`;
    } else {
      if (sumUSD > 0 && sumIQD > 0) {
        sumString = `${sumUSD.toLocaleString('en-US')} دولار + ${sumIQD.toLocaleString('en-US')} د.ع`;
      } else if (sumUSD > 0) {
        sumString = `${sumUSD.toLocaleString('en-US')} دولار أمريكي`;
      } else if (sumIQD > 0) {
        sumString = `${sumIQD.toLocaleString('en-US')} دينار عراقي`;
      } else {
        sumString = '0.00';
      }
    }

    return {
      count,
      sumString,
    };
  }, [filteredTransactions, currencyFilter]);

  // فتح نافذة تأكيد الصرف
  const handleOpenDeliveryModal = (isAgentAccount: boolean, targetTx?: TransactionRecord) => {
    const txToDeliver = targetTx ?? selectedTx;
    if (!canCreatePayout) {
      notifyPayoutError('ليس لديك صلاحية تنفيذ تسليم الحوالات.');
      return;
    }
    if (!txToDeliver) {
      notifyPayoutError('يرجى تحديد حوالة من الجدول أولاً');
      return;
    }
    if (txToDeliver.status === 'completed') {
      notifyPayoutError('هذه الحوالة تم تسليمها مسبقاً بالفعل!');
      return;
    }
    if (txToDeliver.status === 'canceled') {
      notifyPayoutError('هذه الحوالة ملغاة ولا يمكن تسليمها!');
      return;
    }

    // محاولة مطابقة الحساب الأنسب تلقائياً من دليل الحسابات (الوكيل المحدد في الحوالة أولاً)
    let initialAccountId = '';
    const match =
      (txToDeliver.agentBankId && availableLedgerAccounts.find(a => a.id === txToDeliver.agentBankId)) ||
      availableLedgerAccounts.find(a => 
        (txToDeliver.agentName && a.name.toLowerCase() === txToDeliver.agentName.toLowerCase()) ||
        (txToDeliver.accountName && a.name.toLowerCase() === txToDeliver.accountName.toLowerCase()) ||
        (txToDeliver.senderName && a.name.toLowerCase() === txToDeliver.senderName.toLowerCase()) ||
        (txToDeliver.agentName && a.name.toLowerCase().includes(txToDeliver.agentName.toLowerCase())) ||
        (txToDeliver.senderName && a.name.toLowerCase().includes(txToDeliver.senderName.toLowerCase()))
      );

    if (match) {
      initialAccountId = match.id;
    } else {
      const firstBank = availableLedgerAccounts.find(a => a.type === 'bank');
      const firstClient = availableLedgerAccounts.find(a => a.type === 'client');
      initialAccountId = firstBank?.id || firstClient?.id || availableLedgerAccounts[0]?.id || '';
    }

    setSelectedPayoutAccountId(initialAccountId);
    setAccountSearchQuery('');
    setIsAccountDropdownOpen(false);
    setAccountCategoryFilter('all');
    setReceiverIdNumber('');
    setDeliveryNotes('');
    setPayoutDate(getLocalTodayIso());
    setPayoutStagedDocs([]);
    setExistingTransferDocs([]);

    if (AuthArchiveService.getToken() && txToDeliver.code) {
      setIsLoadingTransferDocs(true);
      AuthArchiveService.getDocumentsByTransfer(txToDeliver.code)
        .then((docs) => setExistingTransferDocs(docs))
        .finally(() => setIsLoadingTransferDocs(false));
    }

    setConfirmDeliveryModal({
      isOpen: true,
      tx: txToDeliver,
      isAgentAccount,
    });
  };

  const closeDeliveryModal = () => {
    setConfirmDeliveryModal({ isOpen: false, tx: null, isAgentAccount: false });
    setSelectedPayoutAccountId('');
    setAccountSearchQuery('');
    setIsAccountDropdownOpen(false);
    setAccountCategoryFilter('all');
    setReceiverIdNumber('');
    setDeliveryNotes('');
    setPayoutDate(getLocalTodayIso());
    setPayoutStagedDocs([]);
    setExistingTransferDocs([]);
  };

  const closeDocsViewerModal = () => {
    setDocsViewerTx(null);
    setPayoutStagedDocs([]);
    setExistingTransferDocs([]);
  };

  // تأكيد التسليم الفعلي
  const handleConfirmDelivery = () => {
    if (!canCreatePayout) {
      notifyPayoutError('ليس لديك صلاحية تنفيذ تسليم الحوالات.');
      setConfirmDeliveryModal({ isOpen: false, tx: null, isAgentAccount: false });
      return;
    }
    if (!confirmDeliveryModal.tx) return;

    if (confirmDeliveryModal.isAgentAccount && !selectedPayoutAccountId) {
      notifyPayoutError('يرجى اختيار الحساب المراد تنزيل الحوالة عليه من دليل الحسابات');
      return;
    }

    const selectedAcc = availableLedgerAccounts.find(a => a.id === selectedPayoutAccountId);
    const targetAccountName = selectedAcc ? selectedAcc.name : '';

    const notes = deliveryNotes.trim() 
      ? `${deliveryNotes.trim()} (هوية المستلم: ${receiverIdNumber || 'غير محدد'})${confirmDeliveryModal.isAgentAccount ? ` [قيد على حساب: ${targetAccountName}]` : ''}`
      : `تسليم للمستفيد باليد (هوية: ${receiverIdNumber || 'متحقق منها'})${confirmDeliveryModal.isAgentAccount ? ` [قيد على حساب: ${targetAccountName}]` : ''}`;

    const deliveredTx = confirmDeliveryModal.tx;
    const isAgentDelivery = confirmDeliveryModal.isAgentAccount;
    const capturedReceiverId = receiverIdNumber.trim();
    const capturedStagedDocs = [...payoutStagedDocs];
    const capturedPayoutDate = payoutDate || getLocalTodayIso();
    const opTimestamp = buildEntryTimestamp(capturedPayoutDate);

    onPayout(
      deliveredTx.id,
      notes,
      isAgentDelivery,
      isAgentDelivery ? selectedPayoutAccountId : undefined,
      capturedPayoutDate
    );

    const opIso = opTimestamp.replace(' ', 'T');
    const payoutReceiptImg = renderTransferReceiptImage({
      transferCode: deliveredTx.code,
      stage: isAgentDelivery ? 'تسليم حوالة على حساب وكيل' : 'تسليم حوالة نقدية',
      senderName: deliveredTx.senderName,
      receiverName: deliveredTx.receiverName,
      amount: deliveredTx.amount,
      currency: getCurrencyNameAr(deliveredTx.currency),
      fee: deliveredTx.fee,
      employeeName: systemUser || 'الموظف',
      companyName,
      receiverIdNumber: capturedReceiverId,
      notes,
      operationAt: opTimestamp,
    });

    const docsToArchive = [
      ...capturedStagedDocs.map((d) => ({
        ...d,
        fullName: d.fullName || deliveredTx.receiverName,
        idNumber: d.idNumber || capturedReceiverId,
      })),
      ...(payoutReceiptImg
        ? [
            {
              dataUrl: payoutReceiptImg,
              docStage: 'payout_doc',
              documentLabel: `سند تسليم حوالة #${deliveredTx.code} - ${deliveredTx.receiverName}`,
              documentType: 'وصل تسليم حوالة',
              fullName: deliveredTx.receiverName,
              idNumber: capturedReceiverId,
              scanSource: 'receipt',
              pageCount: 1,
            },
          ]
        : []),
    ];

    if (docsToArchive.length > 0 && AuthArchiveService.getToken()) {
      void AuthArchiveService.attachTransferDocuments({
        transferId: deliveredTx.id,
        transferCode: deliveredTx.code,
        clientAccountId: deliveredTx.accountId || '',
        clientName: deliveredTx.receiverName,
        clientPhone: deliveredTx.receiverPhone || '',
        operationAt: opIso,
        documents: docsToArchive,
      });
    }

    const typeMsg = isAgentDelivery
      ? `وقيد المبلغ على حساب: ${targetAccountName || 'الوكيل'}`
      : 'نقداً من صندوق الشركة';

    setActionSuccessNotice(
      `تم تسليم الحوالة #${deliveredTx.code} بنجاح (${typeMsg}) وأرشفة (${docsToArchive.length}) مستند.`
    );
    setTimeout(() => setActionSuccessNotice(null), 5000);

    setConfirmDeliveryModal({ isOpen: false, tx: null, isAgentAccount: false });
    setSelectedPayoutAccountId('');
    setReceiverIdNumber('');
    setDeliveryNotes('');
    setPayoutDate(getLocalTodayIso());
    setPayoutStagedDocs([]);
    setAccountSearchQuery('');
    setIsAccountDropdownOpen(false);
  };

  // إلغاء التسليم (F7)
  const handleCancelDelivery = (targetTx?: TransactionRecord) => {
    const txToCancel = targetTx ?? selectedTx;
    if (!canDeletePayout) {
      notifyPayoutError('ليس لديك صلاحية إلغاء تسليم الحوالات.');
      return;
    }
    if (!txToCancel) {
      notifyPayoutError('يرجى اختيار حوالة من الجدول أولاً');
      return;
    }
    if (txToCancel.status !== 'completed') {
      notifyPayoutError('الحوالة ليست مسلمة بعد لإلغاء تسليمها!');
      return;
    }

    setCancelConfirmTx(txToCancel);
  };

  const confirmExecuteCancelDelivery = () => {
    if (!cancelConfirmTx) return;
    if (!canDeletePayout) {
      notifyPayoutError('ليس لديك صلاحية إلغاء تسليم الحوالات.');
      setCancelConfirmTx(null);
      return;
    }
    if (onCancelTransfer) {
      onCancelTransfer(cancelConfirmTx.id, 'إلغاء التسليم من قبل المستخدم وإعادة فتح الحوالة');
    }
    setActionSuccessNotice(`تم إلغاء تسليم الحوالة #${cancelConfirmTx.code} وإعادتها لحالة جاهزة للاستلام`);
    setTimeout(() => setActionSuccessNotice(null), 5000);
    setCancelConfirmTx(null);
  };

  // تاريخ اليوم بصيغة YYYY-MM-DD للحركات اليومية (يوم بيومه فقط)
  const todayDateStr = useMemo(() => {
    return new Date().toISOString().slice(0, 10);
  }, []);

  // سجل حركات التسليم اليومية (يوم بيومه فقط)
  const dailyPayoutHistory = useMemo(() => {
    return transactions.filter(t => {
      // فقط الحوالات التي تمت عليها حركات تسليم أو إلغاء أو حوالات تم تسليمها اليوم
      const isPayoutOrTransfer = t.type === 'transfer' || t.type === 'payout' || t.completedAt;
      if (!isPayoutOrTransfer) return false;

      // يوم بيومه فقط: التأكد من أن تاريخ الحركة يطابق اليوم
      const txDate = (t.completedAt || t.createdAt || '').slice(0, 10);
      return txDate === todayDateStr;
    });
  }, [transactions, todayDateStr]);

  // تصفية سجل الحركات اليومية
  const filteredDailyHistory = useMemo(() => {
    return dailyPayoutHistory.filter(item => {
      if (historyStatusFilter === 'completed' && item.status !== 'completed') return false;
      if (historyStatusFilter === 'canceled' && item.status !== 'canceled') return false;

      if (!historySearchQuery.trim()) return true;
      const q = historySearchQuery.trim().toLowerCase();
      return (
        item.code.toLowerCase().includes(q) ||
        (item.receiverName && item.receiverName.toLowerCase().includes(q)) ||
        (item.senderName && item.senderName.toLowerCase().includes(q)) ||
        (item.agentName && item.agentName.toLowerCase().includes(q)) ||
        (item.notes && item.notes.toLowerCase().includes(q)) ||
        (item.otpCode && item.otpCode.includes(q))
      );
    });
  }, [dailyPayoutHistory, historyStatusFilter, historySearchQuery]);

  // إجماليات الحركات اليومية
  const dailyHistoryTotals = useMemo(() => {
    let totalUSD = 0;
    let totalIQD = 0;
    let completedCount = 0;

    filteredDailyHistory.forEach(item => {
      if (item.status === 'completed') {
        completedCount++;
        if (item.currency === 'USD') totalUSD += item.amount;
        else if (item.currency === 'IQD') totalIQD += item.amount;
      }
    });

    return {
      count: filteredDailyHistory.length,
      completedCount,
      totalUSD,
      totalIQD,
    };
  }, [filteredDailyHistory]);

  // دعم اختصارات لوحة المفاتيح والأسهم للتنقل بين الأسطر بدون ماوس
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!isOpen) return;

      // تجنب مقاطعة الكتابة داخل الحقول النصية ومربعات البحث
      const target = e.target as HTMLElement | null;
      const isInput = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT');

      // التنقل بالأسهم (ArrowUp و ArrowDown) لاختيار الحوالة التالية والسابقة بدون ماوس
      if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && !isInput) {
        if (activeTab === 'payout') {
          if (!paginatedTransactions || paginatedTransactions.length === 0) return;
          e.preventDefault();

          const currentIndex = paginatedTransactions.findIndex(tx => tx.id === selectedTxId);

          if (e.key === 'ArrowDown') {
            if (currentIndex === -1) {
              setSelectedTxId(paginatedTransactions[0].id);
            } else if (currentIndex < paginatedTransactions.length - 1) {
              setSelectedTxId(paginatedTransactions[currentIndex + 1].id);
            }
          } else if (e.key === 'ArrowUp') {
            if (currentIndex === -1) {
              setSelectedTxId(paginatedTransactions[paginatedTransactions.length - 1].id);
            } else if (currentIndex > 0) {
              setSelectedTxId(paginatedTransactions[currentIndex - 1].id);
            }
          }
          return;
        } else if (activeTab === 'history') {
          if (!filteredDailyHistory || filteredDailyHistory.length === 0) return;
          e.preventDefault();

          const currentIndex = filteredDailyHistory.findIndex(tx => tx.id === selectedTxId);

          if (e.key === 'ArrowDown') {
            if (currentIndex === -1) {
              setSelectedTxId(filteredDailyHistory[0].id);
            } else if (currentIndex < filteredDailyHistory.length - 1) {
              setSelectedTxId(filteredDailyHistory[currentIndex + 1].id);
            }
          } else if (e.key === 'ArrowUp') {
            if (currentIndex === -1) {
              setSelectedTxId(filteredDailyHistory[filteredDailyHistory.length - 1].id);
            } else if (currentIndex > 0) {
              setSelectedTxId(filteredDailyHistory[currentIndex - 1].id);
            }
          }
          return;
        }
      }

      if (confirmDeliveryModal.isOpen) {
        if (e.key === 'Escape') {
          e.preventDefault();
          closeDeliveryModal();
          return;
        }
        if (e.key === 'F9' || (e.key === 'Enter' && !(e.target instanceof HTMLTextAreaElement))) {
          e.preventDefault();
          handleConfirmDelivery();
          return;
        }
      }

      if (cancelConfirmTx) {
        if (e.key === 'Escape') {
          e.preventDefault();
          setCancelConfirmTx(null);
          return;
        }
        if (e.key === 'Enter') {
          e.preventDefault();
          confirmExecuteCancelDelivery();
          return;
        }
      }

      if (viewTransferModalTx) {
        if (e.key === 'Escape') {
          e.preventDefault();
          setViewTransferModalTx(null);
          return;
        }
      }

      if (e.key === 'Escape') {
        e.preventDefault();
        if (onClose) {
          onClose();
        }
      } else if (e.key === 'F3') {
        e.preventDefault();
        handleResetFilters();
      } else if (e.key === 'F5') {
        e.preventDefault();
        if (selectedTx) setViewTransferModalTx(selectedTx);
        else notifyPayoutError('يرجى تحديد حوالة من الجدول أولاً');
      } else if (e.key === 'F9') {
        e.preventDefault();
        if (activeTab === 'payout') {
          handleOpenDeliveryModal(false);
        }
      } else if (e.key === 'F7') {
        e.preventDefault();
        if (activeTab === 'payout') {
          handleCancelDelivery();
        }
      } else if (e.key === 'F2') {
        e.preventDefault();
        if (activeTab === 'payout') {
          handleOpenDeliveryModal(true);
        }
      } else if (e.key === 'F6') {
        e.preventDefault();
        if (selectedTx && canPrintPayout) onViewReceipt(selectedTx);
        else if (selectedTx && !canPrintPayout) notifyPayoutError('ليس لديك صلاحية طباعة سند الحوالة.');
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, selectedTx, confirmDeliveryModal.isOpen, cancelConfirmTx, viewTransferModalTx, paginatedTransactions, selectedTxId, activeTab]);

  if (!isOpen && !isEmbedded) return null;

  const cardContent = (
    <div 
      className={`fin-window relative w-full ${
        isEmbedded 
          ? 'w-full max-w-[1280px] max-h-[calc(100dvh-76px)] mx-auto my-auto flex flex-col' 
          : 'w-full max-w-[96vw] lg:max-w-[1280px] max-h-[92dvh] my-auto flex flex-col'
      }`}
      onClick={(e) => e.stopPropagation()}
    >
      {/* شريط رأس النافذة 3D */}
      <div className="fin-window-header px-4 py-2.5 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2.5">
          <div className="fin-header-badge w-9 h-9 rounded-xl flex items-center justify-center shrink-0">
            <ArrowDownLeft className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-black tracking-tight text-white flex items-center gap-2">
              <span>تسليم الحوالات الواردة النقدية</span>
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="hidden sm:flex items-center gap-2 text-xs text-slate-200 font-semibold bg-[#13161b] px-3 py-1 rounded-xl border border-white/15">
            <span>{companyName}</span>
            <span className="text-[#2ee6d5]">•</span>
            <span className="font-black text-[#2ee6d5]">{systemUser}</span>
          </div>

          <button
            type="button"
            onClick={() => {
              if (onClose) onClose();
            }}
            title="إنهاء وإغلاق (ESC)"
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
            onClick={() => setActiveTab('payout')}
            className={`px-5 py-2 text-xs font-black rounded-t-xl transition-all cursor-pointer flex items-center gap-2 ${
              activeTab === 'payout'
                ? 'bg-[#e5ebef] text-[#071115] border-t-2 border-x border-t-[#00d2be] border-x-[#bcc7cf] relative z-10 -mb-[1px] pb-2.5 shadow-sm'
                : 'bg-[#282e38] text-slate-300 hover:text-white hover:bg-[#323945] border-t-2 border-transparent'
            }`}
          >
            <ArrowDownLeft className={`w-3.5 h-3.5 ${activeTab === 'payout' ? 'text-[#008e86]' : 'text-[#2ee6d5]'}`} />
            <span>تسليم الحوالات</span>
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
            {dailyPayoutHistory.length > 0 && (
              <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono font-black ${
                activeTab === 'history' ? 'bg-[#102027] text-[#2ee6d5]' : 'bg-[#14161a] text-[#2ee6d5]'
              }`}>
                {dailyPayoutHistory.length}
              </span>
            )}
          </button>
        </div>
      </div>

      {activeTab === 'payout' ? (
        <div className="flex flex-col flex-1 min-h-0 bg-[#e5ebef]">
          <div className="p-2.5 sm:p-3 space-y-2 flex-1 min-h-0 overflow-y-auto flex flex-col">

          {actionSuccessNotice && (
            <div className="p-2.5 bg-emerald-50 border border-emerald-400 rounded-xl flex items-center justify-between text-xs text-emerald-950 shadow-xs shrink-0">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                <span className="font-bold">{actionSuccessNotice}</span>
              </div>
              <button 
                onClick={() => setActionSuccessNotice(null)} 
                className="text-emerald-700 hover:text-emerald-950 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {actionErrorNotice && (
            <div className="p-2.5 bg-amber-50 border border-amber-400 rounded-xl flex items-center justify-between text-xs text-amber-950 shadow-xs shrink-0">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" />
                <span className="font-bold">{actionErrorNotice}</span>
              </div>
              <button
                type="button"
                onClick={() => setActionErrorNotice(null)}
                className="text-amber-700 hover:text-amber-950 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* قسم البحث والتصفية المرتب مع زر العرض */}
          <div className="fin-panel p-2.5 shrink-0">
            <div className="grid grid-cols-2 sm:grid-cols-6 lg:grid-cols-12 gap-x-2.5 gap-y-2 items-end text-xs">
              {/* 1. اسم المستلم */}
              <div className="col-span-2 sm:col-span-3 lg:col-span-3">
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[10.5px] font-black text-[#102027]">اسم المستلم:</label>
                  <label className="flex items-center gap-1 text-[10px] text-[#4b5563] font-bold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={searchAnywhere}
                      onChange={(e) => setSearchAnywhere(e.target.checked)}
                      className="w-3 h-3 accent-[#102027] rounded border-[#b0bcc6] cursor-pointer"
                    />
                    <span>أينما وجد</span>
                  </label>
                </div>
                <div className="relative">
                  <input
                    type="text"
                    value={receiverNameFilter}
                    onChange={(e) => setReceiverNameFilter(e.target.value)}
                    placeholder="ابحث بالمستلم..."
                    className="w-full h-8 pl-7 pr-2.5 bg-white border border-[#b0bcc6] focus:border-[#008e86] rounded-lg text-xs font-bold text-[#071115] focus:outline-none"
                  />
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>

              {/* 2. مدينة الاستلام */}
              <div className="col-span-1 sm:col-span-3 lg:col-span-2">
                <label className="block text-[10.5px] font-black text-[#102027] mb-1">مدينة الاستلام:</label>
                <SearchableSelect
                  value={destinationCityFilter}
                  onChange={(val) => setDestinationCityFilter(val)}
                  triggerClassName="h-8 py-1"
                  options={[
                    { value: 'all', label: '(الكل)' },
                    ...destinationCities.map(city => ({ value: city, label: city })),
                    { value: 'بغداد', label: 'بغداد' },
                    { value: 'البصرة', label: 'البصرة' },
                    { value: 'أربيل', label: 'أربيل' },
                    { value: 'النجف الأشرف', label: 'النجف الأشرف' },
                    { value: 'كربلاء المقدسة', label: 'كربلاء المقدسة' },
                    { value: 'الموصل', label: 'الموصل' },
                  ]}
                  searchPlaceholder="المدن..."
                />
              </div>

              {/* 3. المبلغ */}
              <div className="col-span-2 sm:col-span-3 lg:col-span-3">
                <label className="block text-[10.5px] font-black text-[#102027] mb-1">المبلغ:</label>
                <div className="flex items-center gap-1.5">
                  <div className="w-[70px] shrink-0">
                    <SearchableSelect
                      value={amountCompareType}
                      onChange={(val) => setAmountCompareType(val as any)}
                      triggerClassName="h-8 py-1 px-2"
                      options={[
                        { value: 'all', label: 'الكل' },
                        { value: 'equal', label: '=' },
                        { value: 'gte', label: '>=' },
                        { value: 'lte', label: '<=' },
                      ]}
                      searchPlaceholder="..."
                    />
                  </div>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={amountFilter}
                    onChange={(e) => setAmountFilter(formatAmountWithCommas(e.target.value))}
                    placeholder="0.000"
                    className="flex-1 min-w-0 h-8 px-2.5 bg-white border border-[#b0bcc6] focus:border-[#008e86] rounded-lg text-xs font-mono font-bold text-right text-[#071115] focus:outline-none"
                  />
                </div>
              </div>

              {/* 4. العملة */}
              <div className="col-span-1 sm:col-span-3 lg:col-span-2">
                <label className="block text-[10.5px] font-black text-[#102027] mb-1">العملة:</label>
                <SearchableSelect
                  value={currencyFilter}
                  onChange={(val) => setCurrencyFilter(val)}
                  triggerClassName="h-8 py-1"
                  options={[
                    { value: 'all', label: '(الجميع)' },
                    { value: 'USD', label: 'دولار' },
                    { value: 'IQD', label: 'دينار' },
                    { value: 'EUR', label: 'يورو' },
                    { value: 'AED', label: 'درهم' },
                    { value: 'TRY', label: 'ليرة' },
                  ]}
                  searchPlaceholder="العملات..."
                />
              </div>

              {/* 5. التاريخ */}
              <div className="col-span-2 sm:col-span-3 lg:col-span-2">
                <label className="block text-[10.5px] font-black text-[#102027] mb-1">التاريخ:</label>
                <div className="relative">
                  <input
                    type="text"
                    value={dateFilter}
                    onChange={(e) => setDateFilter(e.target.value)}
                    className="w-full h-8 pl-7 pr-2.5 bg-white border border-[#b0bcc6] focus:border-[#008e86] rounded-lg text-xs font-mono font-bold text-[#071115] focus:outline-none"
                  />
                  <Calendar className="w-3.5 h-3.5 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>

              {/* 6. اسم الوكيل */}
              <div className="col-span-2 sm:col-span-3 lg:col-span-3">
                <label className="block text-[10.5px] font-black text-[#102027] mb-1">اسم الوكيل:</label>
                <SearchableSelect
                  value={agentFilter}
                  onChange={(val) => setAgentFilter(val)}
                  triggerClassName="h-8 py-1"
                  options={[
                    { value: 'all', label: '(جميع الوكلاء)' },
                    ...agentOptions.map(agent => ({ value: agent, label: agent }))
                  ]}
                  searchPlaceholder="الوكلاء..."
                />
              </div>

              {/* 7. مدينة الارسال */}
              <div className="col-span-1 sm:col-span-2 lg:col-span-2">
                <label className="block text-[10.5px] font-black text-[#102027] mb-1">مدينة الارسال:</label>
                <SearchableSelect
                  value={originCityFilter}
                  onChange={(val) => setOriginCityFilter(val)}
                  triggerClassName="h-8 py-1"
                  options={[
                    { value: 'all', label: '(جميع المدن)' },
                    ...originCities.map(city => ({ value: city, label: city })),
                    { value: 'إسطنبول', label: 'إسطنبول' },
                    { value: 'دبي', label: 'دبي' },
                    { value: 'بغداد', label: 'بغداد' },
                    { value: 'أربيل', label: 'أربيل' },
                    { value: 'البصرة', label: 'البصرة' },
                  ]}
                  searchPlaceholder="المدن..."
                />
              </div>

              {/* 8. حالتها */}
              <div className="col-span-1 sm:col-span-2 lg:col-span-2">
                <label className="block text-[10.5px] font-black text-[#102027] mb-1">حالتها:</label>
                <SearchableSelect
                  value={statusFilter}
                  onChange={(val) => setStatusFilter(val)}
                  triggerClassName="h-8 py-1"
                  options={[
                    { value: 'all', label: '(الكل)' },
                    { value: 'ready', label: 'غير مسلمة' },
                    { value: 'completed', label: 'مسلمة' },
                    { value: 'canceled', label: 'ملغاة' },
                  ]}
                  searchPlaceholder="الحالة..."
                />
              </div>

              {/* 9. المستخدم */}
              <div className="col-span-1 sm:col-span-2 lg:col-span-3">
                <label className="block text-[10.5px] font-black text-[#102027] mb-1">المستخدم:</label>
                <SearchableSelect
                  value={userFilter}
                  onChange={(val) => setUserFilter(val)}
                  triggerClassName="h-8 py-1"
                  options={[
                    { value: 'all', label: '(الكل)' },
                    { value: systemUser, label: systemUser },
                    { value: 'أمين الصندوق', label: 'أمين الصندوق' },
                    { value: 'أحمد الكرخي', label: 'أحمد الكرخي' },
                  ]}
                  searchPlaceholder="المستخدم..."
                />
              </div>

              {/* 10. زر عرض الحوالة (F5) */}
              <div className="col-span-1 sm:col-span-2 lg:col-span-2">
                <button
                  type="button"
                  onClick={() => {
                    if (selectedTx) setViewTransferModalTx(selectedTx);
                    else notifyPayoutError('يرجى تحديد حوالة من الجدول أولاً');
                  }}
                  className="fin-btn-silver h-8 w-full px-3 rounded-lg text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer"
                  title="عرض تفاصيل الحوالة (F5)"
                >
                  <Eye className="w-3.5 h-3.5 text-[#102027]" />
                  <span>عرض .F5</span>
                </button>
              </div>
            </div>
          </div>

          {/* شريط معلومات الوكيل وإحصائيات الحوالات */}
          <div className="fin-panel p-2 flex items-center justify-between gap-2 text-xs shrink-0 flex-wrap">
            <div className="flex-1 min-w-[240px] flex items-center gap-2 bg-[#f4f6f9] px-2.5 py-1 rounded-lg border border-[#bcc7cf]">
              <Building2 className="w-4 h-4 text-[#008e86] shrink-0" />
              <span className="font-black text-[#102027] whitespace-nowrap text-[11px]">اسم الوكيل:</span>
              <div 
                className="flex-1 px-2.5 py-0.5 bg-white border border-[#b0bcc6] rounded-md text-xs font-black text-[#071115] truncate whitespace-nowrap"
                title={selectedTxAgentInfo.name}
              >
                {selectedTx ? selectedTxAgentInfo.name : '—'}
              </div>
            </div>

            <div className="shrink-0 flex items-center gap-2 bg-[#f4f6f9] px-2.5 py-1 rounded-lg border border-[#bcc7cf]">
              <Phone className="w-3.5 h-3.5 text-[#102027] shrink-0" />
              <span className="font-black text-[#102027] whitespace-nowrap text-[11px]">هاتف الوكيل:</span>
              <div className="px-2.5 py-0.5 bg-white border border-[#b0bcc6] rounded-md text-xs font-mono font-bold text-[#071115] whitespace-nowrap text-center min-w-[120px]" dir="ltr">
                {selectedTx ? selectedTxAgentInfo.phone : '—'}
              </div>
            </div>

            <div className="shrink-0 flex items-center gap-2 bg-[#f4f6f9] px-2.5 py-1 rounded-lg border border-[#bcc7cf]">
              <MapPin className="w-3.5 h-3.5 text-[#4b5563] shrink-0" />
              <span className="font-black text-[#102027] whitespace-nowrap text-[11px]">مدينة الإرسال:</span>
              <div className="px-2.5 py-0.5 bg-white border border-[#b0bcc6] rounded-md text-xs font-bold text-[#071115] whitespace-nowrap text-center min-w-[80px]">
                {selectedTx?.originCity || '—'}
              </div>
            </div>

            <div className="fin-total-dark shrink-0 flex items-center gap-2 px-3 py-1 rounded-lg">
              <span className="font-bold text-[#2ee6d5] whitespace-nowrap text-[11px]">مبالغ العمليات:</span>
              <div className="font-mono font-black text-white whitespace-nowrap text-left tabular-nums" dir="ltr">
                {totals.sumString}
              </div>
            </div>

            <div className="fin-total-gold shrink-0 flex items-center gap-1.5 px-3 py-1 rounded-lg">
              <span className="font-black text-[#071115] whitespace-nowrap text-[11px]">عدد الحوالات:</span>
              <div className="font-mono font-black text-[#071115] min-w-[26px] text-center whitespace-nowrap">
                {totals.count}
              </div>
            </div>
          </div>

          {/* =========================================================================
              الجدول الرئيسي للحوالات الواردة (كشف الحوالات)
              الأعمدة متناسقة بدون فراغات متباعدة لتلائم العرض الجديد تماماً
              ========================================================================= */}
          <div className="fin-panel overflow-hidden flex-1 min-h-[200px] flex flex-col">
            <div className="flex-1 min-h-0 overflow-y-auto overflow-x-auto relative">
              <table className="fin-table w-full text-right text-xs border-collapse">
                <thead className="sticky top-0 z-10">
                  <tr>
                    <th className="py-2.5 px-3 border-l border-white/10 whitespace-nowrap w-[5cm] min-w-[5cm]">الاسم (المستلم)</th>
                    <th className="py-2.5 px-2 border-l border-white/10 whitespace-nowrap w-[2.8cm] min-w-[2.8cm] text-center">هاتف المستلم</th>
                    <th className="py-2.5 px-2 border-l border-white/10 whitespace-nowrap w-[2.6cm] min-w-[2.6cm] text-center">مدينة الاستلام</th>
                    <th className="py-2.5 px-2.5 border-l border-white/10 text-left whitespace-nowrap w-[3cm] min-w-[3cm]">المبلغ</th>
                    <th className="py-2.5 px-1.5 border-l border-white/10 text-center whitespace-nowrap w-[1.8cm] min-w-[1.8cm]">نوع العملة</th>
                    <th className="py-2.5 px-2.5 border-l border-white/10 whitespace-nowrap bg-[#252a34] text-[#2ee6d5] w-[3.8cm] min-w-[3.8cm]">اسم المرسل</th>
                    <th className="py-2.5 px-2 border-l border-white/10 whitespace-nowrap bg-[#252a34] text-[#2ee6d5] w-[2.8cm] min-w-[2.8cm] text-center">هاتف المرسل</th>
                    <th className="py-2.5 px-2 border-l border-white/10 whitespace-nowrap bg-[#2a303c] text-[#2ee6d5] w-[2.6cm] min-w-[2.6cm] text-center">مدينة الإرسال</th>
                    <th className="py-2.5 px-1.5 border-l border-white/10 text-center whitespace-nowrap w-[2.4cm] min-w-[2.4cm]">حالة الحوالة</th>
                    <th className="py-2.5 px-2 border-l border-white/10 text-center whitespace-nowrap w-[2.2cm] min-w-[2.2cm]">رقم الحوالة</th>
                    <th className="py-2.5 px-3 whitespace-nowrap text-[#2ee6d5] text-center sticky left-0 z-30 bg-[#14222b] border-r border-[#3a414d] shadow-[4px_0_10px_rgba(0,0,0,0.18)]">
                      <span>الاجرائات</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium text-slate-800">
                  {paginatedTransactions.length === 0 ? (
                    <tr>
                      <td colSpan={11} className="text-center py-20 text-slate-400 bg-slate-50/40 font-medium">
                        لا توجد حوالات مطابقة لشروط البحث المحددة
                      </td>
                    </tr>
                  ) : (
                    paginatedTransactions.map((tx) => {
                      const isSelected = selectedTxId === tx.id;
                      const isReady = tx.status === 'ready_for_pickup' || tx.status === 'pending';
                      const isCompleted = tx.status === 'completed';
                      const isCanceled = tx.status === 'canceled';

                      return (
                        <tr
                          key={tx.id}
                          onClick={() => setSelectedTxId(tx.id)}
                          onDoubleClick={() => setViewTransferModalTx(tx)}
                          className={`cursor-pointer transition-colors ${
                            isSelected 
                              ? 'bg-amber-50 font-bold text-[#142238] border-y border-amber-300 ring-1 ring-amber-400/70' 
                              : 'hover:bg-slate-50/90'
                          }`}
                        >
                          {/* 1. الاسم (المستلم) */}
                          <td className="py-2 px-3 border-l border-slate-200/50 whitespace-nowrap w-[5cm] min-w-[5cm]">
                            <div className="flex items-center gap-1.5">
                              {isSelected && <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0"></span>}
                              <span className={isSelected ? 'text-[#142238] font-bold' : 'text-slate-900 font-bold'}>
                                {tx.receiverName || 'بدون اسم'}
                              </span>
                            </div>
                          </td>

                          {/* 2. هاتف المستلم */}
                          <td className="py-2 px-2 border-l border-slate-200/50 font-mono text-slate-600 text-[11px] whitespace-nowrap text-center w-[2.8cm] min-w-[2.8cm]" dir="ltr">
                            {tx.receiverPhone || '—'}
                          </td>

                          {/* 3. مدينة الاستلام */}
                          <td className="py-2 px-2 border-l border-slate-200/50 text-slate-700 whitespace-nowrap text-center w-[2.6cm] min-w-[2.6cm]">
                            {tx.destinationCity || 'بغداد'}
                          </td>

                          {/* 4. المبلغ */}
                          <td className="py-2 px-2.5 border-l border-slate-200/50 font-mono font-black text-left whitespace-nowrap w-[3cm] min-w-[3cm] text-[#DC2626]">
                            {tx.amount.toLocaleString('en-US')}
                          </td>

                          {/* 5. نوع العملة */}
                          <td className="py-2 px-1.5 border-l border-slate-200/50 font-bold text-center whitespace-nowrap w-[1.8cm] min-w-[1.8cm] text-slate-700 text-xs">
                            {tx.currency === 'USD' ? 'دولار' : tx.currency === 'IQD' ? 'دينار' : tx.currency}
                          </td>

                          {/* 6. اسم المرسل (تم تقليص عرضه بدقة) */}
                          <td className="py-2 px-2.5 border-l border-slate-200/50 text-slate-900 font-bold whitespace-nowrap w-[3.8cm] min-w-[3.8cm]">
                            {tx.senderName || '—'}
                          </td>

                          {/* 7. هاتف المرسل */}
                          <td className="py-2 px-2 border-l border-slate-200/50 font-mono text-slate-600 text-[11px] whitespace-nowrap text-center w-[2.8cm] min-w-[2.8cm]" dir="ltr">
                            {tx.senderPhone || '—'}
                          </td>

                          {/* 8. مدينة الإرسال */}
                          <td className="py-2 px-2 border-l border-slate-200/50 text-slate-700 whitespace-nowrap text-center w-[2.6cm] min-w-[2.6cm]">
                            {tx.originCity || 'إسطنبول'}
                          </td>

                          {/* 9. حالة الحوالة */}
                          <td className="py-1 px-1.5 border-l border-slate-200/50 text-center whitespace-nowrap w-[2.4cm] min-w-[2.4cm]">
                            {isCompleted && (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-blue-50 text-blue-800 border border-blue-200">
                                مسلمة
                              </span>
                            )}
                            {isReady && (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-50 text-[#1b3a4b] border border-amber-300">
                                غير مسلمة
                              </span>
                            )}
                            {isCanceled && (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-rose-50 text-rose-800 border border-rose-200">
                                ملغاة
                              </span>
                            )}
                            {!isCompleted && !isReady && !isCanceled && (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                                قيد المعالجة
                              </span>
                            )}
                          </td>

                          {/* 10. رقم الحوالة */}
                          <td className="py-2 px-2 border-l border-slate-200/50 text-center font-mono text-[11px] font-bold text-slate-600 whitespace-nowrap w-[2.2cm] min-w-[2.2cm]">
                            {tx.code}
                          </td>

                          {/* 11. الاجرائات ▾ - عامود ثابت */}
                          <td
                            className={`py-2 px-3 text-center whitespace-nowrap sticky left-0 transition-colors border-r border-[#bcc7cf] shadow-[4px_0_10px_rgba(0,0,0,0.06)] ${
                              isSelected ? 'bg-[#e6faf7]' : 'bg-white'
                            } ${openRowDropdownId === tx.id ? 'z-40' : 'z-20'}`}
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="relative inline-block text-right">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  rowActionAnchorRef.current = e.currentTarget;
                                  setSelectedTxId(tx.id);
                                  setOpenRowDropdownId(openRowDropdownId === tx.id ? null : tx.id);
                                }}
                                className="fin-btn-silver px-3 py-1 rounded-full text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
                              >
                                <span>إجراءات</span>
                                <ChevronDown className="w-3 h-3 text-[#102027]" />
                              </button>

                              <PortalDropdown
                                isOpen={openRowDropdownId === tx.id}
                                anchorRef={rowActionAnchorRef}
                                onClose={() => setOpenRowDropdownId(null)}
                                align="left"
                                minWidth={230}
                                maxWidth={270}
                                maxHeight={380}
                                className="py-1.5 text-xs divide-y divide-white/10"
                              >
                                <div className="px-3 py-1.5 text-[11px] font-bold text-slate-300 bg-[#14161a] flex items-center justify-between gap-2">
                                  <span>حوالة رقم: <strong className="text-[#2ee6d5] font-mono">{tx.code}</strong></span>
                                </div>

                                <div className="py-1">
                                  {/* أصل الحركة (الرجوع للإنشاء والتعديل) */}
                                  {onOpenOriginForEdit && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenRowDropdownId(null);
                                        onOpenOriginForEdit(tx);
                                      }}
                                      className="w-full text-right px-3.5 py-2 hover:bg-white/15 text-white flex items-center gap-2 cursor-pointer font-medium transition-colors"
                                    >
                                      <FileEdit className="w-4 h-4 text-[#2ee6d5] shrink-0" />
                                      <div>
                                        <span className="block font-bold">أصل الحركة</span>
                                        <span className="text-[10px] text-slate-300">الرجوع لشاشة الإنشاء للتعديل</span>
                                      </div>
                                    </button>
                                  )}

                                  {/* عرض الحوالة (النافذة المنبثقة) */}
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setOpenRowDropdownId(null);
                                      setViewTransferModalTx(tx);
                                    }}
                                    className="w-full text-right px-3.5 py-2 hover:bg-white/15 text-white flex items-center gap-2 cursor-pointer font-medium transition-colors"
                                  >
                                    <Eye className="w-4 h-4 text-amber-300 shrink-0" />
                                    <div>
                                      <span className="block font-bold">عرض الحوالة</span>
                                      <span className="text-[10px] text-slate-300">التفاصيل وخيارات التسليم والطباعة</span>
                                    </div>
                                  </button>

                                  {/* تسليم نقدي */}
                                  {canCreatePayout && !isCompleted && !isCanceled && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenRowDropdownId(null);
                                        handleOpenDeliveryModal(false, tx);
                                      }}
                                      className="w-full text-right px-3.5 py-2 hover:bg-white/15 text-white flex items-center gap-2 cursor-pointer font-medium transition-colors"
                                    >
                                      <HandCoins className="w-4 h-4 text-emerald-300 shrink-0" />
                                      <div>
                                        <span className="block font-bold">تسليم نقدي</span>
                                        <span className="text-[10px] text-slate-300">صرف نقدي مباشر من الصندوق</span>
                                      </div>
                                    </button>
                                  )}

                                  {/* تسليم على حساب */}
                                  {canCreatePayout && !isCompleted && !isCanceled && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenRowDropdownId(null);
                                        handleOpenDeliveryModal(true, tx);
                                      }}
                                      className="w-full text-right px-3.5 py-2 hover:bg-white/15 text-white flex items-center gap-2 cursor-pointer font-medium transition-colors"
                                    >
                                      <Building2 className="w-4 h-4 text-amber-300 shrink-0" />
                                      <div>
                                        <span className="block font-bold">تسليم على حساب</span>
                                        <span className="text-[10px] text-slate-300">قيد المبلغ على حساب وكيل أو عميل</span>
                                      </div>
                                    </button>
                                  )}

                                  {/* طباعة */}
                                  {canPrintPayout && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenRowDropdownId(null);
                                        onViewReceipt(tx);
                                      }}
                                      className="w-full text-right px-3.5 py-2 hover:bg-white/15 text-white flex items-center gap-2 cursor-pointer font-medium transition-colors"
                                    >
                                      <Printer className="w-4 h-4 text-sky-300 shrink-0" />
                                      <div>
                                        <span className="block font-bold">طباعة الحوالة</span>
                                        <span className="text-[10px] text-slate-300">إصدار ومعاينة سند التسليم</span>
                                      </div>
                                    </button>
                                  )}

                                  {/* مستندات الحوالة */}
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setOpenRowDropdownId(null);
                                      setDocsViewerTx(tx);
                                      setPayoutStagedDocs([]);
                                      if (AuthArchiveService.getToken() && tx.code) {
                                        setIsLoadingTransferDocs(true);
                                        AuthArchiveService.getDocumentsByTransfer(tx.code)
                                          .then((docs) => setExistingTransferDocs(docs))
                                          .finally(() => setIsLoadingTransferDocs(false));
                                      }
                                    }}
                                    className="w-full text-right px-3.5 py-2 hover:bg-white/15 text-white flex items-center gap-2 cursor-pointer font-medium transition-colors"
                                  >
                                    <FileText className="w-4 h-4 text-amber-300 shrink-0" />
                                    <div>
                                      <span className="block font-bold">مستندات الحوالة</span>
                                      <span className="text-[10px] text-slate-300">الهويات والمرفقات المؤرشفة</span>
                                    </div>
                                  </button>
                                </div>

                                {/* إلغاء التسليم */}
                                {isCompleted && canDeletePayout && (
                                  <div className="py-1">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenRowDropdownId(null);
                                        handleCancelDelivery(tx);
                                      }}
                                      className="w-full text-right px-3.5 py-2 hover:bg-rose-500/20 text-rose-300 flex items-center gap-2 cursor-pointer font-medium transition-colors"
                                    >
                                      <RotateCcw className="w-4 h-4 text-rose-400 shrink-0" />
                                      <div>
                                        <span className="block font-bold">إلغاء تسليم</span>
                                        <span className="text-[10px] text-rose-200/80">إعادة الحوالة إلى حالة غير مسلمة</span>
                                      </div>
                                    </button>
                                  </div>
                                )}
                              </PortalDropdown>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* شريط ترقيم الحوالات */}
            <div className="px-3 py-2 bg-[#e1e7ec] border-t border-[#bcc7cf] flex items-center justify-between gap-2 text-xs shrink-0 select-none">
              <div className="flex items-center gap-2 text-[#3f4652] font-bold">
                <span>
                  إظهار <strong className="font-mono text-[#071115]">{startIndex}</strong> إلى <strong className="font-mono text-[#071115]">{endIndex}</strong> من أصل <strong className="font-mono text-[#071115]">{filteredTransactions.length}</strong> حوالة
                </span>

                <div className="flex items-center gap-1 bg-white px-2 py-0.5 rounded-lg border border-[#b0bcc6]">
                  <span className="text-[10px] font-black text-[#102027]">الأسطر:</span>
                  <select
                    value={pageSize}
                    onChange={(e) => setPageSize(Number(e.target.value))}
                    className="fin-raw bg-transparent text-[11px] font-black text-[#071115] focus:outline-none cursor-pointer"
                  >
                    <option value={10}>10 أسطر</option>
                    <option value={25}>25 سطر</option>
                    <option value={50}>50 سطر</option>
                    <option value={100}>100 سطر</option>
                    <option value={1000}>1000 سطر</option>
                  </select>
                </div>
              </div>

              <div className="flex items-center gap-1 font-bold">
                <button
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  disabled={validCurrentPage <= 1}
                  className={`px-2 py-0.5 text-[11px] font-bold rounded transition-colors ${
                    validCurrentPage <= 1
                      ? 'text-slate-400 cursor-not-allowed'
                      : 'fin-btn-silver cursor-pointer'
                  }`}
                >
                  السابق
                </button>

                {Array.from({ length: totalPages }, (_, i) => i + 1)
                  .filter(p => p === 1 || p === totalPages || Math.abs(p - validCurrentPage) <= 1)
                  .map((p, idx, arr) => {
                    const prev = arr[idx - 1];
                    return (
                      <React.Fragment key={p}>
                        {prev && p - prev > 1 && (
                          <span className="px-1 text-slate-400 font-mono text-[10px]">...</span>
                        )}
                        <button
                          onClick={() => setCurrentPage(p)}
                          className={`w-6 h-6 rounded flex items-center justify-center text-[11px] font-black transition-all cursor-pointer ${
                            p === validCurrentPage
                              ? 'fin-btn-gold'
                              : 'fin-btn-silver'
                          }`}
                        >
                          {p}
                        </button>
                      </React.Fragment>
                    );
                  })}

                <button
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  disabled={validCurrentPage >= totalPages}
                  className={`px-2 py-0.5 text-[11px] font-bold rounded transition-colors ${
                    validCurrentPage >= totalPages
                      ? 'text-slate-400 cursor-not-allowed'
                      : 'fin-btn-silver cursor-pointer'
                  }`}
                >
                  التالي
                </button>
              </div>
            </div>
          </div>
          </div>
        </div>
      ) : (
        /* صفحة الحركات اليومية */
        <div className="flex flex-col flex-1 min-h-0 bg-[#e5ebef]">
          <div className="p-2.5 sm:p-3 space-y-2.5 flex-1 min-h-0 overflow-y-auto flex flex-col">
          
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 shrink-0">
            <div className="fin-panel p-3">
              <span className="text-[11px] text-[#4b5563] font-bold block">إجمالي حركات اليوم</span>
              <span className="text-lg font-black text-[#071115] font-mono mt-0.5 block">{dailyHistoryTotals.count}</span>
            </div>
            <div className="fin-total-dark p-3">
              <span className="text-[11px] text-[#2ee6d5] font-bold block">تم تسليمها اليوم</span>
              <span className="text-lg font-black text-white font-mono mt-0.5 block">{dailyHistoryTotals.completedCount}</span>
            </div>
            <div className="fin-panel p-3">
              <span className="text-[11px] text-[#4b5563] font-bold block">مجموع المسلم ($ دولار)</span>
              <span className="text-lg font-black text-emerald-700 font-mono mt-0.5 block">
                ${dailyHistoryTotals.totalUSD.toLocaleString()}
              </span>
            </div>
            <div className="fin-total-gold p-3">
              <span className="text-[11px] text-[#071115] font-bold block">مجموع المسلم (د.ع عراقي)</span>
              <span className="text-lg font-black text-[#071115] font-mono mt-0.5 block">
                {dailyHistoryTotals.totalIQD.toLocaleString()} د.ع
              </span>
            </div>
          </div>

          <div className="fin-panel p-2.5 flex items-center justify-between gap-3 shrink-0 flex-wrap">
            <div className="flex items-center gap-2 flex-1 min-w-[240px]">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={historySearchQuery}
                  onChange={(e) => setHistorySearchQuery(e.target.value)}
                  placeholder="بحث في حركات اليوم برقم الحوالة، المستلم، المرسل، الوكيل..."
                  className="w-full pl-3 pr-8 py-1.5 text-xs bg-white border border-[#b0bcc6] rounded-xl focus:border-[#008e86] focus:outline-none"
                />
                {historySearchQuery && (
                  <button 
                    onClick={() => setHistorySearchQuery('')}
                    className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs"
                  >
                    ×
                  </button>
                )}
              </div>
            </div>

            <div className="flex items-center gap-1.5 text-xs">
              <span className="text-[#3f4652] font-bold">حالة الحركة:</span>
              <button
                type="button"
                onClick={() => setHistoryStatusFilter('all')}
                className={`px-2.5 py-1 rounded-lg font-bold text-xs cursor-pointer ${
                  historyStatusFilter === 'all' ? 'fin-btn-gold' : 'fin-btn-silver'
                }`}
              >
                الكل
              </button>
              <button
                type="button"
                onClick={() => setHistoryStatusFilter('completed')}
                className={`px-2.5 py-1 rounded-lg font-bold text-xs cursor-pointer ${
                  historyStatusFilter === 'completed' ? 'fin-btn-emerald' : 'fin-btn-silver'
                }`}
              >
                مسلمة فقط
              </button>
              <button
                type="button"
                onClick={() => setHistoryStatusFilter('canceled')}
                className={`px-2.5 py-1 rounded-lg font-bold text-xs cursor-pointer ${
                  historyStatusFilter === 'canceled' ? 'fin-btn-danger' : 'fin-btn-silver'
                }`}
              >
                ملغاة
              </button>
            </div>
          </div>

          <div className="fin-panel overflow-hidden flex-1 flex flex-col min-h-[220px]">
            <div className="overflow-x-auto overflow-y-auto flex-1">
              <table className="fin-table w-full text-right text-xs border-collapse">
                <thead className="sticky top-0 z-10 text-[11px] font-black">
                  <tr>
                    <th className="py-2.5 px-3">رقم الحوالة</th>
                    <th className="py-2.5 px-3">وقت الحركة</th>
                    <th className="py-2.5 px-3">المستفيد</th>
                    <th className="py-2.5 px-3">المرسل</th>
                    <th className="py-2.5 px-3">المبلغ والعملة</th>
                    <th className="py-2.5 px-3">الجهة / الوكيل</th>
                    <th className="py-2.5 px-3">طريقة الصرف</th>
                    <th className="py-2.5 px-3">الحالة</th>
                    <th className="py-2.5 px-3 text-center">إجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredDailyHistory.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-12 text-center text-slate-500">
                        <History className="w-10 h-10 mx-auto text-slate-300 mb-2 stroke-1" />
                        <p className="font-bold text-[#102027]">لا توجد حركات تسليم مسجلة لهذا اليوم حتى الآن</p>
                        <p className="text-[11px] text-slate-500 mt-1">تظهر هنا حركات تسليم الحوالات المنفذة اليوم فقط (يوم بيومه)</p>
                      </td>
                    </tr>
                  ) : (
                    filteredDailyHistory.map((item) => (
                      <tr 
                        key={item.id}
                        className={`transition-colors ${
                          selectedTxId === item.id ? 'bg-[#e6faf7] font-bold' : ''
                        }`}
                        onClick={() => setSelectedTxId(item.id)}
                      >
                        <td className="py-2.5 px-3 font-mono font-bold text-[#071115]">#{item.code}</td>
                        <td className="py-2.5 px-3 font-mono text-slate-500 text-[11px]">
                          {item.completedAt ? new Date(item.completedAt).toLocaleTimeString('ar-IQ', { hour: '2-digit', minute: '2-digit' }) : (
                            item.createdAt ? new Date(item.createdAt).toLocaleTimeString('ar-IQ', { hour: '2-digit', minute: '2-digit' }) : '—'
                          )}
                        </td>
                        <td className="py-2.5 px-3">
                          <span className="font-bold text-[#071115]">{item.receiverName}</span>
                          {item.receiverPhone && (
                            <span className="block text-[10px] text-slate-500 font-mono">{item.receiverPhone}</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-[#3f4652]">{item.senderName || '—'}</td>
                        <td className="py-2.5 px-3 font-mono font-black text-[#071115]">
                          {item.amount.toLocaleString()} {item.currency === 'USD' ? '$' : 'د.ع'}
                        </td>
                        <td className="py-2.5 px-3 text-[#3f4652]">{item.agentName || item.destinationCity || '—'}</td>
                        <td className="py-2.5 px-3">
                          {item.payoutMethod === 'agent_account' ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-purple-800 bg-purple-50 px-2 py-0.5 rounded-md border border-purple-200">
                              <Building2 className="w-3 h-3" />
                              حساب الوكيل
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                              <Coins className="w-3 h-3" />
                              نقداً من الصندوق
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3">
                          {item.status === 'completed' ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                              <CheckCircle className="w-3 h-3" />
                              تم التسليم
                            </span>
                          ) : item.status === 'canceled' ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-800 bg-rose-50 px-2 py-0.5 rounded-full border border-rose-200">
                              <Ban className="w-3 h-3" />
                              ملغاة
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-800 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200">
                              قيد الانتظار
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onViewReceipt(item);
                            }}
                            title="معاينة وطباعة الإيصال"
                            className="fin-btn-silver p-1.5 rounded-lg cursor-pointer inline-flex items-center justify-center"
                          >
                            <Printer className="w-3.5 h-3.5 text-[#102027]" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="bg-[#e1e7ec] border-t border-[#bcc7cf] px-4 py-2 flex items-center justify-between text-xs text-[#3f4652] shrink-0">
              <span className="font-bold">
                عدد الحركات المعروضة: {filteredDailyHistory.length} من أصل {dailyPayoutHistory.length}
              </span>
              <span className="text-[11px] text-slate-600">
                الحركات المعروضة خاصة بتاريخ اليوم ({new Date().toLocaleDateString('ar-IQ')})
              </span>
            </div>
          </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          نافذة تسليم الحوالة للمستفيد:
          1. تسليم حوالة على حساب وكيل (مطابقة تماماً لصورة البرنامج القديم، بدون نقد)
          2. أو تسليم نقداً من الصندوق (منفصلة ومستقلة 100%)
          ========================================================================= */}
      {confirmDeliveryModal.isOpen && confirmDeliveryModal.tx && (
        <div 
          className="fixed inset-0 z-60 bg-black/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
          onClick={() => {
            setConfirmDeliveryModal({ isOpen: false, tx: null, isAgentAccount: false });
          }}
        >
          {confirmDeliveryModal.isAgentAccount ? (
            /* ===============================================================
               1. نافذة: تسليم حوالة على حساب وكيل
               =============================================================== */
            <div 
              className="fin-window w-full max-w-3xl max-h-[92vh] overflow-hidden flex flex-col my-auto animate-in fade-in zoom-in-95 duration-150"
              onClick={(e) => e.stopPropagation()}
            >
              {/* ترويسة النافذة الموحدة */}
              <div className="fin-window-header px-4 py-3 flex items-center justify-between select-none shrink-0">
                <div className="flex items-center gap-2.5">
                  <div className="fin-header-badge w-8 h-8 rounded-lg flex items-center justify-center">
                    <Building2 className="w-4 h-4" />
                  </div>
                  <span className="font-black text-sm tracking-wide text-[#2ee6d5]">تسليم حوالة على حساب وكيل</span>
                </div>
                <button
                  type="button"
                  onClick={closeDeliveryModal}
                  className="w-7 h-7 rounded-lg bg-white/10 hover:bg-rose-500/80 text-white flex items-center justify-center transition-colors cursor-pointer"
                  title="إغلاق (ESC)"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* المحتوى */}
              <div className="p-4 space-y-3 text-xs bg-[#e5ebef] overflow-y-auto flex-1">
                
                {/* شريط معلومات الحوالة المختصر */}
                <div className="fin-panel px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="text-slate-500 font-bold">الحوالة:</span>
                    <strong className="font-mono text-[#071115] font-black">#{confirmDeliveryModal.tx.code}</strong>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-slate-500 font-bold">المبلغ:</span>
                    <strong className="font-mono text-rose-600 font-black">
                      {confirmDeliveryModal.tx.amount.toLocaleString('en-US')} {getCurrencyNameAr(confirmDeliveryModal.tx.currency)}
                    </strong>
                  </div>
                  <div className="flex items-center gap-1.5 truncate max-w-[180px]" title={confirmDeliveryModal.tx.receiverName}>
                    <span className="text-slate-500 font-bold">المستفيد:</span>
                    <strong className="text-[#071115] truncate">{confirmDeliveryModal.tx.receiverName}</strong>
                  </div>
                </div>

                {/* حقل اسم الوكيل وقائمة الاختيار المباشرة */}
                <div className="fin-panel p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="font-black text-[#071115] text-xs flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5 text-[#008f83]" />
                      <span>اسم الوكيل:</span>
                    </label>
                    <span className="text-[11px] text-slate-500 font-semibold">
                      اختر الوكيل أو الحساب المطلوب
                    </span>
                  </div>

                  {/* شريط بحث سريع في الوكلاء */}
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      autoFocus
                      value={accountSearchQuery}
                      onChange={(e) => setAccountSearchQuery(e.target.value)}
                      placeholder="ابحث باسم الوكيل أو الكود..."
                      className="w-full pr-8 pl-3 py-1.5 bg-white border border-[#b0bcc6] focus:border-[#00b8a9] rounded-lg text-xs font-bold text-[#071115] focus:outline-none"
                    />
                  </div>

                  {/* صندوق قائمة الوكلاء */}
                  <div className="w-full h-48 bg-white border border-[#b0bcc6] rounded-lg overflow-y-auto divide-y divide-slate-200">
                    {filteredLedgerAccounts.length === 0 ? (
                      <div className="p-4 text-center text-slate-400 font-bold">
                        لا يوجد وكيل أو حساب بهذا الاسم
                      </div>
                    ) : (
                      filteredLedgerAccounts.map((acc) => {
                        const isSelected = acc.id === selectedPayoutAccountId;
                        return (
                          <div
                            key={acc.id}
                            onClick={() => setSelectedPayoutAccountId(acc.id)}
                            className={`px-3 py-2 cursor-pointer flex items-center justify-between text-xs transition-colors select-none ${
                              isSelected
                                ? 'bg-[#102027] text-[#2ee6d5] font-black'
                                : 'hover:bg-[#e6faf7] text-[#071115]'
                            }`}
                          >
                            <div className="flex items-center gap-2">
                              {isSelected ? (
                                <CheckCircle className="w-3.5 h-3.5 text-[#2ee6d5] shrink-0" />
                              ) : (
                                <span className="w-2 h-2 rounded-full bg-slate-300 shrink-0"></span>
                              )}
                              <span>{acc.name}</span>
                              {acc.code && (
                                <span className={`font-mono text-[10px] px-1.5 py-0.2 rounded font-bold ${
                                  isSelected ? 'bg-white/15 text-white' : 'bg-slate-200 text-slate-600'
                                }`}>
                                  #{acc.code}
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-2">
                              <span className={`text-[10px] ${isSelected ? 'text-slate-300' : 'text-slate-500'}`}>
                                {acc.city || 'العراق'}
                              </span>
                              <span className="font-mono font-bold text-[11px]">
                                {confirmDeliveryModal.tx?.currency === 'USD'
                                  ? `${acc.balanceUSD.toLocaleString('en-US')} $`
                                  : `${acc.balanceIQD.toLocaleString('en-US')} د.ع`}
                              </span>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>

                {/* اسم الوكيل المختار حالياً */}
                {selectedPayoutAccount && (
                  <div className="px-3.5 py-2.5 bg-emerald-50 border border-emerald-300 rounded-xl flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-950">
                    <div className="flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>
                        الوكيل المحدد: <strong>{selectedPayoutAccount.name}</strong>
                      </span>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[11px] font-bold text-emerald-800">
                        يدخل لحساب الوكيل (دائن / له) ويُعكس قيد حوالات واردة لم تسلم
                      </span>
                      {(confirmDeliveryModal.tx.currency === 'USD' || confirmDeliveryModal.tx.currency === 'IQD') && (
                        <span className="text-[11px] font-mono font-black bg-white/80 px-2 py-0.5 rounded border border-emerald-200">
                          الرصيد بعد التسليم:{' '}
                          {renderAccountBalanceBadge(
                            confirmDeliveryModal.tx.currency === 'USD' ? expectedNewBalanceUSD : expectedNewBalanceIQD,
                            confirmDeliveryModal.tx.currency
                          )}
                        </span>
                      )}
                    </div>
                  </div>
                )}

                {/* تاريخ قيد التسليم (يمكن اختيار تاريخ سابق) */}
                <div className="fin-panel p-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="flex items-center gap-1 text-[11px] font-bold text-[#071115] mb-1">
                      <Calendar className="w-3.5 h-3.5 text-[#008f85]" />
                      <span>تاريخ قيد التسليم:</span>
                    </label>
                    <input
                      type="date"
                      value={payoutDate}
                      onChange={(e) => setPayoutDate(e.target.value)}
                      className="w-full px-3 py-1.5 bg-white border border-[#b0bcc6] focus:border-[#00b8a9] rounded-lg text-xs font-mono font-bold text-[#071115] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-[#071115] mb-1">
                      ملاحظات التسليم:
                    </label>
                    <input
                      type="text"
                      value={deliveryNotes}
                      onChange={(e) => setDeliveryNotes(e.target.value)}
                      placeholder="قيد على حساب الوكيل..."
                      className="w-full px-3 py-1.5 bg-white border border-[#b0bcc6] focus:border-[#00b8a9] rounded-lg text-xs font-medium text-[#071115] focus:outline-none"
                    />
                  </div>
                </div>

                {/* توثيق هوية ومستندات المستلم والوكيل */}
                <TransferDocumentsPanel
                  mode="payout"
                  compact
                  transferCode={confirmDeliveryModal.tx.code}
                  clientName={confirmDeliveryModal.tx.receiverName}
                  clientPhone={confirmDeliveryModal.tx.receiverPhone}
                  clientIdNumber={receiverIdNumber}
                  stagedDocs={payoutStagedDocs}
                  onChangeStagedDocs={setPayoutStagedDocs}
                  archivedDocs={existingTransferDocs}
                  isLoadingArchived={isLoadingTransferDocs}
                  canAddDocs={canAddTransferDocs}
                  canViewSensitiveDocs={canViewSensitiveDocs}
                  canDeleteSensitiveDocs={canDeleteSensitiveDocs}
                  onDeletedArchivedDoc={(docId) =>
                    setExistingTransferDocs((prev) => prev.filter((d) => d.docId !== docId))
                  }
                  onIdentityExtracted={(data: ExtractedIdentityData) => {
                    if (data.idNumber) setReceiverIdNumber(data.idNumber);
                  }}
                />

              </div>

              {/* الأزرار السفلية */}
              <div className="fin-footer-bar px-4 py-3 flex items-center justify-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={handleConfirmDelivery}
                  className="fin-btn-gold min-w-[130px] h-9 px-6 rounded-lg text-xs cursor-pointer flex items-center justify-center gap-1.5"
                  title="تأكيد التسليم على حساب الوكيل (F9 أو Enter)"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>موافق .F9</span>
                </button>

                <button
                  type="button"
                  onClick={closeDeliveryModal}
                  className="fin-btn-silver min-w-[120px] h-9 px-6 rounded-lg text-xs cursor-pointer flex items-center justify-center gap-1.5"
                  title="إلغاء وإنهاء (ESC)"
                >
                  <X className="w-4 h-4" />
                  <span>إنهاء .ESC</span>
                </button>
              </div>
            </div>
          ) : (
            /* ===============================================================
               2. نافذة: تسليم الحوالة للمستفيد (نقداً من صندوق الشركة)
               =============================================================== */
            <div 
              className="fin-window w-full max-w-3xl max-h-[92vh] overflow-hidden flex flex-col my-auto animate-in fade-in zoom-in-95 duration-150"
              onClick={(e) => e.stopPropagation()}
            >
              {/* ترويسة التسليم النقدي الموحدة */}
              <div className="fin-window-header px-4 py-3 flex items-center justify-between select-none shrink-0">
                <div className="flex items-center gap-2.5">
                  <div className="fin-header-badge w-8 h-8 rounded-lg flex items-center justify-center">
                    <Coins className="w-4 h-4" />
                  </div>
                  <span className="font-black text-sm tracking-wide text-[#2ee6d5]">تسليم الحوالة للمستفيد (نقداً)</span>
                </div>
                <button
                  type="button"
                  onClick={closeDeliveryModal}
                  className="w-7 h-7 rounded-lg bg-white/10 hover:bg-rose-500/80 text-white flex items-center justify-center transition-colors cursor-pointer"
                  title="إغلاق (ESC)"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* المحتوى */}
              <div className="p-4 space-y-3.5 text-xs bg-[#e5ebef] overflow-y-auto flex-1">
                
                {/* بطاقة الحوالة النقدية */}
                <div className="fin-panel p-3.5 space-y-2">
                  <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                    <span className="text-slate-600 font-bold">رقم الحوالة:</span>
                    <strong className="font-mono text-[#071115] font-black text-sm">#{confirmDeliveryModal.tx.code}</strong>
                  </div>
                  <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                    <span className="text-slate-600 font-bold">اسم المستفيد:</span>
                    <strong className="text-[#071115] font-black">{confirmDeliveryModal.tx.receiverName}</strong>
                  </div>
                  <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                    <span className="text-slate-600 font-bold">المبلغ المسلّم نقداً:</span>
                    <strong className="font-mono text-rose-600 font-black text-sm">
                      {confirmDeliveryModal.tx.amount.toLocaleString('en-US')} {getCurrencyNameAr(confirmDeliveryModal.tx.currency)}
                    </strong>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-600 font-bold">الصرف من:</span>
                    <span className="font-bold text-emerald-800 bg-emerald-50 px-2.5 py-0.5 rounded-lg border border-emerald-200">
                      صندوق النقدية الرئيسي (الخزنة معزولة 100%)
                    </span>
                  </div>
                </div>

                {/* توثيق التاريخ والهوية والملاحظات */}
                <div className="fin-panel p-3 grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="flex items-center gap-1 text-[11px] font-bold text-[#071115] mb-1">
                      <Calendar className="w-3.5 h-3.5 text-[#008f85]" />
                      <span>تاريخ قيد التسليم:</span>
                    </label>
                    <input
                      type="date"
                      value={payoutDate}
                      onChange={(e) => setPayoutDate(e.target.value)}
                      className="w-full px-3 py-1.5 bg-white border border-[#b0bcc6] focus:border-[#00b8a9] rounded-lg text-xs font-mono font-bold text-[#071115] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-[#071115] mb-1">
                      رقم هوية المستلم (اختياري):
                    </label>
                    <input
                      type="text"
                      value={receiverIdNumber}
                      onChange={(e) => setReceiverIdNumber(e.target.value)}
                      placeholder="رقم الهوية / الجواز..."
                      className="w-full px-3 py-1.5 bg-white border border-[#b0bcc6] focus:border-[#00b8a9] rounded-lg text-xs font-bold text-[#071115] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-[#071115] mb-1">
                      ملاحظات التسليم:
                    </label>
                    <input
                      type="text"
                      value={deliveryNotes}
                      onChange={(e) => setDeliveryNotes(e.target.value)}
                      placeholder="تم التسليم نقداً للمستفيد..."
                      className="w-full px-3 py-1.5 bg-white border border-[#b0bcc6] focus:border-[#00b8a9] rounded-lg text-xs font-medium text-[#071115] focus:outline-none"
                    />
                  </div>
                </div>

                {/* قسم مسح هوية المستلم ومستندات التسليم النقدي (Regula / Scanner / Camera / PDF) */}
                <TransferDocumentsPanel
                  mode="payout"
                  compact
                  transferCode={confirmDeliveryModal.tx.code}
                  clientName={confirmDeliveryModal.tx.receiverName}
                  clientPhone={confirmDeliveryModal.tx.receiverPhone}
                  clientIdNumber={receiverIdNumber}
                  stagedDocs={payoutStagedDocs}
                  onChangeStagedDocs={setPayoutStagedDocs}
                  archivedDocs={existingTransferDocs}
                  isLoadingArchived={isLoadingTransferDocs}
                  canAddDocs={canAddTransferDocs}
                  canViewSensitiveDocs={canViewSensitiveDocs}
                  canDeleteSensitiveDocs={canDeleteSensitiveDocs}
                  onDeletedArchivedDoc={(docId) =>
                    setExistingTransferDocs((prev) => prev.filter((d) => d.docId !== docId))
                  }
                  onIdentityExtracted={(data: ExtractedIdentityData) => {
                    if (data.idNumber) setReceiverIdNumber(data.idNumber);
                  }}
                />

              </div>

              {/* الأزرار السفلية */}
              <div className="fin-footer-bar px-4 py-3 flex items-center justify-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={handleConfirmDelivery}
                  className="fin-btn-gold min-w-[130px] h-9 px-6 rounded-lg text-xs cursor-pointer flex items-center justify-center gap-1.5"
                  title="تأكيد الصرف والتسليم النقدي (F9 أو Enter)"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>موافق .F9</span>
                </button>

                <button
                  type="button"
                  onClick={closeDeliveryModal}
                  className="fin-btn-silver min-w-[120px] h-9 px-6 rounded-lg text-xs cursor-pointer flex items-center justify-center gap-1.5"
                  title="إلغاء وإنهاء (ESC)"
                >
                  <X className="w-4 h-4" />
                  <span>إنهاء .ESC</span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* نافذة استعراض وإضافة مستندات الحوالة المحددة مباشرة */}
      {docsViewerTx && (
        <div
          className="fixed inset-0 z-60 bg-black/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
          onClick={closeDocsViewerModal}
        >
          <div
            className="fin-window w-full max-w-3xl overflow-hidden my-auto flex flex-col animate-in fade-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="fin-window-header px-4 py-3 flex items-center justify-between">
              <div className="text-sm font-black text-[#2ee6d5]">
                ملف ومستندات الحوالة <span className="font-mono text-white">#{docsViewerTx.code}</span> — المستفيد:{' '}
                {docsViewerTx.receiverName}
              </div>
              <button
                type="button"
                onClick={closeDocsViewerModal}
                className="w-7 h-7 rounded-lg bg-white/10 hover:bg-rose-500/80 text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 bg-[#e5ebef]">
              <TransferDocumentsPanel
                mode="payout"
                transferCode={docsViewerTx.code}
                clientName={docsViewerTx.receiverName}
                clientPhone={docsViewerTx.receiverPhone}
                stagedDocs={payoutStagedDocs}
                onChangeStagedDocs={setPayoutStagedDocs}
                archivedDocs={existingTransferDocs}
                isLoadingArchived={isLoadingTransferDocs}
                canAddDocs={canAddTransferDocs}
                canViewSensitiveDocs={canViewSensitiveDocs}
                canDeleteSensitiveDocs={canDeleteSensitiveDocs}
                onDeletedArchivedDoc={(docId) =>
                  setExistingTransferDocs((prev) => prev.filter((d) => d.docId !== docId))
                }
                onSaveDirectToArchive={async () => {
                  if (payoutStagedDocs.length === 0) return;
                  const res = await AuthArchiveService.attachTransferDocuments({
                    transferId: docsViewerTx.id,
                    transferCode: docsViewerTx.code,
                    clientAccountId: docsViewerTx.accountId || '',
                    clientName: docsViewerTx.receiverName,
                    clientPhone: docsViewerTx.receiverPhone || '',
                    operationAt: new Date().toISOString(),
                    documents: payoutStagedDocs,
                  });
                  setExistingTransferDocs((prev) => [...res.documents, ...prev]);
                  setPayoutStagedDocs([]);
                }}
              />
            </div>
          </div>
        </div>
      )}
      {/* نافذة تأكيد إلغاء التسليم (بديلة عن window.confirm) */}
      {cancelConfirmTx && (
        <div
          className="fixed inset-0 z-60 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setCancelConfirmTx(null)}
        >
          <div
            className="fin-window w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="fin-window-header px-4 py-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-rose-500/20 border border-rose-400/40 flex items-center justify-center text-rose-300">
                  <RotateCcw className="w-4 h-4" />
                </div>
                <h3 className="text-sm font-black text-[#2ee6d5]">
                  تأكيد إلغاء تسليم الحوالة #{cancelConfirmTx.code}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setCancelConfirmTx(null)}
                className="w-7 h-7 rounded-lg bg-white/10 hover:bg-rose-500/80 text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 bg-[#e5ebef]">
              <div className="fin-panel p-3.5 text-xs text-slate-700 leading-relaxed">
                هل أنت متأكد من إلغاء تسليم الحوالة للمستفيد <strong className="text-[#071115]">{cancelConfirmTx.receiverName}</strong> وإعادتها إلى حالة غير مسلمة؟
              </div>
            </div>
            <div className="fin-footer-bar px-4 py-3 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setCancelConfirmTx(null)}
                className="fin-btn-silver h-8 px-4 rounded-lg text-xs cursor-pointer"
              >
                تراجع (.ESC)
              </button>
              <button
                type="button"
                onClick={confirmExecuteCancelDelivery}
                className="fin-btn-danger h-8 px-4 rounded-lg text-xs cursor-pointer"
              >
                تأكيد إلغاء التسليم
              </button>
            </div>
          </div>
        </div>
      )}

      {/* نافذة عرض الحوالة المنبثقة (تسليم نقدي / تسليم على حساب / طباعة / إلغاء تسليم) */}
      {viewTransferModalTx && (
        <div
          className="fixed inset-0 z-60 bg-black/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
          onClick={() => setViewTransferModalTx(null)}
        >
          <div
            className="fin-window w-full max-w-2xl overflow-hidden my-auto flex flex-col animate-in fade-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            {/* ترويسة نافذة عرض الحوالة */}
            <div className="fin-window-header px-5 py-3.5 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="fin-header-badge w-8 h-8 rounded-xl flex items-center justify-center">
                  <Eye className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-black text-[#2ee6d5] flex items-center gap-2">
                    <span>عرض الحوالة</span>
                    <span className="font-mono text-white">#{viewTransferModalTx.code}</span>
                  </h3>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {viewTransferModalTx.status === 'completed' ? (
                  <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-500/20 text-emerald-200 border border-emerald-400/40">
                    مسلمة
                  </span>
                ) : viewTransferModalTx.status === 'canceled' ? (
                  <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-rose-500/20 text-rose-200 border border-rose-400/40">
                    ملغاة
                  </span>
                ) : (
                  <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#2ee6d5]/20 text-[#2ee6d5] border border-[#2ee6d5]/40">
                    غير مسلمة (جاهزة للاستلام)
                  </span>
                )}

                <button
                  type="button"
                  onClick={() => setViewTransferModalTx(null)}
                  className="w-8 h-8 rounded-lg bg-white/10 hover:bg-rose-500/80 text-white flex items-center justify-center transition-colors cursor-pointer"
                  title="إغلاق (ESC)"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* بيانات وتفاصيل الحوالة */}
            <div className="p-4 sm:p-5 space-y-3.5 text-xs bg-[#e5ebef]">
              {/* شريط المبلغ البارز */}
              <div className="fin-total-dark rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <span className="text-[11px] font-bold text-slate-300 block">مبلغ الحوالة</span>
                  <div className="text-lg font-mono font-black text-[#2ee6d5] tabular-nums mt-0.5">
                    {viewTransferModalTx.amount.toLocaleString('en-US')}{' '}
                    <span className="text-sm font-bold text-white">
                      {getCurrencyNameAr(viewTransferModalTx.currency)}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-5">
                  <div>
                    <span className="text-[11px] font-bold text-slate-300 block">العمولة</span>
                    <span className="font-mono font-bold text-white tabular-nums">
                      {(viewTransferModalTx.fee || 0).toLocaleString('en-US')}
                    </span>
                  </div>
                  <div>
                    <span className="text-[11px] font-bold text-slate-300 block">التاريخ والمنظم</span>
                    <span className="font-mono font-bold text-white" dir="ltr">
                      {viewTransferModalTx.createdAt || '—'}
                    </span>
                    <span className="text-[11px] text-slate-300 block">
                      {viewTransferModalTx.createdBy || systemUser}
                    </span>
                  </div>
                </div>
              </div>

              {/* شبكة تفاصيل المستلم والمرسل والوكيل */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* المستلم */}
                <div className="fin-panel p-3 space-y-2">
                  <div className="fin-section-head pb-1.5 text-[11px] font-black flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5 text-[#008f83]" />
                    <span>بيانات المستلم</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500 font-bold">الاسم:</span>
                    <strong className="text-[#071115]">{viewTransferModalTx.receiverName || '—'}</strong>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500 font-bold">الهاتف:</span>
                    <strong className="font-mono text-[#071115]" dir="ltr">{viewTransferModalTx.receiverPhone || '—'}</strong>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500 font-bold">مدينة الاستلام:</span>
                    <strong className="text-[#071115]">{viewTransferModalTx.destinationCity || 'بغداد'}</strong>
                  </div>
                </div>

                {/* المرسل والوكيل */}
                <div className="fin-panel p-3 space-y-2">
                  <div className="fin-section-head pb-1.5 text-[11px] font-black flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-[#008f83]" />
                    <span>بيانات المرسل والوكيل</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500 font-bold">المرسل:</span>
                    <strong className="text-[#071115]">{viewTransferModalTx.senderName || '—'}</strong>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500 font-bold">هاتف المرسل:</span>
                    <strong className="font-mono text-[#071115]" dir="ltr">{viewTransferModalTx.senderPhone || '—'}</strong>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500 font-bold">مدينة الإرسال:</span>
                    <strong className="text-[#071115]">{viewTransferModalTx.originCity || 'إسطنبول'}</strong>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500 font-bold">الوكيل:</span>
                    <strong className="text-[#071115]">{viewTransferModalTx.agentName || viewTransferModalTx.accountName || '—'}</strong>
                  </div>
                </div>
              </div>

              {/* الملاحظات وتاريخ التسليم إن وجدت */}
              {(viewTransferModalTx.notes || viewTransferModalTx.completedAt) && (
                <div className="fin-panel p-3 space-y-1">
                  {viewTransferModalTx.completedAt && (
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-500 font-bold">تاريخ التنفيذ / التسليم:</span>
                      <span className="font-mono font-bold text-[#071115]" dir="ltr">{viewTransferModalTx.completedAt}</span>
                    </div>
                  )}
                  {viewTransferModalTx.notes && (
                    <div>
                      <span className="text-[11px] text-slate-500 font-bold block">الملاحظات:</span>
                      <p className="text-xs text-[#071115] font-medium mt-0.5">{viewTransferModalTx.notes}</p>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* شريط الأزرار المطلوبة: تسليم نقدي | تسليم على حساب | طباعة | إلغاء تسليم */}
            <div className="fin-footer-bar px-4 py-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                {/* 1. تسليم نقدي */}
                <button
                  type="button"
                  disabled={
                    !canCreatePayout ||
                    viewTransferModalTx.status === 'completed' ||
                    viewTransferModalTx.status === 'canceled'
                  }
                  onClick={() => {
                    const target = viewTransferModalTx;
                    setViewTransferModalTx(null);
                    handleOpenDeliveryModal(false, target);
                  }}
                  className="fin-btn-dark h-9 px-4 disabled:opacity-45 disabled:cursor-not-allowed rounded-lg text-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <HandCoins className="w-4 h-4 text-[#2ee6d5]" />
                  <span>تسليم نقدي</span>
                </button>

                {/* 2. تسليم على حساب */}
                <button
                  type="button"
                  disabled={
                    !canCreatePayout ||
                    viewTransferModalTx.status === 'completed' ||
                    viewTransferModalTx.status === 'canceled'
                  }
                  onClick={() => {
                    const target = viewTransferModalTx;
                    setViewTransferModalTx(null);
                    handleOpenDeliveryModal(true, target);
                  }}
                  className="fin-btn-gold h-9 px-4 disabled:opacity-45 disabled:cursor-not-allowed rounded-lg text-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <Building2 className="w-4 h-4" />
                  <span>تسليم على حساب</span>
                </button>

                {/* 3. طباعة */}
                <button
                  type="button"
                  disabled={!canPrintPayout}
                  onClick={() => onViewReceipt(viewTransferModalTx)}
                  className="fin-btn-silver h-9 px-4 disabled:opacity-45 disabled:cursor-not-allowed rounded-lg text-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  <span>طباعة</span>
                </button>

                {/* 4. إلغاء تسليم */}
                <button
                  type="button"
                  disabled={!canDeletePayout || viewTransferModalTx.status !== 'completed'}
                  onClick={() => {
                    const target = viewTransferModalTx;
                    setViewTransferModalTx(null);
                    handleCancelDelivery(target);
                  }}
                  className="fin-btn-danger h-9 px-4 disabled:opacity-45 disabled:cursor-not-allowed rounded-lg text-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>إلغاء تسليم</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );

  if (isEmbedded) {
    return (
      <div className="w-full flex-1 flex flex-col items-center justify-center min-h-0 text-slate-800" dir="rtl">
        {cardContent}
      </div>
    );
  }

  return (
    <div 
      className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto" 
      dir="rtl"
      onClick={() => {
        if (onClose) onClose();
      }}
    >
      {cardContent}
    </div>
  );
};
