export type TransactionType =
  | 'transfer'
  | 'exchange'
  | 'receipt'
  | 'payment'
  | 'outgoing_transfer'
  | 'bank_deposit'
  | 'journal_entry'
  | 'accounting_entry'
  | 'currency_exchange'
  | 'network_outgoing'
  | 'network_incoming';

export type TransactionStatus = 'pending' | 'completed' | 'cancelled';
export type CommissionType = 'earned' | 'paid' | 'none';
export type AccountType = 'client' | 'supplier' | 'bank' | 'cash' | 'expense' | 'revenue' | 'system';

export interface JournalLine {
  accountId: string;
  accountName: string;
  debit: number;
  credit: number;
  currency?: string;
  description?: string;
}

export interface Transaction {
  id: string;
  type: TransactionType;
  amount: number;
  currency: string;
  toCurrency?: string;
  toAmount?: number;
  exchangeRate?: number;
  recipient?: string;
  senderName?: string;
  beneficiaryName?: string;
  accountId?: string;
  accountName?: string;
  toAccountId?: string;
  toAccountName?: string;
  bankName?: string;
  receivingCity?: string;
  commissionType?: CommissionType;
  commissionAmount?: number;
  commissionAccountId?: string;
  journalLines?: JournalLine[];
  entryNumber?: number;
  notes?: string;
  isClosingEntry?: boolean;
  dueDate?: string;
  transferId?: string;
  transferNumber?: string;
  transferOtp?: string;
  status: TransactionStatus;
  createdAt: string;
  updatedAt?: string;
}

export interface CurrencyBalance {
  [currency: string]: number;
}

export interface Account {
  id: string;
  name: string;
  type: AccountType;
  systemType?:
    | 'commission_earned'
    | 'commission_paid'
    | 'exchange_diff'
    | 'cash_box'
    | 'currency_trading'
    | 'pending_outgoing';
  currency: string;
  currencies?: string[];
  balance: number;
  balances?: CurrencyBalance;
  address?: string;
  phone?: string;
  accountNumber?: string;
  isLocked?: boolean;
  isEssential?: boolean;
  createdAt: string;
}

export interface Commission {
  id: string;
  type: 'earned' | 'paid';
  amount: number;
  currency: string;
  description: string;
  accountId?: string;
  accountName?: string;
  commissionAccountId?: string;
  transactionId?: string;
  status: 'pending' | 'completed';
  createdAt: string;
}

export interface CommissionTier {
  minAmount: number;
  maxAmount: number;
  commission: number;
  commissionCurrency: string;
}

export interface Agent {
  id: string;
  name: string;
  peerId: string;
  phone?: string;
  city?: string;
  notes?: string;
  commissionTiers: CommissionTier[];
  createdAt: string;
}

export interface PeerPairRequest {
  id: string;
  fromPeerId: string;
  fromOfficeName: string;
  toPeerId: string;
  status: string;
  createdAt: string;
}

export interface PeerTransfer {
  id: string;
  fromPeerId: string;
  toPeerId: string;
  fromOfficeName: string;
  senderName: string;
  beneficiaryName: string;
  beneficiaryPhone?: string;
  receivingCity?: string;
  amount: number;
  currency: string;
  transferNumber: string;
  otp?: string | null;
  notes?: string;
  status: string;
  createdAt: string;
}

export interface AppNotification {
  id: string;
  title: string;
  body: string;
  source: 'local' | 'server';
  read?: boolean;
  createdAt: string;
}

export interface CurrencyMeta {
  code: string;
  name: string;
  symbol: string;
  countryCode: string;
}

