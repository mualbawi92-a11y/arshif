import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeftRight,
  Building2,
  Calendar,
  CheckCircle,
  CheckCircle2,
  Clock,
  Coins,
  FileEdit,
  FilePlus2,
  FileText,
  Hash,
  History,
  MapPin,
  Phone,
  Printer,
  Save,
  Search,
  SendHorizontal,
  User,
  X,
} from 'lucide-react';
import { ExtractedIdentityData, StagedTransferDocument } from '../../types';
import { AuthArchiveService } from '../../services/authArchive';
import { TransferDocumentsPanel, renderTransferReceiptImage } from '../TransferDocumentsPanel';
import { CurrencyCode, CommissionType, TransactionRecord } from '../../modules/smart-ledger/types';
import { INITIAL_PROGRAM_CITIES } from '../../modules/smart-ledger/data/initialData';
import { SearchableSelect } from '../../modules/smart-ledger/components/common/SearchableSelect';
import { formatAmountWithCommas, parseFormattedNumber } from '../../utils/numberFormat';

const CurrencyFlagBadge: React.FC<{ code: CurrencyCode }> = ({ code }) => {
  switch (code) {
    case 'USD':
      return (
        <svg viewBox="0 0 24 24" className="w-5 h-5 rounded-full shrink-0 border border-slate-300 shadow-2xs" aria-hidden="true">
          <clipPath id="agt-usd-clip">
            <circle cx="12" cy="12" r="12" />
          </clipPath>
          <g clipPath="url(#agt-usd-clip)">
            <rect width="24" height="24" fill="#ffffff" />
            <rect y="0" width="24" height="3.5" fill="#d92d20" />
            <rect y="7" width="24" height="3.5" fill="#d92d20" />
            <rect y="14" width="24" height="3.5" fill="#d92d20" />
            <rect y="20.5" width="24" height="3.5" fill="#d92d20" />
            <rect width="12" height="12" fill="#1d4ed8" />
            <circle cx="4" cy="4" r="1" fill="#ffffff" />
            <circle cx="8" cy="4" r="1" fill="#ffffff" />
            <circle cx="6" cy="6.5" r="1" fill="#ffffff" />
            <circle cx="4" cy="9" r="1" fill="#ffffff" />
            <circle cx="8" cy="9" r="1" fill="#ffffff" />
          </g>
        </svg>
      );
    case 'IQD':
      return (
        <svg viewBox="0 0 24 24" className="w-5 h-5 rounded-full shrink-0 border border-slate-300 shadow-2xs" aria-hidden="true">
          <clipPath id="agt-iqd-clip">
            <circle cx="12" cy="12" r="12" />
          </clipPath>
          <g clipPath="url(#agt-iqd-clip)">
            <rect y="0" width="24" height="8" fill="#dc2626" />
            <rect y="8" width="24" height="8" fill="#ffffff" />
            <rect y="16" width="24" height="8" fill="#111827" />
            <circle cx="12" cy="12" r="2" fill="#15803d" />
          </g>
        </svg>
      );
    case 'EUR':
      return (
        <svg viewBox="0 0 24 24" className="w-5 h-5 rounded-full shrink-0 border border-slate-300 shadow-2xs" aria-hidden="true">
          <circle cx="12" cy="12" r="12" fill="#1d4ed8" />
          <circle cx="12" cy="6" r="1" fill="#ffd43b" />
          <circle cx="16.2" cy="7.8" r="1" fill="#ffd43b" />
          <circle cx="18" cy="12" r="1" fill="#ffd43b" />
          <circle cx="16.2" cy="16.2" r="1" fill="#ffd43b" />
          <circle cx="12" cy="18" r="1" fill="#ffd43b" />
          <circle cx="7.8" cy="16.2" r="1" fill="#ffd43b" />
          <circle cx="6" cy="12" r="1" fill="#ffd43b" />
          <circle cx="7.8" cy="7.8" r="1" fill="#ffd43b" />
        </svg>
      );
    case 'AED':
      return (
        <svg viewBox="0 0 24 24" className="w-5 h-5 rounded-full shrink-0 border border-slate-300 shadow-2xs" aria-hidden="true">
          <clipPath id="agt-aed-clip">
            <circle cx="12" cy="12" r="12" />
          </clipPath>
          <g clipPath="url(#agt-aed-clip)">
            <rect y="0" width="24" height="8" fill="#16a34a" />
            <rect y="8" width="24" height="8" fill="#ffffff" />
            <rect y="16" width="24" height="8" fill="#111827" />
            <rect x="0" y="0" width="7" height="24" fill="#dc2626" />
          </g>
        </svg>
      );
    case 'TRY':
      return (
        <svg viewBox="0 0 24 24" className="w-5 h-5 rounded-full shrink-0 border border-slate-300 shadow-2xs" aria-hidden="true">
          <circle cx="12" cy="12" r="12" fill="#dc2626" />
          <circle cx="10.5" cy="12" r="4.5" fill="#ffffff" />
          <circle cx="11.8" cy="12" r="3.6" fill="#dc2626" />
          <circle cx="15.5" cy="12" r="1.4" fill="#ffffff" />
        </svg>
      );
    case 'GBP':
      return (
        <svg viewBox="0 0 24 24" className="w-5 h-5 rounded-full shrink-0 border border-slate-300 shadow-2xs" aria-hidden="true">
          <clipPath id="agt-gbp-clip">
            <circle cx="12" cy="12" r="12" />
          </clipPath>
          <g clipPath="url(#agt-gbp-clip)">
            <rect width="24" height="24" fill="#1e3a8a" />
            <path d="M0 0 L24 24 M24 0 L0 24" stroke="#ffffff" strokeWidth="4" />
            <path d="M0 0 L24 24 M24 0 L0 24" stroke="#dc2626" strokeWidth="2" />
            <path d="M12 0 V24 M0 12 H24" stroke="#ffffff" strokeWidth="6" />
            <path d="M12 0 V24 M0 12 H24" stroke="#dc2626" strokeWidth="3.5" />
          </g>
        </svg>
      );
    default:
      return <Coins className="w-4 h-4 text-[#008e86] shrink-0" />;
  }
};

const BanknoteStackGraphic: React.FC = () => (
  <svg viewBox="0 0 64 48" className="w-11 h-9 shrink-0 drop-shadow-sm" aria-hidden="true">
    <rect x="6" y="20" width="48" height="22" rx="4" transform="rotate(-6 30 31)" fill="#008e86" stroke="#005250" strokeWidth="1.5" />
    <rect x="8" y="14" width="48" height="22" rx="4" transform="rotate(-6 32 25)" fill="#00d2be" stroke="#005957" strokeWidth="1.5" />
    <rect x="10" y="8" width="48" height="22" rx="4" transform="rotate(-6 34 19)" fill="#5ef7e8" stroke="#006360" strokeWidth="1.5" />
    <rect x="15" y="12" width="38" height="14" rx="2" transform="rotate(-6 34 19)" fill="none" stroke="#007673" strokeWidth="1.2" />
    <rect x="27" y="7" width="12" height="26" rx="1.5" transform="rotate(-6 33 20)" fill="#ffffff" stroke="#cbd5e1" strokeWidth="1.2" />
    <circle cx="33" cy="20" r="3" transform="rotate(-6 33 20)" fill="#00d2be" stroke="#005250" strokeWidth="1" />
  </svg>
);

