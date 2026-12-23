import React, { useState, useMemo, useEffect, useRef } from 'react';
import { 
  SendHorizontal, 
  Printer, 
  ChevronDown, 
  Hash, 
  X,
  Building2,
  Calendar,
  User,
  MapPin,
  Phone,
  FileText,
  CheckCircle2,
  AlertCircle,
  History,
  Search,
  CheckCircle,
  Clock,
  ArrowLeftRight,
  Coins,
  Save,
  FilePlus2,
  FileEdit
} from 'lucide-react';
import { 
  TransactionRecord, 
  CurrencyCode, 
  CommissionType, 
  TransferSettlementType,
  AccountItem, 
  P2PAgent, 
  CurrencyRate 
} from '../../../types';
import { INITIAL_PROGRAM_CITIES } from '../../../data/initialData';
import { SearchableSelect } from '../../common/SearchableSelect';
import { PortalDropdown } from '../../common/PortalDropdown';
import { ExtractedIdentityData, IdArchiveDocument, StagedTransferDocument } from '../../../../../types';
import { AuthArchiveService } from '../../../../../services/authArchive';
import { TransferDocumentsPanel, renderTransferReceiptImage } from '../../../../../components/TransferDocumentsPanel';
import { canUserDoAction } from '../../../utils/permissions';
import { getLocalTodayIso, normalizeToIsoDate, buildEntryTimestamp } from '../../../utils/entryDate';