export const CURRENCIES: CurrencyMeta[] = [
  { code: 'IQD', name: 'دينار عراقي', symbol: 'د.ع', countryCode: 'iq' },
  { code: 'USD', name: 'دولار أمريكي', symbol: '$', countryCode: 'us' },
  { code: 'EUR', name: 'يورو', symbol: '€', countryCode: 'eu' },
  { code: 'GBP', name: 'جنيه إسترليني', symbol: '£', countryCode: 'gb' },
  { code: 'SAR', name: 'ريال سعودي', symbol: '﷼', countryCode: 'sa' },
  { code: 'AED', name: 'درهم إماراتي', symbol: 'د.إ', countryCode: 'ae' },
  { code: 'KWD', name: 'دينار كويتي', symbol: 'د.ك', countryCode: 'kw' },
  { code: 'JOD', name: 'دينار أردني', symbol: 'د.أ', countryCode: 'jo' },
  { code: 'EGP', name: 'جنيه مصري', symbol: 'ج.م', countryCode: 'eg' },
  { code: 'TRY', name: 'ليرة تركية', symbol: '₺', countryCode: 'tr' },
  { code: 'BHD', name: 'دينار بحريني', symbol: 'د.ب', countryCode: 'bh' },
  { code: 'OMR', name: 'ريال عماني', symbol: 'ر.ع', countryCode: 'om' },
  { code: 'QAR', name: 'ريال قطري', symbol: 'ر.ق', countryCode: 'qa' },
  { code: 'LBP', name: 'ليرة لبنانية', symbol: 'ل.ل', countryCode: 'lb' },
  { code: 'SYP', name: 'ليرة سورية', symbol: 'ل.س', countryCode: 'sy' },
  { code: 'YER', name: 'ريال يمني', symbol: 'ر.ي', countryCode: 'ye' },
  { code: 'LYD', name: 'دينار ليبي', symbol: 'د.ل', countryCode: 'ly' },
  { code: 'TND', name: 'دينار تونسي', symbol: 'د.ت', countryCode: 'tn' },
  { code: 'DZD', name: 'دينار جزائري', symbol: 'د.ج', countryCode: 'dz' },
  { code: 'MAD', name: 'درهم مغربي', symbol: 'د.م', countryCode: 'ma' },
  { code: 'SDG', name: 'جنيه سوداني', symbol: 'ج.س', countryCode: 'sd' },
  { code: 'IRR', name: 'ريال إيراني', symbol: '﷼', countryCode: 'ir' },
  { code: 'CHF', name: 'فرنك سويسري', symbol: 'Fr', countryCode: 'ch' },
  { code: 'SEK', name: 'كرون سويدي', symbol: 'kr', countryCode: 'se' },
  { code: 'NOK', name: 'كرون نرويجي', symbol: 'kr', countryCode: 'no' },
  { code: 'RUB', name: 'روبل روسي', symbol: '₽', countryCode: 'ru' },
  { code: 'JPY', name: 'ين ياباني', symbol: '¥', countryCode: 'jp' },
  { code: 'CNY', name: 'يوان صيني', symbol: '¥', countryCode: 'cn' },
  { code: 'INR', name: 'روبية هندية', symbol: '₹', countryCode: 'in' },
  { code: 'PKR', name: 'روبية باكستانية', symbol: '₨', countryCode: 'pk' },
  { code: 'CAD', name: 'دولار كندي', symbol: 'C$', countryCode: 'ca' },
  { code: 'AUD', name: 'دولار أسترالي', symbol: 'A$', countryCode: 'au' },
];

export const ACCOUNT_TYPES = [
  { code: 'client' as const, name: 'عميل' },
  { code: 'supplier' as const, name: 'مورد' },
  { code: 'bank' as const, name: 'بنك' },
  { code: 'cash' as const, name: 'صندوق' },
  { code: 'expense' as const, name: 'مصاريف' },
  { code: 'revenue' as const, name: 'إيرادات' },
];

export const SYSTEM_ACCOUNTS = [
  { id: 'sys_commission_earned', name: 'عمولات محققة', type: 'system' as const, systemType: 'commission_earned' as const },
  { id: 'sys_commission_paid', name: 'عمولات مدفوعة', type: 'system' as const, systemType: 'commission_paid' as const },
  { id: 'sys_exchange_diff', name: 'فروقات صرف العملات', type: 'system' as const, systemType: 'exchange_diff' as const },
  { id: 'sys_currency_trading', name: 'بيع و شراء العملات', type: 'system' as const, systemType: 'currency_trading' as const },
  { id: 'sys_cash_box', name: 'الصندوق الرئيسي', type: 'system' as const, systemType: 'cash_box' as const },
  { id: 'sys_pending_outgoing', name: 'حوالات صادرة لم تُسلَّم', type: 'system' as const, systemType: 'pending_outgoing' as const },
];

export const COMMISSION_TYPES = [
  { code: 'earned' as const, name: 'محصلة (لنا)' },
  { code: 'paid' as const, name: 'علينا' },
  { code: 'none' as const, name: 'بدون عمولة' },
];