const BarcodeIcon: React.FC = () => (
  <svg viewBox="0 0 28 18" className="w-6 h-4 text-[#374151] shrink-0" fill="currentColor" aria-hidden="true">
    <rect x="1" y="2" width="2" height="14" />
    <rect x="5" y="2" width="1" height="14" />
    <rect x="8" y="2" width="2.5" height="14" />
    <rect x="12.5" y="2" width="1.2" height="14" />
    <rect x="15.5" y="2" width="2" height="14" />
    <rect x="19.5" y="2" width="1" height="14" />
    <rect x="22" y="2" width="2.2" height="14" />
    <rect x="26" y="2" width="1" height="14" />
  </svg>
);

export interface AgentScreenProfile {
  id: string;
  code: string;
  name: string;
  phone: string;
  address: string;
  city: string;
  currencies: string[];
  balanceIQD: number;
  balanceUSD: number;
  isLocked: boolean;
}

interface AgentIssueTransferScreenProps {
  agent: AgentScreenProfile;
  companyName: string;
  systemUser: string;
  transactions: TransactionRecord[];
  canPrint: boolean;
  onIssued: (tx: TransactionRecord, updatedAgent: Partial<AgentScreenProfile>) => void;
  onViewReceipt: (tx: TransactionRecord) => void;
  onClose: () => void;
  onMutationStateChange?: (mutating: boolean) => void;
}

