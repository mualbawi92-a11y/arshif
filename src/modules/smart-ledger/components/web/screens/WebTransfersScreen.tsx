import React, { useState, useMemo, useEffect, useRef } from 'react';
import { 
  Search, 
  ChevronDown, 
  ArrowUpDown, 
  Printer, 
  XCircle, 
  FileText, 
  History, 
  MapPin, 
  User, 
  X,
  CheckCircle2, 
  Clock, 
  Calendar,
  RotateCcw,
  SlidersHorizontal,
  Info,
  FileSpreadsheet,
  Download,
  SendHorizontal,
  ArrowDownLeft,
  ArrowLeftRight,
  AlertCircle,
  Plus,
  FileEdit
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { TransactionRecord, TransferStatus, CurrencyCode } from '../../../types';
import { INITIAL_PROGRAM_CITIES } from '../../../data/initialData';
import { SearchableSelect } from '../../common/SearchableSelect';
import { PortalDropdown } from '../../common/PortalDropdown';
import { IdArchiveDocument, StagedTransferDocument } from '../../../../../types';
import { AuthArchiveService } from '../../../../../services/authArchive';
import { TransferDocumentsPanel } from '../../../../../components/TransferDocumentsPanel';
import { formatAmountWithCommas, parseFormattedNumber } from '../../../../../utils/numberFormat';
import { canUserDoAction } from '../../../utils/permissions';

interface WebTransfersScreenProps {
  transactions: TransactionRecord[];
  onOpenNewTransaction: () => void;
  onNavigateToIssue?: () => void;
  onNavigateToPayout?: () => void;
  onOpenOriginForEdit?: (tx: TransactionRecord) => void;
  onViewReceipt: (tx: TransactionRecord) => void;
  onPayout: (id: string) => void;
  onCancelTransfer?: (id: string, reason?: string) => void;
  onClose?: () => void;
  canAddTransferDocs?: boolean;
  canViewSensitiveDocs?: boolean;
  canDeleteSensitiveDocs?: boolean;
  canPrintOverride?: boolean;
  canDeleteOverride?: boolean;
  canCreateOverride?: boolean;
  allowEditOrigin?: boolean;
  fallbackAccountId?: string;
}

type SortField = 'code' | 'receiverName' | 'amount' | 'currency' | 'destinationCity' | 'senderName' | 'createdAt' | 'status';

export const WebTransfersScreen: React.FC<WebTransfersScreenProps> = ({
  transactions,
  onOpenNewTransaction,
  onNavigateToIssue,
  onNavigateToPayout,
  onOpenOriginForEdit,
  onViewReceipt,
  onPayout,
  onCancelTransfer,
  onClose,
  canAddTransferDocs = true,
  canViewSensitiveDocs = true,
  canDeleteSensitiveDocs = false,
  canPrintOverride,
  canDeleteOverride,
  canCreateOverride = true,
  allowEditOrigin = true,
  fallbackAccountId = '',
}) => {
  // Primary Quick Search & Filters
  const [searchTerm, setSearchTerm] = useState('');
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(true);

  // Dedicated Detailed Filters requested by User
  const [filterCode, setFilterCode] = useState('');
  const [filterReceiver, setFilterReceiver] = useState('');
  const [filterSender, setFilterSender] = useState('');
  const [filterCurrency, setFilterCurrency] = useState<string>('all');
  const [filterCity, setFilterCity] = useState<string>('all');
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [filterDateFrom, setFilterDateFrom] = useState('');
  const [filterDateTo, setFilterDateTo] = useState('');
  const [filterMinAmount, setFilterMinAmount] = useState('');
  const [filterMaxAmount, setFilterMaxAmount] = useState('');

  // Sorting
  const [sortField, setSortField] = useState<SortField>('createdAt');
  const [sortAsc, setSortAsc] = useState(false);

  // Pagination State (افتراضي 10 أسطر مع خيارات 10, 25, 50, 100, 1000)
  const [pageSize, setPageSize] = useState<number>(10);
  const [currentPage, setCurrentPage] = useState<number>(1);

  // Actions dropdown per row
  const [openDropdownId, setOpenDropdownId] = useState<string | null>(null);
  const rowActionAnchorRef = useRef<HTMLElement | null>(null);

  // الحوالة المحددة حالياً عند النقر على السطر
  const [selectedTxId, setSelectedTxId] = useState<string | null>(null);

  // Modals
  const [originModalTx, setOriginModalTx] = useState<TransactionRecord | null>(null);
  const [cancelModalTx, setCancelModalTx] = useState<TransactionRecord | null>(null);
  const [cancelReasonInput, setCancelReasonInput] = useState('بناءً على طلب المرسل قبل الاستلام');
  const [isPrintReportOpen, setIsPrintReportOpen] = useState(false);
  const [docsModalTx, setDocsModalTx] = useState<TransactionRecord | null>(null);
  const [docsModalArchived, setDocsModalArchived] = useState<IdArchiveDocument[]>([]);
  const [docsModalStaged, setDocsModalStaged] = useState<StagedTransferDocument[]>([]);
  const [isLoadingModalDocs, setIsLoadingModalDocs] = useState(false);
  const [isSavingModalDocs, setIsSavingModalDocs] = useState(false);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  const canPrintTransfers =
    canPrintOverride !== undefined ? canPrintOverride : canUserDoAction(null, 'transfers', 'print');
  const canDeleteTransfers =
    canDeleteOverride !== undefined ? canDeleteOverride : canUserDoAction(null, 'transfers', 'delete');

  const notifyActionError = (msg: string) => {
    setActionNotice(msg);
    setTimeout(() => setActionNotice(null), 4000);
  };

  const openTransferDocsDossier = (tx: TransactionRecord) => {
    setDocsModalTx(tx);
    setDocsModalStaged([]);
    setDocsModalArchived([]);
    setOpenDropdownId(null);
    if (AuthArchiveService.getToken() && tx.code) {
      setIsLoadingModalDocs(true);
      AuthArchiveService.getDocumentsByTransfer(tx.code)
        .then((docs) => setDocsModalArchived(docs))
        .finally(() => setIsLoadingModalDocs(false));
    }
  };

  // Extract transfers only
  const transferList = useMemo(() => {
    return transactions.filter(t => t.type.startsWith('transfer'));
  }, [transactions]);

  // Convert Currency Code to Arabic Text Only (No Symbols)
  const getCurrencyArabicName = (curr: string) => {
    switch (curr) {
      case 'IQD': return 'دينار عراقي';
      case 'USD': return 'دولار أمريكي';
      case 'EUR': return 'يورو';
      case 'TRY': return 'ليرة تركية';
      case 'AED': return 'درهم إماراتي';
      default: return curr;
    }
  };

  // Format amount without trailing decimal zeroes (.00)
  const formatAmountNumber = (amount: number) => {
    return amount.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  };

  // Criteria actively applied to filter the table (only updated when user clicks "بحث" or presses Enter)
  const [appliedFilters, setAppliedFilters] = useState({
    code: '',
    receiver: '',
    sender: '',
    currency: 'all',
    city: 'all',
    status: 'all',
    dateFrom: '',
    dateTo: '',
    minAmount: '',
    maxAmount: '',
    searchTerm: '',
  });

  // حالة ما إذا كان المستخدم قد أجرى بحثاً (الافتراضي false حتى لا يتم جلب البيانات تلقائياً قبل الضغط على بحث)
  const [hasSearched, setHasSearched] = useState(false);

  // حالة المربع المنبثق عند عدم توفر نتائج مطابقة لمعايير البحث (Modal Popup)
  const [showNoResultsModal, setShowNoResultsModal] = useState(false);

  // Action to apply current filter inputs to table
  const handleApplySearch = () => {
    // تفعيل حالة البحث
    setHasSearched(true);

    // 1. فحص إذا كانت كافة حقول ومعايير البحث فارغة تماماً
    const isAllEmpty = (
      !filterCode.trim() &&
      !filterReceiver.trim() &&
      !filterSender.trim() &&
      filterCurrency === 'all' &&
      filterCity === 'all' &&
      filterStatus === 'all' &&
      !filterDateFrom &&
      !filterDateTo &&
      !filterMinAmount &&
      !filterMaxAmount &&
      !searchTerm.trim()
    );

    // إذا تم الضغط على زر البحث والحقول فارغة: جلب وعرض كل الموجود وإغلاق أي تنبيه
    if (isAllEmpty) {
      setAppliedFilters({
        code: '',
        receiver: '',
        sender: '',
        currency: 'all',
        city: 'all',
        status: 'all',
        dateFrom: '',
        dateTo: '',
        minAmount: '',
        maxAmount: '',
        searchTerm: '',
      });
      setCurrentPage(1);
      setShowNoResultsModal(false);
      return;
    }

    // 2. فحص وجود نتائج مطابقة للبيانات المدخلة
    const term = searchTerm.trim().toLowerCase();
    const codeTerm = filterCode.trim().toLowerCase();
    const receiverTerm = filterReceiver.trim().toLowerCase();
    const senderTerm = filterSender.trim().toLowerCase();
    const minAmount = filterMinAmount ? parseFloat(filterMinAmount) : null;
    const maxAmount = filterMaxAmount ? parseFloat(filterMaxAmount) : null;

    const matchesCount = transferList.filter(t => {
      if (term) {
        const matchesGeneral = (
          t.code.toLowerCase().includes(term) ||
          t.receiverName.toLowerCase().includes(term) ||
          t.senderName.toLowerCase().includes(term) ||
          (t.destinationCity && t.destinationCity.toLowerCase().includes(term))
        );
        if (!matchesGeneral) return false;
      }
      if (codeTerm && !t.code.toLowerCase().includes(codeTerm)) return false;
      if (receiverTerm && !t.receiverName.toLowerCase().includes(receiverTerm)) return false;
      if (senderTerm && !t.senderName.toLowerCase().includes(senderTerm)) return false;
      if (filterCurrency !== 'all' && t.currency !== filterCurrency) return false;
      if (filterCity !== 'all' && t.destinationCity !== filterCity) return false;
      if (filterStatus !== 'all' && t.status !== filterStatus) return false;
      if (filterDateFrom) {
        const txDate = t.createdAt.split(' ')[0];
        if (txDate < filterDateFrom) return false;
      }
      if (filterDateTo) {
        const txDate = t.createdAt.split(' ')[0];
        if (txDate > filterDateTo) return false;
      }
      if (minAmount !== null && !isNaN(minAmount) && t.amount < minAmount) return false;
      if (maxAmount !== null && !isNaN(maxAmount) && t.amount > maxAmount) return false;
      return true;
    }).length;

    // تطبيق الفلاتر على الجدول وتصفير الصفحة للأولى
    setAppliedFilters({
      code: filterCode,
      receiver: filterReceiver,
      sender: filterSender,
      currency: filterCurrency,
      city: filterCity,
      status: filterStatus,
      dateFrom: filterDateFrom,
      dateTo: filterDateTo,
      minAmount: filterMinAmount,
      maxAmount: filterMaxAmount,
      searchTerm: searchTerm,
    });
    setCurrentPage(1);

    // 3. في حال ما توفرت الشروط عند البحث يظهر مربع منبثق
    if (matchesCount === 0) {
      setShowNoResultsModal(true);
    } else {
      setShowNoResultsModal(false);
    }
  };

  // Keyboard Enter key handler on inputs to trigger search
  const handleInputKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleApplySearch();
    }
  };

  // Count active applied filters
  const activeFiltersCount = useMemo(() => {
    let count = 0;
    if (appliedFilters.code.trim()) count++;
    if (appliedFilters.receiver.trim()) count++;
    if (appliedFilters.sender.trim()) count++;
    if (appliedFilters.currency !== 'all') count++;
    if (appliedFilters.city !== 'all') count++;
    if (appliedFilters.status !== 'all') count++;
    if (appliedFilters.dateFrom) count++;
    if (appliedFilters.dateTo) count++;
    if (appliedFilters.minAmount) count++;
    if (appliedFilters.maxAmount) count++;
    return count;
  }, [appliedFilters]);

  // Indicator to show reset button if draft inputs or applied filters exist
  const hasDraftOrAppliedFilters = useMemo(() => {
    return Boolean(
      filterCode.trim() ||
      filterReceiver.trim() ||
      filterSender.trim() ||
      filterCurrency !== 'all' ||
      filterCity !== 'all' ||
      filterStatus !== 'all' ||
      filterDateFrom ||
      filterDateTo ||
      filterMinAmount ||
      filterMaxAmount ||
      activeFiltersCount > 0
    );
  }, [
    filterCode,
    filterReceiver,
    filterSender,
    filterCurrency,
    filterCity,
    filterStatus,
    filterDateFrom,
    filterDateTo,
    filterMinAmount,
    filterMaxAmount,
    activeFiltersCount,
  ]);

  // Clear all filters (both draft inputs and applied filters)
  const handleResetFilters = () => {
    setSearchTerm('');
    setFilterCode('');
    setFilterReceiver('');
    setFilterSender('');
    setFilterCurrency('all');
    setFilterCity('all');
    setFilterStatus('all');
    setFilterDateFrom('');
    setFilterDateTo('');
    setFilterMinAmount('');
    setFilterMaxAmount('');
    setAppliedFilters({
      code: '',
      receiver: '',
      sender: '',
      currency: 'all',
      city: 'all',
      status: 'all',
      dateFrom: '',
      dateTo: '',
      minAmount: '',
      maxAmount: '',
      searchTerm: '',
    });
    setHasSearched(false);
    setShowNoResultsModal(false);
    setCurrentPage(1);
  };

  // Filtered & Sorted Transfers (only filtered by appliedFilters when user clicks search)
  const filteredTransfers = useMemo(() => {
    // إذا لم يضغط المستخدم على زر البحث، يبقى الاستعلام فارغاً تماماً ولا يجلب بيانات تلقائياً
    if (!hasSearched) {
      return [];
    }

    const term = appliedFilters.searchTerm.trim().toLowerCase();
    const codeTerm = appliedFilters.code.trim().toLowerCase();
    const receiverTerm = appliedFilters.receiver.trim().toLowerCase();
    const senderTerm = appliedFilters.sender.trim().toLowerCase();
    const minAmount = appliedFilters.minAmount ? parseFormattedNumber(appliedFilters.minAmount) : null;
    const maxAmount = appliedFilters.maxAmount ? parseFormattedNumber(appliedFilters.maxAmount) : null;

    let result = transferList.filter(t => {
      // General quick search
      if (term) {
        const matchesGeneral = (
          t.code.toLowerCase().includes(term) ||
          t.receiverName.toLowerCase().includes(term) ||
          t.senderName.toLowerCase().includes(term) ||
          (t.destinationCity && t.destinationCity.toLowerCase().includes(term))
        );
        if (!matchesGeneral) return false;
      }

      // Filter by Remittance Code (numeric)
      if (codeTerm && !t.code.toLowerCase().includes(codeTerm)) {
        return false;
      }

      // Filter by Beneficiary Name
      if (receiverTerm && !t.receiverName.toLowerCase().includes(receiverTerm)) {
        return false;
      }

      // Filter by Sender Name
      if (senderTerm && !t.senderName.toLowerCase().includes(senderTerm)) {
        return false;
      }

      // Filter by Currency
      if (appliedFilters.currency !== 'all' && t.currency !== appliedFilters.currency) {
        return false;
      }

      // Filter by Destination City (from program cities)
      if (appliedFilters.city !== 'all' && t.destinationCity !== appliedFilters.city) {
        return false;
      }

      // Filter by Status
      if (appliedFilters.status !== 'all' && t.status !== appliedFilters.status) {
        return false;
      }

      // Filter by Date Range (From - To)
      if (appliedFilters.dateFrom) {
        const txDate = t.createdAt.split(' ')[0];
        if (txDate < appliedFilters.dateFrom) return false;
      }
      if (appliedFilters.dateTo) {
        const txDate = t.createdAt.split(' ')[0];
        if (txDate > appliedFilters.dateTo) return false;
      }

      // Filter by Amount (Min - Max)
      if (minAmount !== null && !isNaN(minAmount) && t.amount < minAmount) {
        return false;
      }
      if (maxAmount !== null && !isNaN(maxAmount) && t.amount > maxAmount) {
        return false;
      }

      return true;
    });

    // Sorting
    result.sort((a, b) => {
      let valA = a[sortField] || '';
      let valB = b[sortField] || '';

      if (sortField === 'amount') {
        return sortAsc ? (a.amount - b.amount) : (b.amount - a.amount);
      }

      if (typeof valA === 'string' && typeof valB === 'string') {
        return sortAsc ? valA.localeCompare(valB) : valB.localeCompare(valA);
      }
      return 0;
    });

    return result;
  }, [
    transferList,
    appliedFilters,
    sortField,
    sortAsc,
    hasSearched,
  ]);

  // Reset to page 1 whenever filters, search, or pageSize change
  useEffect(() => {
    setCurrentPage(1);
  }, [
    searchTerm,
    filterCode,
    filterReceiver,
    filterSender,
    filterCurrency,
    filterCity,
    filterStatus,
    filterDateFrom,
    filterDateTo,
    filterMinAmount,
    filterMaxAmount,
    pageSize,
  ]);

  // Total pages and valid current page
  const totalPages = Math.max(1, Math.ceil(filteredTransfers.length / pageSize));
  const validCurrentPage = Math.min(currentPage, totalPages);

  // Paginated records for current page view
  const paginatedTransfers = useMemo(() => {
    const start = (validCurrentPage - 1) * pageSize;
    return filteredTransfers.slice(start, start + pageSize);
  }, [filteredTransfers, validCurrentPage, pageSize]);

  const startIndex = filteredTransfers.length === 0 ? 0 : (validCurrentPage - 1) * pageSize + 1;
  const endIndex = Math.min(validCurrentPage * pageSize, filteredTransfers.length);

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortAsc(!sortAsc);
    } else {
      setSortField(field);
      setSortAsc(true);
    }
  };

  const toggleDropdown = (id: string, e: React.MouseEvent<HTMLElement>) => {
    e.stopPropagation();
    rowActionAnchorRef.current = e.currentTarget;
    setOpenDropdownId(openDropdownId === id ? null : id);
  };

  const closeDropdown = () => {
    if (openDropdownId) setOpenDropdownId(null);
  };

  // دعم التنقل واختيار الحوالات بالأسهم (الأعلى والأسفل) بدون الحاجة للماوس
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // تجنب مقاطعة الكتابة داخل الحقول النصية ومربعات البحث
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
        return;
      }

      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        if (!paginatedTransfers || paginatedTransfers.length === 0) return;
        e.preventDefault();

        const currentIndex = paginatedTransfers.findIndex(tx => tx.id === selectedTxId);

        if (e.key === 'ArrowDown') {
          if (currentIndex === -1) {
            setSelectedTxId(paginatedTransfers[0].id);
          } else if (currentIndex < paginatedTransfers.length - 1) {
            setSelectedTxId(paginatedTransfers[currentIndex + 1].id);
          }
        } else if (e.key === 'ArrowUp') {
          if (currentIndex === -1) {
            setSelectedTxId(paginatedTransfers[paginatedTransfers.length - 1].id);
          } else if (currentIndex > 0) {
            setSelectedTxId(paginatedTransfers[currentIndex - 1].id);
          }
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [paginatedTransfers, selectedTxId]);

  const handleConfirmCancel = () => {
    if (!canDeleteTransfers) {
      notifyActionError('ليس لديك صلاحية إلغاء الحوالات من هذا القسم.');
      setCancelModalTx(null);
      return;
    }
    if (!cancelModalTx) return;
    if (onCancelTransfer) {
      onCancelTransfer(cancelModalTx.id, cancelReasonInput);
    } else {
      cancelModalTx.status = 'canceled';
      cancelModalTx.cancelReason = cancelReasonInput;
      cancelModalTx.canceledAt = new Date().toISOString().replace('T', ' ').slice(0, 16);
    }
    setCancelModalTx(null);
    setOpenDropdownId(null);
  };

  // دالة تصدير بيانات الحوالات المعروضة إلى ملف إكسل XLSX حقيقي
  const handleExportExcel = () => {
    if (!canPrintTransfers) {
      notifyActionError('ليس لديك صلاحية تصدير أو طباعة كشوفات الحوالات.');
      return;
    }
    if (filteredTransfers.length === 0) {
      notifyActionError('لا توجد بيانات حوالات لتصديرها وفق الفلاتر الحالية');
      return;
    }

    const excelRows = filteredTransfers.map((tx, idx) => ({
      'ت': idx + 1,
      'رقم الحوالة': tx.code,
      'تاريخ وساعة القيد': tx.createdAt,
      'اسم المستفيد': tx.receiverName,
      'هاتف المستفيد': tx.receiverPhone || '—',
      'مبلغ الحوالة': tx.amount,
      'عملة الحوالة': getCurrencyArabicName(tx.currency),
      'اسم المرسل': tx.senderName,
      'هاتف المرسل': tx.senderPhone || '—',
      'مدينة الإرسال': tx.originCity || 'بغداد',
      'مدينة الاستلام': tx.destinationCity || 'البصرة',
      'العمولة': tx.fee || 0,
      'نوع العمولة': tx.commissionType === 'collected' ? 'محصلة' : tx.commissionType === 'on_us' ? 'على المكتب' : 'معفاة',
      'الحساب المخصوم': tx.accountName || 'الصندوق الرئيسي',
      'حالة الحوالة': tx.status === 'completed' ? 'تم التسليم' : tx.status === 'canceled' ? 'ملغية' : 'جاهزة للاستلام',
      'المنظم / الشباك': tx.createdBy || 'حيدر',
      'ملاحظات': tx.notes || ''
    }));

    const worksheet = XLSX.utils.json_to_sheet(excelRows);
    worksheet['!cols'] = [
      { wch: 6 },   // ت
      { wch: 14 },  // رقم الحوالة
      { wch: 18 },  // تاريخ
      { wch: 24 },  // المستفيد
      { wch: 16 },  // هاتف المستفيد
      { wch: 14 },  // المبلغ
      { wch: 14 },  // العملة
      { wch: 24 },  // المرسل
      { wch: 16 },  // هاتف المرسل
      { wch: 14 },  // مدينة الإرسال
      { wch: 14 },  // مدينة الاستلام
      { wch: 10 },  // العمولة
      { wch: 12 },  // نوع العمولة
      { wch: 20 },  // الحساب المخصوم
      { wch: 14 },  // الحالة
      { wch: 16 },  // المنظم
      { wch: 30 },  // ملاحظات
    ];

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'سجل الحوالات');
    const todayStr = new Date().toISOString().split('T')[0];
    XLSX.writeFile(workbook, `استعلام_الحوالات_${todayStr}.xlsx`);
  };

  const getStatusBadge = (status: TransferStatus) => {
    switch (status) {
      case 'completed':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-800">
            <CheckCircle2 className="w-3 h-3 text-emerald-600" /> تم التسليم
          </span>
        );
      case 'ready_for_pickup':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-blue-100 text-blue-800">
            <Clock className="w-3 h-3 text-blue-600" /> جاهزة للاستلام
          </span>
        );
      case 'canceled':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-rose-100 text-rose-800">
            <XCircle className="w-3 h-3 text-rose-600" /> ملغية
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-800">
            <Clock className="w-3 h-3 text-amber-600" /> قيد المراجعة
          </span>
        );
    }
  };

  return (
    <div className="w-full flex-1 flex flex-col items-center justify-center min-h-0 text-[#071115]" onClick={closeDropdown} dir="rtl">
      <div className="fin-window w-full max-w-[1280px] max-h-[calc(100dvh-76px)] mx-auto my-auto flex flex-col overflow-hidden">

      {/* شريط رأس النافذة 3D */}
      <div className="fin-window-header px-5 py-3 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5">
          <div className="fin-header-badge w-9 h-9 rounded-xl flex items-center justify-center shrink-0">
            <Search className="w-5 h-5 stroke-[2.4]" />
          </div>
          <div>
            <h2 className="text-base font-black text-white tracking-tight flex items-center gap-2">
              <span>استعلام حوالات</span>
            </h2>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {hasDraftOrAppliedFilters && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="fin-btn-danger h-8 px-3 rounded-lg text-xs flex items-center gap-1.5 cursor-pointer"
              title="إفراغ وتصفير الفلاتر الحالية (F3)"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>تفريغ الفلاتر .F3 {activeFiltersCount > 0 ? `(${activeFiltersCount})` : ''}</span>
            </button>
          )}

          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              handleApplySearch();
            }}
            className="fin-btn-gold h-8 px-4 rounded-lg text-xs flex items-center gap-1.5 shrink-0 cursor-pointer"
            title="تنفيذ وتطبيق البحث (Enter)"
          >
            <Search className="w-3.5 h-3.5 stroke-[2.5]" />
            <span>بحث</span>
          </button>

          {canCreateOverride && (
            <button
              type="button"
              onClick={() => (onNavigateToIssue ? onNavigateToIssue() : onOpenNewTransaction())}
              className="fin-btn-dark h-8 px-3.5 rounded-lg text-xs flex items-center gap-1.5 shrink-0 cursor-pointer border border-[#00d2be]/50"
              title="إصدار حوالة جديدة"
            >
              <Plus className="w-3.5 h-3.5 text-[#2ee6d5]" />
              <span>إصدار حوالة</span>
            </button>
          )}

          {canPrintTransfers && (
            <>
              <button
                type="button"
                onClick={() => setIsPrintReportOpen(true)}
                className="fin-btn-silver h-8 px-3.5 rounded-lg text-xs flex items-center gap-1.5 shrink-0 cursor-pointer"
                title="طباعة تقرير الحوالات المفلترة (F6)"
              >
                <Printer className="w-3.5 h-3.5 text-[#102027]" />
                <span>طباعة .F6</span>
              </button>

              <button
                type="button"
                onClick={handleExportExcel}
                className="fin-btn-emerald h-8 px-3.5 rounded-lg text-xs flex items-center gap-1.5 shrink-0 cursor-pointer"
                title="تصدير الحوالات المعروضة إلى ملف إكسل (Excel)"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>تصدير اكسل</span>
              </button>
            </>
          )}

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors shrink-0 cursor-pointer border border-white/15"
              title="إغلاق والعودة للرئيسية (ESC)"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      <div className="p-3.5 sm:p-4 space-y-3 bg-[#e5ebef] flex-1 min-h-0 overflow-y-auto">
        {/* بطاقة فلاتر البحث والتدقيق */}
        <div className="fin-panel p-3.5 space-y-3">
          {actionNotice && (
            <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-400 text-amber-950 text-xs font-bold flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" />
                <span>{actionNotice}</span>
              </div>
              <button
                type="button"
                onClick={() => setActionNotice(null)}
                className="text-amber-700 hover:text-amber-950 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <div className="flex flex-wrap items-end gap-2.5 text-xs">
            {/* 1. رقم الحوالة */}
            <div className="w-28 sm:w-32">
              <label className="block text-[11px] font-black text-[#102027] mb-1 whitespace-nowrap">رقم الحوالة</label>
              <input
                type="text"
                value={filterCode}
                onChange={(e) => setFilterCode(e.target.value)}
                onKeyDown={handleInputKeyDown}
                placeholder="مثال: 849201"
                className="w-full px-2.5 py-1.5 bg-white border border-[#b0bcc6] focus:border-[#008e86] rounded-lg text-xs font-mono font-bold text-[#071115] focus:outline-none"
              />
            </div>

            {/* 2. اسم المستفيد */}
            <div className="flex-1 min-w-[160px]">
              <label className="block text-[11px] font-black text-[#102027] mb-1 whitespace-nowrap">اسم المستفيد</label>
              <input
                type="text"
                value={filterReceiver}
                onChange={(e) => setFilterReceiver(e.target.value)}
                onKeyDown={handleInputKeyDown}
                placeholder="ابحث باسم المستفيد..."
                className="w-full px-2.5 py-1.5 bg-white border border-[#b0bcc6] focus:border-[#008e86] rounded-lg text-xs font-bold text-[#071115] focus:outline-none"
              />
            </div>

            {/* 3. اسم المرسل */}
            <div className="flex-1 min-w-[160px]">
              <label className="block text-[11px] font-black text-[#102027] mb-1 whitespace-nowrap">اسم المرسل</label>
              <input
                type="text"
                value={filterSender}
                onChange={(e) => setFilterSender(e.target.value)}
                onKeyDown={handleInputKeyDown}
                placeholder="ابحث باسم المرسل..."
                className="w-full px-2.5 py-1.5 bg-white border border-[#b0bcc6] focus:border-[#008e86] rounded-lg text-xs font-bold text-[#071115] focus:outline-none"
              />
            </div>

            {/* 4. العملة */}
            <div className="w-32">
              <label className="block text-[11px] font-black text-[#102027] mb-1 whitespace-nowrap">عملة الحوالة</label>
              <SearchableSelect
                value={filterCurrency}
                onChange={(val) => setFilterCurrency(val)}
                options={[
                  { value: 'all', label: 'جميع العملات' },
                  { value: 'IQD', label: 'دينار عراقي' },
                  { value: 'USD', label: 'دولار أمريكي' },
                  { value: 'EUR', label: 'يورو' },
                  { value: 'TRY', label: 'ليرة تركية' },
                  { value: 'AED', label: 'درهم إماراتي' },
                ]}
                searchPlaceholder="بحث في العملات..."
              />
            </div>

            {/* 5. مدينة الاستلام */}
            <div className="w-32">
              <label className="block text-[11px] font-black text-[#102027] mb-1 whitespace-nowrap">مدينة الاستلام</label>
              <SearchableSelect
                value={filterCity}
                onChange={(val) => setFilterCity(val)}
                options={[
                  { value: 'all', label: 'جميع المدن' },
                  ...INITIAL_PROGRAM_CITIES.map(city => ({ value: city, label: city }))
                ]}
                searchPlaceholder="بحث في المدن..."
              />
            </div>

            {/* 6. حالة الحوالة */}
            <div className="w-32">
              <label className="block text-[11px] font-black text-[#102027] mb-1 whitespace-nowrap">حالة الحوالة</label>
              <SearchableSelect
                value={filterStatus}
                onChange={(val) => setFilterStatus(val)}
                options={[
                  { value: 'all', label: 'جميع الحالات' },
                  { value: 'ready_for_pickup', label: 'جاهزة للاستلام' },
                  { value: 'completed', label: 'تم التسليم' },
                  { value: 'canceled', label: 'ملغية' },
                ]}
                searchPlaceholder="بحث في الحالة..."
              />
            </div>

            {/* 7. فلترة التاريخ */}
            <div className="w-auto">
              <label className="block text-[11px] font-black text-[#102027] mb-1 whitespace-nowrap flex items-center gap-1">
                <Calendar className="w-3 h-3 text-[#008e86]" />
                <span>فلترة التاريخ:</span>
              </label>
              <div className="flex items-center gap-1">
                <input
                  type="date"
                  value={filterDateFrom}
                  onChange={(e) => setFilterDateFrom(e.target.value)}
                  onKeyDown={handleInputKeyDown}
                  className="px-2 py-1.5 bg-white border border-[#b0bcc6] focus:border-[#008e86] rounded-lg text-xs font-mono font-bold text-[#071115] focus:outline-none"
                  title="من تاريخ"
                />
                <span className="text-slate-400 font-bold">-</span>
                <input
                  type="date"
                  value={filterDateTo}
                  onChange={(e) => setFilterDateTo(e.target.value)}
                  onKeyDown={handleInputKeyDown}
                  className="px-2 py-1.5 bg-white border border-[#b0bcc6] focus:border-[#008e86] rounded-lg text-xs font-mono font-bold text-[#071115] focus:outline-none"
                  title="إلى تاريخ"
                />
              </div>
            </div>

            {/* 8. فلترة المبلغ */}
            <div className="w-auto">
              <label className="block text-[11px] font-black text-[#102027] mb-1 whitespace-nowrap">فلترة المبلغ:</label>
              <div className="flex items-center gap-1">
                <input
                  type="text"
                  inputMode="decimal"
                  value={filterMinAmount}
                  onChange={(e) => setFilterMinAmount(formatAmountWithCommas(e.target.value))}
                  onKeyDown={handleInputKeyDown}
                  placeholder="من مبلغ..."
                  className="w-24 px-2 py-1.5 bg-white border border-[#b0bcc6] focus:border-[#008e86] rounded-lg text-xs font-mono font-bold text-[#071115] focus:outline-none"
                />
                <span className="text-slate-400 font-bold">-</span>
                <input
                  type="text"
                  inputMode="decimal"
                  value={filterMaxAmount}
                  onChange={(e) => setFilterMaxAmount(formatAmountWithCommas(e.target.value))}
                  onKeyDown={handleInputKeyDown}
                  placeholder="إلى مبلغ..."
                  className="w-24 px-2 py-1.5 bg-white border border-[#b0bcc6] focus:border-[#008e86] rounded-lg text-xs font-mono font-bold text-[#071115] focus:outline-none"
                />
              </div>
            </div>
          </div>
        </div>

        {/* جدول الحوالات 3D */}
        <div id="transfers-table-container" className="fin-panel overflow-hidden flex flex-col">
          <div className="h-[clamp(220px,42dvh,560px)] overflow-x-auto overflow-y-auto relative">
            <table className="fin-table w-full text-right text-xs border-collapse">
              <thead className="sticky top-0 z-20">
                <tr className="font-bold select-none">
                  <th onClick={() => handleSort('code')} className="py-3 px-4 cursor-pointer hover:bg-[#2a303c] transition-colors whitespace-nowrap">
                    <div className="flex items-center gap-1">
                      <span>رقم الحوالة</span>
                      <ArrowUpDown className="w-3 h-3 text-[#2ee6d5]" />
                    </div>
                  </th>
                  <th onClick={() => handleSort('receiverName')} className="py-3 px-4 cursor-pointer hover:bg-[#2a303c] transition-colors whitespace-nowrap">
                    <div className="flex items-center gap-1">
                      <span>اسم المستفيد</span>
                      <ArrowUpDown className="w-3 h-3 text-[#2ee6d5]" />
                    </div>
                  </th>
                  <th onClick={() => handleSort('amount')} className="py-3 px-4 cursor-pointer hover:bg-[#2a303c] transition-colors whitespace-nowrap text-center">
                    <div className="flex items-center justify-center gap-1">
                      <span>مبلغ الحواله</span>
                      <ArrowUpDown className="w-3 h-3 text-[#2ee6d5]" />
                    </div>
                  </th>
                  <th onClick={() => handleSort('currency')} className="py-3 px-4 cursor-pointer hover:bg-[#2a303c] transition-colors whitespace-nowrap text-center">
                    <div className="flex items-center justify-center gap-1">
                      <span>عملة الحوالة</span>
                      <ArrowUpDown className="w-3 h-3 text-[#2ee6d5]" />
                    </div>
                  </th>
                  <th onClick={() => handleSort('destinationCity')} className="py-3 px-4 cursor-pointer hover:bg-[#2a303c] transition-colors whitespace-nowrap">
                    <div className="flex items-center gap-1">
                      <span>مدينة الاستلام</span>
                      <ArrowUpDown className="w-3 h-3 text-[#2ee6d5]" />
                    </div>
                  </th>
                  <th onClick={() => handleSort('senderName')} className="py-3 px-4 cursor-pointer hover:bg-[#2a303c] transition-colors whitespace-nowrap">
                    <div className="flex items-center gap-1">
                      <span>اسم المرسل</span>
                      <ArrowUpDown className="w-3 h-3 text-[#2ee6d5]" />
                    </div>
                  </th>
                  <th className="py-3 px-4 whitespace-nowrap">هاتف المرسل</th>
                  <th className="py-3 px-4 whitespace-nowrap">اسم الوكيل</th>
                  <th className="py-3 px-4 whitespace-nowrap">مدينة الإرسال</th>
                  <th onClick={() => handleSort('createdAt')} className="py-3 px-4 cursor-pointer hover:bg-[#2a303c] transition-colors whitespace-nowrap">
                    <div className="flex items-center gap-1">
                      <span>تاريخ الحوالة</span>
                      <ArrowUpDown className="w-3 h-3 text-[#2ee6d5]" />
                    </div>
                  </th>
                  <th onClick={() => handleSort('status')} className="py-3 px-4 cursor-pointer hover:bg-[#2a303c] transition-colors whitespace-nowrap text-center">
                    <div className="flex items-center justify-center gap-1">
                      <span>حالة الحوالة</span>
                      <ArrowUpDown className="w-3 h-3 text-[#2ee6d5]" />
                    </div>
                  </th>
                  <th className="py-3 px-4 whitespace-nowrap text-[#2ee6d5] text-center sticky left-0 z-30 bg-[#14222b] border-r border-[#3a414d] shadow-[4px_0_10px_rgba(0,0,0,0.18)]">
                    <span>الاجرائات</span>
                  </th>
                </tr>
              </thead>

            <tbody className="divide-y divide-slate-100 font-sans">
              {paginatedTransfers.length > 0 ? (
                paginatedTransfers.map((tx) => {
                  const isSelected = selectedTxId === tx.id;
                  return (
                    <tr 
                      key={tx.id} 
                      onClick={() => setSelectedTxId(tx.id)}
                      className={`cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-[#e6faf7] font-bold text-[#071115] border-y border-[#00d2be] ring-1 ring-[#00d2be]/60 shadow-inner'
                          : 'hover:bg-slate-50 text-slate-800'
                      }`}
                    >
                      {/* 1. رقم الحوالة (أرقام فقط بدون أي حروف أو إضافات) */}
                      <td className="py-3.5 px-4 whitespace-nowrap font-mono font-bold text-sm">
                        <div className="flex items-center gap-1.5">
                          {isSelected && <span className="w-2 h-2 rounded-full bg-[#00d2be] shrink-0 animate-pulse"></span>}
                          <span className={isSelected ? 'text-[#071115] font-black' : 'text-slate-900 font-bold'}>
                            {tx.code}
                          </span>
                        </div>
                      </td>

                      {/* 2. اسم المستفيد (فقط الاسم) */}
                      <td className={`py-3.5 px-4 whitespace-nowrap font-bold ${isSelected ? 'text-[#071115]' : 'text-slate-900'}`}>
                        {tx.receiverName}
                      </td>

                    {/* 3. مبلغ الحواله (0,0 باللون الأحمر العريض رقم فقط) */}
                    <td className="py-3.5 px-4 text-center whitespace-nowrap">
                      <span className={`font-bold font-mono text-xs ${tx.status === 'canceled' ? 'line-through text-slate-400' : 'text-[#DC2626]'}`}>
                        {formatAmountNumber(tx.amount)}
                      </span>
                    </td>

                    {/* 4. عملة الحوالة (نص عربي صافي بدون رموز) */}
                    <td className="py-3.5 px-4 text-center whitespace-nowrap font-medium text-slate-700">
                      {getCurrencyArabicName(tx.currency)}
                    </td>

                    {/* 5. مدينة الاستلام (تعتمد على مدن البرنامج المضافة) */}
                    <td className="py-3.5 px-4 whitespace-nowrap text-slate-700">
                      <div className="flex items-center gap-1.5 font-medium">
                        <MapPin className="w-3.5 h-3.5 text-[#008f83] shrink-0" />
                        <span>{tx.destinationCity || 'بغداد'}</span>
                      </div>
                    </td>

                    {/* 6. اسم المرسل (فقط الاسم بدون أرقام أو نصوص إضافية) */}
                    <td className="py-3.5 px-4 whitespace-nowrap text-slate-800 font-semibold">
                      {tx.senderName}
                    </td>

                    {/* هاتف المرسل */}
                    <td className="py-3.5 px-4 whitespace-nowrap text-slate-600 font-mono text-[11px]" dir="ltr">
                      {tx.senderPhone || '—'}
                    </td>

                    {/* اسم الوكيل */}
                    <td className="py-3.5 px-4 whitespace-nowrap text-slate-800 font-medium">
                      {tx.agentName || tx.accountName || '—'}
                    </td>

                    {/* مدينة الإرسال */}
                    <td className="py-3.5 px-4 whitespace-nowrap text-slate-700">
                      <div className="flex items-center gap-1 font-medium">
                        <MapPin className="w-3 h-3 text-[#008f83] shrink-0" />
                        <span>{tx.originCity || 'إسطنبول'}</span>
                      </div>
                    </td>

                    {/* 7. تاريخ الحوالة */}
                    <td className="py-3.5 px-4 whitespace-nowrap text-slate-600 font-mono text-[11px]">
                      <div className="flex items-center gap-1">
                        <Calendar className="w-3 h-3 text-slate-400" />
                        <span>{tx.createdAt}</span>
                      </div>
                    </td>

                    {/* 8. حالة الحوالة (عامود منفرد) */}
                    <td className="py-3.5 px-4 text-center whitespace-nowrap">
                      {getStatusBadge(tx.status)}
                    </td>

                    {/* 9. الاجرائات ▾ - عامود ثابت (Sticky Left) تمر من تحته الأسطر */}
                    <td 
                      className={`py-3.5 px-4 text-center whitespace-nowrap sticky left-0 transition-colors border-r border-[#bcc7cf] shadow-[4px_0_10px_rgba(0,0,0,0.06)] ${
                        isSelected ? 'bg-[#e6faf7]' : 'bg-white'
                      } ${
                        openDropdownId === tx.id ? 'z-40' : 'z-20'
                      }`} 
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="relative inline-block text-right">
                        <button
                          type="button"
                          onClick={(e) => toggleDropdown(tx.id, e)}
                          className="fin-btn-silver px-3.5 py-1 rounded-full text-xs inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <span>إجراءات</span>
                          <ChevronDown className="w-3 h-3 text-[#102027]" />
                        </button>

                        {/* Dropdown Menu (Portaled so it never clips inside table scroll) */}
                        <PortalDropdown
                          isOpen={openDropdownId === tx.id}
                          anchorRef={rowActionAnchorRef}
                          onClose={() => setOpenDropdownId(null)}
                          align="left"
                          minWidth={230}
                          maxWidth={270}
                          maxHeight={340}
                          className="py-1.5 text-xs divide-y divide-white/10"
                        >
                          <div className="px-3 py-1.5 text-[11px] font-bold text-slate-300 bg-[#14161a] flex items-center justify-between gap-2">
                            <span>حوالة رقم: <strong className="text-[#2ee6d5] font-mono">{tx.code}</strong></span>
                          </div>

                          <div className="py-1">
                            {/* 1. اصل الحركه */}
                            <button
                              type="button"
                              onClick={() => {
                                setOpenDropdownId(null);
                                if (allowEditOrigin && onOpenOriginForEdit) {
                                  onOpenOriginForEdit(tx);
                                } else {
                                  setOriginModalTx(tx);
                                }
                              }}
                              className="w-full text-right px-3.5 py-2 hover:bg-white/15 text-white flex items-center gap-2 cursor-pointer font-medium transition-colors"
                            >
                              <FileEdit className="w-4 h-4 text-amber-300 shrink-0" />
                              <div>
                                <span className="block font-bold">أصل الحركة</span>
                                <span className="text-[10px] text-slate-300">
                                  {allowEditOrigin && onOpenOriginForEdit
                                    ? 'الرجوع إلى شاشة الإنشاء وتعديل الحوالة'
                                    : 'عرض تفاصيل القيد والمبلغ والحساب'}
                                </span>
                              </div>
                            </button>

                            {/* 2. طباعة الحركة */}
                            {canPrintTransfers && (
                              <button
                                type="button"
                                onClick={() => {
                                  onViewReceipt(tx);
                                  setOpenDropdownId(null);
                                }}
                                className="w-full text-right px-3.5 py-2 hover:bg-white/15 text-white flex items-center gap-2 cursor-pointer font-medium transition-colors"
                              >
                                <Printer className="w-4 h-4 text-emerald-300 shrink-0" />
                                <div>
                                  <span className="block font-bold">طباعة الحركة</span>
                                  <span className="text-[10px] text-slate-300">إصدار الإيصال وسند الاستلام</span>
                                </div>
                              </button>
                            )}

                            {/* 2.5 المستندات المؤرشفة */}
                            <button
                              type="button"
                              onClick={() => openTransferDocsDossier(tx)}
                              className="w-full text-right px-3.5 py-2 hover:bg-white/15 text-white flex items-center gap-2 cursor-pointer font-medium transition-colors"
                            >
                              <FileText className="w-4 h-4 text-amber-300 shrink-0" />
                              <div>
                                <span className="block font-bold">المستندات المؤرشفة</span>
                                <span className="text-[10px] text-slate-300">الهويات والمرفقات وإضافة وثائق</span>
                              </div>
                            </button>
                          </div>

                          {/* 3. الغاء الحوالة */}
                          <div className="py-1">
                            {tx.status !== 'canceled' && tx.status !== 'completed' ? (
                              canDeleteTransfers ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setCancelModalTx(tx);
                                    setOpenDropdownId(null);
                                  }}
                                  className="w-full text-right px-3.5 py-2 hover:bg-rose-500/20 text-rose-300 flex items-center gap-2 cursor-pointer font-medium transition-colors"
                                >
                                  <XCircle className="w-4 h-4 text-rose-400 shrink-0" />
                                  <div>
                                    <span className="block font-bold">إلغاء الحوالة</span>
                                    <span className="text-[10px] text-rose-200/80">إلغاء وسحب الإشعار واسترجاع المبلغ</span>
                                  </div>
                                </button>
                              ) : (
                                <div className="px-3.5 py-1.5 text-[10px] text-slate-300 italic">
                                  إلغاء الحوالات غير مصرح به لهذا الحساب
                                </div>
                              )
                            ) : tx.status === 'completed' ? (
                              <div className="px-3.5 py-1.5 text-[10px] text-slate-300 italic">
                                لا يمكن الإلغاء (تم تسليم المبلغ للمستفيد)
                              </div>
                            ) : (
                              <div className="px-3.5 py-1.5 text-[10px] text-rose-300 font-medium">
                                تم إلغاء هذه الحوالة مسبقاً
                              </div>
                            )}
                          </div>
                        </PortalDropdown>
                      </div>
                    </td>

                  </tr>
                  );
                })
              ) : !hasSearched ? (
                <tr>
                  <td colSpan={12} className="py-14 text-center">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <div className="w-12 h-12 rounded-2xl bg-amber-50 text-[#1b3a4b] flex items-center justify-center border border-amber-200 shadow-2xs">
                        <Search className="w-6 h-6 stroke-[2]" />
                      </div>
                      <span className="text-sm font-black text-slate-800">استعلام الحوالات بانتظار أمر البحث</span>
                      <span className="text-xs text-slate-500 font-medium">
                        اضغط على زر «بحث» لعرض كافة الحوالات، أو حدد الفلاتر المطلوبة ثم اضغط «بحث».
                      </span>
                    </div>
                  </td>
                </tr>
              ) : (
                <tr>
                  <td colSpan={12} className="py-14 text-center">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-500 flex items-center justify-center border border-rose-200 shadow-2xs">
                        <AlertCircle className="w-6 h-6 stroke-[2]" />
                      </div>
                      <span className="text-sm font-black text-rose-800">لا توجد أي حوالة مطابقة لشروط البحث</span>
                      <span className="text-xs text-slate-500 font-medium">
                        لم يتم العثور على أي نتيجة مطابقة لـ (الاسم أو التاريخ أو العملة أو رقم الحوالة).
                      </span>
                      {hasDraftOrAppliedFilters && (
                        <button
                          type="button"
                          onClick={() => {
                            handleResetFilters();
                            setHasSearched(true);
                          }}
                          className="mt-1 px-3.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold rounded-xl border border-slate-300 transition-colors cursor-pointer shadow-2xs"
                        >
                          عرض كافة الحوالات
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

          {/* شريط ترقيم وتحديد عدد الأسطر */}
          <div className="px-3.5 py-2.5 bg-[#e1e7ec] border-t border-[#bcc7cf] flex flex-col sm:flex-row items-center justify-between gap-3 text-xs shrink-0 select-none">
            <div className="flex flex-wrap items-center gap-3 text-[#3f4652] font-bold">
              <span>
                إظهار <strong className="font-mono text-[#071115]">{startIndex}</strong> إلى <strong className="font-mono text-[#071115]">{endIndex}</strong> من أصل <strong className="font-mono text-[#071115]">{filteredTransfers.length}</strong> مدخل
              </span>

              <div className="flex items-center gap-1.5 bg-white px-2.5 py-1 rounded-lg border border-[#b0bcc6]">
                <span className="text-[11px] font-black text-[#102027]">عدد الأسطر:</span>
                <select
                  value={pageSize}
                  onChange={(e) => setPageSize(Number(e.target.value))}
                  className="fin-raw bg-transparent text-xs font-black text-[#071115] focus:outline-none cursor-pointer pr-1"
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
                className={`px-3 py-1 text-xs font-bold rounded-lg transition-colors ${
                  validCurrentPage <= 1
                    ? 'text-slate-400 cursor-not-allowed'
                    : 'fin-btn-silver cursor-pointer'
                }`}
              >
                السابق
              </button>

              {Array.from({ length: totalPages }, (_, i) => i + 1)
                .filter(p => p === 1 || p === totalPages || Math.abs(p - validCurrentPage) <= 2)
                .map((p, idx, arr) => {
                  const prev = arr[idx - 1];
                  return (
                    <React.Fragment key={p}>
                      {prev && p - prev > 1 && (
                        <span className="px-1 text-slate-400 font-mono">...</span>
                      )}
                      <button
                        onClick={() => setCurrentPage(p)}
                        className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-black transition-all cursor-pointer ${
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
                className={`px-3 py-1 text-xs font-bold rounded-lg transition-colors ${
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

      {/* MODAL 1: أصل الحركة (تفاصيل إنشاء الحركة والقيد المحاسبي) */}
      {originModalTx && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="fin-window max-w-2xl w-full my-8 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            
            {/* Modal Header */}
            <div className="fin-window-header flex items-center justify-between px-5 py-3.5">
              <div className="flex items-center gap-3">
                <div className="fin-header-badge w-9 h-9 rounded-xl flex items-center justify-center">
                  <History className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-black text-[#2ee6d5] text-base flex items-center gap-2">
                    <span>أصل الحركة وتفاصيل إنشاء القيد</span>
                    <span className="font-mono text-white bg-white/10 px-2 py-0.5 rounded text-xs border border-white/15">
                      {originModalTx.code}
                    </span>
                  </h3>
                </div>
              </div>

              <button
                onClick={() => setOriginModalTx(null)}
                className="w-8 h-8 rounded-lg bg-white/10 hover:bg-rose-500/80 text-white flex items-center justify-center transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Scrollable Body */}
            <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto bg-[#e5ebef]">

            {/* General Overview Status */}
            <div className="fin-panel p-3.5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-[11px] text-slate-500 font-bold">حالة الحوالة الحالية:</div>
                <div className="mt-1">{getStatusBadge(originModalTx.status)}</div>
              </div>
              <div className="text-left">
                <div className="text-[11px] text-slate-500 font-bold">تاريخ وساعة الإنشاء:</div>
                <div className="text-xs font-bold font-mono text-[#071115]">{originModalTx.createdAt}</div>
              </div>
              <div className="text-left">
                <div className="text-[11px] text-slate-500 font-bold">المستخدم / الشباك المنشئ:</div>
                <div className="text-xs font-black text-[#071115]">{originModalTx.createdBy || 'أمين الصندوق (الرئيسي)'}</div>
              </div>
            </div>

            {/* Financial Ledger Details */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              
              {/* Sender Details */}
              <div className="fin-panel p-3.5 space-y-2">
                <div className="fin-section-head font-black flex items-center gap-1.5 pb-1.5">
                  <User className="w-3.5 h-3.5 text-[#008f83]" />
                  <span>بيانات المرسل والحساب المخصوم:</span>
                </div>
                <div className="space-y-1 text-slate-600 text-[11px]">
                  <div>الاسم: <strong className="text-[#071115]">{originModalTx.senderName}</strong></div>
                  <div>مدينة الإرسال: <strong className="text-[#071115]">{originModalTx.originCity || 'بغداد'}</strong></div>
                  <div>الحساب المحاسبي: <strong className="text-emerald-700">{originModalTx.accountName || 'صندوق النقد الرئيسي'}</strong></div>
                </div>
              </div>

              {/* Beneficiary Details */}
              <div className="fin-panel p-3.5 space-y-2">
                <div className="fin-section-head font-black flex items-center gap-1.5 pb-1.5">
                  <MapPin className="w-3.5 h-3.5 text-[#008f83]" />
                  <span>بيانات المستفيد ووجهة الاستلام:</span>
                </div>
                <div className="space-y-1 text-slate-600 text-[11px]">
                  <div>المستفيد: <strong className="text-[#071115]">{originModalTx.receiverName}</strong></div>
                  <div>مدينة الاستلام: <strong className="text-[#071115]">{originModalTx.destinationCity || 'البصرة'}</strong></div>
                  {originModalTx.otpCode && (
                    <div className="text-amber-800 font-mono font-bold">كود الأمان السري OTP: {originModalTx.otpCode}</div>
                  )}
                </div>
              </div>

            </div>

            {/* Financial Amounts Breakdown */}
            <div className="fin-total-dark p-4 rounded-xl font-mono text-xs space-y-2.5">
              <div className="text-[11px] text-slate-300 font-sans font-bold flex items-center justify-between border-b border-white/10 pb-1.5">
                <span>القيد المحاسبي والأرصدة المحولة</span>
                <span className="text-[#2ee6d5]">حوالة رقم: {originModalTx.code}</span>
              </div>
              <div className="grid grid-cols-3 gap-2 pt-1 text-center font-mono">
                <div className="p-2.5 bg-white/5 border border-white/10 rounded-xl">
                  <div className="text-[10px] text-slate-300 font-sans">المبلغ والعملة</div>
                  <div className="text-sm font-black text-emerald-400 mt-1">
                    {formatAmountNumber(originModalTx.amount)} {getCurrencyArabicName(originModalTx.currency)}
                  </div>
                </div>
                <div className="p-2.5 bg-white/5 border border-white/10 rounded-xl">
                  <div className="text-[10px] text-slate-300 font-sans">عمولة التحويل</div>
                  <div className="text-sm font-black text-[#2ee6d5] mt-1">
                    {originModalTx.fee.toLocaleString()} {getCurrencyArabicName(originModalTx.currency)}
                  </div>
                </div>
                <div className="p-2.5 bg-white/5 border border-white/10 rounded-xl">
                  <div className="text-[10px] text-slate-300 font-sans">نوع العمولة</div>
                  <div className="text-xs font-sans font-bold text-slate-200 mt-1">
                    {originModalTx.commissionType === 'collected' ? 'محصلة من الزبون' : originModalTx.commissionType === 'on_us' ? 'على المكتب' : 'معفاة مجاناً'}
                  </div>
                </div>
              </div>
              {originModalTx.notes && (
                <div className="pt-2 text-[11px] text-slate-300 font-sans border-t border-white/10">
                  <strong>ملاحظات الإدخال:</strong> {originModalTx.notes}
                </div>
              )}
            </div>
            </div>

            {/* Action Buttons */}
            <div className="fin-footer-bar flex items-center justify-end px-5 py-3">
              <div className="flex items-center gap-2">
                {allowEditOrigin && onOpenOriginForEdit && (
                  <button
                    onClick={() => {
                      const tx = originModalTx;
                      setOriginModalTx(null);
                      onOpenOriginForEdit(tx);
                    }}
                    className="fin-btn-dark h-9 px-4 rounded-lg text-xs flex items-center gap-1.5 cursor-pointer border border-[#00d2be]/60 text-[#2ee6d5]"
                  >
                    <FileEdit className="w-3.5 h-3.5" />
                    <span>الرجوع للإنشاء والتعديل</span>
                  </button>
                )}
                {canPrintTransfers && (
                  <button
                    onClick={() => {
                      const tx = originModalTx;
                      setOriginModalTx(null);
                      onViewReceipt(tx);
                    }}
                    className="fin-btn-gold h-9 px-4 rounded-lg text-xs flex items-center gap-1.5 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>طباعة الإيصال الرسمي</span>
                  </button>
                )}
              </div>
            </div>

          </div>
        </div>
      )}

      {/* MODAL: رسالة منبثقة عند عدم توفر نتائج مطابقة لشروط البحث */}
      {showNoResultsModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="fin-window max-w-sm sm:max-w-md w-full overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="fin-window-header px-4 py-3 flex items-center justify-between">
              <span className="font-black text-sm text-[#2ee6d5]">نتائج البحث</span>
              <button
                type="button"
                onClick={() => setShowNoResultsModal(false)}
                className="w-7 h-7 rounded-lg bg-white/10 hover:bg-rose-500/80 text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 text-center space-y-4 bg-[#e5ebef]">
              <div className="w-14 h-14 rounded-2xl bg-[#e6faf7] border border-[#00d2be] flex items-center justify-center mx-auto text-[#008f83] shadow-inner">
                <AlertCircle className="w-8 h-8 stroke-[2.2]" />
              </div>
              <div className="space-y-1.5">
                <h3 className="text-base font-black text-[#071115]">لا توجد نتائج مطابقة</h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  لم يتم العثور على أي حوالة مطابقة لمعايير وشروط البحث المدخلة (الاسم، أو التاريخ، أو العملة، أو رقم الحوالة).
                </p>
              </div>
            </div>
            <div className="fin-footer-bar px-4 py-3 flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => setShowNoResultsModal(false)}
                className="fin-btn-gold h-9 px-5 rounded-lg text-xs cursor-pointer"
              >
                موافق
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowNoResultsModal(false);
                  handleResetFilters();
                  setHasSearched(true);
                }}
                className="fin-btn-silver h-9 px-4 rounded-lg text-xs cursor-pointer"
              >
                عرض كافة الحوالات
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: إلغاء الحوالة (تأكيد الإلغاء مع سبب وتوثيق) */}
      {cancelModalTx && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="fin-window max-w-md w-full my-8 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            
            <div className="fin-window-header px-5 py-3.5 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-rose-500/20 border border-rose-400/40 flex items-center justify-center text-rose-300">
                  <XCircle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-black text-[#2ee6d5] text-sm">تأكيد إلغاء الحوالة</h3>
                  <span className="text-[11px] text-rose-300 font-mono font-bold">رقم الحوالة: {cancelModalTx.code}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setCancelModalTx(null);
                  setCancelReasonInput('');
                }}
                className="w-7 h-7 rounded-lg bg-white/10 hover:bg-rose-500/80 text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3.5 bg-[#e5ebef]">
              <p className="text-xs text-slate-700 leading-relaxed fin-panel p-3">
                هل أنت متأكد من رغبتك في <strong>إلغاء الحوالة</strong> المالية للمستفيد <strong className="text-[#071115]">{cancelModalTx.receiverName}</strong> بقيمة <strong className="text-rose-600 font-mono">{formatAmountNumber(cancelModalTx.amount)} {getCurrencyArabicName(cancelModalTx.currency)}</strong>؟
              </p>

              <div className="space-y-1.5 text-xs">
                <label className="font-bold text-[#071115]">سبب الإلغاء (يتم توثيقه في السجل المحاسبي):</label>
                <textarea
                  rows={2}
                  value={cancelReasonInput}
                  onChange={(e) => setCancelReasonInput(e.target.value)}
                  className="w-full p-2.5 bg-white border border-[#b0bcc6] rounded-xl text-xs font-medium text-[#071115] focus:border-[#00b8a9] focus:outline-none"
                  placeholder="أدخل سبب إلغاء الحوالة..."
                />
              </div>

              <div className="bg-rose-50 p-3 rounded-xl border border-rose-200 text-[11px] text-rose-800 flex items-start gap-2">
                <Info className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                <span>سيتم تغيير حالة الحوالة إلى (ملغية)، وإلغاء صلاحية كود الـ OTP، ورد المبلغ لحساب المرسل.</span>
              </div>
            </div>

            <div className="fin-footer-bar px-5 py-3 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setCancelModalTx(null);
                  setCancelReasonInput('');
                }}
                className="fin-btn-silver h-9 px-4 rounded-lg text-xs cursor-pointer"
              >
                تراجع
              </button>
              <button
                type="button"
                onClick={handleConfirmCancel}
                className="fin-btn-danger h-9 px-5 rounded-lg text-xs cursor-pointer"
              >
                تأكيد الإلغاء الآن
              </button>
            </div>

          </div>
        </div>
      )}

      {/* MODAL 3: تقرير طباعة استعلام الحوالات المفلترة */}
      {isPrintReportOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="fin-window max-w-4xl w-full my-8 animate-in fade-in zoom-in-95 duration-150 overflow-hidden">
            
            {/* رأس التقرير للطباعة والمعاينة */}
            <div className="fin-window-header flex items-center justify-between px-5 py-3.5">
              <div className="flex items-center gap-3">
                <div className="fin-header-badge w-9 h-9 rounded-xl flex items-center justify-center">
                  <Printer className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-black text-[#2ee6d5] text-base">تقرير كشف استعلام الحوالات المالية</h3>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="fin-btn-gold h-8 px-4 rounded-lg text-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>أمر الطباعة الآن</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsPrintReportOpen(false)}
                  className="w-8 h-8 rounded-lg bg-white/10 hover:bg-rose-500/80 text-white flex items-center justify-center transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* جسم التقرير القابل للتمرير */}
            <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto bg-[#e5ebef]">
              {/* ملخص إحصائي سريع قبل الجدول */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                <div className="fin-panel p-3">
                  <span className="text-[10px] text-slate-500 font-bold block">عدد الحوالات:</span>
                  <span className="font-black font-mono text-sm text-[#071115]">{filteredTransfers.length}</span>
                </div>
                <div className="fin-total-gold p-3 rounded-xl">
                  <span className="text-[10px] text-[#3a2800] font-bold block">إجمالي الدينار العراقي:</span>
                  <span className="font-black font-mono text-xs text-[#071115]">
                    {filteredTransfers.filter(t => t.currency === 'IQD').reduce((s, c) => s + c.amount, 0).toLocaleString()} د.ع
                  </span>
                </div>
                <div className="fin-total-dark p-3 rounded-xl">
                  <span className="text-[10px] text-slate-300 font-bold block">إجمالي الدولار الأمريكي:</span>
                  <span className="font-black font-mono text-xs text-[#2ee6d5]">
                    ${filteredTransfers.filter(t => t.currency === 'USD').reduce((s, c) => s + c.amount, 0).toLocaleString()}
                  </span>
                </div>
                <div className="fin-panel p-3">
                  <span className="text-[10px] text-slate-500 font-bold block">تاريخ الطباعة:</span>
                  <span className="font-bold text-[11px] text-[#071115]">{new Date().toLocaleString('ar-IQ')}</span>
                </div>
              </div>

              {/* جدول التقرير المصغر للمعاينة والطباعة */}
              <div className="fin-panel overflow-hidden max-h-[50vh] overflow-y-auto">
                <table className="fin-table w-full text-right text-[11px] border-collapse">
                  <thead className="sticky top-0">
                    <tr>
                      <th className="py-2.5 px-2.5">رقم الحوالة</th>
                      <th className="py-2.5 px-2.5">المستفيد</th>
                      <th className="py-2.5 px-2.5 text-left">المبلغ</th>
                      <th className="py-2.5 px-2.5">العملة</th>
                      <th className="py-2.5 px-2.5">المرسل</th>
                      <th className="py-2.5 px-2.5">الوجهة</th>
                      <th className="py-2.5 px-2.5 text-center">الحالة</th>
                      <th className="py-2.5 px-2.5">التاريخ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-medium text-slate-800">
                    {filteredTransfers.slice(0, 100).map((tx) => (
                      <tr key={tx.id}>
                        <td className="py-2 px-2.5 font-mono font-bold text-[#071115]">
                          #{tx.code}
                        </td>
                        <td className="py-2 px-2.5 font-bold">
                          {tx.receiverName}
                        </td>
                        <td className="py-2 px-2.5 font-mono font-bold text-left">
                          {tx.amount.toLocaleString()}
                        </td>
                        <td className="py-2 px-2.5">
                          {getCurrencyArabicName(tx.currency)}
                        </td>
                        <td className="py-2 px-2.5 text-slate-700">
                          {tx.senderName}
                        </td>
                        <td className="py-2 px-2.5 text-slate-600">
                          {tx.destinationCity || 'البصرة'}
                        </td>
                        <td className="py-2 px-2.5 text-center">
                          {tx.status === 'completed' ? 'تم التسليم' : tx.status === 'canceled' ? 'ملغية' : 'جاهزة للاستلام'}
                        </td>
                        <td className="py-2 px-2.5 font-mono text-[10px] text-slate-500">
                          {tx.createdAt.split(' ')[0]}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {filteredTransfers.length > 100 && (
                <p className="text-[10px] text-slate-500 text-center font-bold">
                  * تم عرض أول 100 حوالة للمعاينة السريعة. أمر الطباعة وملف الإكسل يشملان جميع الـ {filteredTransfers.length} حوالة.
                </p>
              )}
            </div>

          </div>
        </div>
      )}

      {/* MODAL 4: ملف ومستندات الحوالة المؤرشفة */}
      {docsModalTx && (
        <div
          className="fixed inset-0 z-60 bg-black/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
          onClick={() => setDocsModalTx(null)}
        >
          <div
            className="fin-window w-full max-w-3xl overflow-hidden my-auto flex flex-col animate-in fade-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="fin-window-header px-4 py-3 flex items-center justify-between">
              <div className="text-sm font-black text-[#2ee6d5]">
                مستندات الحوالة <span className="font-mono text-white">#{docsModalTx.code}</span> · {docsModalTx.senderName} ← {docsModalTx.receiverName}
              </div>
              <button
                type="button"
                onClick={() => setDocsModalTx(null)}
                className="w-7 h-7 rounded-lg bg-white/10 hover:bg-rose-500/80 text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 bg-[#e5ebef]">
              <TransferDocumentsPanel
                mode="payout"
                transferCode={docsModalTx.code}
                clientName={docsModalTx.receiverName}
                clientPhone={docsModalTx.receiverPhone}
                stagedDocs={docsModalStaged}
                onChangeStagedDocs={setDocsModalStaged}
                archivedDocs={docsModalArchived}
                isLoadingArchived={isLoadingModalDocs}
                canAddDocs={canAddTransferDocs}
                canViewSensitiveDocs={canViewSensitiveDocs}
                canDeleteSensitiveDocs={canDeleteSensitiveDocs}
                onDeletedArchivedDoc={(docId) =>
                  setDocsModalArchived((prev) => prev.filter((d) => d.docId !== docId))
                }
                isSavingDirect={isSavingModalDocs}
                onSaveDirectToArchive={async () => {
                  if (docsModalStaged.length === 0) return;
                  setIsSavingModalDocs(true);
                  try {
                    const res = await AuthArchiveService.attachTransferDocuments({
                      transferId: docsModalTx.id,
                      transferCode: docsModalTx.code,
                      clientAccountId:
                        docsModalTx.accountId ||
                        docsModalTx.originAgentId ||
                        docsModalTx.agentBankId ||
                        fallbackAccountId ||
                        '',
                      clientName: docsModalTx.receiverName,
                      clientPhone: docsModalTx.receiverPhone || '',
                      operationAt: new Date().toISOString(),
                      documents: docsModalStaged,
                    });
                    setDocsModalArchived((prev) => [...res.documents, ...prev]);
                    setDocsModalStaged([]);
                  } finally {
                    setIsSavingModalDocs(false);
                  }
                }}
              />
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
