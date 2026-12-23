import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDownLeft,
  Ban,
  Building2,
  Calendar,
  CheckCircle,
  CheckCircle2,
  ChevronDown,
  Eye,
  FileText,
  HandCoins,
  History,
  KeyRound,
  MapPin,
  Phone,
  Printer,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import {
  ExtractedIdentityData,
  IdArchiveDocument,
  StagedTransferDocument,
} from '../../types';
import { AuthArchiveService } from '../../services/authArchive';
import { TransferDocumentsPanel, renderTransferReceiptImage } from '../TransferDocumentsPanel';
import { CurrencyCode, TransactionRecord } from '../../modules/smart-ledger/types';
import { INITIAL_PROGRAM_CITIES } from '../../modules/smart-ledger/data/initialData';
import { SearchableSelect } from '../../modules/smart-ledger/components/common/SearchableSelect';
import { PortalDropdown } from '../../modules/smart-ledger/components/common/PortalDropdown';
import { formatAmountWithCommas, parseFormattedNumber } from '../../utils/numberFormat';
import { AgentScreenProfile } from './AgentIssueTransferScreen';

interface AgentPayoutTransferScreenProps {
  agent: AgentScreenProfile;
  companyName: string;
  systemUser: string;
  transactions: TransactionRecord[];
  canPrint: boolean;
  onPaidOut: (tx: TransactionRecord, updatedAgent: Partial<AgentScreenProfile>) => void;
  onViewReceipt: (tx: TransactionRecord) => void;
  onClose: () => void;
  onMutationStateChange?: (mutating: boolean) => void;
}