export const AgentIssueTransferScreen: React.FC<AgentIssueTransferScreenProps> = ({
  agent,
  companyName,
  systemUser,
  transactions,
  canPrint,
  onIssued,
  onViewReceipt,
  onClose,
  onMutationStateChange,
}) => {
  const agentCurrencies = useMemo<CurrencyCode[]>(() => {
    const raw = agent.currencies?.length ? agent.currencies : ['USD', 'IQD'];
    return raw.filter((c): c is CurrencyCode => Boolean(c));
  }, [agent.currencies]);

  const [activeTab, setActiveTab] = useState<'issue' | 'history'>('issue');

  const todayFormatted = useMemo(() => {
    const today = new Date();
    const d = String(today.getDate()).padStart(2, '0');
    const m = String(today.getMonth() + 1).padStart(2, '0');
    const y = today.getFullYear();
    return `${d}/${m}/${y}`;
  }, []);

  const [receiverName, setReceiverName] = useState('');
  const [receiverPhone, setReceiverPhone] = useState('');
  const [receiverAddress, setReceiverAddress] = useState('');
  const [destinationCity, setDestinationCity] = useState('بغداد');

  const [senderName, setSenderName] = useState('');
  const [senderPhone, setSenderPhone] = useState('');
  const [senderAddress, setSenderAddress] = useState('');
  const [senderCity, setSenderCity] = useState(agent.city || 'بغداد');

  const [currency, setCurrency] = useState<CurrencyCode>(agentCurrencies[0] || 'USD');
  const [amount, setAmount] = useState('');
  const [commissionType, setCommissionType] = useState<CommissionType>('collected');
  const [fee, setFee] = useState('');
  const [notes, setNotes] = useState('');
  const [senderIdNumber, setSenderIdNumber] = useState('');
  const [stagedDocs, setStagedDocs] = useState<StagedTransferDocument[]>([]);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [showSuccessBanner, setShowSuccessBanner] = useState(false);
  const [lastIssuedTx, setLastIssuedTx] = useState<TransactionRecord | null>(null);
  const [docArchiveNotice, setDocArchiveNotice] = useState<string | null>(null);

  // Daily History Tab state
  const [historySearchQuery, setHistorySearchQuery] = useState('');
  const [historyStatusFilter, setHistoryStatusFilter] = useState<'all' | 'ready' | 'completed'>('all');
  const [selectedHistoryTxId, setSelectedHistoryTxId] = useState<string | null>(null);

  const formScrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (agentCurrencies.length > 0 && !agentCurrencies.includes(currency)) {
      setCurrency(agentCurrencies[0]);
    }
  }, [agentCurrencies, currency]);

  const numericAmount = parseFormattedNumber(amount);
  const numericFee = commissionType === 'none' ? 0 : parseFormattedNumber(fee);
  const netAgentCharge =
    commissionType === 'collected'
      ? numericAmount + numericFee
      : commissionType === 'on_us'
      ? Math.max(0, numericAmount - numericFee)
      : numericAmount;

  const getCurrencyNameAr = (code: CurrencyCode): string => {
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

  const formatNum = (val: number): string =>
    Number(val || 0).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 });

  const todayIsoDate = new Date().toISOString().split('T')[0];

  const issuedByAgent = useMemo(() => {
    const cleanName = agent.name.trim();
    return transactions.filter(
      (t) =>
        t.originAgentId === agent.id ||
        (Boolean(cleanName) && (t.originAgentName || '').trim() === cleanName)
    );
  }, [transactions, agent.id, agent.name]);

  const dailyIssueHistory = useMemo(() => {
    return issuedByAgent.filter((t) => !t.createdAt || t.createdAt.startsWith(todayIsoDate));
  }, [issuedByAgent, todayIsoDate]);

  const filteredDailyHistory = useMemo(() => {
    const q = historySearchQuery.trim().toLowerCase();
    return dailyIssueHistory.filter((t) => {
      if (historyStatusFilter === 'ready' && t.status !== 'ready_for_pickup' && t.status !== 'pending') {
        return false;
      }
      if (historyStatusFilter === 'completed' && t.status !== 'completed') {
        return false;
      }
      if (!q) return true;
      return (
        (t.code || '').toLowerCase().includes(q) ||
        (t.receiverName || '').toLowerCase().includes(q) ||
        (t.senderName || '').toLowerCase().includes(q) ||
        (t.destinationCity || '').toLowerCase().includes(q)
      );
    });
  }, [dailyIssueHistory, historySearchQuery, historyStatusFilter]);

  const dailyHistoryTotals = useMemo(() => {
    const totalUSD = dailyIssueHistory
      .filter((t) => t.currency === 'USD')
      .reduce((s, t) => s + Number(t.amount || 0), 0);
    const totalIQD = dailyIssueHistory
      .filter((t) => t.currency === 'IQD')
      .reduce((s, t) => s + Number(t.amount || 0), 0);
    return { count: dailyIssueHistory.length, totalUSD, totalIQD };
  }, [dailyIssueHistory]);

  const handleReset = () => {
    setReceiverName('');
    setReceiverPhone('');
    setReceiverAddress('');
    setDestinationCity('بغداد');
    setSenderName('');
    setSenderPhone('');
    setSenderAddress('');
    setSenderCity(agent.city || 'بغداد');
    setAmount('');
    setFee('');
    setCommissionType('collected');
    setNotes('');
    setSenderIdNumber('');
    setStagedDocs([]);
    setErrorBanner(null);
  };

  const handleIssueTransfer = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (agent.isLocked || isSubmitting) return;

    if (!receiverName.trim() || !senderName.trim()) {
      setErrorBanner('يرجى إدخال اسم المستلم واسم المرسل بالكامل قبل الحفظ.');
      formScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    if (numericAmount <= 0) {
      setErrorBanner('يرجى إدخال مبلغ الحوالة برقم صحيح أكبر من صفر.');
      formScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    const composedNotes = [
      notes.trim(),
      receiverAddress.trim() ? `عنوان المستلم: ${receiverAddress.trim()}` : '',
      senderAddress.trim() ? `عنوان المرسل: ${senderAddress.trim()}` : '',
    ]
      .filter(Boolean)
      .join(' | ');

    onMutationStateChange?.(true);
    setIsSubmitting(true);
    setErrorBanner(null);
    setDocArchiveNotice(null);

    try {
      const result = await AuthArchiveService.agentIssueTransfer({
        senderName: senderName.trim(),
        senderPhone: senderPhone.trim(),
        receiverName: receiverName.trim(),
        receiverPhone: receiverPhone.trim(),
        destinationCity: destinationCity || 'بغداد',
        amount: numericAmount,
        currency,
        fee: numericFee,
        commissionType,
        notes: composedNotes,
      });

      const createdTx = result.transaction as TransactionRecord;

      const docsToUpload: StagedTransferDocument[] = [...stagedDocs];
      try {
        const receiptImg = renderTransferReceiptImage({
          transferCode: createdTx.code,
          stage: 'إصدار حوالة',
          senderName: senderName.trim(),
          receiverName: receiverName.trim(),
          amount: numericAmount,
          currency,
          fee: numericFee,
          employeeName: `${systemUser} (وكيل: ${agent.name})`,
          companyName,
          notes: composedNotes,
          operationAt: createdTx.createdAt,
        });
        if (receiptImg) {
          docsToUpload.push({
            localId: `receipt-${createdTx.id}`,
            fileName: `receipt-${createdTx.code}.png`,
            mimeType: 'image/png',
            dataUrl: receiptImg,
            docStage: 'receipt',
            documentLabel: `سند إصدار حوالة #${createdTx.code}`,
            fullName: senderName.trim(),
            idNumber: senderIdNumber.trim(),
            scanSource: 'receipt',
            pageCount: 1,
          });
        }
      } catch {
        // ignore canvas fallback errors
      }

      if (docsToUpload.length > 0) {
        try {
          await AuthArchiveService.attachTransferDocuments({
            transferId: createdTx.id,
            transferCode: createdTx.code,
            clientAccountId: agent.id,
            clientName: senderName.trim(),
            clientPhone: senderPhone.trim(),
            operationAt: createdTx.createdAt,
            documents: docsToUpload,
          });
          setDocArchiveNotice(`تم أرشفة ${docsToUpload.length} وثيقة في ملف الحوالة`);
        } catch {
          // الحوالة تم إصدارها بنجاح حتى لو تعذرت أرشفة المرفق
        }
      }

      onIssued(createdTx, {
        balanceIQD: Number(result.agent?.balanceIQD ?? agent.balanceIQD),
        balanceUSD: Number(result.agent?.balanceUSD ?? agent.balanceUSD),
      });

      setLastIssuedTx(createdTx);
      setShowSuccessBanner(true);
      handleReset();
    } catch (err: any) {
      setErrorBanner(err?.message || 'تعذر إصدار الحوالة من حساب الوكيل');
      formScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setIsSubmitting(false);
      onMutationStateChange?.(false);
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'F2') {
        e.preventDefault();
        if (activeTab === 'issue') void handleIssueTransfer();
      } else if (e.key === 'F4') {
        e.preventDefault();
        if (activeTab === 'issue') handleReset();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  return (
    <div className="w-full flex-1 flex flex-col items-center justify-center min-h-0 text-[#071115]" dir="rtl">
      <div className="fin-window relative transition-all duration-200 flex flex-col rounded-[20px] border border-[#293f4f] w-full max-w-[1040px] max-h-[calc(100dvh-76px)] mx-auto my-auto overflow-hidden">
        {/* شريط رأس النافذة الداكن مع الشريط الذهبي المائل */}
        <div className="fin-dark-chrome bg-gradient-to-b from-[#203440] via-[#102027] to-[#0c141a] border-b border-[#3a414e] flex flex-wrap items-center justify-between gap-2 pl-4 pr-0 shrink-0 min-h-[42px]">
          <div className="flex items-center gap-3 flex-wrap">
            <div className="fin-ribbon-gold flex items-center gap-2 pl-8 pr-4 py-1.5 shrink-0">
              <SendHorizontal className="w-4 h-4 text-[#071115] stroke-[2.4]" />
              <h2 className="text-[15px] font-black tracking-tight text-[#071115] whitespace-nowrap">
                إرسال حوالة
              </h2>
            </div>

            <div className="flex items-center gap-1.5 bg-[#12141a] p-1 rounded-xl border border-[#343a46]">
              <button
                type="button"
                onClick={() => setActiveTab('issue')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-extrabold transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
                  activeTab === 'issue'
                    ? 'bg-gradient-to-b from-[#5ef7e8] to-[#00d2be] text-[#071115] shadow-xs'
                    : 'text-slate-200 hover:text-white hover:bg-white/10'
                }`}
              >
                <SendHorizontal className="w-3.5 h-3.5" />
                <span>نموذج الإرسال</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('history')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-extrabold transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
                  activeTab === 'history'
                    ? 'bg-gradient-to-b from-[#5ef7e8] to-[#00d2be] text-[#071115] shadow-xs'
                    : 'text-slate-200 hover:text-white hover:bg-white/10'
                }`}
              >
                <History className="w-3.5 h-3.5" />
                <span>الحركات (اليومية)</span>
                {dailyIssueHistory.length > 0 && (
                  <span
                    className={`text-[10px] px-1.5 rounded-full font-mono font-black ${
                      activeTab === 'history'
                        ? 'bg-[#071115] text-[#2ee6d5]'
                        : 'bg-[#2a303b] text-[#2ee6d5]'
                    }`}
                  >
                    {dailyIssueHistory.length}
                  </span>
                )}
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2.5 py-1">
            <div className="flex items-center bg-[#070c10] px-3 py-1.5 rounded-xl border border-[#3a414e] shadow-inner text-xs font-extrabold text-[#2ee6d5]">
              <span>حساب الوكيل: {agent.name}</span>
              {agent.code && <span className="mr-1.5 font-mono text-white/80">#{agent.code}</span>}
            </div>

            <button
              type="button"
              onClick={onClose}
              title="إغلاق (ESC)"
              className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {activeTab === 'issue' ? (
          <form onSubmit={handleIssueTransfer} className="flex flex-col flex-1 min-h-0">
            {(errorBanner || showSuccessBanner) && (
              <div className="px-4 sm:px-5 pt-3 pb-1 space-y-2 bg-[#f0f2f6] shrink-0">
                {errorBanner && (
                  <div className="p-2.5 px-3 bg-rose-50 border border-rose-300 rounded-xl flex items-center justify-between text-xs text-rose-900 shadow-xs">
                    <div className="flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                      <span className="font-bold">{errorBanner}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setErrorBanner(null)}
                      className="p-1 text-rose-700 hover:text-rose-950 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                )}

                {showSuccessBanner && lastIssuedTx && (
                  <div className="p-2.5 px-3 bg-emerald-50 border border-emerald-300 rounded-xl flex items-center justify-between gap-3 text-xs text-emerald-950 shadow-xs">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                      <div className="min-w-0">
                        <div className="font-bold">تم إصدار وقيد الحوالة بنجاح وإرسالها إلى النظام الرئيسي!</div>
                        <div className="text-[11px] text-emerald-800 flex flex-wrap items-center gap-x-2">
                          <span>
                            رقم الحوالة:{' '}
                            <span className="font-mono font-bold text-[#071115]">{lastIssuedTx.code}</span>
                          </span>
                          {lastIssuedTx.otpCode && (
                            <>
                              <span>•</span>
                              <span>
                                كود الاستلام:{' '}
                                <span className="font-mono font-bold text-[#071115]">{lastIssuedTx.otpCode}</span>
                              </span>
                            </>
                          )}
                          {docArchiveNotice && (
                            <span className="font-bold text-[#102027]">• {docArchiveNotice}</span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {canPrint && (
                        <button
                          type="button"
                          onClick={() => onViewReceipt(lastIssuedTx)}
                          className="fin-btn-emerald px-3.5 py-1.5 rounded-xl font-bold flex items-center gap-1.5 cursor-pointer text-xs"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          <span>طباعة السند</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setShowSuccessBanner(false)}
                        className="p-1 text-emerald-700 hover:text-emerald-950 cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* جسم النافذة الفضي المشرق مطابق للبرنامج الرئيسي */}
            <div
              ref={formScrollRef}
              className="p-2.5 sm:px-3.5 sm:py-2 space-y-1.5 bg-[#f0f2f6] flex-1 min-h-0 overflow-y-auto"
            >
              {/* 1. الشريط العلوي ذو الـ 3 أعمدة */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-xs">
                <div>
                  <label className="flex items-center gap-1.5 text-[11px] font-black text-[#102027] mb-0.5 px-1">
                    <Building2 className="w-3.5 h-3.5 text-[#102027]" />
                    <span>الفرع / الوكيل المصدر</span>
                  </label>
                  <div className="relative flex items-center h-8 bg-[#eef1f5] border border-[#bcc7cf] rounded-xl px-2.5 gap-2">
                    <Building2 className="w-3.5 h-3.5 text-[#4b5563] shrink-0" />
                    <input
                      type="text"
                      readOnly
                      value={`${companyName || 'النظام الرئيسي'} · ${agent.name}`}
                      className="fin-raw w-full bg-transparent border-0 outline-none text-xs font-bold text-[#071115] text-right cursor-default"
                    />
                  </div>
                </div>

                <div>
                  <label className="flex items-center gap-1.5 text-[11px] font-black text-[#102027] mb-0.5 px-1">
                    <Calendar className="w-3.5 h-3.5 text-[#102027]" />
                    <span>التاريخ والوقت</span>
                  </label>
                  <div className="relative flex items-center h-8 bg-[#eef1f5] border border-[#bcc7cf] rounded-xl px-2.5 gap-2">
                    <Calendar className="w-3.5 h-3.5 text-[#6b7280] shrink-0" />
                    <input
                      type="text"
                      readOnly
                      value={todayFormatted}
                      className="fin-raw w-full bg-transparent border-0 outline-none text-xs font-mono tabular-nums font-bold text-center text-[#071115] cursor-default"
                    />
                    <Clock className="w-3.5 h-3.5 text-[#6b7280] shrink-0" />
                  </div>
                </div>

                <div>
                  <label className="flex items-center justify-between text-[11px] font-black text-[#102027] mb-0.5 px-1">
                    <span className="flex items-center gap-1.5">
                      <Hash className="w-3.5 h-3.5 text-[#102027]" />
                      <span>رقم الحوالة (MTCN)</span>
                    </span>
                    <span className="text-[10.5px] font-bold text-[#4b5563]">
                      المنظم: <strong className="text-[#071115]">{systemUser}</strong>
                    </span>
                  </label>
                  <div className="relative flex items-center h-8 bg-[#eef1f5] border border-[#bcc7cf] rounded-xl px-2.5 gap-2">
                    <FileText className="w-3.5 h-3.5 text-[#6b7280] shrink-0" />
                    <input
                      type="text"
                      readOnly
                      value={lastIssuedTx?.code ? `آخر رقم: ${lastIssuedTx.code}` : 'يُولّد تلقائياً عند الحفظ'}
                      className="fin-raw w-full bg-transparent border-0 outline-none text-xs font-mono tabular-nums font-black text-center text-[#071115] cursor-default"
                    />
                    <BarcodeIcon />
                  </div>
                </div>
              </div>

              {/* 2. بطاقتا بيانات المستلم وبيانات المرسل جنباً إلى جنب */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 text-xs">
                {/* بيانات المستلم */}
                <div className="bg-white rounded-2xl border border-[#c9d1dd] shadow-[0_4px_14px_rgba(15,23,42,0.06)] overflow-hidden">
                  <div className="fin-card-header-silver px-3.5 py-1.5 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <div className="w-6 h-6 rounded-lg bg-gradient-to-b from-[#5ef7e8] to-[#00d2be] border border-[#008e86] text-[#071115] flex items-center justify-center shadow-xs shrink-0">
                        <User className="w-3.5 h-3.5 stroke-[2.3]" />
                      </div>
                      <h3 className="text-[13px] font-black text-[#071115]">بيانات المستلم</h3>
                    </div>
                    <span className="text-[11px] font-bold text-[#4b5563]">
                      الوجهة: <strong className="text-[#071115]">{destinationCity || 'بغداد'}</strong>
                    </span>
                  </div>

                  <div className="p-2 sm:p-2.5 space-y-1.5 bg-[#fafbfd]">
                    <div className="grid grid-cols-[120px_1fr] items-center gap-2">
                      <label className="flex items-center gap-1.5 text-xs font-extrabold text-[#102027] whitespace-nowrap">
                        <User className="w-3.5 h-3.5 text-[#6b7280] shrink-0" />
                        <span>
                          اسم المستلم <span className="text-rose-600">*</span>
                        </span>
                      </label>
                      <div className="relative flex items-center h-8 bg-white border border-[#bcc7cf] rounded-lg px-2.5 gap-2 shadow-[inset_0_1px_2px_rgba(15,23,42,0.06)] focus-within:border-[#00a89d]">
                        <User className="w-3.5 h-3.5 text-[#9ca3af] shrink-0" />
                        <input
                          type="text"
                          required
                          value={receiverName}
                          onChange={(e) => setReceiverName(e.target.value)}
                          placeholder="الاسم الثلاثي للمستلم..."
                          className="fin-raw w-full bg-transparent border-0 outline-none text-xs font-bold text-[#071115] text-right"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-[120px_1fr] items-center gap-2">
                      <label className="flex items-center gap-1.5 text-xs font-extrabold text-[#102027] whitespace-nowrap">
                        <Phone className="w-3.5 h-3.5 text-[#6b7280] shrink-0" />
                        <span>رقم الهاتف</span>
                      </label>
                      <div className="relative flex items-center h-8 bg-white border border-[#bcc7cf] rounded-lg px-2.5 gap-2 shadow-[inset_0_1px_2px_rgba(15,23,42,0.06)] focus-within:border-[#00a89d]">
                        <Phone className="w-3.5 h-3.5 text-[#9ca3af] shrink-0" />
                        <input
                          type="text"
                          value={receiverPhone}
                          onChange={(e) => setReceiverPhone(e.target.value)}
                          placeholder="0771 987 6543"
                          dir="ltr"
                          className="fin-raw w-full bg-transparent border-0 outline-none text-xs font-mono tabular-nums font-bold text-[#071115] text-right"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-[120px_1fr] items-center gap-2">
                      <label className="flex items-center gap-1.5 text-xs font-extrabold text-[#102027] whitespace-nowrap">
                        <MapPin className="w-3.5 h-3.5 text-[#6b7280] shrink-0" />
                        <span>العنوان والمدينة</span>
                      </label>
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="relative flex-1 min-w-0 flex items-center h-8 bg-white border border-[#bcc7cf] rounded-lg px-2.5 gap-2 shadow-[inset_0_1px_2px_rgba(15,23,42,0.06)] focus-within:border-[#00a89d]">
                          <MapPin className="w-3.5 h-3.5 text-[#9ca3af] shrink-0" />
                          <input
                            type="text"
                            value={receiverAddress}
                            onChange={(e) => setReceiverAddress(e.target.value)}
                            placeholder="المنطقة، الشارع، نقطة دالة..."
                            className="fin-raw w-full bg-transparent border-0 outline-none text-xs font-bold text-[#071115] text-right"
                          />
                        </div>
                        <SearchableSelect
                          className="w-32 shrink-0"
                          triggerClassName="min-h-[32px] h-8 px-2.5 py-0.5 bg-white border border-[#bcc7cf] rounded-lg text-xs font-bold text-[#071115]"
                          value={destinationCity}
                          onChange={(val) => setDestinationCity(val)}
                          options={INITIAL_PROGRAM_CITIES.map((c) => ({ value: c, label: c }))}
                          placeholder="المدينة..."
                          searchPlaceholder="بحث في المدن..."
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* بيانات المرسل */}
                <div className="bg-white rounded-2xl border border-[#c9d1dd] shadow-[0_4px_14px_rgba(15,23,42,0.06)] overflow-hidden">
                  <div className="fin-card-header-silver px-3.5 py-1.5 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <div className="w-6 h-6 rounded-lg bg-gradient-to-b from-[#5ef7e8] to-[#00d2be] border border-[#008e86] text-[#071115] flex items-center justify-center shadow-xs shrink-0">
                        <User className="w-3.5 h-3.5 stroke-[2.3]" />
                      </div>
                      <h3 className="text-[13px] font-black text-[#071115]">بيانات المرسل</h3>
                    </div>
                    <span className="text-[11px] font-bold text-[#4b5563]">
                      المدينة: <strong className="text-[#071115]">{senderCity || agent.city || 'بغداد'}</strong>
                    </span>
                  </div>

                  <div className="p-2 sm:p-2.5 space-y-1.5 bg-[#fafbfd]">
                    <div className="grid grid-cols-[120px_1fr] items-center gap-2">
                      <label className="flex items-center gap-1.5 text-xs font-extrabold text-[#102027] whitespace-nowrap">
                        <User className="w-3.5 h-3.5 text-[#6b7280] shrink-0" />
                        <span>
                          اسم المرسل <span className="text-rose-600">*</span>
                        </span>
                      </label>
                      <div className="relative flex items-center h-8 bg-white border border-[#bcc7cf] rounded-lg px-2.5 gap-2 shadow-[inset_0_1px_2px_rgba(15,23,42,0.06)] focus-within:border-[#00a89d]">
                        <User className="w-3.5 h-3.5 text-[#9ca3af] shrink-0" />
                        <input
                          type="text"
                          required
                          value={senderName}
                          onChange={(e) => setSenderName(e.target.value)}
                          placeholder="الاسم الثلاثي للمرسل (الزبون)..."
                          className="fin-raw w-full bg-transparent border-0 outline-none text-xs font-bold text-[#071115] text-right"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-[120px_1fr] items-center gap-2">
                      <label className="flex items-center gap-1.5 text-xs font-extrabold text-[#102027] whitespace-nowrap">
                        <Phone className="w-3.5 h-3.5 text-[#6b7280] shrink-0" />
                        <span>رقم الهاتف</span>
                      </label>
                      <div className="relative flex items-center h-8 bg-white border border-[#bcc7cf] rounded-lg px-2.5 gap-2 shadow-[inset_0_1px_2px_rgba(15,23,42,0.06)] focus-within:border-[#00a89d]">
                        <Phone className="w-3.5 h-3.5 text-[#9ca3af] shrink-0" />
                        <input
                          type="text"
                          value={senderPhone}
                          onChange={(e) => setSenderPhone(e.target.value)}
                          placeholder="0780 123 4567"
                          dir="ltr"
                          className="fin-raw w-full bg-transparent border-0 outline-none text-xs font-mono tabular-nums font-bold text-[#071115] text-right"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-[120px_1fr] items-center gap-2">
                      <label className="flex items-center gap-1.5 text-xs font-extrabold text-[#102027] whitespace-nowrap">
                        <MapPin className="w-3.5 h-3.5 text-[#6b7280] shrink-0" />
                        <span>العنوان والمدينة</span>
                      </label>
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="relative flex-1 min-w-0 flex items-center h-8 bg-white border border-[#bcc7cf] rounded-lg px-2.5 gap-2 shadow-[inset_0_1px_2px_rgba(15,23,42,0.06)] focus-within:border-[#00a89d]">
                          <MapPin className="w-3.5 h-3.5 text-[#9ca3af] shrink-0" />
                          <input
                            type="text"
                            value={senderAddress}
                            onChange={(e) => setSenderAddress(e.target.value)}
                            placeholder="المحافظة، المنطقة، الشارع..."
                            className="fin-raw w-full bg-transparent border-0 outline-none text-xs font-bold text-[#071115] text-right"
                          />
                        </div>
                        <input
                          type="text"
                          value={senderCity}
                          onChange={(e) => setSenderCity(e.target.value)}
                          placeholder="مدينة المرسل"
                          className="w-32 shrink-0 h-8 px-2.5 bg-white border border-[#bcc7cf] rounded-lg text-xs font-bold text-center text-[#071115]"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* 3. بطاقة تفاصيل الحوالة */}
              <div className="bg-white rounded-2xl border border-[#c9d1dd] shadow-[0_4px_14px_rgba(15,23,42,0.06)] overflow-hidden text-xs">
                <div className="fin-card-header-silver px-3.5 py-1.5 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="w-6 h-6 rounded-lg bg-gradient-to-b from-[#5ef7e8] to-[#00d2be] border border-[#008e86] text-[#071115] flex items-center justify-center shadow-xs shrink-0">
                      <Coins className="w-3.5 h-3.5 stroke-[2.3]" />
                    </div>
                    <h3 className="text-[13px] font-black text-[#071115]">تفاصيل الحوالة</h3>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] font-bold text-[#4b5563] whitespace-nowrap">القيد المالي:</span>
                      <span className="px-2.5 py-0.5 rounded-lg bg-white border border-[#b0bcc6] text-[11px] font-black text-[#071115]">
                        قيد مباشر لصالح {companyName || 'الشركة الرئيسية'} (دائن)
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] font-bold text-[#4b5563] whitespace-nowrap">نوع العمولة:</span>
                      <SearchableSelect
                        className="w-36 shrink-0"
                        triggerClassName="min-h-[28px] h-[28px] px-2.5 py-0.5 bg-white border border-[#b0bcc6] rounded-lg text-[11px] font-bold text-[#071115]"
                        value={commissionType}
                        onChange={(val) => setCommissionType(val as CommissionType)}
                        options={[
                          { value: 'collected', label: 'محصلة (تُضاف)' },
                          { value: 'on_us', label: 'علينا (تُخصم)' },
                          { value: 'none', label: 'بدون عمولة' },
                        ]}
                        searchPlaceholder="نوع العمولة..."
                      />
                    </div>
                  </div>
                </div>

                <div className="p-2 space-y-1.5 bg-[#fafbfd]">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
                    {/* 1. مبلغ الحوالة */}
                    <div>
                      <label className="block text-[11px] font-black text-[#102027] mb-1">
                        مبلغ الحوالة <span className="text-rose-600">*</span>
                      </label>
                      <div className="flex items-center h-9 bg-white border border-[#bcc7cf] rounded-xl px-2.5 gap-2 shadow-[inset_0_1px_2px_rgba(15,23,42,0.06)] focus-within:border-[#00a89d]">
                        <Coins className="w-3.5 h-3.5 text-[#6b7280] shrink-0" />
                        <input
                          type="text"
                          required
                          inputMode="decimal"
                          value={amount}
                          onChange={(e) => setAmount(formatAmountWithCommas(e.target.value))}
                          placeholder="1,500"
                          className="fin-raw w-full bg-transparent border-0 outline-none text-sm font-mono tabular-nums font-black text-[#071115] text-left"
                          dir="ltr"
                        />
                      </div>
                    </div>

                    {/* 2. عملة الحوالة */}
                    <div>
                      <label className="block text-[11px] font-black text-[#102027] mb-1">عملة الحوالة</label>
                      <div className="flex items-center h-9 bg-white border border-[#bcc7cf] rounded-xl px-2 gap-1.5 shadow-[inset_0_1px_2px_rgba(15,23,42,0.06)]">
                        <CurrencyFlagBadge code={currency} />
                        <SearchableSelect
                          className="flex-1 min-w-0"
                          triggerClassName="min-h-[30px] h-[30px] px-1 py-0 bg-transparent border-0 shadow-none text-xs font-black text-[#071115]"
                          value={currency}
                          onChange={(val) => setCurrency(val as CurrencyCode)}
                          options={agentCurrencies.map((c) => ({
                            value: c,
                            label: `${c} — ${getCurrencyNameAr(c)}`,
                          }))}
                          searchPlaceholder="بحث في العملات..."
                        />
                      </div>
                    </div>

                    {/* 3. العمولة */}
                    <div>
                      <label className="block text-[11px] font-black text-[#102027] mb-1">العمولة</label>
                      <div
                        className={`flex items-center h-9 border border-[#bcc7cf] rounded-xl overflow-hidden shadow-[inset_0_1px_2px_rgba(15,23,42,0.06)] focus-within:border-[#00a89d] ${
                          commissionType === 'none' ? 'bg-[#eef1f5]' : 'bg-white'
                        }`}
                      >
                        <input
                          type="text"
                          inputMode="decimal"
                          disabled={commissionType === 'none'}
                          value={commissionType === 'none' ? '0' : fee}
                          onChange={(e) => setFee(formatAmountWithCommas(e.target.value))}
                          placeholder="10"
                          dir="ltr"
                          className="fin-raw flex-1 min-w-0 h-full px-2.5 bg-transparent border-0 outline-none text-sm font-mono tabular-nums font-black text-[#071115] text-left disabled:text-[#525b68]"
                        />
                        <span className="h-full px-2.5 flex items-center bg-[#eef1f5] border-r border-[#bcc7cf] text-[11px] font-mono font-black text-[#071115] shrink-0">
                          {currency}
                        </span>
                      </div>
                    </div>

                    {/* 4. رقم هوية المرسل */}
                    <div>
                      <label className="block text-[11px] font-black text-[#102027] mb-1">رقم هوية المرسل</label>
                      <div className="flex items-center h-9 bg-white border border-[#bcc7cf] rounded-xl px-2.5 gap-2 shadow-[inset_0_1px_2px_rgba(15,23,42,0.06)] focus-within:border-[#00a89d]">
                        <Hash className="w-3.5 h-3.5 text-[#6b7280] shrink-0" />
                        <input
                          type="text"
                          value={senderIdNumber}
                          onChange={(e) => setSenderIdNumber(e.target.value)}
                          placeholder="رقم الهوية (اختياري)"
                          className="fin-raw w-full bg-transparent border-0 outline-none text-xs font-mono font-bold text-[#071115] text-right"
                        />
                      </div>
                    </div>

                    {/* 5. ملاحظات */}
                    <div>
                      <label className="block text-[11px] font-black text-[#102027] mb-1">ملاحظات</label>
                      <div className="flex items-center h-9 bg-white border border-[#bcc7cf] rounded-xl px-2.5 gap-2 shadow-[inset_0_1px_2px_rgba(15,23,42,0.06)] focus-within:border-[#00a89d]">
                        <FileEdit className="w-3.5 h-3.5 text-[#6b7280] shrink-0" />
                        <input
                          type="text"
                          value={notes}
                          onChange={(e) => setNotes(e.target.value)}
                          placeholder="ملاحظات الحوالة..."
                          className="fin-raw w-full bg-transparent border-0 outline-none text-xs font-bold text-[#071115] text-right"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* 4. المستندات وهوية المرسل */}
              <TransferDocumentsPanel
                mode="issue"
                variant="modal_trigger"
                transferCode={lastIssuedTx?.code || ''}
                clientName={senderName}
                clientPhone={senderPhone}
                clientIdNumber={senderIdNumber}
                stagedDocs={stagedDocs}
                onChangeStagedDocs={setStagedDocs}
                archivedDocs={[]}
                canAddDocs={true}
                canViewSensitiveDocs={true}
                canDeleteSensitiveDocs={false}
                onIdentityExtracted={(data: ExtractedIdentityData) => {
                  if (data.fullName && !senderName.trim()) {
                    setSenderName(data.fullName);
                  }
                  if (data.idNumber) {
                    setSenderIdNumber(data.idNumber);
                  }
                }}
              />

              {/* 5. ملخص ومربع مبلغ التسليم المميز مطابق تماماً للبرنامج الرئيسي */}
              <div className="flex flex-col md:flex-row items-center justify-center gap-4 pt-1">
                <div className="space-y-0.5 text-xs min-w-[230px]">
                  <div className="flex items-center justify-between gap-6">
                    <span className="font-bold text-[#4b5563]">مبلغ الحوالة:</span>
                    <span className="font-mono font-black text-[#071115] tabular-nums" dir="ltr">
                      {currency} {formatNum(numericAmount)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-6">
                    <span className="font-bold text-[#4b5563]">
                      العمولة ({commissionType === 'collected' ? 'محصلة' : commissionType === 'on_us' ? 'علينا' : 'بدون'}):
                    </span>
                    <span className="font-mono font-bold text-[#071115] tabular-nums" dir="ltr">
                      {currency} {formatNum(numericFee)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-6">
                    <span className="font-bold text-[#4b5563]">حساب {companyName || 'الشركة الرئيسية'} ({currency}):</span>
                    {(() => {
                      const rawBal = currency === 'IQD' ? agent.balanceIQD : agent.balanceUSD;
                      const dirLabel = rawBal > 0 ? 'مدين / عليه' : rawBal < 0 ? 'دائن / له' : 'متعادل';
                      const dirClass = rawBal > 0 ? 'text-rose-700' : rawBal < 0 ? 'text-emerald-700' : 'text-[#071115]';
                      return (
                        <span className={`font-mono font-bold tabular-nums ${dirClass}`}>
                          <span dir="ltr">{formatNum(Math.abs(rawBal))} {currency}</span>{' '}
                          <span className="font-sans text-[10px] font-black">({dirLabel})</span>
                        </span>
                      );
                    })()}
                  </div>
                </div>

                <div className="hidden md:block w-px h-10 bg-[#bcc7cf]" />

                <div className="bg-gradient-to-b from-[#e4e8ef] to-[#d6dce6] border border-[#bfc7d4] rounded-2xl px-4 py-1.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.85),0_4px_12px_rgba(15,23,42,0.08)] flex items-center gap-3 min-w-[285px]">
                  <BanknoteStackGraphic />
                  <div className="flex flex-col text-right">
                    <span className="text-[10.5px] font-black text-[#102027]">
                      صافي القيد لحساب {companyName || 'الشركة الرئيسية'} (دائن)
                    </span>
                    <span
                      className="text-lg sm:text-xl font-black font-mono tabular-nums text-[#071115] tracking-tight leading-tight"
                      dir="ltr"
                    >
                      {currency} {formatNum(netAgentCharge)}
                    </span>
                    <span className="text-[10.5px] font-bold text-[#4b5563]">
                      {getCurrencyNameAr(currency)}
                      {senderIdNumber ? ` • هوية المرسل: ${senderIdNumber}` : ''}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* شريط الأزرار السفلية مطابق تماماً للبرنامج الرئيسي */}
            <div className="fin-footer-bar no-print px-4 py-2.5 flex flex-wrap items-center justify-start gap-2.5 shrink-0">
              <button
                type="submit"
                disabled={agent.isLocked || isSubmitting}
                className="fin-btn-gold h-9 px-5 rounded-lg text-xs font-black flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5 text-[#071115]" />
                <span>{isSubmitting ? 'جاري الإصدار...' : 'حفظ .F2'}</span>
              </button>

              <button
                type="button"
                onClick={handleReset}
                className="fin-btn-silver h-9 px-5 rounded-lg text-xs font-black flex items-center gap-1.5 cursor-pointer"
              >
                <FilePlus2 className="w-3.5 h-3.5 text-[#102027]" />
                <span>جديد .F4</span>
              </button>

              <button
                type="button"
                onClick={onClose}
                className="fin-btn-danger h-9 px-5 rounded-lg text-xs font-black flex items-center gap-1.5 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>إلغاء .ESC</span>
              </button>
            </div>
          </form>
        ) : (
          /* تبويب الحركات (اليومية) مطابق للبرنامج الرئيسي */
          <div className="flex flex-col flex-1 min-h-0">
            <div className="p-3.5 sm:p-4 space-y-3 bg-[#e5ebef] overflow-y-auto flex flex-col flex-1 min-h-0">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 shrink-0">
                <div className="fin-panel p-3">
                  <span className="text-[11px] text-[#4b5563] font-bold block">إجمالي الحوالات الصادرة اليوم</span>
                  <span className="text-lg font-black text-[#071115] font-mono tabular-nums mt-0.5 block">
                    {dailyHistoryTotals.count}
                  </span>
                </div>
                <div className="fin-total-dark p-3">
                  <span className="text-[11px] text-slate-300 font-bold block">مجموع المبالغ ($ دولار)</span>
                  <span className="text-lg font-black text-[#2ee6d5] font-mono tabular-nums mt-0.5 block">
                    ${dailyHistoryTotals.totalUSD.toLocaleString('en-US')}
                  </span>
                </div>
                <div className="fin-total-gold p-3">
                  <span className="text-[11px] text-[#071115] font-extrabold block">مجموع المبالغ (د.ع عراقي)</span>
                  <span className="text-lg font-black text-[#071115] font-mono tabular-nums mt-0.5 block">
                    {dailyHistoryTotals.totalIQD.toLocaleString('en-US')} د.ع
                  </span>
                </div>
              </div>

              <div className="fin-panel-silver p-2.5 flex items-center justify-between gap-3 shrink-0 flex-wrap">
                <div className="flex items-center gap-2 flex-1 min-w-[240px]">
                  <div className="relative flex-1">
                    <Search className="w-3.5 h-3.5 absolute right-3 top-1/2 -translate-y-1/2 text-[#4b5563]" />
                    <input
                      type="text"
                      value={historySearchQuery}
                      onChange={(e) => setHistorySearchQuery(e.target.value)}
                      placeholder="بحث في حوالات اليوم الصادرة برقم الحوالة، المستلم، المرسل، الوجهة..."
                      className="w-full pl-3 pr-8 py-1.5 text-xs bg-white border border-[#b0bcc6] rounded-xl"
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

                <div className="flex items-center gap-1.5 text-xs">
                  <span className="text-[#3f4652] font-bold">الحالة:</span>
                  <button
                    type="button"
                    onClick={() => setHistoryStatusFilter('all')}
                    className={`px-3 py-1 rounded-lg font-bold text-xs cursor-pointer ${
                      historyStatusFilter === 'all' ? 'fin-btn-gold' : 'fin-btn-silver'
                    }`}
                  >
                    الكل
                  </button>
                  <button
                    type="button"
                    onClick={() => setHistoryStatusFilter('ready')}
                    className={`px-3 py-1 rounded-lg font-bold text-xs cursor-pointer ${
                      historyStatusFilter === 'ready' ? 'fin-btn-dark text-[#2ee6d5]' : 'fin-btn-silver'
                    }`}
                  >
                    جاهزة للصرف
                  </button>
                  <button
                    type="button"
                    onClick={() => setHistoryStatusFilter('completed')}
                    className={`px-3 py-1 rounded-lg font-bold text-xs cursor-pointer ${
                      historyStatusFilter === 'completed' ? 'fin-btn-emerald' : 'fin-btn-silver'
                    }`}
                  >
                    تم تسليمها
                  </button>
                </div>
              </div>

              <div className="fin-panel overflow-hidden flex flex-col min-h-[300px] flex-1">
                <div className="overflow-x-auto overflow-y-auto flex-1">
                  <table className="fin-table w-full text-right text-xs border-collapse">
                    <thead className="sticky top-0 z-10">
                      <tr>
                        <th className="py-2.5 px-3">رقم الحوالة</th>
                        <th className="py-2.5 px-3">وقت الإصدار</th>
                        <th className="py-2.5 px-3">المستفيد</th>
                        <th className="py-2.5 px-3">المرسل</th>
                        <th className="py-2.5 px-3">المبلغ والعملة</th>
                        <th className="py-2.5 px-3">العمولة</th>
                        <th className="py-2.5 px-3">الوجهة</th>
                        <th className="py-2.5 px-3">كود الاستلام</th>
                        <th className="py-2.5 px-3">الحالة</th>
                        <th className="py-2.5 px-3 text-center">إجراءات</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#e1e5ed]">
                      {filteredDailyHistory.length === 0 ? (
                        <tr>
                          <td colSpan={10} className="py-12 text-center text-[#4b5563]">
                            <History className="w-10 h-10 mx-auto text-[#80909c] mb-2 stroke-1" />
                            <p className="font-bold text-[#102027]">لا توجد حوالات صادرة مسجلة لهذا اليوم حتى الآن</p>
                            <p className="text-[11px] text-[#4b5563] mt-1">
                              تظهر هنا الحوالات الصادرة المنفذة اليوم فقط (يوم بيومه)
                            </p>
                          </td>
                        </tr>
                      ) : (
                        filteredDailyHistory.map((item) => {
                          const isSelected = selectedHistoryTxId === item.id;
                          return (
                            <tr
                              key={item.id}
                              className={`cursor-pointer ${isSelected ? '!bg-[#fef3c7] font-bold' : ''}`}
                              onClick={() => setSelectedHistoryTxId(item.id)}
                              onDoubleClick={() => canPrint && onViewReceipt(item)}
                            >
                              <td className="py-2.5 px-3 font-mono font-bold text-[#071115]">#{item.code}</td>
                              <td className="py-2.5 px-3 font-mono text-[#4b5563] text-[11px]">
                                {item.createdAt
                                  ? item.createdAt.split(' ')[1] || item.createdAt
                                  : '—'}
                              </td>
                              <td className="py-2.5 px-3">
                                <span className="font-bold text-[#071115]">{item.receiverName}</span>
                                {item.receiverPhone && (
                                  <span className="block text-[10px] text-[#4b5563] font-mono">
                                    {item.receiverPhone}
                                  </span>
                                )}
                              </td>
                              <td className="py-2.5 px-3 text-[#3f4652]">{item.senderName || '—'}</td>
                              <td className="py-2.5 px-3 font-mono font-black text-[#071115] tabular-nums">
                                {Number(item.amount || 0).toLocaleString('en-US')}{' '}
                                {item.currency === 'USD' ? '$' : item.currency === 'IQD' ? 'د.ع' : item.currency}
                              </td>
                              <td className="py-2.5 px-3 font-mono text-emerald-700 font-bold tabular-nums">
                                {item.fee ? `${Number(item.fee).toLocaleString('en-US')} ${item.currency}` : '0'}
                              </td>
                              <td className="py-2.5 px-3 text-[#3f4652]">{item.destinationCity || '—'}</td>
                              <td className="py-2.5 px-3 font-mono font-bold text-[#071115] bg-[#e6faf7]">
                                {item.otpCode || '—'}
                              </td>
                              <td className="py-2.5 px-3">
                                {item.status === 'completed' ? (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                                    <CheckCircle className="w-3 h-3" />
                                    تم التسليم
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#071115] bg-[#fef3c7] px-2 py-0.5 rounded-md border border-[#008e86]">
                                    <Clock className="w-3 h-3" />
                                    جاهزة للصرف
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
                                    className="fin-btn-gold p-1.5 rounded-lg cursor-pointer inline-flex items-center justify-center"
                                  >
                                    <Printer className="w-3.5 h-3.5" />
                                  </button>
                                )}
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
                    عدد الحركات المعروضة: {filteredDailyHistory.length} من أصل {dailyIssueHistory.length}
                  </span>
                  <span className="text-[11px] text-[#4b5563]">
                    الحركات المعروضة خاصة بتاريخ اليوم ({new Date().toLocaleDateString('ar-IQ')})
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