export const EXCHANGE_RATES: Record<string, Record<string, number>> = {
  USD: { EUR: 0.92, GBP: 0.79, SAR: 3.75, AED: 3.67, KWD: 0.31, IQD: 1310, JOD: 0.71, EGP: 30.9, TRY: 32.5 },
  EUR: { USD: 1.09, GBP: 0.86, SAR: 4.08, AED: 4.0, KWD: 0.34, IQD: 1428, JOD: 0.77, EGP: 33.7, TRY: 35.4 },
  GBP: { USD: 1.27, EUR: 1.16, SAR: 4.76, AED: 4.66, KWD: 0.39, IQD: 1663, JOD: 0.9, EGP: 39.2, TRY: 41.2 },
  IQD: { USD: 0.00076, EUR: 0.0007, GBP: 0.0006, SAR: 0.0029, AED: 0.0028, KWD: 0.00024, JOD: 0.00054, EGP: 0.024, TRY: 0.025 },
  SAR: { USD: 0.27, EUR: 0.25, GBP: 0.21, AED: 0.98, KWD: 0.08, IQD: 349, JOD: 0.19, EGP: 8.24, TRY: 8.67 },
  AED: { USD: 0.27, EUR: 0.25, GBP: 0.21, SAR: 1.02, KWD: 0.08, IQD: 357, JOD: 0.19, EGP: 8.42, TRY: 8.86 },
  TRY: { USD: 0.031, EUR: 0.028, GBP: 0.024, SAR: 0.12, AED: 0.11, KWD: 0.0095, IQD: 40.3, JOD: 0.022, EGP: 0.95 },
};

export function getCurrencyCountryCode(code: string): string {
  return CURRENCIES.find((c) => c.code === code)?.countryCode || '';
}

export function getFlagUrl(countryCode: string, size = 24): string {
  return `https://flagcdn.com/w${size}/${countryCode}.png`;
}

export function getCurrencySymbol(code: string): string {
  return CURRENCIES.find((c) => c.code === code)?.symbol || code;
}

export function formatCurrency(amount: number, currency: string): string {
  const symbol = getCurrencySymbol(currency);
  const safe = Number.isFinite(amount) ? amount : 0;
  const hasDecimals = Math.abs(safe % 1) > 0.0001;
  const formatted = safe.toLocaleString('en-US', {
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: 2,
  });
  return `${formatted} ${symbol}`;
}

export function formatAmountInput(text: string): string {
  const cleaned = text.replace(/[^0-9.]/g, '');
  const parts = cleaned.split('.');
  const intPart = parts[0] || '';
  const formatted = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  if (parts.length > 1) return `${formatted}.${parts[1].slice(0, 4)}`;
  return formatted;
}

export function parseAmountInput(text: string): number {
  const n = Number(String(text || '').replace(/,/g, '').trim());
  return Number.isFinite(n) ? n : 0;
}

export function getExchangeRate(from: string, to: string): number {
  if (from === to) return 1;
  return EXCHANGE_RATES[from]?.[to] || 1;
}

export function getAccountTypeName(type: string, systemType?: string): string {
  if (type === 'system') {
    switch (systemType) {
      case 'commission_earned': return 'عمولات محققة';
      case 'commission_paid': return 'عمولات مدفوعة';
      case 'exchange_diff': return 'فروقات صرف';
      case 'cash_box': return 'الصندوق الرئيسي';
      case 'currency_trading': return 'بيع وشراء العملات';
      case 'pending_outgoing': return 'حوالات صادرة معلقة';
      default: return 'حساب نظام';
    }
  }
  return ACCOUNT_TYPES.find((t) => t.code === type)?.name || type;
}

export function getTransactionTypeName(type: TransactionType): string {
  switch (type) {
    case 'transfer': return 'حوالة واردة';
    case 'outgoing_transfer': return 'حوالة صادرة';
    case 'bank_deposit': return 'إيداع بنكي';
    case 'journal_entry': return 'قيد مزدوج';
    case 'accounting_entry': return 'قيد محاسبي';
    case 'receipt': return 'إيداع';
    case 'payment': return 'سحب';
    case 'exchange': return 'صرف عملات';
    case 'currency_exchange': return 'بيع/شراء عملات';
    case 'network_outgoing': return 'حوالة شبكة صادرة';
    case 'network_incoming': return 'حوالة شبكة واردة';
    default: return 'معاملة';
  }
}

export function getTransactionStatusName(status: TransactionStatus): string {
  switch (status) {
    case 'pending': return 'معلق';
    case 'completed': return 'مكتمل';
    case 'cancelled': return 'ملغي';
    default: return status;
  }
}

export function formatShortDate(iso: string): string {
  try {
    return new Date(iso).toLocaleString('ar-IQ', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}