const CurrencyFlagBadge: React.FC<{ code: CurrencyCode }> = ({ code }) => {
  switch (code) {
    case 'USD':
      return (
        <svg viewBox="0 0 24 24" className="w-5 h-5 rounded-full shrink-0 border border-slate-300 shadow-2xs" aria-hidden="true">
          <clipPath id="usd-clip"><circle cx="12" cy="12" r="12" /></clipPath>
          <g clipPath="url(#usd-clip)">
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
          <clipPath id="iqd-clip"><circle cx="12" cy="12" r="12" /></clipPath>
          <g clipPath="url(#iqd-clip)">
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
          <clipPath id="aed-clip"><circle cx="12" cy="12" r="12" /></clipPath>
          <g clipPath="url(#aed-clip)">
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
          <clipPath id="gbp-clip"><circle cx="12" cy="12" r="12" /></clipPath>
          <g clipPath="url(#gbp-clip)">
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

interface WebIssueTransferScreenProps {
  isOpen?: boolean;
  isEmbedded?: boolean;
  onClose?: () => void;
  accounts: AccountItem[];
  agents: P2PAgent[];
  currencies: CurrencyRate[];
  transactions: TransactionRecord[];
  onCreateTransaction: (newTx: TransactionRecord) => void;
  onUpdateTransaction?: (updatedTx: TransactionRecord) => void;
  initialEditingTx?: TransactionRecord | null;
  onClearEditingTx?: () => void;
  onViewReceipt: (tx: TransactionRecord) => void;
  companyName?: string;
  systemUser?: string;
  canAddTransferDocs?: boolean;
  canViewSensitiveDocs?: boolean;
  canDeleteSensitiveDocs?: boolean;
  onNavigateToBankAccounts?: () => void;
  onNavigateToTransfers?: () => void;
  onNavigateToPayout?: () => void;
}

export const WebIssueTransferScreen: React.FC<WebIssueTransferScreenProps> = ({
  isOpen = true,
  isEmbedded = false,
  onClose,
  accounts,
  agents,
  currencies,
  transactions,
  onCreateTransaction,
  onUpdateTransaction,
  initialEditingTx = null,
  onClearEditingTx,
  onViewReceipt,
  companyName: initialCompanyName,
  systemUser: initialSystemUser,
  canAddTransferDocs = true,
  canViewSensitiveDocs = true,
  canDeleteSensitiveDocs = false,
  onNavigateToBankAccounts,
  onNavigateToTransfers,
  onNavigateToPayout,
}) => {
  // دالة مساعدة لتنسيق الأرقام مع الفوارز تلقائياً أثناء الكتابة (مثال: 1,500)
  const formatWithCommas = (val: string | number | undefined | null): string => {
    if (val === undefined || val === null || val === '') return '';
    const str = String(val);
    const clean = str.replace(/,/g, '').replace(/[^0-9.]/g, '');
    if (!clean) return '';
    
    const parts = clean.split('.');
    const integerPart = parts[0];
    const decimalPart = parts.length > 1 ? '.' + parts.slice(1).join('') : '';

    if (!integerPart && decimalPart) {
      return '0' + decimalPart;
    }
    if (!integerPart) return '';

    const num = Number(integerPart);
    if (isNaN(num)) return str;

    const formattedInteger = num.toLocaleString('en-US');
    return `${formattedInteger}${decimalPart}`;
  };

  // دالة تحويل النص إلى رقم مع استبعاد الفوارز
  const parseNum = (val: string | number | undefined | null): number => {
    if (typeof val === 'number') return val;
    if (!val) return 0;
    const clean = String(val).replace(/,/g, '').trim();
    const parsed = parseFloat(clean);
    return isNaN(parsed) ? 0 : parsed;
  };

  // دالة تحويل رمز العملة إلى نص باللغة العربية فقط بدون أي رموز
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

  // توليد رقم عشوائي للحوالة (6 أرقام)
  const generateNumericCode = () => {
    return Math.floor(100000 + Math.random() * 900000).toString();
  };

  // بيانات شريط الرأس: تأتي ديناميكياً من معلومات الشركة ومنظم القيد المسجل
  const [companyName, setCompanyName] = useState<string>(() => {
    return initialCompanyName || localStorage.getItem('smart_ledger_company_name') || 'شركة الصرافة والتحويل المالي';
  });
  const [currentDate, setCurrentDate] = useState<string>(() => getLocalTodayIso());
  const [systemUser, setSystemUser] = useState<string>(() => {
    return initialSystemUser || localStorage.getItem('smart_ledger_user_name') || 'محمد علي الباوي';
  });

  // مزامنة التحديثات عند تغير معلومات الشركة أو منظم القيد
  useEffect(() => {
    if (initialCompanyName) setCompanyName(initialCompanyName);
  }, [initialCompanyName]);

  useEffect(() => {
    if (initialSystemUser) setSystemUser(initialSystemUser);
  }, [initialSystemUser]);

  const [transferCode, setTransferCode] = useState<string>(generateNumericCode());
  
  // نوع الحوالة: نقدي / آجل
  const [settlementType, setSettlementType] = useState<TransferSettlementType>('cash'); // 'cash' | 'credit'
  const [selectedAccountId, setSelectedAccountId] = useState<string>('');

  // 1. معلومات الحوالة - افتراضيات مع فوارز
  const [amount, setAmount] = useState<string>('1,500');
  const [currency, setCurrency] = useState<CurrencyCode>('USD');
  const [fee, setFee] = useState<string>('10');
  const [feeCurrency, setFeeCurrency] = useState<CurrencyCode>('USD');
  // نوع العمولة: محصلة / علينا / بدون
  const [commissionType, setCommissionType] = useState<CommissionType>('collected');
  // عملة القبض أو القيد (نص بالكامل)
  const [settlementCurrency, setSettlementCurrency] = useState<CurrencyCode>('IQD');
  // سعر الصرف
  const [exchangeRate, setExchangeRate] = useState<string>('1,520');

  // 2. معلومات المستلم
  const [receiverName, setReceiverName] = useState<string>('');
  const [destinationCity, setDestinationCity] = useState<string>('إسطنبول');
  const [receiverPhone, setReceiverPhone] = useState<string>('');
  const [receiverAddress, setReceiverAddress] = useState<string>('');

  // 3. معلومات المرسل
  const [senderName, setSenderName] = useState<string>('');
  const [senderCity, setSenderCity] = useState<string>('بغداد');
  const [senderAddress, setSenderAddress] = useState<string>('');
  const [senderPhone, setSenderPhone] = useState<string>('');
  const [transferReason, setTransferReason] = useState<string>('حوالة تجارية');

  // 4. معلومات الجهة المسؤولة عن التسليم (حسابات البنوك المعتمدة كوكلاء)
  const bankAccounts = useMemo(() => {
    return accounts.filter(acc => acc.type === 'bank');
  }, [accounts]);

  const [selectedBankId, setSelectedBankId] = useState<string>(() => {
    const firstBank = accounts.find(a => a.type === 'bank');
    return firstBank?.id || '';
  });

  const [agentName, setAgentName] = useState<string>(() => {
    const firstBank = accounts.find(a => a.type === 'bank');
    if (firstBank) return firstBank.name;
    return agents[0]?.name || 'مصرف بغداد - فرع المنصور';
  });
  const [agentCommission, setAgentCommission] = useState<string>('5,000');
  // نوع عمولة الوكيل: محصلة / علينا / بدون
  const [agentCommissionType, setAgentCommissionType] = useState<CommissionType>('on_us');
  // عنوان ورقم الوكيل
  const [agentContact, setAgentContact] = useState<string>(() => {
    const firstBank = accounts.find(a => a.type === 'bank');
    if (firstBank) {
      const addr = firstBank.address || firstBank.city || '';
      const ph = firstBank.phone || '';
      if (addr && ph) return `${addr} - ${ph}`;
      return addr || ph || '';
    }
    const ag = agents[0];
    if (ag) return `${ag.city || ''} - ${ag.phone || ''}`.trim().replace(/^-\s*|\s*-$/g, '');
    return 'بغداد - المنصور - 07701122334';
  });

  const [agentSearchQuery, setAgentSearchQuery] = useState('');

  // قائمة البنوك المفلترة للبحث في حقل الوكيل
  const filteredBankAccounts = useMemo(() => {
    if (!agentSearchQuery.trim()) return bankAccounts;
    const q = agentSearchQuery.toLowerCase().trim();
    return bankAccounts.filter(b =>
      b.name.toLowerCase().includes(q) ||
      (b.code && b.code.toLowerCase().includes(q)) ||
      (b.phone && b.phone.includes(q)) ||
      (b.address && b.address.toLowerCase().includes(q)) ||
      (b.city && b.city.toLowerCase().includes(q))
    );
  }, [bankAccounts, agentSearchQuery]);

  const handleSelectBank = (b: AccountItem) => {
    setSelectedBankId(b.id);
    setAgentName(b.name);
    const addr = b.address || b.city || '';
    const ph = b.phone || '';
    let contact = '';
    if (addr && ph) contact = `${addr} - ${ph}`;
    else contact = addr || ph || '';
    setAgentContact(contact);
    setIsAgentDropdownOpen(false);
    setAgentSearchQuery('');
  };

  // 5. التفاصيل
  const [notes, setNotes] = useState<string>('');

  // القوائم المنسدلة
  const [isCityDropdownOpen, setIsCityDropdownOpen] = useState(false);
  const [isAgentDropdownOpen, setIsAgentDropdownOpen] = useState(false);
  const [isSenderDropdownOpen, setIsSenderDropdownOpen] = useState(false);
  const [senderSearchQuery, setSenderSearchQuery] = useState('');
  const senderDropdownAnchorRef = useRef<HTMLDivElement>(null);
  const agentDropdownAnchorRef = useRef<HTMLDivElement>(null);
  const formScrollRef = useRef<HTMLDivElement>(null);

  // وضع تعديل أصل الحركة: عند النقر على "أصل الحركة" يتم تحميل بيانات الحوالة الأصلية للتعديل
  const [editingTx, setEditingTx] = useState<TransactionRecord | null>(initialEditingTx || null);
  const [lastActionWasEdit, setLastActionWasEdit] = useState(false);

  // مزامنة الوكيل المسلم تلقائياً عند تحميل قائمة الوكلاء من قاعدة البيانات
  useEffect(() => {
    if (editingTx) return;
    if (bankAccounts.length === 0) return;
    const currentValid = bankAccounts.some(b => b.id === selectedBankId);
    if (!currentValid) {
      const firstBank = bankAccounts[0];
      setSelectedBankId(firstBank.id);
      setAgentName(firstBank.name);
      const addr = firstBank.address || firstBank.city || '';
      const ph = firstBank.phone || '';
      setAgentContact(addr && ph ? `${addr} - ${ph}` : (addr || ph || ''));
    }
  }, [bankAccounts, selectedBankId, editingTx]);

  // إشعار النجاح والتنبيهات والسند الأخير
  const [lastIssuedTx, setLastIssuedTx] = useState<TransactionRecord | null>(null);
  const [showSuccessBanner, setShowSuccessBanner] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const canCreateTransfer = canUserDoAction(null, 'issue_transfer', 'create');
  const canEditTransfer =
    canUserDoAction(null, 'issue_transfer', 'edit') ||
    canUserDoAction(null, 'transfers', 'edit');
  const canPrintTransfer = canUserDoAction(null, 'issue_transfer', 'print');

  // مستندات وهوية المرسل المرتبطة بالحوالة
  const [senderIdNumber, setSenderIdNumber] = useState<string>('');
  const [stagedDocs, setStagedDocs] = useState<StagedTransferDocument[]>([]);
  const [docArchiveNotice, setDocArchiveNotice] = useState<string>('');
  const [lastArchivedDocs, setLastArchivedDocs] = useState<IdArchiveDocument[]>([]);

  // التبويب النشط: إصدار حوالة صادرة أو الحركات (اليومية يوم بيومه)
  const [activeTab, setActiveTab] = useState<'issue' | 'history'>('issue');
  const [historySearchQuery, setHistorySearchQuery] = useState('');
  const [historyStatusFilter, setHistoryStatusFilter] = useState<'all' | 'ready' | 'completed'>('all');
  const [selectedHistoryTxId, setSelectedHistoryTxId] = useState<string | null>(null);

  // دليل الحسابات (للحوالة الآجلة) - أسماء حسابات العملاء والوكلاء فقط (استبعاد الصناديق والخزائن وحسابات النظام)
  const customerAccounts = useMemo(() => {
    return accounts.filter(
      acc =>
        acc.type !== 'cash_box' &&
        acc.type !== 'vault' &&
        !acc.isSystem &&
        acc.id !== 'sys_unpaid_incoming' &&
        acc.systemType !== 'unpaid_incoming'
    );
  }, [accounts]);

  const filteredCustomerAccounts = useMemo(() => {
    if (!senderSearchQuery.trim()) return customerAccounts;
    const q = senderSearchQuery.toLowerCase().trim();
    return customerAccounts.filter(acc => acc.name.toLowerCase().includes(q));
  }, [customerAccounts, senderSearchQuery]);

  // الصناديق النقدية للحوالة النقدية
  const cashBox = useMemo(() => {
    return accounts.find(acc => acc.type === 'cash_box') || accounts[0];
  }, [accounts]);

  const formatNum = (val: number | string | undefined | null) => {
    if (val === undefined || val === null || val === '') return '0';
    const num = typeof val === 'string' ? parseFloat(val.replace(/,/g, '')) : val;
    if (isNaN(num)) return '0';
    return num.toLocaleString('en-US', {
      maximumFractionDigits: 2,
    });
  };

  const numericAmount = parseNum(amount);
  const numericFee = commissionType === 'none' ? 0 : parseNum(fee);
  const numericAgentComm = agentCommissionType === 'none' ? 0 : parseNum(agentCommission);

  // سعر الصرف (سعر صرف الدولار بالدينار، مثلاً 1520 أو 152000)
  const rawRate = parseNum(exchangeRate);
  const effectiveRate = rawRate > 10000 ? rawRate / 100 : (rawRate > 0 ? rawRate : 1520);

  // الصادر الحسابي (احتساب الصادر مع مراعاة نوع العمولة: محصلة تضاف، علينا تُخصم، بدون لا تؤثر)
  const totalPayableData = useMemo(() => {
    const feeMultiplier = commissionType === 'collected' ? 1 : (commissionType === 'on_us' ? -1 : 0);

    if (currency === 'USD' && settlementCurrency === 'IQD') {
      const feeInUSD = feeCurrency === 'USD' ? numericFee * feeMultiplier : 0;
      const feeInIQD = feeCurrency === 'IQD' ? numericFee * feeMultiplier : 0;
      const totalUSD = Math.max(0, numericAmount + feeInUSD);
      const totalIQD = Math.max(0, Math.round(totalUSD * effectiveRate) + feeInIQD);

      let feeDetail = '';
      if (numericFee > 0 && commissionType !== 'none') {
        const signText = commissionType === 'collected' ? '+' : '-';
        const typeText = commissionType === 'collected' ? 'عمولة محصلة' : 'عمولة علينا (مخصومة)';
        feeDetail = feeCurrency === 'USD'
          ? ` ${signText} ${typeText} ${numericFee.toLocaleString('en-US')} دولار`
          : ` ${signText} ${typeText} ${numericFee.toLocaleString('en-US')} د.ع`;
      }

      const calcDetails = feeCurrency === 'USD'
        ? (feeDetail
            ? `${numericAmount.toLocaleString('en-US')} دولار ${feeDetail} = ${totalUSD.toLocaleString('en-US')} دولار بسعر صرف ${effectiveRate.toLocaleString('en-US')} = ${totalIQD.toLocaleString('en-US')} دينار عراقي`
            : `${numericAmount.toLocaleString('en-US')} دولار بسعر صرف ${effectiveRate.toLocaleString('en-US')} = ${totalIQD.toLocaleString('en-US')} دينار عراقي`)
        : (feeDetail
            ? `${numericAmount.toLocaleString('en-US')} دولار بسعر صرف ${effectiveRate.toLocaleString('en-US')} = ${Math.round(numericAmount * effectiveRate).toLocaleString('en-US')} د.ع ${feeDetail} = ${totalIQD.toLocaleString('en-US')} دينار عراقي`
            : `${numericAmount.toLocaleString('en-US')} دولار بسعر صرف ${effectiveRate.toLocaleString('en-US')} = ${totalIQD.toLocaleString('en-US')} دينار عراقي`);

      return {
        amount: totalIQD,
        currencyCode: 'IQD' as CurrencyCode,
        currencyText: 'دينار عراقي',
        totalUSD,
        rate: effectiveRate,
        calcDetails,
      };
    } else if (currency === 'IQD' && settlementCurrency === 'USD') {
      const feeInIQD = feeCurrency === 'IQD' ? numericFee * feeMultiplier : 0;
      const feeInUSD = feeCurrency === 'USD' ? numericFee * feeMultiplier : 0;
      const totalIQD = Math.max(0, numericAmount + feeInIQD);
      const totalUSD = effectiveRate > 0 ? Math.max(0, Math.round(((totalIQD / effectiveRate) + feeInUSD) * 100) / 100) : 0;

      let feeDetail = '';
      if (numericFee > 0 && commissionType !== 'none') {
        const signText = commissionType === 'collected' ? '+' : '-';
        const typeText = commissionType === 'collected' ? 'عمولة محصلة' : 'عمولة علينا (مخصومة)';
        feeDetail = feeCurrency === 'IQD'
          ? ` ${signText} ${typeText} ${numericFee.toLocaleString('en-US')} د.ع`
          : ` ${signText} ${typeText} ${numericFee.toLocaleString('en-US')} دولار`;
      }

      return {
        amount: totalUSD,
        currencyCode: 'USD' as CurrencyCode,
        currencyText: 'دولار أمريكي',
        totalUSD,
        rate: effectiveRate,
        calcDetails: `${numericAmount.toLocaleString('en-US')} دينار ${feeDetail} بسعر صرف ${effectiveRate.toLocaleString('en-US')} = ${totalUSD.toLocaleString('en-US')} دولار أمريكي`,
      };
    } else {
      // نفس العملة (مثال: دولار - دولار، أو دينار - دينار)
      const feeVal = numericFee * feeMultiplier;
      const total = Math.max(0, numericAmount + feeVal);
      const cText = getCurrencyNameAr(settlementCurrency);

      let calcDetails = `${total.toLocaleString('en-US')} ${cText}`;
      if (numericFee > 0 && commissionType !== 'none') {
        if (commissionType === 'collected') {
          calcDetails = `${numericAmount.toLocaleString('en-US')} ${cText} + عمولة محصلة ${numericFee.toLocaleString('en-US')} ${cText} = ${total.toLocaleString('en-US')} ${cText}`;
        } else if (commissionType === 'on_us') {
          calcDetails = `${numericAmount.toLocaleString('en-US')} ${cText} - عمولة علينا ${numericFee.toLocaleString('en-US')} ${cText} = ${total.toLocaleString('en-US')} ${cText}`;
        }
      }

      return {
        amount: total,
        currencyCode: settlementCurrency,
        currencyText: cText,
        totalUSD: currency === 'USD' ? total : 0,
        rate: effectiveRate,
        calcDetails,
      };
    }
  }, [currency, settlementCurrency, numericAmount, numericFee, feeCurrency, commissionType, effectiveRate]);

  // اختيار حساب العميل
  const handleSelectAccount = (acc: AccountItem) => {
    setSelectedAccountId(acc.id);
    setSenderName(acc.name);
    if (acc.phone) setSenderPhone(acc.phone);
    if (acc.city) setSenderCity(acc.city);
    if (acc.address) setSenderAddress(acc.address);
    setIsSenderDropdownOpen(false);
    setSenderSearchQuery('');
  };

  const getTodayFormatted = () => getLocalTodayIso();

  // تحميل أصل الحوالة في نموذج الإرسال للتعديل المباشر
  const loadTransactionIntoForm = (tx: TransactionRecord) => {
    setEditingTx(tx);
    setLastActionWasEdit(false);
    setActiveTab('issue');
    setShowSuccessBanner(false);
    setErrorBanner(null);

    setTransferCode(tx.code || generateNumericCode());
    setCurrentDate(normalizeToIsoDate(tx.createdAt));

    const isCredit = tx.transferSettlementType === 'credit';
    setSettlementType(isCredit ? 'credit' : 'cash');
    setSelectedAccountId(isCredit ? (tx.accountId || '') : '');

    setAmount(formatWithCommas(tx.amount ?? 0));
    setCurrency(tx.currency || 'USD');
    setFee(formatWithCommas(tx.fee ?? 0));
    setFeeCurrency(tx.currency === 'IQD' ? 'IQD' : 'USD');
    setCommissionType(tx.commissionType || 'collected');
    setSettlementCurrency(tx.settlementCurrency || tx.currency || 'IQD');
    setExchangeRate(formatWithCommas(tx.exchangeRate || 1520));

    setReceiverName(tx.receiverName || '');
    setReceiverPhone(tx.receiverPhone || '');
    setReceiverAddress('');
    setDestinationCity(tx.destinationCity || 'إسطنبول');

    setSenderName(tx.senderName || '');
    setSenderPhone(tx.senderPhone || '');
    setSenderCity(tx.originCity || 'بغداد');
    const matchedClientAcc = isCredit
      ? accounts.find(a => a.id === tx.accountId || a.name === tx.senderName)
      : undefined;
    setSenderAddress(matchedClientAcc?.address || '');

    const matchedBank = accounts.find(
      a => a.type === 'bank' && (a.id === tx.agentBankId || a.name === tx.agentName)
    );
    setSelectedBankId(tx.agentBankId || matchedBank?.id || '');
    setAgentName(tx.agentName || matchedBank?.name || '');

    const rawContact = [tx.agentAddress, tx.agentPhone].filter(Boolean).join(' - ');
    const fallbackBankContact = matchedBank
      ? [matchedBank.address || matchedBank.city, matchedBank.phone].filter(Boolean).join(' - ')
      : '';
    setAgentContact(rawContact || fallbackBankContact);

    setAgentCommission(formatWithCommas(tx.agentCommission ?? 0));
    setAgentCommissionType(tx.agentCommissionType || 'on_us');
    setNotes(tx.notes || '');
    setIsSenderDropdownOpen(false);
    setIsAgentDropdownOpen(false);
    setLastIssuedTx(tx);

    requestAnimationFrame(() => {
      formScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    });
  };

  useEffect(() => {
    if (initialEditingTx) {
      loadTransactionIntoForm(initialEditingTx);
    }
  }, [initialEditingTx]);

  useEffect(() => {
    return () => {
      onClearEditingTx?.();
    };
  }, []);

  // إفراغ الحقول
  const clearEntryFields = (preserveBanners = false) => {
    setEditingTx(null);
    onClearEditingTx?.();
    if (!preserveBanners) {
      setLastActionWasEdit(false);
      setShowSuccessBanner(false);
      setErrorBanner(null);
      setDocArchiveNotice('');
    }
    setTransferCode(generateNumericCode());
    setCurrentDate(getTodayFormatted());
    setSettlementType('cash');
    setSelectedAccountId('');
    setAmount('');
    setCurrency('USD');
    setFee('');
    setFeeCurrency('USD');
    setCommissionType('collected');
    setSettlementCurrency('IQD');
    setExchangeRate('1,520');
    setReceiverName('');
    setReceiverPhone('');
    setReceiverAddress('');
    setSenderName('');
    setSenderAddress('');
    setSenderPhone('');
    setSenderCity('بغداد');
    setTransferReason('حوالة تجارية');
    setDestinationCity('إسطنبول');
    setAgentSearchQuery('');
    const firstBank = bankAccounts[0];
    setSelectedBankId(firstBank?.id || '');
    setAgentName(firstBank?.name || 'مصرف بغداد - فرع المنصور');
    if (firstBank) {
      const addr = firstBank.address || firstBank.city || '';
      const ph = firstBank.phone || '';
      if (addr && ph) setAgentContact(`${addr} - ${ph}`);
      else setAgentContact(addr || ph || '');
    } else {
      setAgentContact('بغداد - المنصور - 07701122334');
    }
    setAgentCommission('');
    setAgentCommissionType('on_us');
    setNotes('');
    setSenderIdNumber('');
    setStagedDocs([]);
    setIsSenderDropdownOpen(false);
    setIsAgentDropdownOpen(false);
  };

  const handleReset = () => {
    clearEntryFields(false);
  };

  const handleCancelAction = () => {
    if (editingTx) {
      clearEntryFields(false);
      setActiveTab('history');
    } else {
      handleCloseWindow();
    }
  };

  const handleCloseWindow = () => {
    clearEntryFields(false);
    if (onClose) onClose();
  };

  useEffect(() => {
    if (!isOpen && !isEmbedded) {
      clearEntryFields(false);
    }
  }, [isOpen, isEmbedded]);

  const handleIssueTransferRef = useRef<(e?: React.FormEvent) => void>(() => {});

  // اختصارات الكيبورد (F9 موافق / ESC انهاء)
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'F9') {
        e.preventDefault();
        handleIssueTransferRef.current();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        handleCloseWindow();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  // حفظ وإصدار أو تعديل الحوالة
  const handleIssueTransfer = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setErrorBanner(null);

    if (editingTx ? !canEditTransfer : !canCreateTransfer) {
      setErrorBanner(editingTx ? 'ليس لديك صلاحية تعديل الحوالات' : 'ليس لديك صلاحية إصدار الحوالات');
      return;
    }

    if (settlementType === 'credit' && !senderName.trim()) {
      setErrorBanner('يرجى اختيار حساب المرسل من دليل الحسابات');
      return;
    }

    const effectiveSender = senderName.trim() || (settlementType === 'cash' ? 'عميل نقدي' : 'حساب عام');

    if (!receiverName.trim()) {
      setErrorBanner('يرجى إدخال اسم المستلم');
      return;
    }

    if (numericAmount <= 0) {
      setErrorBanner('يرجى إدخال مبلغ صحيح للحوالة');
      return;
    }

    const selectedBank = accounts.find(a => a.type === 'bank' && (a.id === selectedBankId || a.name === agentName));
    const computedNotes =
      notes.trim() ||
      (agentContact.trim()
        ? `الوكيل: ${agentName} [${agentContact}]`
        : currency === 'USD' && settlementCurrency === 'IQD'
          ? `حوالة بالدولار ($${numericAmount}) قُبضت/قُيدت بالدينار بسعر ${effectiveRate} (الصادر: ${totalPayableData.amount.toLocaleString()} د.ع)`
          : undefined);

    if (editingTx) {
      const updatedTx: TransactionRecord = {
        ...editingTx,
        code: transferCode.trim() || editingTx.code,
        titleAr: settlementType === 'cash'
          ? `حوالة نقدية صادرة إلى ${destinationCity} - ${receiverName.trim()} [معدلة]`
          : `حوالة آجلة صادرة إلى ${destinationCity} - ${receiverName.trim()} [معدلة]`,
        senderName: effectiveSender,
        senderPhone: senderPhone.trim() || undefined,
        receiverName: receiverName.trim(),
        receiverPhone: receiverPhone.trim() || undefined,
        amount: numericAmount,
        currency: currency,
        destinationCity: destinationCity,
        originCity: senderCity || 'بغداد',
        fee: commissionType === 'none' ? 0 : numericFee,
        commissionType: commissionType,
        transferSettlementType: settlementType,
        settlementCurrency: settlementCurrency,
        settlementAmount: totalPayableData.amount,
        exchangeRate: effectiveRate,
        cashBoxId: settlementType === 'cash' ? cashBox?.id : undefined,
        cashBoxName: settlementType === 'cash' ? cashBox?.name : undefined,
        accountId: settlementType === 'cash' ? cashBox?.id : (selectedAccountId || undefined),
        accountName: settlementType === 'cash' ? cashBox?.name : effectiveSender,
        agentName: agentName.trim() || undefined,
        agentBankId: selectedBank?.id || undefined,
        agentPhone: selectedBank?.phone || (agentContact.includes('-') ? agentContact.split('-')[1]?.trim() : undefined),
        agentAddress: selectedBank?.address || (agentContact.includes('-') ? agentContact.split('-')[0]?.trim() : undefined),
        agentCommission: agentCommissionType === 'none' ? 0 : numericAgentComm,
        agentCommissionType: agentCommissionType,
        createdBy: editingTx.createdBy || systemUser || 'حيدر',
        createdAt: buildEntryTimestamp(currentDate, editingTx.createdAt),
        notes: computedNotes,
      };

      if (onUpdateTransaction) {
        onUpdateTransaction(updatedTx);
      } else {
        onCreateTransaction(updatedTx);
      }
      setLastActionWasEdit(true);
      setLastIssuedTx(updatedTx);
      clearEntryFields(true);
      if (!isEmbedded) {
        setShowSuccessBanner(false);
        onClose?.();
      } else {
        setShowSuccessBanner(true);
        setActiveTab('history');
      }
      return;
    }

    const newTx: TransactionRecord = {
      id: `tx-${Date.now()}`,
      code: transferCode || generateNumericCode(),
      type: 'transfer_outgoing',
      titleAr: settlementType === 'cash'
        ? `حوالة نقدية صادرة إلى ${destinationCity} - ${receiverName}`
        : `حوالة آجلة صادرة إلى ${destinationCity} - ${receiverName}`,
      senderName: effectiveSender,
      senderPhone: senderPhone.trim() || undefined,
      receiverName: receiverName.trim(),
      receiverPhone: receiverPhone.trim() || undefined,
      amount: numericAmount,
      currency: currency,
      destinationCity: destinationCity,
      originCity: senderCity || 'بغداد',
      fee: commissionType === 'none' ? 0 : numericFee,
      commissionType: commissionType,
      transferSettlementType: settlementType,
      settlementCurrency: settlementCurrency,
      settlementAmount: totalPayableData.amount,
      exchangeRate: effectiveRate,
      cashBoxId: settlementType === 'cash' ? cashBox?.id : undefined,
      cashBoxName: settlementType === 'cash' ? cashBox?.name : undefined,
      accountId: settlementType === 'cash' ? cashBox?.id : (selectedAccountId || undefined),
      accountName: settlementType === 'cash' ? cashBox?.name : effectiveSender,
      agentName: agentName.trim() || undefined,
      agentBankId: selectedBank?.id || undefined,
      agentPhone: selectedBank?.phone || (agentContact.includes('-') ? agentContact.split('-')[1]?.trim() : undefined),
      agentAddress: selectedBank?.address || (agentContact.includes('-') ? agentContact.split('-')[0]?.trim() : undefined),
      agentCommission: agentCommissionType === 'none' ? 0 : numericAgentComm,
      agentCommissionType: agentCommissionType,
      unpaidIncomingAccountId: 'sys_unpaid_incoming',
      status: 'ready_for_pickup',
      otpCode: Math.floor(1000 + Math.random() * 9000).toString(),
      createdBy: systemUser || 'حيدر',
      createdAt: buildEntryTimestamp(currentDate),
      notes: computedNotes,
    };

    onCreateTransaction(newTx);
    setLastActionWasEdit(false);
    setLastIssuedTx(newTx);
    setShowSuccessBanner(true);

    // أرشفة المستندات المرفقة + صورة السند تلقائياً داخل الأرشيف وربطها برقم الحوالة والعميل
    const opTimestamp = newTx.createdAt;
    const opIso = opTimestamp.replace(' ', 'T');
    const receiptImg = renderTransferReceiptImage({
      transferCode: newTx.code,
      stage: 'إصدار حوالة',
      senderName: effectiveSender,
      receiverName: newTx.receiverName,
      amount: newTx.amount,
      currency: getCurrencyNameAr(newTx.currency),
      fee: newTx.fee,
      employeeName: systemUser || 'الموظف',
      companyName,
      receiverIdNumber: senderIdNumber,
      notes: newTx.notes,
      operationAt: opTimestamp,
    });

    const docsToArchive = [
      ...stagedDocs.map((d) => ({
        ...d,
        fullName: d.fullName || effectiveSender,
        idNumber: d.idNumber || senderIdNumber,
      })),
      ...(receiptImg
        ? [
            {
              dataUrl: receiptImg,
              docStage: 'receipt',
              documentLabel: `سند إصدار حوالة #${newTx.code} - ${effectiveSender}`,
              documentType: 'وصل إصدار حوالة',
              fullName: effectiveSender,
              idNumber: senderIdNumber,
              scanSource: 'receipt',
              pageCount: 1,
            },
          ]
        : []),
    ];

    if (docsToArchive.length > 0 && AuthArchiveService.getToken()) {
      AuthArchiveService.attachTransferDocuments({
        transferId: newTx.id,
        transferCode: newTx.code,
        clientAccountId: selectedAccountId || '',
        clientName: effectiveSender,
        clientPhone: senderPhone.trim(),
        operationAt: opIso,
        documents: docsToArchive,
      })
        .then((res) => {
          setLastArchivedDocs(res.documents);
          setStagedDocs([]);
          setDocArchiveNotice(
            `تم حفظ وأرشفة (${res.documents.length}) مستند في ملف الحوالة #${newTx.code} وملف العميل تلقائياً.`
          );
        })
        .catch(() => {
          setDocArchiveNotice('تم إصدار الحوالة، وتعذر رفع بعض المرفقات للأرشيف.');
        });
    }

    // تفريغ الحقول مباشرة بعد الحفظ
    clearEntryFields(true);
  };
  handleIssueTransferRef.current = handleIssueTransfer;

  // تاريخ اليوم بصيغة YYYY-MM-DD للحركات اليومية (يوم بيومه فقط)
  const todayDateStr = useMemo(() => {
    return new Date().toISOString().slice(0, 10);
  }, []);

  // سجل حركات إصدار الحوالات الصادرة اليومية (يوم بيومه فقط)
  const dailyIssueHistory = useMemo(() => {
    return transactions.filter(t => {
      // فقط الحوالات الصادرة
      const isIssue = t.type === 'transfer_outgoing' || (t.type === 'transfer' && !t.completedAt);
      if (!isIssue) return false;

      // يوم بيومه فقط: التأكد من أن تاريخ الإصدار يطابق تاريخ اليوم
      const txDate = (t.createdAt || '').slice(0, 10);
      return txDate === todayDateStr;
    });
  }, [transactions, todayDateStr]);

  // تصفية سجل حركات الإصدار اليومية
  const filteredDailyHistory = useMemo(() => {
    return dailyIssueHistory.filter(item => {
      if (historyStatusFilter === 'ready' && item.status !== 'ready_for_pickup' && item.status !== 'pending') return false;
      if (historyStatusFilter === 'completed' && item.status !== 'completed') return false;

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
  }, [dailyIssueHistory, historyStatusFilter, historySearchQuery]);

  // تحديد أول حركة تلقائياً في تبويب الحركات
  useEffect(() => {
    if (activeTab === 'history' && filteredDailyHistory.length > 0) {
      if (!selectedHistoryTxId || !filteredDailyHistory.some(t => t.id === selectedHistoryTxId)) {
        setSelectedHistoryTxId(filteredDailyHistory[0].id);
      }
    } else if (filteredDailyHistory.length === 0) {
      setSelectedHistoryTxId(null);
    }
  }, [activeTab, filteredDailyHistory, selectedHistoryTxId]);

  // إجماليات الحركات اليومية الصادرة
  const dailyHistoryTotals = useMemo(() => {
    let totalUSD = 0;
    let totalIQD = 0;

    filteredDailyHistory.forEach(item => {
      if (item.currency === 'USD') totalUSD += item.amount;
      else if (item.currency === 'IQD') totalIQD += item.amount;
    });

    return {
      count: filteredDailyHistory.length,
      totalUSD,
      totalIQD,
    };
  }, [filteredDailyHistory]);

  // دعم اختصارات لوحة المفاتيح والأسهم (ArrowUp / ArrowDown) للتنقل بين الأسطر بدون ماوس
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!isOpen) return;

      const target = e.target as HTMLElement | null;
      const isInput = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT');

      if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && !isInput && activeTab === 'history') {
        if (!filteredDailyHistory || filteredDailyHistory.length === 0) return;
        e.preventDefault();

        const currentIndex = filteredDailyHistory.findIndex(tx => tx.id === selectedHistoryTxId);

        if (e.key === 'ArrowDown') {
          if (currentIndex === -1) {
            setSelectedHistoryTxId(filteredDailyHistory[0].id);
          } else if (currentIndex < filteredDailyHistory.length - 1) {
            setSelectedHistoryTxId(filteredDailyHistory[currentIndex + 1].id);
          }
        } else if (e.key === 'ArrowUp') {
          if (currentIndex === -1) {
            setSelectedHistoryTxId(filteredDailyHistory[filteredDailyHistory.length - 1].id);
          } else if (currentIndex > 0) {
            setSelectedHistoryTxId(filteredDailyHistory[currentIndex - 1].id);
          }
        }
        return;
      }

      if (e.key === 'Escape') {
        e.preventDefault();
        handleCloseWindow();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, activeTab, filteredDailyHistory, selectedHistoryTxId, onClose]);

  if (!isOpen && !isEmbedded) return null;

  const cardContent = (
    <div
      className={`fin-window relative transition-all duration-200 flex flex-col rounded-[20px] border border-[#293f4f] ${
        isEmbedded
          ? 'w-full max-w-[1040px] max-h-[calc(100dvh-76px)] mx-auto my-auto'
          : 'w-full max-w-[96vw] lg:max-w-[1040px] max-h-[92dvh] mx-auto my-auto'
      }`}
      onClick={(e) => e.stopPropagation()}
    >
      {/* شريط رأس النافذة الداكن مع شريط ذهبي مائل (مطابق للصورة المرجعية) */}
      <div className="fin-dark-chrome bg-gradient-to-b from-[#203440] via-[#102027] to-[#0c141a] border-b border-[#3a414e] flex items-center justify-between pl-4 pr-0 shrink-0 min-h-[42px]">
        <div className="flex items-center gap-3">
          {/* الشريط الذهبي المائل */}
          <div className="fin-ribbon-gold flex items-center gap-2 pl-8 pr-4 py-1.5 shrink-0">
            <SendHorizontal className="w-4 h-4 text-[#071115] stroke-[2.4]" />
            <h2 className="text-[15px] font-black tracking-tight text-[#071115] whitespace-nowrap">
              {editingTx ? 'تعديل أصل الحوالة' : 'إرسال حوالة'}
            </h2>
          </div>

          {editingTx && (
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black bg-[#2ee6d5] text-[#071115] border border-amber-300 font-mono">
              وضع تعديل: #{editingTx.code}
            </span>
          )}

          {/* التبويبات المدمجة داخل الرأس */}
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
                <span className={`text-[10px] px-1.5 rounded-full font-mono font-black ${
                  activeTab === 'history' ? 'bg-[#071115] text-[#2ee6d5]' : 'bg-[#2a303b] text-[#2ee6d5]'
                }`}>
                  {dailyIssueHistory.length}
                </span>
              )}
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          {/* نوع الحوالة: نقدي / آجل */}
          <div className="flex items-center bg-[#070c10] p-1 rounded-xl border border-[#3a414e] shadow-inner">
            <button
              type="button"
              onClick={() => setSettlementType('cash')}
              className={`px-3 py-1 rounded-lg text-xs font-extrabold transition-all cursor-pointer ${
                settlementType === 'cash'
                  ? 'bg-white text-[#071115] shadow-sm'
                  : 'text-slate-200 hover:text-white'
              }`}
            >
              نقدي
            </button>
            <button
              type="button"
              onClick={() => {
                setSettlementType('credit');
                setIsSenderDropdownOpen(true);
              }}
              className={`px-3 py-1 rounded-lg text-xs font-extrabold transition-all cursor-pointer ${
                settlementType === 'credit'
                  ? 'bg-gradient-to-b from-[#5ef7e8] to-[#00d2be] text-[#071115] shadow-sm'
                  : 'text-slate-200 hover:text-white'
              }`}
            >
              آجل
            </button>
          </div>

          <button
            type="button"
            onClick={handleCloseWindow}
            title="إغلاق (ESC)"
            className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {activeTab === 'issue' ? (
        <form id="issue-transfer-form" onSubmit={handleIssueTransfer} className="flex flex-col flex-1 min-h-0">
          {/* شريط التنبيهات المثبت أعلى جسم النافذة كي لا ينقصّ أثناء التمرير */}
          {(editingTx || errorBanner || showSuccessBanner) && (
            <div className="px-4 sm:px-5 pt-3 pb-1 space-y-2 bg-[#f0f2f6] shrink-0">
              {editingTx && (
                <div className="p-2.5 px-3 bg-[#102027] border border-[#00d2be] rounded-xl flex flex-wrap items-center justify-between gap-2 text-xs text-white shadow-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <FileEdit className="w-4 h-4 text-[#2ee6d5] shrink-0" />
                    <div className="min-w-0">
                      <span className="font-black text-[#2ee6d5]">
                        أنت تقوم الآن بتعديل أصل الحوالة رقم: <span className="font-mono">#{editingTx.code}</span>
                      </span>
                      <span className="text-[11px] text-slate-300 block">
                        تاريخ الإنشاء الأصلي: {editingTx.createdAt} — عدّل الحقول المطلوبة ثم اضغط «حفظ التعديل»
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleReset}
                    className="fin-btn-silver px-3 py-1 rounded-lg text-[11px] font-black cursor-pointer shrink-0"
                  >
                    إلغاء التعديل وحوالة جديدة
                  </button>
                </div>
              )}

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

              {showSuccessBanner && (
                <div className="p-2.5 px-3 bg-emerald-50 border border-emerald-300 rounded-xl flex items-center justify-between gap-3 text-xs text-emerald-950 shadow-xs animate-in fade-in">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                    <div className="min-w-0">
                      <div className="font-bold">
                        {lastActionWasEdit
                          ? 'تم تعديل أصل الحوالة وتحديث القيود المحاسبية بنجاح!'
                          : 'تم إصدار وقيد الحوالة بنجاح!'}
                      </div>
                      <div className="text-[11px] text-emerald-800 flex flex-wrap items-center gap-x-2">
                        <span>
                          رقم الحوالة: <span className="font-mono font-bold text-[#071115]">{lastIssuedTx?.code}</span>
                        </span>
                        <span>•</span>
                        <span>
                          كود الاستلام: <span className="font-mono font-bold text-[#071115]">{lastIssuedTx?.otpCode}</span>
                        </span>
                        {docArchiveNotice && (
                          <span className="font-bold text-[#102027]">• {docArchiveNotice}</span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {lastIssuedTx && canPrintTransfer && (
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

          {/* جسم النافذة الفضي المشرق */}
          <div ref={formScrollRef} className="p-2.5 sm:px-3.5 sm:py-2 space-y-1.5 bg-[#f0f2f6] flex-1 min-h-0 overflow-y-auto">

            {/* 1. الشريط العلوي ذو الـ 3 أعمدة: الفرع/الشركة، التاريخ والوقت، رقم الحوالة */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-xs">
              {/* العمود الأول: الفرع / اسم الشركة */}
              <div>
                <label className="flex items-center gap-1.5 text-[11px] font-black text-[#102027] mb-0.5 px-1">
                  <Building2 className="w-3.5 h-3.5 text-[#102027]" />
                  <span>الفرع / الشركة</span>
                </label>
                <div className="relative flex items-center h-8 bg-white border border-[#bcc7cf] rounded-xl shadow-[0_2px_6px_rgba(15,23,42,0.05),inset_0_1px_0_#ffffff] px-2.5 gap-2 focus-within:border-[#00a89d] focus-within:ring-2 focus-within:ring-[#00d2be]/25">
                  <Building2 className="w-3.5 h-3.5 text-[#4b5563] shrink-0" />
                  <input
                    type="text"
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder="الفرع أو اسم الشركة..."
                    className="fin-raw w-full bg-transparent border-0 outline-none text-xs font-bold text-[#071115] text-right"
                  />
                  <ChevronDown className="w-3.5 h-3.5 text-[#6b7280] shrink-0 pointer-events-none" />
                </div>
              </div>

              {/* العمود الثاني: تاريخ القيد */}
              <div>
                <label className="flex items-center gap-1.5 text-[11px] font-black text-[#102027] mb-0.5 px-1">
                  <Calendar className="w-3.5 h-3.5 text-[#102027]" />
                  <span>التاريخ</span>
                </label>
                <div className="relative flex items-center h-8 bg-white border border-[#bcc7cf] rounded-xl shadow-[0_2px_6px_rgba(15,23,42,0.05),inset_0_1px_0_#ffffff] px-2.5 gap-2 focus-within:border-[#00a89d] focus-within:ring-2 focus-within:ring-[#00d2be]/25">
                  <input
                    type="date"
                    value={currentDate}
                    onChange={(e) => setCurrentDate(e.target.value)}
                    className="fin-raw w-full bg-transparent border-0 outline-none text-xs font-mono tabular-nums font-bold text-center text-[#071115]"
                  />
                </div>
              </div>

              {/* العمود الثالث: رقم الحوالة */}
              <div>
                <label className="flex items-center justify-between text-[11px] font-black text-[#102027] mb-0.5 px-1">
                  <span className="flex items-center gap-1.5">
                    <Hash className="w-3.5 h-3.5 text-[#102027]" />
                    <span>رقم الحوالة</span>
                  </span>
                  <span className="text-[10.5px] font-bold text-[#4b5563]">
                    المنظم: <strong className="text-[#071115]">{systemUser}</strong>
                  </span>
                </label>
                <div className="relative flex items-center h-8 bg-white border border-[#bcc7cf] rounded-xl shadow-[0_2px_6px_rgba(15,23,42,0.05),inset_0_1px_0_#ffffff] px-2.5 gap-2 focus-within:border-[#00a89d] focus-within:ring-2 focus-within:ring-[#00d2be]/25">
                  <FileText className="w-3.5 h-3.5 text-[#6b7280] shrink-0" />
                  <input
                    type="text"
                    value={transferCode}
                    onChange={(e) => setTransferCode(e.target.value)}
                    className="fin-raw w-full bg-transparent border-0 outline-none text-xs font-mono tabular-nums font-black text-center text-[#071115] tracking-wide"
                  />
                  <BarcodeIcon />
                </div>
              </div>
            </div>

            {/* 2. بطاقتا بيانات المستلم وبيانات المرسل جنباً إلى جنب */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 text-xs">
              {/* بطاقة بيانات المستلم (يمين) */}
              <div className="bg-white rounded-2xl border border-[#c9d1dd] shadow-[0_4px_14px_rgba(15,23,42,0.06)] overflow-hidden">
                <div className="fin-card-header-silver px-3.5 py-1.5 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="w-6 h-6 rounded-lg bg-gradient-to-b from-[#5ef7e8] to-[#00d2be] border border-[#008e86] text-[#071115] flex items-center justify-center shadow-xs shrink-0">
                      <User className="w-3.5 h-3.5 stroke-[2.3]" />
                    </div>
                    <h3 className="text-[13px] font-black text-[#071115]">بيانات المستلم</h3>
                  </div>
                  <span className="text-[11px] font-bold text-[#4b5563]">
                    الوجهة: <strong className="text-[#071115]">{destinationCity || 'إسطنبول'}</strong>
                  </span>
                </div>

                <div className="p-2 sm:p-2.5 space-y-1.5 bg-[#fafbfd]">
                  {/* اسم المستلم */}
                  <div className="grid grid-cols-[120px_1fr] items-center gap-2">
                    <label className="flex items-center gap-1.5 text-xs font-extrabold text-[#102027] whitespace-nowrap">
                      <User className="w-3.5 h-3.5 text-[#6b7280] shrink-0" />
                      <span>اسم المستلم <span className="text-rose-600">*</span></span>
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

                  {/* رقم هاتف المستلم */}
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

                  {/* عنوان المستلم + مدينة الاستلام */}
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
                        value={destinationCity === 'اسطنبول' ? 'إسطنبول' : destinationCity}
                        onChange={(val) => setDestinationCity(val)}
                        options={INITIAL_PROGRAM_CITIES.map(c => ({ value: c, label: c }))}
                        placeholder="المدينة..."
                        searchPlaceholder="بحث في المدن..."
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* بطاقة بيانات المرسل (يسار) */}
              <div className="bg-white rounded-2xl border border-[#c9d1dd] shadow-[0_4px_14px_rgba(15,23,42,0.06)] overflow-hidden">
                <div className="fin-card-header-silver px-3.5 py-1.5 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="w-6 h-6 rounded-lg bg-gradient-to-b from-[#5ef7e8] to-[#00d2be] border border-[#008e86] text-[#071115] flex items-center justify-center shadow-xs shrink-0">
                      <User className="w-3.5 h-3.5 stroke-[2.3]" />
                    </div>
                    <h3 className="text-[13px] font-black text-[#071115]">بيانات المرسل</h3>
                  </div>
                  <span className="text-[11px] font-bold text-[#4b5563]">
                    المدينة: <strong className="text-[#071115]">{senderCity || 'بغداد'}</strong>
                  </span>
                </div>

                <div className="p-2 sm:p-2.5 space-y-1.5 bg-[#fafbfd]">
                  {/* اسم المرسل */}
                  <div className="grid grid-cols-[120px_1fr] items-center gap-2">
                    <label className="flex items-center gap-1.5 text-xs font-extrabold text-[#102027] whitespace-nowrap">
                      <User className="w-3.5 h-3.5 text-[#6b7280] shrink-0" />
                      <span>اسم المرسل <span className="text-rose-600">*</span></span>
                    </label>
                    <div className="relative w-full" ref={senderDropdownAnchorRef}>
                      <div className="relative flex items-center h-8 bg-white border border-[#bcc7cf] rounded-lg px-2.5 gap-2 shadow-[inset_0_1px_2px_rgba(15,23,42,0.06)] focus-within:border-[#00a89d]">
                        <User className="w-3.5 h-3.5 text-[#9ca3af] shrink-0" />
                        <input
                          type="text"
                          required
                          value={senderName}
                          onChange={(e) => {
                            setSenderName(e.target.value);
                            setSenderSearchQuery(e.target.value);
                            setIsSenderDropdownOpen(true);
                            if (settlementType === 'credit') {
                              setSelectedAccountId('');
                            }
                          }}
                          onFocus={() => {
                            if (settlementType === 'credit') {
                              setIsSenderDropdownOpen(true);
                            }
                          }}
                          placeholder={settlementType === 'credit' ? 'اختر اسم الحساب...' : 'الاسم الثلاثي للمرسل...'}
                          className="fin-raw w-full bg-transparent border-0 outline-none text-xs font-bold text-[#071115] text-right"
                        />
                        {settlementType === 'credit' && (
                          <button
                            type="button"
                            onClick={() => setIsSenderDropdownOpen(!isSenderDropdownOpen)}
                            className="text-[#4b5563] hover:text-[#071115] cursor-pointer shrink-0"
                          >
                            <ChevronDown className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      <PortalDropdown
                        isOpen={settlementType === 'credit' && isSenderDropdownOpen}
                        anchorRef={senderDropdownAnchorRef}
                        onClose={() => setIsSenderDropdownOpen(false)}
                        align="match"
                        minWidth={220}
                        maxWidth={360}
                        maxHeight={220}
                      >
                        <div className="max-h-48 overflow-y-auto divide-y divide-white/10">
                          {filteredCustomerAccounts.length === 0 ? (
                            <div className="p-3 text-xs text-slate-300 text-center">لا توجد حسابات مطابقة</div>
                          ) : (
                            filteredCustomerAccounts.map(acc => (
                              <div
                                key={acc.id}
                                onClick={() => handleSelectAccount(acc)}
                                className="px-3 py-2 hover:bg-white/10 cursor-pointer text-xs font-bold text-white transition-colors"
                              >
                                {acc.name}
                              </div>
                            ))
                          )}
                        </div>
                      </PortalDropdown>
                    </div>
                  </div>

                  {/* رقم هاتف المرسل */}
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

                  {/* عنوان المرسل + مدينة المرسل */}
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

            {/* 3. بطاقة تفاصيل الحوالة الكاملة */}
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
                    <span className="text-[11px] font-bold text-[#4b5563] whitespace-nowrap">عملة القبض:</span>
                    <SearchableSelect
                      className="w-32 shrink-0"
                      triggerClassName="min-h-[28px] h-[28px] px-2.5 py-0.5 bg-white border border-[#b0bcc6] rounded-lg text-[11px] font-bold text-[#071115]"
                      value={settlementCurrency}
                      onChange={(val) => setSettlementCurrency(val as CurrencyCode)}
                      options={[
                        { value: 'IQD', label: 'دينار عراقي' },
                        { value: 'USD', label: 'دولار أمريكي' },
                        { value: 'EUR', label: 'يورو' },
                        { value: 'AED', label: 'درهم إماراتي' },
                        { value: 'TRY', label: 'ليرة تركية' },
                        { value: 'GBP', label: 'باون استرليني' },
                      ]}
                      searchPlaceholder="عملة القبض..."
                    />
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
                {/* الصف الرئيسي ذو الـ 5 حقول أفقية مطابق تماماً للصورة */}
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
                        value={amount}
                        onChange={(e) => setAmount(formatWithCommas(e.target.value))}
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
                        onChange={(val) => {
                          const c = val as CurrencyCode;
                          setCurrency(c);
                          if (c === 'USD') {
                            if (numericAmount === 1500000) setAmount('1,500');
                            if (numericFee === 15000) setFee('10');
                            setFeeCurrency('USD');
                            setSettlementCurrency('IQD');
                          } else if (c === 'IQD') {
                            if (numericAmount === 1500 || numericAmount === 1000) setAmount('1,500,000');
                            if (numericFee === 10) setFee('15,000');
                            setFeeCurrency('IQD');
                            setSettlementCurrency('IQD');
                          }
                        }}
                        options={[
                          { value: 'USD', label: 'USD — دولار أمريكي' },
                          { value: 'IQD', label: 'IQD — دينار عراقي' },
                          { value: 'EUR', label: 'EUR — يورو' },
                          { value: 'AED', label: 'AED — درهم إماراتي' },
                          { value: 'TRY', label: 'TRY — ليرة تركية' },
                          { value: 'GBP', label: 'GBP — باون استرليني' },
                        ]}
                        searchPlaceholder="بحث في العملات..."
                      />
                    </div>
                  </div>

                  {/* 3. سعر الصرف */}
                  <div>
                    <label className="block text-[11px] font-black text-[#102027] mb-1">سعر الصرف</label>
                    <div className={`flex items-center h-9 border border-[#bcc7cf] rounded-xl px-2.5 gap-2 shadow-[inset_0_1px_2px_rgba(15,23,42,0.06)] focus-within:border-[#00a89d] ${
                      currency === settlementCurrency ? 'bg-[#eef1f5]' : 'bg-white'
                    }`}>
                      <ArrowLeftRight className="w-3.5 h-3.5 text-[#6b7280] shrink-0" />
                      <input
                        type="text"
                        disabled={currency === settlementCurrency}
                        value={currency === settlementCurrency ? '1' : exchangeRate}
                        onChange={(e) => setExchangeRate(formatWithCommas(e.target.value))}
                        placeholder="1,520"
                        dir="ltr"
                        className="fin-raw w-full bg-transparent border-0 outline-none text-sm font-mono tabular-nums font-black text-[#071115] text-left disabled:text-[#525b68]"
                      />
                    </div>
                  </div>

                  {/* 4. العمولة + عملة العمولة */}
                  <div>
                    <label className="block text-[11px] font-black text-[#102027] mb-1">العمولة</label>
                    <div className={`flex items-center h-9 border border-[#bcc7cf] rounded-xl overflow-hidden shadow-[inset_0_1px_2px_rgba(15,23,42,0.06)] focus-within:border-[#00a89d] ${
                      commissionType === 'none' ? 'bg-[#eef1f5]' : 'bg-white'
                    }`}>
                      <input
                        type="text"
                        disabled={commissionType === 'none'}
                        value={commissionType === 'none' ? '0' : fee}
                        onChange={(e) => setFee(formatWithCommas(e.target.value))}
                        placeholder="10"
                        dir="ltr"
                        className="fin-raw flex-1 min-w-0 h-full px-2.5 bg-transparent border-0 outline-none text-sm font-mono tabular-nums font-black text-[#071115] text-left disabled:text-[#525b68]"
                      />
                      <button
                        type="button"
                        disabled={commissionType === 'none'}
                        onClick={() => setFeeCurrency((prev) => (prev === 'USD' ? 'IQD' : 'USD'))}
                        title="تبديل عملة العمولة"
                        className="h-full px-2.5 bg-[#eef1f5] hover:bg-[#e1e6ef] border-r border-[#bcc7cf] text-[11px] font-mono font-black text-[#071115] cursor-pointer shrink-0 disabled:opacity-60"
                      >
                        {feeCurrency}
                      </button>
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

                {/* شريط فرعي منظم للوكيل وسبب التحويل والمستندات */}
                <div className="pt-2 border-t border-[#e1e5ed] grid grid-cols-1 md:grid-cols-12 gap-2.5 items-end">
                  {/* الوكيل المسلم */}
                  <div className="md:col-span-3 min-w-0" ref={agentDropdownAnchorRef}>
                    <label className="block text-[11px] font-extrabold text-[#3f4652] mb-1">الوكيل / الجهة المسلمة</label>
                    <div className="relative flex items-center h-8 bg-white border border-[#bcc7cf] rounded-lg px-2.5 gap-1.5">
                      <Building2 className="w-3.5 h-3.5 text-[#008e86] shrink-0" />
                      <input
                        type="text"
                        value={agentName}
                        onChange={(e) => {
                          setAgentName(e.target.value);
                          setAgentSearchQuery(e.target.value);
                        }}
                        onFocus={() => {
                          setIsAgentDropdownOpen(true);
                          setAgentSearchQuery('');
                        }}
                        placeholder="اختر الوكيل..."
                        className="fin-raw w-full bg-transparent border-0 outline-none text-xs font-bold text-[#071115] text-right"
                      />
                      <button
                        type="button"
                        onClick={() => setIsAgentDropdownOpen(!isAgentDropdownOpen)}
                        className="text-[#4b5563] hover:text-[#071115] cursor-pointer shrink-0"
                      >
                        <ChevronDown className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <PortalDropdown
                      isOpen={isAgentDropdownOpen}
                      anchorRef={agentDropdownAnchorRef}
                      onClose={() => setIsAgentDropdownOpen(false)}
                      align="match"
                      minWidth={240}
                      maxWidth={380}
                      maxHeight={240}
                    >
                      <div className="max-h-52 overflow-y-auto divide-y divide-white/10">
                        {filteredBankAccounts.length === 0 ? (
                          <div className="p-3 text-xs text-slate-300 text-center font-bold">لا توجد حسابات بنوك مطابقة</div>
                        ) : (
                          filteredBankAccounts.map(b => (
                            <div
                              key={b.id}
                              onClick={() => handleSelectBank(b)}
                              className={`px-3 py-2 cursor-pointer text-xs transition-colors flex items-center justify-between ${
                                selectedBankId === b.id ? 'bg-[#00d2be] text-[#071115] font-black' : 'text-white hover:bg-white/10'
                              }`}
                            >
                              <div className="font-bold flex items-center gap-1.5">
                                <Building2 className={`w-3.5 h-3.5 shrink-0 ${selectedBankId === b.id ? 'text-[#071115]' : 'text-[#2ee6d5]'}`} />
                                <span>{b.name}</span>
                              </div>
                              {b.code && (
                                <span className={`font-mono text-[10px] px-1.5 py-0.5 rounded font-bold ${
                                  selectedBankId === b.id ? 'bg-[#071115]/15 text-[#071115]' : 'bg-white/15 text-[#2ee6d5]'
                                }`}>
                                  #{b.code}
                                </span>
                              )}
                            </div>
                          ))
                        )}
                      </div>
                    </PortalDropdown>
                  </div>

                  {/* عنوان ورقم الوكيل */}
                  <div className="md:col-span-3 min-w-0">
                    <label className="block text-[11px] font-extrabold text-[#3f4652] mb-1">عنوان وهاتف الوكيل</label>
                    <input
                      type="text"
                      value={agentContact}
                      onChange={(e) => setAgentContact(e.target.value)}
                      placeholder="العنوان، الفرع، الهاتف..."
                      className="w-full min-w-0 h-8 px-2.5 bg-white border border-[#bcc7cf] rounded-lg text-xs font-bold text-[#071115]"
                    />
                  </div>

                  {/* عمولة الوكيل + نوعها */}
                  <div className="md:col-span-3 min-w-0">
                    <label className="block text-[11px] font-extrabold text-[#3f4652] mb-1">عمولة الوكيل</label>
                    <div className="flex items-center gap-1.5 min-w-0">
                      <input
                        type="text"
                        disabled={agentCommissionType === 'none'}
                        value={agentCommissionType === 'none' ? '0' : agentCommission}
                        onChange={(e) => setAgentCommission(formatWithCommas(e.target.value))}
                        placeholder="5,000"
                        dir="ltr"
                        className="flex-1 min-w-0 h-8 px-2.5 bg-white border border-[#bcc7cf] rounded-lg text-xs font-mono tabular-nums font-bold text-left text-[#071115]"
                      />
                      <SearchableSelect
                        className="w-[88px] shrink-0"
                        triggerClassName="min-h-[32px] h-8 px-2 py-0.5 bg-white border border-[#bcc7cf] rounded-lg text-xs font-bold text-[#071115]"
                        value={agentCommissionType}
                        onChange={(val) => setAgentCommissionType(val as CommissionType)}
                        options={[
                          { value: 'collected', label: 'محصلة' },
                          { value: 'on_us', label: 'علينا' },
                          { value: 'none', label: 'بدون' },
                        ]}
                        searchPlaceholder="..."
                      />
                    </div>
                  </div>

                  {/* سبب التحويل */}
                  <div className="md:col-span-3 min-w-0">
                    <label className="block text-[11px] font-extrabold text-[#3f4652] mb-1">سبب التحويل</label>
                    <input
                      type="text"
                      value={transferReason}
                      onChange={(e) => setTransferReason(e.target.value)}
                      placeholder="حوالة تجارية، مصاريف..."
                      className="w-full min-w-0 h-8 px-2.5 bg-white border border-[#bcc7cf] rounded-lg text-xs font-bold text-[#071115]"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* 4. المستندات وهوية المرسل المرتبطة بالحوالة والأرشيف */}
            <TransferDocumentsPanel
              mode="issue"
              variant="modal_trigger"
              transferCode={transferCode}
              clientName={senderName}
              clientPhone={senderPhone}
              clientIdNumber={senderIdNumber}
              stagedDocs={stagedDocs}
              onChangeStagedDocs={setStagedDocs}
              archivedDocs={lastIssuedTx ? lastArchivedDocs : []}
              canAddDocs={canAddTransferDocs}
              canViewSensitiveDocs={canViewSensitiveDocs}
              canDeleteSensitiveDocs={canDeleteSensitiveDocs}
              onIdentityExtracted={(data: ExtractedIdentityData) => {
                if (data.fullName && !senderName.trim()) {
                  setSenderName(data.fullName);
                }
                if (data.idNumber) {
                  setSenderIdNumber(data.idNumber);
                }
              }}
            />

            {/* 5. ملخص ومربع مبلغ التسليم المميّز (مطابق للصورة المرجعية) */}
            <div className="flex flex-col md:flex-row items-center justify-center gap-4">
              <div className="space-y-0.5 text-xs min-w-[220px]">
                <div className="flex items-center justify-between gap-6">
                  <span className="font-bold text-[#4b5563]">مبلغ الحوالة:</span>
                  <span className="font-mono font-black text-[#071115] tabular-nums" dir="ltr">
                    {currency} {formatNum(numericAmount)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-6">
                  <span className="font-bold text-[#4b5563]">سعر الصرف:</span>
                  <span className="font-mono font-bold text-[#071115] tabular-nums" dir="ltr">
                    {settlementCurrency} {formatNum(effectiveRate)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-6">
                  <span className="font-bold text-[#4b5563]">العمولة ({commissionType === 'collected' ? 'محصلة' : commissionType === 'on_us' ? 'علينا' : 'بدون'}):</span>
                  <span className="font-mono font-bold text-[#071115] tabular-nums" dir="ltr">
                    {feeCurrency} {formatNum(numericFee)}
                  </span>
                </div>
              </div>

              <div className="hidden md:block w-px h-10 bg-[#bcc7cf]" />

              <div className="bg-gradient-to-b from-[#e4e8ef] to-[#d6dce6] border border-[#bfc7d4] rounded-2xl px-4 py-1.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.85),0_4px_12px_rgba(15,23,42,0.08)] flex items-center gap-3 min-w-[275px]">
                <BanknoteStackGraphic />
                <div className="flex flex-col text-right">
                  <span className="text-[10.5px] font-black text-[#102027]">
                    مبلغ التسليم ({settlementType === 'cash' ? 'نقداً بالصندوق' : 'قيد على الحساب'})
                  </span>
                  <span className="text-lg sm:text-xl font-black font-mono tabular-nums text-[#071115] tracking-tight leading-tight" dir="ltr">
                    {totalPayableData.currencyCode} {formatNum(totalPayableData.amount)}
                  </span>
                  <span className="text-[10.5px] font-bold text-[#4b5563]">
                    {totalPayableData.currencyText}
                    {senderIdNumber ? ` • هوية المرسل: ${senderIdNumber}` : ''}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* شريط الأزرار السفلية: حفظ، جديد، إلغاء فقط */}
          <div className="fin-footer-bar no-print px-4 py-2.5 flex flex-wrap items-center justify-start gap-2.5 shrink-0">
            <button
              type="submit"
              data-enter-submit="true"
              disabled={editingTx ? !canEditTransfer : !canCreateTransfer}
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
        <div className="flex flex-col flex-1 min-h-0">
          <div className={`p-3.5 sm:p-4 space-y-3 bg-[#e5ebef] overflow-y-auto flex flex-col flex-1 min-h-0`}>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 shrink-0">
              <div className="fin-panel p-3">
                <span className="text-[11px] text-[#4b5563] font-bold block">إجمالي الحوالات الصادرة اليوم</span>
                <span className="text-lg font-black text-[#071115] font-mono mt-0.5 block">{dailyHistoryTotals.count}</span>
              </div>
              <div className="fin-total-dark p-3">
                <span className="text-[11px] text-slate-300 font-bold block">مجموع المبالغ ($ دولار)</span>
                <span className="text-lg font-black text-[#2ee6d5] font-mono mt-0.5 block">
                  ${dailyHistoryTotals.totalUSD.toLocaleString()}
                </span>
              </div>
              <div className="fin-total-gold p-3">
                <span className="text-[11px] text-[#071115] font-extrabold block">مجموع المبالغ (د.ع عراقي)</span>
                <span className="text-lg font-black text-[#071115] font-mono mt-0.5 block">
                  {dailyHistoryTotals.totalIQD.toLocaleString()} د.ع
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
                    placeholder="بحث في حوالات اليوم الصادرة برقم الحوالة، المستلم، المرسل، الوكيل..."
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

            <div className="fin-panel overflow-hidden flex flex-col min-h-[320px]">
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
                      <th className="py-2.5 px-3">الجهة / الوكيل</th>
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
                          <p className="text-[11px] text-[#4b5563] mt-1">تظهر هنا الحوالات الصادرة المنفذة اليوم فقط (يوم بيومه)</p>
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
                            onDoubleClick={() => onViewReceipt(item)}
                          >
                            <td className="py-2.5 px-3 font-mono font-bold text-[#071115]">#{item.code}</td>
                            <td className="py-2.5 px-3 font-mono text-[#4b5563] text-[11px]">
                              {item.createdAt ? new Date(item.createdAt).toLocaleTimeString('ar-IQ', { hour: '2-digit', minute: '2-digit' }) : '—'}
                            </td>
                            <td className="py-2.5 px-3">
                              <span className="font-bold text-[#071115]">{item.receiverName}</span>
                              {item.receiverPhone && (
                                <span className="block text-[10px] text-[#4b5563] font-mono">{item.receiverPhone}</span>
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-[#3f4652]">{item.senderName || '—'}</td>
                            <td className="py-2.5 px-3 font-mono font-black text-[#071115]">
                              {item.amount.toLocaleString()} {item.currency === 'USD' ? '$' : 'د.ع'}
                            </td>
                            <td className="py-2.5 px-3 font-mono text-emerald-700 font-bold">
                              {(item.fee ?? item.commission) ? `${(item.fee ?? item.commission ?? 0).toLocaleString()} ${item.currency === 'USD' ? '$' : 'د.ع'}` : '0'}
                            </td>
                            <td className="py-2.5 px-3 text-[#3f4652]">{item.agentName || item.destinationCity || '—'}</td>
                            <td className="py-2.5 px-3 font-mono font-bold text-[#071115] bg-[#e6faf7]">{item.otpCode || '—'}</td>
                            <td className="py-2.5 px-3">
                              {item.status === 'completed' ? (
                                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                                  <CheckCircle className="w-3 h-3" />
                                  تم التسليم
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#071115] bg-[#fef3c7] px-2 py-0.5 rounded-full border border-[#008e86]">
                                  <Clock className="w-3 h-3" />
                                  جاهزة للصرف
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-center">
                              <div className="inline-flex items-center gap-1.5">
                                {canEditTransfer && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      loadTransactionIntoForm(item);
                                    }}
                                    title="أصل الحركة — فتح في نموذج الإرسال للتعديل"
                                    className="fin-btn-dark px-2 py-1 rounded-lg cursor-pointer inline-flex items-center gap-1 text-[11px] text-[#2ee6d5] border border-[#00d2be]/50"
                                  >
                                    <FileEdit className="w-3 h-3" />
                                    <span>أصل الحركة</span>
                                  </button>
                                )}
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