export const AgentPayoutTransferScreen: React.FC<AgentPayoutTransferScreenProps> = ({
  agent,
  companyName,
  systemUser,
  transactions,
  canPrint,
  onPaidOut,
  onViewReceipt,
  onClose,
  onMutationStateChange,
}) => {
  const [activeTab, setActiveTab] = useState<'payout' | 'history'>('payout');

  // Search & Filter states matching WebPayoutTransferScreen
  const [receiverNameFilter, setReceiverNameFilter] = useState('');
  const [searchAnywhere, setSearchAnywhere] = useState(true);
  const [destinationCityFilter, setDestinationCityFilter] = useState('all');
  const [amountCompareType, setAmountCompareType] = useState<'all' | 'equal' | 'gte' | 'lte'>('all');
  const [amountFilter, setAmountFilter] = useState('');
  const [currencyFilter, setCurrencyFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState('');
  const [originCityFilter, setOriginCityFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('ready');

  const [pageSize, setPageSize] = useState<number>(25);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [selectedTxId, setSelectedTxId] = useState<string | null>(null);
  const [openRowDropdownId, setOpenRowDropdownId] = useState<string | null>(null);
  const rowActionAnchorRef = useRef<HTMLElement | null>(null);

  const [actionSuccessNotice, setActionSuccessNotice] = useState<string | null>(null);
  const [actionErrorNotice, setActionErrorNotice] = useState<string | null>(null);

  // Delivery confirmation modal
  const [deliveryModalTx, setDeliveryModalTx] = useState<TransactionRecord | null>(null);
  const [otpInput, setOtpInput] = useState('');
  const [receiverIdNumber, setReceiverIdNumber] = useState('');
  const [deliveryNotes, setDeliveryNotes] = useState('');
  const [payoutStagedDocs, setPayoutStagedDocs] = useState<StagedTransferDocument[]>([]);
  const [existingTransferDocs, setExistingTransferDocs] = useState<IdArchiveDocument[]>([]);
  const [isLoadingTransferDocs, setIsLoadingTransferDocs] = useState(false);
  const [isSubmittingPayout, setIsSubmittingPayout] = useState(false);

  // View details modal & Documents viewer modal
  const [viewTransferModalTx, setViewTransferModalTx] = useState<TransactionRecord | null>(null);
  const [docsViewerTx, setDocsViewerTx] = useState<TransactionRecord | null>(null);
  const [isSavingDocs, setIsSavingDocs] = useState(false);

  // Daily History tab filters
  const [historySearchQuery, setHistorySearchQuery] = useState('');
  const [historyStatusFilter, setHistoryStatusFilter] = useState<'all' | 'completed' | 'canceled'>('all');

  const notifyPayoutError = (msg: string) => {
    setActionErrorNotice(msg);
    window.setTimeout(() => setActionErrorNotice((prev) => (prev === msg ? null : prev)), 4500);
  };

  const notifyPayoutSuccess = (msg: string) => {
    setActionSuccessNotice(msg);
    window.setTimeout(() => setActionSuccessNotice((prev) => (prev === msg ? null : prev)), 5000);
  };

  const getCurrencyNameAr = (code: CurrencyCode | string): string => {
    switch (code) {
      case 'USD':
        return 'دولار أمريكي';
      case 'IQD':
        return 'دينار عراقي';
      case 'EUR':
        return 'يورو';
      case 'AED':
        return 'درهم إماراتي';
      case 'TRY':
        return 'ليرة تركية';
      case 'GBP':
        return 'باون استرليني';
      default:
        return code;
    }
  };

  // الحوالات الواردة الموجهة لهذا الوكيل فقط (غير صادرة منه)
  const incomingTransfers = useMemo(() => {
    const cleanName = agent.name.trim();
    return transactions.filter((t) => {
      const assigned =
        t.agentBankId === agent.id ||
        t.payoutAgentId === agent.id ||
        (Boolean(cleanName) && (t.agentName || '').trim() === cleanName);
      return assigned && t.originAgentId !== agent.id;
    });
  }, [transactions, agent.id, agent.name]);

  const filteredTransactions = useMemo(() => {
    const qName = receiverNameFilter.trim().toLowerCase();
    const numericTarget = parseFormattedNumber(amountFilter);
    const qDate = dateFilter.trim();

    return incomingTransfers.filter((tx) => {
      if (qName) {
        const hay = `${tx.receiverName || ''} ${tx.code || ''} ${tx.senderName || ''}`.toLowerCase();
        const nameOnly = (tx.receiverName || '').toLowerCase();
        if (searchAnywhere) {
          if (!hay.includes(qName)) return false;
        } else {
          if (!nameOnly.startsWith(qName) && !(tx.code || '').toLowerCase().startsWith(qName)) return false;
        }
      }

      if (destinationCityFilter !== 'all' && (tx.destinationCity || '') !== destinationCityFilter) {
        return false;
      }

      if (originCityFilter !== 'all' && (tx.originCity || '') !== originCityFilter) {
        return false;
      }

      if (currencyFilter !== 'all' && tx.currency !== currencyFilter) {
        return false;
      }

      if (amountFilter.trim() && numericTarget > 0) {
        if (amountCompareType === 'equal' && tx.amount !== numericTarget) return false;
        if (amountCompareType === 'gte' && tx.amount < numericTarget) return false;
        if (amountCompareType === 'lte' && tx.amount > numericTarget) return false;
      }

      if (qDate && !(tx.createdAt || '').includes(qDate)) {
        return false;
      }

      if (statusFilter === 'ready' && (tx.status === 'completed' || tx.status === 'canceled')) {
        return false;
      }
      if (statusFilter === 'completed' && tx.status !== 'completed') {
        return false;
      }
      if (statusFilter === 'canceled' && tx.status !== 'canceled') {
        return false;
      }

      return true;
    });
  }, [
    incomingTransfers,
    receiverNameFilter,
    searchAnywhere,
    destinationCityFilter,
    originCityFilter,
    currencyFilter,
    amountCompareType,
    amountFilter,
    dateFilter,
    statusFilter,
  ]);

  useEffect(() => {
    setCurrentPage(1);
  }, [
    receiverNameFilter,
    destinationCityFilter,
    originCityFilter,
    currencyFilter,
    amountCompareType,
    amountFilter,
    dateFilter,
    statusFilter,
    pageSize,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredTransactions.length / pageSize));
  const validCurrentPage = Math.min(currentPage, totalPages);
  const paginatedTransactions = useMemo(() => {
    const start = (validCurrentPage - 1) * pageSize;
    return filteredTransactions.slice(start, start + pageSize);
  }, [filteredTransactions, validCurrentPage, pageSize]);

  const startIndex = filteredTransactions.length === 0 ? 0 : (validCurrentPage - 1) * pageSize + 1;
  const endIndex = Math.min(validCurrentPage * pageSize, filteredTransactions.length);

  const selectedTx = useMemo(
    () => filteredTransactions.find((t) => t.id === selectedTxId) || null,
    [filteredTransactions, selectedTxId]
  );

  const totals = useMemo(() => {
    const usd = filteredTransactions
      .filter((t) => t.currency === 'USD')
      .reduce((s, t) => s + Number(t.amount || 0), 0);
    const iqd = filteredTransactions
      .filter((t) => t.currency === 'IQD')
      .reduce((s, t) => s + Number(t.amount || 0), 0);
    const parts: string[] = [];
    if (usd > 0) parts.push(`$${usd.toLocaleString('en-US')}`);
    if (iqd > 0) parts.push(`${iqd.toLocaleString('en-US')} د.ع`);
    return {
      count: filteredTransactions.length,
      sumString: parts.length ? parts.join(' + ') : '0',
    };
  }, [filteredTransactions]);

  const todayIsoDate = new Date().toISOString().split('T')[0];

  const dailyPayoutHistory = useMemo(() => {
    return incomingTransfers.filter(
      (t) =>
        (t.status === 'completed' || t.status === 'canceled') &&
        ((t.completedAt && t.completedAt.startsWith(todayIsoDate)) ||
          (t.createdAt && t.createdAt.startsWith(todayIsoDate)))
    );
  }, [incomingTransfers, todayIsoDate]);

  const filteredDailyHistory = useMemo(() => {
    const q = historySearchQuery.trim().toLowerCase();
    return dailyPayoutHistory.filter((t) => {
      if (historyStatusFilter !== 'all' && t.status !== historyStatusFilter) return false;
      if (!q) return true;
      return (
        (t.code || '').toLowerCase().includes(q) ||
        (t.receiverName || '').toLowerCase().includes(q) ||
        (t.senderName || '').toLowerCase().includes(q)
      );
    });
  }, [dailyPayoutHistory, historySearchQuery, historyStatusFilter]);

  const dailyHistoryTotals = useMemo(() => {
    const completed = dailyPayoutHistory.filter((t) => t.status === 'completed');
    const totalUSD = completed
      .filter((t) => t.currency === 'USD')
      .reduce((s, t) => s + Number(t.amount || 0), 0);
    const totalIQD = completed
      .filter((t) => t.currency === 'IQD')
      .reduce((s, t) => s + Number(t.amount || 0), 0);
    return {
      count: dailyPayoutHistory.length,
      completedCount: completed.length,
      totalUSD,
      totalIQD,
    };
  }, [dailyPayoutHistory]);

  const handleResetFilters = () => {
    setReceiverNameFilter('');
    setDestinationCityFilter('all');
    setOriginCityFilter('all');
    setCurrencyFilter('all');
    setAmountCompareType('all');
    setAmountFilter('');
    setDateFilter('');
    setStatusFilter('ready');
  };

  const handleOpenDeliveryModal = (txOverride?: TransactionRecord) => {
    const target = txOverride || selectedTx;
    if (!target) {
      notifyPayoutError('يرجى تحديد حوالة من الجدول أولاً ثم الضغط على تسليم.');
      return;
    }
    if (target.status === 'completed') {
      notifyPayoutError('هذه الحوالة مسلّمة مسبقاً.');
      return;
    }
    if (target.status === 'canceled') {
      notifyPayoutError('لا يمكن تسليم حوالة ملغاة.');
      return;
    }
    if (agent.isLocked) {
      notifyPayoutError('تم إيقاف عمليات هذا الوكيل مؤقتاً من قبل الإدارة.');
      return;
    }

    setDeliveryModalTx(target);
    setOtpInput('');
    setReceiverIdNumber('');
    setDeliveryNotes('');
    setPayoutStagedDocs([]);
    setExistingTransferDocs([]);
    if (AuthArchiveService.getToken() && target.code) {
      setIsLoadingTransferDocs(true);
      AuthArchiveService.getDocumentsByTransfer(target.code)
        .then((docs) => setExistingTransferDocs(docs))
        .catch(() => {})
        .finally(() => setIsLoadingTransferDocs(false));
    }
  };

  const handleConfirmDelivery = async () => {
    if (!deliveryModalTx || isSubmittingPayout) return;
    const cleanOtp = otpInput.trim();
    const cleanId = receiverIdNumber.trim();
    if (!cleanOtp && cleanId.length < 3) {
      notifyPayoutError('يرجى إدخال رمز التحقق السري (OTP) أو رقم هوية المستلم (3 أحرف على الأقل).');
      return;
    }

    onMutationStateChange?.(true);
    setIsSubmittingPayout(true);
    try {
      const result = await AuthArchiveService.agentPayoutTransfer(deliveryModalTx.id, {
        otpCode: cleanOtp || undefined,
        receiverIdNumber: cleanId || undefined,
        notes: deliveryNotes.trim() || undefined,
      });

      const paidTx = result.transaction as TransactionRecord;

      const docsToAttach: StagedTransferDocument[] = [...payoutStagedDocs];
      try {
        const receiptImg = renderTransferReceiptImage({
          transferCode: paidTx.code,
          stage: 'تسليم حوالة على حساب وكيل',
          senderName: paidTx.senderName,
          receiverName: paidTx.receiverName,
          amount: paidTx.amount,
          currency: paidTx.currency,
          fee: paidTx.fee,
          employeeName: `${systemUser} (وكيل: ${agent.name})`,
          companyName,
          receiverIdNumber: cleanId,
          notes: deliveryNotes.trim(),
          operationAt: paidTx.completedAt || new Date().toISOString(),
        });
        if (receiptImg) {
          docsToAttach.push({
            localId: `receipt-payout-${paidTx.id}`,
            fileName: `payout-receipt-${paidTx.code}.png`,
            mimeType: 'image/png',
            dataUrl: receiptImg,
            docStage: 'receipt',
            documentLabel: `سند تسليم حوالة #${paidTx.code}`,
            fullName: paidTx.receiverName,
            idNumber: cleanId,
            scanSource: 'receipt',
            pageCount: 1,
          });
        }
      } catch {
        // ignore canvas error
      }

      if (docsToAttach.length > 0) {
        try {
          await AuthArchiveService.attachTransferDocuments({
            transferId: paidTx.id,
            transferCode: paidTx.code,
            clientAccountId: agent.id,
            clientName: paidTx.receiverName,
            clientPhone: paidTx.receiverPhone || '',
            operationAt: paidTx.completedAt || new Date().toISOString(),
            documents: docsToAttach,
          });
        } catch {
          // payout already succeeded
        }
      }

      onPaidOut(paidTx, {
        balanceIQD: Number(result.agent?.balanceIQD ?? agent.balanceIQD),
        balanceUSD: Number(result.agent?.balanceUSD ?? agent.balanceUSD),
      });

      setDeliveryModalTx(null);
      notifyPayoutSuccess(`تم تسليم الحوالة #${paidTx.code} وقيدها مديناً على حساب ${companyName || 'الشركة الرئيسية'}.`);
    } catch (err: any) {
      notifyPayoutError(err?.message || 'تعذر إتمام تسليم الحوالة');
    } finally {
      setIsSubmittingPayout(false);
      onMutationStateChange?.(false);
    }
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (deliveryModalTx) {
        if (e.key === 'Escape') {
          e.preventDefault();
          setDeliveryModalTx(null);
          return;
        }
        if (e.key === 'F9') {
          e.preventDefault();
          void handleConfirmDelivery();
          return;
        }
      }
      if (viewTransferModalTx && e.key === 'Escape') {
        e.preventDefault();
        setViewTransferModalTx(null);
        return;
      }
      if (docsViewerTx && e.key === 'Escape') {
        e.preventDefault();
        setDocsViewerTx(null);
        return;
      }

      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'F3') {
        e.preventDefault();
        handleResetFilters();
      } else if (e.key === 'F5') {
        e.preventDefault();
        if (selectedTx) setViewTransferModalTx(selectedTx);
        else notifyPayoutError('يرجى تحديد حوالة من الجدول أولاً');
      } else if (e.key === 'F9' && activeTab === 'payout') {
        e.preventDefault();
        handleOpenDeliveryModal();
      } else if (e.key === 'F6' && selectedTx && canPrint) {
        e.preventDefault();
        onViewReceipt(selectedTx);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  });

  return (
    <div className="w-full flex-1 flex flex-col items-center justify-center min-h-0 text-[#071115]" dir="rtl">
      <div
        className="fin-window relative w-full max-w-[1280px] max-h-[calc(100dvh-76px)] mx-auto my-auto flex flex-col overflow-hidden"
        onClick={() => setOpenRowDropdownId(null)}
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
              <span>{companyName || 'النظام الرئيسي'}</span>
              <span className="text-[#2ee6d5]">•</span>
              <span className="font-black text-[#2ee6d5]">{agent.name}</span>
            </div>

            <button
              type="button"
              onClick={onClose}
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
              <ArrowDownLeft
                className={`w-3.5 h-3.5 ${activeTab === 'payout' ? 'text-[#008e86]' : 'text-[#2ee6d5]'}`}
              />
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
              <History
                className={`w-3.5 h-3.5 ${activeTab === 'history' ? 'text-[#008e86]' : 'text-[#2ee6d5]'}`}
              />
              <span>الحركات (اليومية)</span>
              {dailyPayoutHistory.length > 0 && (
                <span
                  className={`text-[10px] px-1.5 py-0.2 rounded-md font-mono font-black ${
                    activeTab === 'history'
                      ? 'bg-[#102027] text-[#2ee6d5]'
                      : 'bg-[#14161a] text-[#2ee6d5]'
                  }`}
                >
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
                    type="button"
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

              {/* قسم البحث والتصفية مطابق تماماً للبرنامج الرئيسي */}
              <div className="fin-panel p-2.5 shrink-0">
                <div className="grid grid-cols-2 sm:grid-cols-6 lg:grid-cols-12 gap-x-2.5 gap-y-2 items-end text-xs">
                  <div className="col-span-2 sm:col-span-3 lg:col-span-3">
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-[10.5px] font-black text-[#102027]">اسم المستلم / الكود:</label>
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
                        placeholder="ابحث بالمستلم أو رقم الحوالة..."
                        className="w-full h-8 pl-7 pr-2.5 bg-white border border-[#b0bcc6] focus:border-[#008e86] rounded-lg text-xs font-bold text-[#071115] focus:outline-none"
                      />
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                    </div>
                  </div>

                  <div className="col-span-1 sm:col-span-3 lg:col-span-2">
                    <label className="block text-[10.5px] font-black text-[#102027] mb-1">مدينة الاستلام:</label>
                    <SearchableSelect
                      value={destinationCityFilter}
                      onChange={(val) => setDestinationCityFilter(val)}
                      triggerClassName="h-8 py-1"
                      options={[
                        { value: 'all', label: '(الكل)' },
                        ...INITIAL_PROGRAM_CITIES.map((city) => ({ value: city, label: city })),
                      ]}
                      searchPlaceholder="المدن..."
                    />
                  </div>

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

                  <div className="col-span-2 sm:col-span-3 lg:col-span-2">
                    <label className="block text-[10.5px] font-black text-[#102027] mb-1">التاريخ:</label>
                    <div className="relative">
                      <input
                        type="text"
                        value={dateFilter}
                        onChange={(e) => setDateFilter(e.target.value)}
                        placeholder="YYYY-MM-DD"
                        className="w-full h-8 pl-7 pr-2.5 bg-white border border-[#b0bcc6] focus:border-[#008e86] rounded-lg text-xs font-mono font-bold text-[#071115] focus:outline-none"
                      />
                      <Calendar className="w-3.5 h-3.5 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                    </div>
                  </div>

                  <div className="col-span-1 sm:col-span-2 lg:col-span-2">
                    <label className="block text-[10.5px] font-black text-[#102027] mb-1">مدينة الإرسال:</label>
                    <SearchableSelect
                      value={originCityFilter}
                      onChange={(val) => setOriginCityFilter(val)}
                      triggerClassName="h-8 py-1"
                      options={[
                        { value: 'all', label: '(جميع المدن)' },
                        ...INITIAL_PROGRAM_CITIES.map((city) => ({ value: city, label: city })),
                      ]}
                      searchPlaceholder="المدن..."
                    />
                  </div>

                  <div className="col-span-1 sm:col-span-2 lg:col-span-2">
                    <label className="block text-[10.5px] font-black text-[#102027] mb-1">حالتها:</label>
                    <SearchableSelect
                      value={statusFilter}
                      onChange={(val) => setStatusFilter(val)}
                      triggerClassName="h-8 py-1"
                      options={[
                        { value: 'ready', label: 'غير مسلمة' },
                        { value: 'completed', label: 'مسلمة' },
                        { value: 'canceled', label: 'ملغاة' },
                        { value: 'all', label: '(الكل)' },
                      ]}
                      searchPlaceholder="الحالة..."
                    />
                  </div>

                  <div className="col-span-2 sm:col-span-2 lg:col-span-2 lg:col-start-11">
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
                <div className="flex-1 min-w-[200px] flex items-center gap-2 bg-[#f4f6f9] px-2.5 py-1 rounded-lg border border-[#bcc7cf]">
                  <Building2 className="w-4 h-4 text-[#008e86] shrink-0" />
                  <span className="font-black text-[#102027] whitespace-nowrap text-[11px]">الوكيل المسلم:</span>
                  <div className="flex-1 px-2.5 py-0.5 bg-white border border-[#b0bcc6] rounded-md text-xs font-black text-[#071115] truncate">
                    {agent.name} {agent.code ? `(#${agent.code})` : ''}
                  </div>
                </div>

                <div className="shrink-0 flex items-center gap-2 bg-[#f4f6f9] px-2.5 py-1 rounded-lg border border-[#bcc7cf]">
                  <Phone className="w-3.5 h-3.5 text-[#102027] shrink-0" />
                  <span className="font-black text-[#102027] whitespace-nowrap text-[11px]">هاتف المرسل:</span>
                  <div
                    className="px-2.5 py-0.5 bg-white border border-[#b0bcc6] rounded-md text-xs font-mono font-bold text-[#071115] whitespace-nowrap text-center min-w-[115px]"
                    dir="ltr"
                  >
                    {selectedTx?.senderPhone || '—'}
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

              {/* الجدول الرئيسي للحوالات الواردة */}
              <div className="fin-panel overflow-hidden flex-1 min-h-[200px] flex flex-col">
                <div className="flex-1 min-h-0 overflow-y-auto overflow-x-auto relative">
                  <table className="fin-table w-full text-right text-xs border-collapse">
                    <thead className="sticky top-0 z-10">
                      <tr>
                        <th className="py-2.5 px-3 border-l border-white/10 whitespace-nowrap min-w-[170px]">
                          الاسم (المستلم)
                        </th>
                        <th className="py-2.5 px-2 border-l border-white/10 whitespace-nowrap text-center">
                          هاتف المستلم
                        </th>
                        <th className="py-2.5 px-2 border-l border-white/10 whitespace-nowrap text-center">
                          مدينة الاستلام
                        </th>
                        <th className="py-2.5 px-2.5 border-l border-white/10 text-left whitespace-nowrap">المبلغ</th>
                        <th className="py-2.5 px-1.5 border-l border-white/10 text-center whitespace-nowrap">
                          نوع العملة
                        </th>
                        <th className="py-2.5 px-2.5 border-l border-white/10 whitespace-nowrap bg-[#252a34] text-[#2ee6d5]">
                          اسم المرسل
                        </th>
                        <th className="py-2.5 px-2 border-l border-white/10 whitespace-nowrap bg-[#252a34] text-[#2ee6d5] text-center">
                          هاتف المرسل
                        </th>
                        <th className="py-2.5 px-2 border-l border-white/10 whitespace-nowrap bg-[#2a303c] text-[#2ee6d5] text-center">
                          مدينة الإرسال
                        </th>
                        <th className="py-2.5 px-1.5 border-l border-white/10 text-center whitespace-nowrap">
                          حالة الحوالة
                        </th>
                        <th className="py-2.5 px-2 border-l border-white/10 text-center whitespace-nowrap">
                          رقم الحوالة
                        </th>
                        <th className="py-2.5 px-3 whitespace-nowrap text-[#2ee6d5] text-center sticky left-0 z-30 bg-[#14222b] border-r border-[#3a414d] shadow-[4px_0_10px_rgba(0,0,0,0.18)]">
                          <span>الإجراءات</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-medium text-slate-800">
                      {paginatedTransactions.length === 0 ? (
                        <tr>
                          <td colSpan={11} className="text-center py-16 text-slate-500 bg-slate-50/40 font-bold">
                            لا توجد حوالات واردة مطابقة لشروط البحث المحددة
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
                              <td className="py-2 px-3 border-l border-slate-200/50 whitespace-nowrap">
                                <div className="flex items-center gap-1.5">
                                  {isSelected && <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />}
                                  <span className="text-slate-900 font-bold">{tx.receiverName || 'بدون اسم'}</span>
                                </div>
                              </td>
                              <td
                                className="py-2 px-2 border-l border-slate-200/50 font-mono text-slate-600 text-[11px] whitespace-nowrap text-center"
                                dir="ltr"
                              >
                                {tx.receiverPhone || '—'}
                              </td>
                              <td className="py-2 px-2 border-l border-slate-200/50 text-slate-700 whitespace-nowrap text-center">
                                {tx.destinationCity || 'بغداد'}
                              </td>
                              <td className="py-2 px-2.5 border-l border-slate-200/50 font-mono font-black text-left whitespace-nowrap tabular-nums text-[#DC2626]">
                                {Number(tx.amount || 0).toLocaleString('en-US')}
                              </td>
                              <td className="py-2 px-1.5 border-l border-slate-200/50 font-bold text-center whitespace-nowrap text-slate-700 text-xs">
                                {tx.currency === 'USD' ? 'دولار' : tx.currency === 'IQD' ? 'دينار' : tx.currency}
                              </td>
                              <td className="py-2 px-2.5 border-l border-slate-200/50 text-slate-900 font-bold whitespace-nowrap">
                                {tx.senderName || '—'}
                              </td>
                              <td
                                className="py-2 px-2 border-l border-slate-200/50 font-mono text-slate-600 text-[11px] whitespace-nowrap text-center"
                                dir="ltr"
                              >
                                {tx.senderPhone || '—'}
                              </td>
                              <td className="py-2 px-2 border-l border-slate-200/50 text-slate-700 whitespace-nowrap text-center">
                                {tx.originCity || '—'}
                              </td>
                              <td className="py-1 px-1.5 border-l border-slate-200/50 text-center whitespace-nowrap">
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
                              </td>
                              <td className="py-2 px-2 border-l border-slate-200/50 text-center font-mono text-[11px] font-bold text-slate-600 whitespace-nowrap">
                                {tx.code}
                              </td>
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
                                    className="fin-btn-silver px-3 py-1 rounded-lg text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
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
                                    maxHeight={340}
                                    className="py-1.5 text-xs divide-y divide-white/10"
                                  >
                                    <div className="px-3 py-1.5 text-[11px] font-bold text-slate-300 bg-[#14161a] flex items-center justify-between gap-2">
                                      <span>
                                        حوالة رقم:{' '}
                                        <strong className="text-[#2ee6d5] font-mono">{tx.code}</strong>
                                      </span>
                                    </div>

                                    <div className="py-1">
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
                                          <span className="text-[10px] text-slate-300">التفاصيل وخيارات التسليم</span>
                                        </div>
                                      </button>

                                      {!isCompleted && !isCanceled && (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setOpenRowDropdownId(null);
                                            handleOpenDeliveryModal(tx);
                                          }}
                                          className="w-full text-right px-3.5 py-2 hover:bg-white/15 text-white flex items-center gap-2 cursor-pointer font-medium transition-colors"
                                        >
                                          <HandCoins className="w-4 h-4 text-emerald-300 shrink-0" />
                                          <div>
                                            <span className="block font-bold">تسليم الحوالة للمستفيد</span>
                                            <span className="text-[10px] text-slate-300">
                                              التحقق بالـ OTP وقيدها مديناً على الشركة
                                            </span>
                                          </div>
                                        </button>
                                      )}

                                      {canPrint && (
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
                                            <span className="text-[10px] text-slate-300">معاينة وطباعة الإيصال</span>
                                          </div>
                                        </button>
                                      )}

                                      <button
                                        type="button"
                                        onClick={() => {
                                          setOpenRowDropdownId(null);
                                          setDocsViewerTx(tx);
                                          setPayoutStagedDocs([]);
                                          setExistingTransferDocs([]);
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
                      إظهار <strong className="font-mono text-[#071115]">{startIndex}</strong> إلى{' '}
                      <strong className="font-mono text-[#071115]">{endIndex}</strong> من أصل{' '}
                      <strong className="font-mono text-[#071115]">{filteredTransactions.length}</strong> حوالة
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
                      </select>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 font-bold">
                    <button
                      type="button"
                      onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                      disabled={validCurrentPage <= 1}
                      className={`px-2 py-0.5 text-[11px] font-bold rounded transition-colors ${
                        validCurrentPage <= 1 ? 'text-slate-400 cursor-not-allowed' : 'fin-btn-silver cursor-pointer'
                      }`}
                    >
                      السابق
                    </button>
                    <span className="px-2 text-[11px] font-mono font-black text-[#071115]">
                      {validCurrentPage} / {totalPages}
                    </span>
                    <button
                      type="button"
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

            {/* الشريط السفلي الموحد للأزرار السريعة */}
            <div className="fin-footer-bar px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 shrink-0 no-print">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={agent.isLocked}
                  onClick={() => handleOpenDeliveryModal()}
                  className="fin-btn-gold h-9 px-4 rounded-lg text-xs font-black flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <HandCoins className="w-4 h-4" />
                  <span>تسليم الحوالة .F9</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (selectedTx) setViewTransferModalTx(selectedTx);
                    else notifyPayoutError('يرجى تحديد حوالة من الجدول أولاً');
                  }}
                  className="fin-btn-silver h-9 px-4 rounded-lg text-xs font-black flex items-center gap-1.5 cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>عرض .F5</span>
                </button>

                {canPrint && (
                  <button
                    type="button"
                    onClick={() => {
                      if (selectedTx) onViewReceipt(selectedTx);
                      else notifyPayoutError('يرجى تحديد حوالة للطباعة أولاً');
                    }}
                    className="fin-btn-silver h-9 px-4 rounded-lg text-xs font-black flex items-center gap-1.5 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>طباعة .F6</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="fin-btn-silver h-9 px-4 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>تفريغ الفلاتر .F3</span>
                </button>
              </div>

              <button
                type="button"
                onClick={onClose}
                className="fin-btn-danger h-9 px-5 rounded-lg text-xs font-black flex items-center gap-1.5 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>إنهاء .ESC</span>
              </button>
            </div>
          </div>
        ) : (
          /* تبويب الحركات اليومية */
          <div className="flex flex-col flex-1 min-h-0 bg-[#e5ebef]">
            <div className="p-2.5 sm:p-3 space-y-2.5 flex-1 min-h-0 overflow-y-auto flex flex-col">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 shrink-0">
                <div className="fin-panel p-3">
                  <span className="text-[11px] text-[#4b5563] font-bold block">إجمالي حركات اليوم</span>
                  <span className="text-lg font-black text-[#071115] font-mono tabular-nums mt-0.5 block">
                    {dailyHistoryTotals.count}
                  </span>
                </div>
                <div className="fin-total-dark p-3">
                  <span className="text-[11px] text-[#2ee6d5] font-bold block">تم تسليمها اليوم</span>
                  <span className="text-lg font-black text-white font-mono tabular-nums mt-0.5 block">
                    {dailyHistoryTotals.completedCount}
                  </span>
                </div>
                <div className="fin-panel p-3">
                  <span className="text-[11px] text-[#4b5563] font-bold block">مجموع المسلم ($ دولار)</span>
                  <span className="text-lg font-black text-emerald-700 font-mono tabular-nums mt-0.5 block">
                    ${dailyHistoryTotals.totalUSD.toLocaleString('en-US')}
                  </span>
                </div>
                <div className="fin-total-gold p-3">
                  <span className="text-[11px] text-[#071115] font-bold block">مجموع المسلم (د.ع عراقي)</span>
                  <span className="text-lg font-black text-[#071115] font-mono tabular-nums mt-0.5 block">
                    {dailyHistoryTotals.totalIQD.toLocaleString('en-US')} د.ع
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
                      placeholder="بحث في حركات اليوم برقم الحوالة، المستلم، المرسل..."
                      className="w-full pl-3 pr-8 py-1.5 text-xs bg-white border border-[#b0bcc6] rounded-xl focus:border-[#008e86] focus:outline-none"
                    />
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
                        <th className="py-2.5 px-3">الوجهة</th>
                        <th className="py-2.5 px-3">الحالة</th>
                        <th className="py-2.5 px-3 text-center">إجراءات</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {filteredDailyHistory.length === 0 ? (
                        <tr>
                          <td colSpan={8} className="py-12 text-center text-slate-500">
                            <History className="w-10 h-10 mx-auto text-slate-300 mb-2 stroke-1" />
                            <p className="font-bold text-[#102027]">لا توجد حركات تسليم مسجلة لهذا اليوم حتى الآن</p>
                          </td>
                        </tr>
                      ) : (
                        filteredDailyHistory.map((item) => (
                          <tr
                            key={item.id}
                            className={`transition-colors ${selectedTxId === item.id ? 'bg-[#e6faf7] font-bold' : ''}`}
                            onClick={() => setSelectedTxId(item.id)}
                          >
                            <td className="py-2.5 px-3 font-mono font-bold text-[#071115]">#{item.code}</td>
                            <td className="py-2.5 px-3 font-mono text-slate-500 text-[11px]">
                              {item.completedAt ? item.completedAt.split(' ')[1] || item.completedAt : item.createdAt}
                            </td>
                            <td className="py-2.5 px-3">
                              <span className="font-bold text-[#071115]">{item.receiverName}</span>
                              {item.receiverPhone && (
                                <span className="block text-[10px] text-slate-500 font-mono">
                                  {item.receiverPhone}
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-[#3f4652]">{item.senderName || '—'}</td>
                            <td className="py-2.5 px-3 font-mono font-black text-[#071115] tabular-nums">
                              {Number(item.amount || 0).toLocaleString('en-US')}{' '}
                              {item.currency === 'USD' ? '$' : item.currency === 'IQD' ? 'د.ع' : item.currency}
                            </td>
                            <td className="py-2.5 px-3 text-[#3f4652]">{item.destinationCity || '—'}</td>
                            <td className="py-2.5 px-3">
                              {item.status === 'completed' ? (
                                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                                  <CheckCircle className="w-3 h-3" />
                                  تم التسليم
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-800 bg-rose-50 px-2 py-0.5 rounded-md border border-rose-200">
                                  <Ban className="w-3 h-3" />
                                  ملغاة
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-center">
                              {canPrint && (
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
                              )}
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
      </div>

      {/* نافذة تسليم الحوالة للمستفيد (تحقق OTP + هوية + مستندات) */}
      {deliveryModalTx && (
        <div
          className="fixed inset-0 z-60 bg-black/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
          onClick={() => setDeliveryModalTx(null)}
        >
          <div
            className="fin-window w-full max-w-3xl max-h-[92vh] overflow-hidden flex flex-col my-auto animate-in fade-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="fin-window-header px-4 py-3 flex items-center justify-between select-none shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="fin-header-badge w-8 h-8 rounded-lg flex items-center justify-center">
                  <HandCoins className="w-4 h-4" />
                </div>
                <span className="font-black text-sm tracking-wide text-[#2ee6d5]">
                  تسليم الحوالة للمستفيد (حساب الوكيل)
                </span>
              </div>
              <button
                type="button"
                onClick={() => setDeliveryModalTx(null)}
                className="w-7 h-7 rounded-lg bg-white/10 hover:bg-rose-500/80 text-white flex items-center justify-center transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3 text-xs bg-[#e5ebef] overflow-y-auto flex-1">
              <div className="fin-panel p-3.5 space-y-2">
                <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                  <span className="text-slate-600 font-bold">رقم الحوالة:</span>
                  <strong className="font-mono text-[#071115] font-black text-sm">#{deliveryModalTx.code}</strong>
                </div>
                <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                  <span className="text-slate-600 font-bold">اسم المستفيد:</span>
                  <strong className="text-[#071115] font-black">{deliveryModalTx.receiverName}</strong>
                </div>
                <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                  <span className="text-slate-600 font-bold">المبلغ المسلم:</span>
                  <strong className="font-mono text-rose-600 font-black text-sm tabular-nums">
                    {Number(deliveryModalTx.amount || 0).toLocaleString('en-US')}{' '}
                    {getCurrencyNameAr(deliveryModalTx.currency)}
                  </strong>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600 font-bold">التسوية المحاسبية:</span>
                  <span className="font-bold text-emerald-800 bg-emerald-50 px-2.5 py-0.5 rounded-lg border border-emerald-200">
                    قيد مدين (عليه) على حساب {companyName || 'الشركة الرئيسية'}
                  </span>
                </div>
              </div>

              <div className="fin-panel p-3 grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="flex items-center gap-1 text-[11px] font-bold text-[#071115] mb-1">
                    <KeyRound className="w-3.5 h-3.5 text-[#008e86]" />
                    <span>رمز التحقق السري (OTP):</span>
                  </label>
                  <input
                    type="text"
                    autoFocus
                    dir="ltr"
                    value={otpInput}
                    onChange={(e) => setOtpInput(e.target.value)}
                    placeholder="أدخل رمز التسليم OTP"
                    className="w-full px-3 py-1.5 bg-white border border-[#b0bcc6] focus:border-[#00b8a9] rounded-lg text-xs font-mono font-bold text-center text-[#071115] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#071115] mb-1">
                    رقم هوية المستلم:
                  </label>
                  <input
                    type="text"
                    value={receiverIdNumber}
                    onChange={(e) => setReceiverIdNumber(e.target.value)}
                    placeholder="رقم البطاقة الوطنية / الجواز..."
                    className="w-full px-3 py-1.5 bg-white border border-[#b0bcc6] focus:border-[#00b8a9] rounded-lg text-xs font-mono font-bold text-[#071115] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#071115] mb-1">ملاحظات التسليم:</label>
                  <input
                    type="text"
                    value={deliveryNotes}
                    onChange={(e) => setDeliveryNotes(e.target.value)}
                    placeholder="ملاحظات اختيارية..."
                    className="w-full px-3 py-1.5 bg-white border border-[#b0bcc6] focus:border-[#00b8a9] rounded-lg text-xs font-medium text-[#071115] focus:outline-none"
                  />
                </div>
              </div>

              <TransferDocumentsPanel
                mode="payout"
                compact
                transferCode={deliveryModalTx.code}
                clientName={deliveryModalTx.receiverName}
                clientPhone={deliveryModalTx.receiverPhone}
                clientIdNumber={receiverIdNumber}
                stagedDocs={payoutStagedDocs}
                onChangeStagedDocs={setPayoutStagedDocs}
                archivedDocs={existingTransferDocs}
                isLoadingArchived={isLoadingTransferDocs}
                canAddDocs={true}
                canViewSensitiveDocs={true}
                canDeleteSensitiveDocs={false}
                onIdentityExtracted={(data: ExtractedIdentityData) => {
                  if (data.idNumber) setReceiverIdNumber(data.idNumber);
                }}
              />
            </div>

            <div className="fin-footer-bar px-4 py-3 flex items-center justify-center gap-3 shrink-0">
              <button
                type="button"
                disabled={isSubmittingPayout}
                onClick={() => void handleConfirmDelivery()}
                className="fin-btn-gold min-w-[140px] h-9 px-6 rounded-lg text-xs cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{isSubmittingPayout ? 'جاري التسليم...' : 'موافق .F9'}</span>
              </button>

              <button
                type="button"
                onClick={() => setDeliveryModalTx(null)}
                className="fin-btn-silver min-w-[120px] h-9 px-6 rounded-lg text-xs cursor-pointer flex items-center justify-center gap-1.5"
              >
                <X className="w-4 h-4" />
                <span>إنهاء .ESC</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* نافذة عرض تفاصيل الحوالة */}
      {viewTransferModalTx && (
        <div
          className="fixed inset-0 z-60 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
          onClick={() => setViewTransferModalTx(null)}
        >
          <div
            className="fin-window w-full max-w-xl overflow-hidden flex flex-col my-auto animate-in fade-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="fin-window-header px-4 py-3 flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-black text-[#2ee6d5]">
                <Eye className="w-4 h-4" />
                <span>تفاصيل الحوالة #{viewTransferModalTx.code}</span>
              </div>
              <button
                type="button"
                onClick={() => setViewTransferModalTx(null)}
                className="w-7 h-7 rounded-lg bg-white/10 hover:bg-rose-500/80 text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 bg-[#e5ebef] space-y-2.5 text-xs">
              <div className="fin-panel p-3.5 grid grid-cols-2 gap-3">
                <div>
                  <span className="text-slate-500 font-bold block">المستفيد:</span>
                  <strong className="text-[#071115] font-black">{viewTransferModalTx.receiverName}</strong>
                </div>
                <div>
                  <span className="text-slate-500 font-bold block">هاتف المستفيد:</span>
                  <strong className="font-mono text-[#071115]">{viewTransferModalTx.receiverPhone || '—'}</strong>
                </div>
                <div>
                  <span className="text-slate-500 font-bold block">المرسل:</span>
                  <strong className="text-[#071115]">{viewTransferModalTx.senderName}</strong>
                </div>
                <div>
                  <span className="text-slate-500 font-bold block">مدينة الإرسال / الاستلام:</span>
                  <strong className="text-[#071115]">
                    {viewTransferModalTx.originCity || '—'} ← {viewTransferModalTx.destinationCity || '—'}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500 font-bold block">المبلغ:</span>
                  <strong className="font-mono font-black text-rose-700 text-sm">
                    {Number(viewTransferModalTx.amount || 0).toLocaleString('en-US')}{' '}
                    {getCurrencyNameAr(viewTransferModalTx.currency)}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500 font-bold block">التاريخ:</span>
                  <strong className="font-mono text-[#071115]">{viewTransferModalTx.createdAt}</strong>
                </div>
              </div>
              {viewTransferModalTx.notes && (
                <div className="fin-panel p-3 text-slate-700 font-medium">{viewTransferModalTx.notes}</div>
              )}
            </div>
            <div className="fin-footer-bar px-4 py-3 flex items-center justify-end gap-2">
              {viewTransferModalTx.status !== 'completed' && viewTransferModalTx.status !== 'canceled' && (
                <button
                  type="button"
                  onClick={() => {
                    const tx = viewTransferModalTx;
                    setViewTransferModalTx(null);
                    handleOpenDeliveryModal(tx);
                  }}
                  className="fin-btn-gold h-9 px-4 rounded-lg text-xs cursor-pointer flex items-center gap-1.5"
                >
                  <HandCoins className="w-4 h-4" />
                  <span>تسليم الحوالة الآن</span>
                </button>
              )}
              {canPrint && (
                <button
                  type="button"
                  onClick={() => {
                    const tx = viewTransferModalTx;
                    setViewTransferModalTx(null);
                    onViewReceipt(tx);
                  }}
                  className="fin-btn-silver h-9 px-4 rounded-lg text-xs cursor-pointer flex items-center gap-1.5"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>طباعة</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setViewTransferModalTx(null)}
                className="fin-btn-danger h-9 px-4 rounded-lg text-xs cursor-pointer"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {/* نافذة مستندات الحوالة المؤرشفة */}
      {docsViewerTx && (
        <div
          className="fixed inset-0 z-60 bg-black/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
          onClick={() => setDocsViewerTx(null)}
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
                onClick={() => setDocsViewerTx(null)}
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
                canAddDocs={true}
                canViewSensitiveDocs={true}
                canDeleteSensitiveDocs={false}
                isSavingDirect={isSavingDocs}
                onSaveDirectToArchive={async () => {
                  if (payoutStagedDocs.length === 0) return;
                  setIsSavingDocs(true);
                  try {
                    const res = await AuthArchiveService.attachTransferDocuments({
                      transferId: docsViewerTx.id,
                      transferCode: docsViewerTx.code,
                      clientAccountId: agent.id,
                      clientName: docsViewerTx.receiverName,
                      clientPhone: docsViewerTx.receiverPhone || '',
                      operationAt: new Date().toISOString(),
                      documents: payoutStagedDocs,
                    });
                    setExistingTransferDocs((prev) => [...res.documents, ...prev]);
                    setPayoutStagedDocs([]);
                  } finally {
                    setIsSavingDocs(false);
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
