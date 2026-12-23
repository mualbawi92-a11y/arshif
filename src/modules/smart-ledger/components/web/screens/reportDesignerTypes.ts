import { AccountItem, CurrencyRate, TransactionRecord } from '../../../types';

export type ReportDataSourceKey =
  | 'account_statement'
  | 'trial_balance'
  | 'issue_transfers'
  | 'payout_transfers'
  | 'unpaid_incoming'
  | 'transfers'
  | 'exchange'
  | 'cash_flow'
  | 'deposits_journal'
  | 'commissions_expenses'
  | 'cash_boxes'
  | 'clients'
  | 'agents'
  | 'temporary_accounts'
  | 'accounts'
  | 'currencies';

export type ColumnAlign = 'right' | 'center' | 'left';
export type ColumnFormat = 'text' | 'number' | 'decimal' | 'date';
export type ColumnAggregate = 'none' | 'sum' | 'count' | 'avg';
export type PaperOrientation = 'landscape' | 'portrait';
export type PaperSize = 'A4' | 'A5' | 'Letter';
export type DensityMode = 'compact' | 'normal' | 'comfortable';

export interface ReportColumnConfig {
  id: string;
  field: string;
  label: string;
  visible: boolean;
  width: number;
  align: ColumnAlign;
  format: ColumnFormat;
  aggregate: ColumnAggregate;
  isCustom?: boolean;
  customValue?: string;
}

export interface ReportThemePreset {
  id: string;
  name: string;
  bannerBg: string;
  bannerText: string;
  accentBg: string;
  accentText: string;
  headerBg: string;
  headerText: string;
  zebraBg: string;
  borderColor: string;
  footerBg: string;
}

export interface ReportTemplateConfig {
  version: number;
  title: string;
  subtitle: string;
  dataSource: ReportDataSourceKey;
  orientation: PaperOrientation;
  paperSize: PaperSize;
  fontSize: number;
  density: DensityMode;
  showCompanyHeader: boolean;
  showCompanyLogo: boolean;
  showPrintDate: boolean;
  showPrintedBy: boolean;
  showRowNumbers: boolean;
  showTotalsRow: boolean;
  showZebra: boolean;
  showBorders: boolean;
  showSignatures: boolean;
  signatureLabels: [string, string, string];
  headerNote: string;
  footerNote: string;
  themeId: string;
  headerBg: string;
  headerText: string;
  accentBg: string;
  accentText: string;
  bannerBg: string;
  bannerText: string;
  zebraBg: string;
  borderColor: string;
  footerBg: string;
  columns: ReportColumnConfig[];
  // Filters & sorting
  selectedAccountId: string; // Used for account_statement
  balanceFilter: 'all' | 'creditor_only' | 'debtor_only'; // Used for trial_balance
  statusFilter: string;
  currencyFilter: string;
  accountTypeFilter: string;
  dateFrom: string;
  dateTo: string;
  sortField: string;
  sortDir: 'asc' | 'desc';
  rowLimit: number;
}

export interface FieldDefinition {
  field: string;
  label: string;
  defaultWidth: number;
  align: ColumnAlign;
  format: ColumnFormat;
  aggregate: ColumnAggregate;
  defaultVisible: boolean;
}

export const REPORT_THEME_PRESETS: ReportThemePreset[] = [
  {
    id: 'fin_charcoal_gold',
    name: 'فحمي وذهبي (ثيم البرنامج)',
    bannerBg: '#0f1a21',
    bannerText: '#ffffff',
    accentBg: '#00d2be',
    accentText: '#071115',
    headerBg: '#252a34',
    headerText: '#2ee6d5',
    zebraBg: '#f8fafc',
    borderColor: '#cbd5e1',
    footerBg: '#eef2f6',
  },
  {
    id: 'navy_silver',
    name: 'كحلي رسمي وفضي',
    bannerBg: '#0f2942',
    bannerText: '#ffffff',
    accentBg: '#e2e8f0',
    accentText: '#0f2942',
    headerBg: '#1e3a5f',
    headerText: '#ffffff',
    zebraBg: '#f4f7fb',
    borderColor: '#b9c8d8',
    footerBg: '#e8eef5',
  },
  {
    id: 'emerald_exec',
    name: 'أخضر مصرفي أنيق',
    bannerBg: '#0d3b2e',
    bannerText: '#ffffff',
    accentBg: '#d1fae5',
    accentText: '#064e3b',
    headerBg: '#14532d',
    headerText: '#fef3c7',
    zebraBg: '#f2fbf6',
    borderColor: '#b7d4c4',
    footerBg: '#e6f4ec',
  },
  {
    id: 'classic_print',
    name: 'كلاسيكي للطباعة الاقتصادية',
    bannerBg: '#ffffff',
    bannerText: '#111827',
    accentBg: '#f3f4f6',
    accentText: '#111827',
    headerBg: '#e5e7eb',
    headerText: '#111827',
    zebraBg: '#f9fafb',
    borderColor: '#9ca3af',
    footerBg: '#f3f4f6',
  },
  {
    id: 'royal_slate',
    name: 'رمادي صخري حديث',
    bannerBg: '#334155',
    bannerText: '#ffffff',
    accentBg: '#f1f5f9',
    accentText: '#1e293b',
    headerBg: '#475569',
    headerText: '#f8fafc',
    zebraBg: '#f8fafc',
    borderColor: '#cbd5e1',
    footerBg: '#e2e8f0',
  },
];

const TRANSFER_FIELDS: FieldDefinition[] = [
  { field: 'code', label: 'رقم الحوالة', defaultWidth: 11, align: 'center', format: 'text', aggregate: 'count', defaultVisible: true },
  { field: 'createdAt', label: 'التاريخ', defaultWidth: 12, align: 'center', format: 'date', aggregate: 'none', defaultVisible: true },
  { field: 'completedAt', label: 'تاريخ التسليم', defaultWidth: 12, align: 'center', format: 'date', aggregate: 'none', defaultVisible: false },
  { field: 'senderName', label: 'المرسل', defaultWidth: 15, align: 'right', format: 'text', aggregate: 'none', defaultVisible: true },
  { field: 'senderPhone', label: 'هاتف المرسل', defaultWidth: 11, align: 'center', format: 'text', aggregate: 'none', defaultVisible: false },
  { field: 'receiverName', label: 'المستلم', defaultWidth: 15, align: 'right', format: 'text', aggregate: 'none', defaultVisible: true },
  { field: 'receiverPhone', label: 'هاتف المستلم', defaultWidth: 11, align: 'center', format: 'text', aggregate: 'none', defaultVisible: false },
  { field: 'originCity', label: 'من مدينة', defaultWidth: 10, align: 'center', format: 'text', aggregate: 'none', defaultVisible: false },
  { field: 'destinationCity', label: 'إلى مدينة', defaultWidth: 10, align: 'center', format: 'text', aggregate: 'none', defaultVisible: true },
  { field: 'agentDisplayName', label: 'الوكيل', defaultWidth: 14, align: 'right', format: 'text', aggregate: 'none', defaultVisible: true },
  { field: 'amount', label: 'المبلغ', defaultWidth: 12, align: 'center', format: 'number', aggregate: 'sum', defaultVisible: true },
  { field: 'fee', label: 'العمولة', defaultWidth: 9, align: 'center', format: 'number', aggregate: 'sum', defaultVisible: false },
  { field: 'commissionTypeLabel', label: 'نوع العمولة', defaultWidth: 9, align: 'center', format: 'text', aggregate: 'none', defaultVisible: false },
  { field: 'settlementTypeLabel', label: 'التسوية', defaultWidth: 8, align: 'center', format: 'text', aggregate: 'none', defaultVisible: false },
  { field: 'currency', label: 'العملة', defaultWidth: 7, align: 'center', format: 'text', aggregate: 'none', defaultVisible: true },
  { field: 'statusLabel', label: 'الحالة', defaultWidth: 10, align: 'center', format: 'text', aggregate: 'none', defaultVisible: true },
  { field: 'receiverIdNumber', label: 'هوية المستلم', defaultWidth: 11, align: 'center', format: 'text', aggregate: 'none', defaultVisible: false },
  { field: 'payoutMethodLabel', label: 'طريقة التسليم', defaultWidth: 11, align: 'center', format: 'text', aggregate: 'none', defaultVisible: false },
  { field: 'payoutBy', label: 'سلّمها', defaultWidth: 11, align: 'center', format: 'text', aggregate: 'none', defaultVisible: false },
  { field: 'createdBy', label: 'أصدرها', defaultWidth: 11, align: 'center', format: 'text', aggregate: 'none', defaultVisible: false },
  { field: 'notes', label: 'الملاحظات', defaultWidth: 16, align: 'right', format: 'text', aggregate: 'none', defaultVisible: false },
];

const ACCOUNT_FIELDS: FieldDefinition[] = [
  { field: 'code', label: 'الرمز', defaultWidth: 8, align: 'center', format: 'text', aggregate: 'count', defaultVisible: true },
  { field: 'name', label: 'اسم الحساب', defaultWidth: 24, align: 'right', format: 'text', aggregate: 'none', defaultVisible: true },
  { field: 'typeLabel', label: 'نوع الحساب', defaultWidth: 14, align: 'center', format: 'text', aggregate: 'none', defaultVisible: true },
  { field: 'phone', label: 'الهاتف', defaultWidth: 13, align: 'center', format: 'text', aggregate: 'none', defaultVisible: true },
  { field: 'city', label: 'المدينة', defaultWidth: 12, align: 'center', format: 'text', aggregate: 'none', defaultVisible: true },
  { field: 'balanceIQD', label: 'الرصيد (د.ع)', defaultWidth: 15, align: 'center', format: 'number', aggregate: 'sum', defaultVisible: true },
  { field: 'balanceUSD', label: 'الرصيد ($)', defaultWidth: 14, align: 'center', format: 'decimal', aggregate: 'sum', defaultVisible: true },
  { field: 'address', label: 'العنوان', defaultWidth: 18, align: 'right', format: 'text', aggregate: 'none', defaultVisible: false },
  { field: 'notes', label: 'ملاحظات', defaultWidth: 16, align: 'right', format: 'text', aggregate: 'none', defaultVisible: false },
];

export const DATA_SOURCE_META: Record<
  ReportDataSourceKey,
  { label: string; shortLabel: string; group: string; fields: FieldDefinition[] }
> = {
  account_statement: {
    label: 'كشف الحساب التفصيلي',
    shortLabel: 'كشف الحساب',
    group: 'محاسبة وتقارير',
    fields: [
      { field: 'date', label: 'التاريخ', defaultWidth: 12, align: 'center', format: 'date', aggregate: 'none', defaultVisible: true },
      { field: 'code', label: 'رقم السند', defaultWidth: 10, align: 'center', format: 'text', aggregate: 'count', defaultVisible: true },
      { field: 'activityType', label: 'نوع الحركة', defaultWidth: 15, align: 'center', format: 'text', aggregate: 'none', defaultVisible: true },
      { field: 'details', label: 'البيان / التفاصيل', defaultWidth: 24, align: 'right', format: 'text', aggregate: 'none', defaultVisible: true },
      { field: 'currency', label: 'العملة', defaultWidth: 7, align: 'center', format: 'text', aggregate: 'none', defaultVisible: true },
      { field: 'debit', label: 'مدين (عليه)', defaultWidth: 12, align: 'center', format: 'decimal', aggregate: 'sum', defaultVisible: true },
      { field: 'credit', label: 'دائن (له)', defaultWidth: 12, align: 'center', format: 'decimal', aggregate: 'sum', defaultVisible: true },
      { field: 'runningBalance', label: 'الرصيد التراكمي', defaultWidth: 13, align: 'center', format: 'decimal', aggregate: 'none', defaultVisible: true },
      { field: 'balanceSide', label: 'حالة الرصيد', defaultWidth: 8, align: 'center', format: 'text', aggregate: 'none', defaultVisible: true },
      { field: 'notes', label: 'ملاحظات', defaultWidth: 14, align: 'right', format: 'text', aggregate: 'none', defaultVisible: false },
    ],
  },
  trial_balance: {
    label: 'ميزان المراجعة',
    shortLabel: 'ميزان المراجعة',
    group: 'محاسبة وتقارير',
    fields: [
      { field: 'code', label: 'الرمز', defaultWidth: 8, align: 'center', format: 'text', aggregate: 'count', defaultVisible: true },
      { field: 'name', label: 'اسم الحساب', defaultWidth: 24, align: 'right', format: 'text', aggregate: 'none', defaultVisible: true },
      { field: 'typeLabel', label: 'النوع', defaultWidth: 13, align: 'center', format: 'text', aggregate: 'none', defaultVisible: true },
      { field: 'city', label: 'المدينة', defaultWidth: 10, align: 'center', format: 'text', aggregate: 'none', defaultVisible: false },
      { field: 'totalDebitSum', label: 'إجمالي مدين', defaultWidth: 13, align: 'center', format: 'decimal', aggregate: 'sum', defaultVisible: true },
      { field: 'totalCreditSum', label: 'إجمالي دائن', defaultWidth: 13, align: 'center', format: 'decimal', aggregate: 'sum', defaultVisible: true },
      { field: 'debitBalance', label: 'رصيد مدين (عليه)', defaultWidth: 14, align: 'center', format: 'decimal', aggregate: 'sum', defaultVisible: true },
      { field: 'creditBalance', label: 'رصيد دائن (له)', defaultWidth: 14, align: 'center', format: 'decimal', aggregate: 'sum', defaultVisible: true },
      { field: 'balanceSide', label: 'الحالة', defaultWidth: 8, align: 'center', format: 'text', aggregate: 'none', defaultVisible: true },
    ],
  },
  issue_transfers: {
    label: 'إصدار حوالة (سندات الصادر)',
    shortLabel: 'إصدار حوالة',
    group: 'الحوالات',
    fields: TRANSFER_FIELDS.map((f) =>
      f.field === 'fee' || f.field === 'commissionTypeLabel' || f.field === 'settlementTypeLabel' || f.field === 'createdBy'
        ? { ...f, defaultVisible: true }
        : f.field === 'completedAt' || f.field === 'receiverIdNumber' || f.field === 'payoutBy'
        ? { ...f, defaultVisible: false }
        : f
    ),
  },
  payout_transfers: {
    label: 'تسليم حوالة (سندات التسليم)',
    shortLabel: 'تسليم حوالة',
    group: 'الحوالات',
    fields: TRANSFER_FIELDS.map((f) =>
      f.field === 'completedAt' || f.field === 'receiverIdNumber' || f.field === 'payoutMethodLabel' || f.field === 'payoutBy'
        ? { ...f, defaultVisible: true }
        : f.field === 'originCity' || f.field === 'fee' || f.field === 'settlementTypeLabel'
        ? { ...f, defaultVisible: false }
        : f
    ),
  },
  unpaid_incoming: {
    label: 'حوالات واردة لم تسلم',
    shortLabel: 'لم تسلم',
    group: 'الحوالات',
    fields: TRANSFER_FIELDS.map((f) =>
      f.field === 'senderPhone' || f.field === 'receiverPhone'
        ? { ...f, defaultVisible: true }
        : f
    ),
  },
  transfers: {
    label: 'سجل الحوالات الشامل',
    shortLabel: 'الحوالات',
    group: 'الحوالات',
    fields: TRANSFER_FIELDS,
  },
  exchange: {
    label: 'الصرف وتبديل العملات',
    shortLabel: 'المصارفة',
    group: 'العمليات المالية',
    fields: [
      { field: 'code', label: 'رقم السند', defaultWidth: 10, align: 'center', format: 'text', aggregate: 'count', defaultVisible: true },
      { field: 'createdAt', label: 'التاريخ', defaultWidth: 13, align: 'center', format: 'date', aggregate: 'none', defaultVisible: true },
      { field: 'exchangeOpLabel', label: 'نوع العملية', defaultWidth: 10, align: 'center', format: 'text', aggregate: 'none', defaultVisible: true },
      { field: 'accountLabel', label: 'الحساب / العميل', defaultWidth: 16, align: 'right', format: 'text', aggregate: 'none', defaultVisible: true },
      { field: 'amount', label: 'المبلغ الأساسي', defaultWidth: 12, align: 'center', format: 'decimal', aggregate: 'sum', defaultVisible: true },
      { field: 'currency', label: 'العملة', defaultWidth: 7, align: 'center', format: 'text', aggregate: 'none', defaultVisible: true },
      { field: 'exchangeRate', label: 'سعر الصرف', defaultWidth: 10, align: 'center', format: 'decimal', aggregate: 'none', defaultVisible: true },
      { field: 'targetAmount', label: 'المبلغ المقابل', defaultWidth: 13, align: 'center', format: 'decimal', aggregate: 'sum', defaultVisible: true },
      { field: 'targetCurrency', label: 'العملة المقابلة', defaultWidth: 8, align: 'center', format: 'text', aggregate: 'none', defaultVisible: true },
      { field: 'settlementLabel', label: 'التسوية', defaultWidth: 9, align: 'center', format: 'text', aggregate: 'none', defaultVisible: true },
      { field: 'cashBoxName', label: 'الصندوق', defaultWidth: 12, align: 'center', format: 'text', aggregate: 'none', defaultVisible: false },
      { field: 'notes', label: 'ملاحظات', defaultWidth: 14, align: 'right', format: 'text', aggregate: 'none', defaultVisible: false },
    ],
  },
  cash_flow: {
    label: 'المقبوضات والمدفوعات النقدية',
    shortLabel: 'القبض والصرف',
    group: 'العمليات المالية',
    fields: [
      { field: 'code', label: 'رقم السند', defaultWidth: 10, align: 'center', format: 'text', aggregate: 'count', defaultVisible: true },
      { field: 'createdAt', label: 'التاريخ', defaultWidth: 13, align: 'center', format: 'date', aggregate: 'none', defaultVisible: true },
      { field: 'voucherTypeLabel', label: 'نوع السند', defaultWidth: 14, align: 'center', format: 'text', aggregate: 'none', defaultVisible: true },
      { field: 'partyName', label: 'العميل / الجهة', defaultWidth: 19, align: 'right', format: 'text', aggregate: 'none', defaultVisible: true },
      { field: 'cashBoxName', label: 'الصندوق', defaultWidth: 13, align: 'center', format: 'text', aggregate: 'none', defaultVisible: true },
      { field: 'amount', label: 'المبلغ', defaultWidth: 13, align: 'center', format: 'decimal', aggregate: 'sum', defaultVisible: true },
      { field: 'currency', label: 'العملة', defaultWidth: 7, align: 'center', format: 'text', aggregate: 'none', defaultVisible: true },
      { field: 'createdBy', label: 'المستخدم', defaultWidth: 11, align: 'center', format: 'text', aggregate: 'none', defaultVisible: true },
      { field: 'notes', label: 'البيان / ملاحظات', defaultWidth: 18, align: 'right', format: 'text', aggregate: 'none', defaultVisible: true },
    ],
  },
  deposits_journal: {
    label: 'الإيداعات والقيود المحاسبية',
    shortLabel: 'القيود والإيداعات',
    group: 'العمليات المالية',
    fields: [
      { field: 'code', label: 'رقم القيد', defaultWidth: 10, align: 'center', format: 'text', aggregate: 'count', defaultVisible: true },
      { field: 'createdAt', label: 'التاريخ', defaultWidth: 13, align: 'center', format: 'date', aggregate: 'none', defaultVisible: true },
      { field: 'titleAr', label: 'نوع القيد', defaultWidth: 16, align: 'center', format: 'text', aggregate: 'none', defaultVisible: true },
      { field: 'receiverName', label: 'من حساب (مدين)', defaultWidth: 18, align: 'right', format: 'text', aggregate: 'none', defaultVisible: true },
      { field: 'senderName', label: 'إلى حساب (دائن)', defaultWidth: 18, align: 'right', format: 'text', aggregate: 'none', defaultVisible: true },
      { field: 'amount', label: 'المبلغ', defaultWidth: 13, align: 'center', format: 'decimal', aggregate: 'sum', defaultVisible: true },
      { field: 'currency', label: 'العملة', defaultWidth: 7, align: 'center', format: 'text', aggregate: 'none', defaultVisible: true },
      { field: 'createdBy', label: 'المستخدم', defaultWidth: 11, align: 'center', format: 'text', aggregate: 'none', defaultVisible: false },
      { field: 'notes', label: 'البيان', defaultWidth: 18, align: 'right', format: 'text', aggregate: 'none', defaultVisible: true },
    ],
  },
  commissions_expenses: {
    label: 'العمولات والمصروفات والإيرادات',
    shortLabel: 'العمولات والمصروفات',
    group: 'محاسبة وتقارير',
    fields: [
      { field: 'code', label: 'رقم العملية', defaultWidth: 10, align: 'center', format: 'text', aggregate: 'count', defaultVisible: true },
      { field: 'createdAt', label: 'التاريخ', defaultWidth: 13, align: 'center', format: 'date', aggregate: 'none', defaultVisible: true },
      { field: 'categoryLabel', label: 'البند', defaultWidth: 14, align: 'center', format: 'text', aggregate: 'none', defaultVisible: true },
      { field: 'description', label: 'الوصف', defaultWidth: 24, align: 'right', format: 'text', aggregate: 'none', defaultVisible: true },
      { field: 'amount', label: 'مبلغ العمولة / القيد', defaultWidth: 14, align: 'center', format: 'decimal', aggregate: 'sum', defaultVisible: true },
      { field: 'agentCommission', label: 'عمولة الوكيل', defaultWidth: 12, align: 'center', format: 'decimal', aggregate: 'sum', defaultVisible: true },
      { field: 'currency', label: 'العملة', defaultWidth: 8, align: 'center', format: 'text', aggregate: 'none', defaultVisible: true },
      { field: 'statusLabel', label: 'الحالة', defaultWidth: 10, align: 'center', format: 'text', aggregate: 'none', defaultVisible: true },
    ],
  },
  cash_boxes: {
    label: 'الصناديق والخزائن',
    shortLabel: 'الصناديق والخزائن',
    group: 'الدليل والأرصدة',
    fields: ACCOUNT_FIELDS,
  },
  clients: {
    label: 'دليل العملاء',
    shortLabel: 'العملاء',
    group: 'الدليل والأرصدة',
    fields: ACCOUNT_FIELDS,
  },
  agents: {
    label: 'الوكلاء والمصارف',
    shortLabel: 'الوكلاء',
    group: 'الدليل والأرصدة',
    fields: ACCOUNT_FIELDS.map((f) =>
      f.field === 'address' ? { ...f, defaultVisible: true } : f.field === 'typeLabel' ? { ...f, defaultVisible: false } : f
    ),
  },
  temporary_accounts: {
    label: 'الحسابات المؤقتة وحسابات النظام',
    shortLabel: 'الحسابات المؤقتة',
    group: 'الدليل والأرصدة',
    fields: ACCOUNT_FIELDS,
  },
  accounts: {
    label: 'دليل الحسابات العام',
    shortLabel: 'الحسابات',
    group: 'الدليل والأرصدة',
    fields: ACCOUNT_FIELDS,
  },
  currencies: {
    label: 'العملات وأسعار الصرف',
    shortLabel: 'أسعار الصرف',
    group: 'الدليل والأرصدة',
    fields: [
      { field: 'code', label: 'رمز العملة', defaultWidth: 16, align: 'center', format: 'text', aggregate: 'count', defaultVisible: true },
      { field: 'nameAr', label: 'الاسم بالعربية', defaultWidth: 28, align: 'right', format: 'text', aggregate: 'none', defaultVisible: true },
      { field: 'nameEn', label: 'الاسم بالإنجليزية', defaultWidth: 22, align: 'center', format: 'text', aggregate: 'none', defaultVisible: true },
      { field: 'buyRate', label: 'سعر الشراء', defaultWidth: 17, align: 'center', format: 'number', aggregate: 'none', defaultVisible: true },
      { field: 'sellRate', label: 'سعر البيع', defaultWidth: 17, align: 'center', format: 'number', aggregate: 'none', defaultVisible: true },
    ],
  },
};

export function normalizeArabic(str: string): string {
  if (!str) return '';
  return str
    .replace(/\s*\(.*?\)/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[^\u0621-\u064A0-9a-zA-Z]/g, ' ')
    .trim()
    .toLowerCase();
}

export function buildStatusLabel(status?: string): string {
  switch (status) {
    case 'completed':
      return 'تم التسليم';
    case 'canceled':
      return 'ملغاة';
    case 'ready_for_pickup':
      return 'جاهزة للاستلام';
    case 'processing':
      return 'قيد المعالجة';
    case 'failed':
      return 'فشلت';
    default:
      return 'معلقة';
  }
}

export function buildAccountTypeLabel(type?: string): string {
  switch (type) {
    case 'cash_box':
      return 'صندوق نقدي';
    case 'vault':
      return 'خزنة رئيسية';
    case 'bank':
      return 'وكيل / مصرف';
    case 'client':
      return 'عميل';
    case 'supplier':
      return 'مورد';
    case 'expenses':
      return 'مصروفات';
    case 'revenues':
      return 'إيرادات';
    case 'temporary':
      return 'حساب نظام / مؤقت';
    default:
      return type || 'عام';
  }
}

function buildCommissionTypeLabel(c?: string): string {
  if (c === 'collected') return 'محصّلة';
  if (c === 'on_us') return 'علينا';
  return 'بدون';
}

function buildSettlementTypeLabel(s?: string): string {
  if (s === 'cash') return 'نقدية';
  if (s === 'credit') return 'آجلة';
  return '';
}

function buildPayoutMethodLabel(m?: string): string {
  if (m === 'agent_account') return 'حساب وكيل/عميل';
  if (m === 'cash') return 'نقدي';
  return '';
}

function isTransferTx(t: TransactionRecord): boolean {
  return (
    t.type === 'transfer_outgoing' ||
    t.type === 'transfer_incoming' ||
    t.type === 'issue_transfer' ||
    t.type === 'payout_transfer' ||
    t.type === 'transfer' ||
    t.type === 'payout'
  );
}

function mapTransferRow(t: TransactionRecord): Record<string, any> {
  return {
    id: t.id,
    code: t.code || '',
    createdAt: t.createdAt || '',
    completedAt: t.completedAt || '',
    senderName: t.senderName || '',
    senderPhone: t.senderPhone || '',
    receiverName: t.receiverName || '',
    receiverPhone: t.receiverPhone || '',
    originCity: t.originCity || '',
    destinationCity: t.destinationCity || '',
    agentDisplayName: t.payoutAccountName || t.agentName || '',
    amount: Number(t.amount || 0),
    fee: Number(t.fee || 0),
    commissionTypeLabel: buildCommissionTypeLabel(t.commissionType),
    settlementTypeLabel: buildSettlementTypeLabel(t.transferSettlementType),
    currency: t.currency || '',
    status: t.status || 'pending',
    statusLabel: buildStatusLabel(t.status),
    receiverIdNumber: t.receiverIdNumber || '',
    payoutMethodLabel: buildPayoutMethodLabel(t.payoutMethod),
    payoutBy: t.payoutBy || '',
    createdBy: t.createdBy || '',
    notes: t.notes || '',
  };
}

function mapAccountRow(a: AccountItem): Record<string, any> {
  return {
    id: a.id,
    code: a.code || '',
    name: a.name || '',
    type: a.type || '',
    typeLabel: buildAccountTypeLabel(a.type),
    phone: a.phone || '',
    city: a.city || '',
    balanceIQD: Number(a.balanceIQD || 0),
    balanceUSD: Number(a.balanceUSD || 0),
    address: a.address || '',
    notes: a.notes || '',
  };
}

function getTxImpactForAccount(
  t: TransactionRecord,
  account: AccountItem,
  targetCurr: string,
  anywhere: boolean
): { matches: boolean; debit: number; credit: number; activityType: string; eventDate: string } {
  if (targetCurr !== 'all' && targetCurr !== 'ALL' && t.currency !== targetCurr) {
    if (t.type === 'exchange' && t.targetCurrency === targetCurr) {
      // allow exchange target currency
    } else {
      return { matches: false, debit: 0, credit: 0, activityType: '', eventDate: t.createdAt || '' };
    }
  }

  // Strict vault isolation
  if (account.type === 'vault' && (t.type === 'cash_in' || t.type === 'cash_out')) {
    return { matches: false, debit: 0, credit: 0, activityType: '', eventDate: t.createdAt || '' };
  }

  const accNorm = normalizeArabic(account.name);
  const accPhone = account.phone ? account.phone.trim() : '';

  const isUnpaidIncomingAcc =
    account.id === 'sys_unpaid_incoming' ||
    account.systemType === 'unpaid_incoming' ||
    accNorm === normalizeArabic('حوالات واردة لم تسلم');

  if (isUnpaidIncomingAcc) {
    const isTransferOp =
      t.type !== 'journal' &&
      t.type !== 'cash_in' &&
      t.type !== 'cash_out' &&
      t.type !== 'exchange';
    if (isTransferOp) {
      const reversed = t.status === 'completed' || t.status === 'canceled';
      return {
        matches: true,
        credit: Number(t.amount || 0),
        debit: reversed ? Number(t.amount || 0) : 0,
        activityType: reversed ? 'حوالة واردة (تم التسليم/الإلغاء)' : 'حوالة واردة لم تسلم',
        eventDate: reversed && t.completedAt ? t.completedAt : t.createdAt || '',
      };
    }
    return { matches: false, debit: 0, credit: 0, activityType: '', eventDate: t.createdAt || '' };
  }

  const isBoxAccount =
    account.type === 'cash_box' ||
    accNorm.includes('صندوق') ||
    accNorm.includes('كاش') ||
    account.name.toLowerCase().includes('cash');

  const isOriginAgent =
    t.originAgentId === account.id ||
    (t.originAgentName && normalizeArabic(t.originAgentName) === accNorm);

  const isPayoutAgent =
    t.status === 'completed' &&
    t.payoutMethod === 'agent_account' &&
    (t.payoutAgentId === account.id ||
      t.payoutAccountId === account.id ||
      (t.payoutAccountName && normalizeArabic(t.payoutAccountName) === accNorm) ||
      (!t.payoutAccountId && !t.payoutAgentId && t.agentName && normalizeArabic(t.agentName) === accNorm));

  const isDirectAccount =
    t.accountId === account.id ||
    (t.accountName && normalizeArabic(t.accountName) === accNorm) ||
    isOriginAgent ||
    isPayoutAgent;

  const isSender =
    (t.senderName &&
      accNorm &&
      (normalizeArabic(t.senderName).includes(accNorm) || accNorm.includes(normalizeArabic(t.senderName)))) ||
    (accPhone && t.senderPhone && t.senderPhone.trim() === accPhone);

  const isReceiver =
    (t.receiverName &&
      accNorm &&
      (normalizeArabic(t.receiverName).includes(accNorm) || accNorm.includes(normalizeArabic(t.receiverName)))) ||
    (accPhone && t.receiverPhone && t.receiverPhone.trim() === accPhone);

  const isAgent = Boolean(isPayoutAgent);

  if (isBoxAccount) {
    const isCashBoxMatch =
      (t.cashBoxId && t.cashBoxId === account.id) ||
      (t.cashBoxName &&
        accNorm &&
        (normalizeArabic(t.cashBoxName).includes(accNorm) || accNorm.includes(normalizeArabic(t.cashBoxName)))) ||
      isDirectAccount ||
      (isReceiver && t.type === 'cash_in') ||
      (isSender && t.type === 'cash_out') ||
      (!t.cashBoxId && !t.cashBoxName);

    if (t.type === 'cash_in') {
      return isCashBoxMatch
        ? { matches: true, debit: Number(t.amount || 0), credit: 0, activityType: 'سند قبض نقدي (وارد للصندوق)', eventDate: t.createdAt || '' }
        : { matches: false, debit: 0, credit: 0, activityType: '', eventDate: t.createdAt || '' };
    }
    if (t.type === 'cash_out') {
      return isCashBoxMatch
        ? { matches: true, debit: 0, credit: Number(t.amount || 0), activityType: 'سند صرف نقدي (صادر من الصندوق)', eventDate: t.createdAt || '' }
        : { matches: false, debit: 0, credit: 0, activityType: '', eventDate: t.createdAt || '' };
    }
  }

  const matches = isDirectAccount || (anywhere && (isSender || isReceiver || isAgent));
  if (!matches) {
    return { matches: false, debit: 0, credit: 0, activityType: '', eventDate: t.createdAt || '' };
  }

  if (t.status === 'canceled' && (t.type === 'transfer_outgoing' || t.type === 'transfer_incoming')) {
    return { matches: false, debit: 0, credit: 0, activityType: '', eventDate: t.createdAt || '' };
  }

  let debit = 0;
  let credit = 0;
  let activityType = t.titleAr || 'قيد حركة';
  let eventDate = t.createdAt || '';

  if (t.type === 'journal') {
    if (isReceiver || (isDirectAccount && !isSender)) {
      debit = Number(t.amount || 0);
      activityType = 'قيد يومية (مدين)';
    } else if (isSender) {
      credit = Number(t.amount || 0);
      activityType = 'قيد يومية (دائن)';
    } else {
      debit = Number(t.amount || 0);
      activityType = 'قيد يومية';
    }
  } else if (t.type === 'cash_in') {
    credit = Number(t.amount || 0);
    activityType = 'سند قبض نقدي (له)';
  } else if (t.type === 'cash_out') {
    debit = Number(t.amount || 0);
    activityType = 'سند صرف نقدي (عليه)';
  } else if (t.type === 'transfer_outgoing') {
    if (isPayoutAgent && !isOriginAgent) {
      credit = Number(t.amount || 0);
      activityType = 'تسليم حوالة عبر الوكيل (له)';
      if (t.completedAt) eventDate = t.completedAt;
    } else if (isOriginAgent || isSender || isDirectAccount) {
      debit = Number(t.settlementAmount || t.amount || 0);
      activityType = 'حوالة صادرة';
    } else if (isReceiver) {
      credit = Number(t.targetAmount || t.amount || 0);
      activityType = 'حوالة صادرة (مستفيد)';
    } else {
      debit = Number(t.amount || 0);
    }
  } else if (t.type === 'transfer_incoming') {
    if (isPayoutAgent && !isOriginAgent) {
      credit = Number(t.amount || 0);
      activityType = 'تسليم حوالة واردة عبر الوكيل (له)';
      if (t.completedAt) eventDate = t.completedAt;
    } else if (isOriginAgent || isSender || isDirectAccount) {
      debit = Number(t.settlementAmount || t.amount || 0);
      activityType = isOriginAgent ? 'حوالة صادرة من بوابة الوكيل (عليه)' : 'حوالة واردة';
    } else {
      credit = Number(t.amount || 0);
      activityType = 'حوالة واردة';
    }
  } else if (t.type === 'exchange') {
    if (isBoxAccount) {
      const isBuy = t.exchangeOperationType === 'buy' || (t.titleAr || '').includes('شراء');
      const baseAmount = Number(t.amount || 0);
      const targetAmount = Number(t.targetAmount || baseAmount * (t.exchangeRate || 1520));
      if (targetCurr === 'all' || targetCurr === 'ALL') {
        debit = baseAmount;
      } else if (t.currency === targetCurr) {
        if (isBuy) debit = baseAmount;
        else credit = baseAmount;
      } else if (t.targetCurrency === targetCurr) {
        if (isBuy) credit = targetAmount;
        else debit = targetAmount;
      }
    } else {
      debit = Number(t.amount || 0);
    }
    activityType = 'حركة مصارفة';
  } else {
    if (isReceiver) credit = Number(t.amount || 0);
    else debit = Number(t.amount || 0);
  }

  return { matches: true, debit, credit, activityType, eventDate };
}

export function buildColumnsForSource(source: ReportDataSourceKey): ReportColumnConfig[] {
  return DATA_SOURCE_META[source].fields.map((f) => ({
    id: `col_${source}_${f.field}`,
    field: f.field,
    label: f.label,
    visible: f.defaultVisible,
    width: f.defaultWidth,
    align: f.align,
    format: f.format,
    aggregate: f.aggregate,
  }));
}

export type StarterPresetId =
  | 'account_statement'
  | 'trial_balance'
  | 'issue_transfers'
  | 'payout_transfers'
  | 'unpaid_incoming'
  | 'transfers_all'
  | 'exchange'
  | 'cash_flow'
  | 'deposits_journal'
  | 'commissions_expenses'
  | 'cash_boxes'
  | 'clients'
  | 'agents'
  | 'currencies_rates'
  | 'blank_custom';

export function buildStarterTemplate(
  preset: StarterPresetId,
  defaultAccountId = ''
): ReportTemplateConfig {
  const baseTheme = REPORT_THEME_PRESETS[0];
  const base: Omit<ReportTemplateConfig, 'title' | 'subtitle' | 'dataSource' | 'columns'> = {
    version: 3,
    orientation: 'landscape',
    paperSize: 'A4',
    fontSize: 11,
    density: 'normal',
    showCompanyHeader: true,
    showCompanyLogo: true,
    showPrintDate: true,
    showPrintedBy: true,
    showRowNumbers: true,
    showTotalsRow: true,
    showZebra: true,
    showBorders: true,
    showSignatures: true,
    signatureLabels: ['توقيع المحاسب', 'تدقيق الحسابات', 'اعتماد الإدارة والختم'],
    headerNote: '',
    footerNote: 'تم إنشاء هذا التقرير عبر مصمم الجداول والتقارير المدمج في النظام.',
    themeId: baseTheme.id,
    headerBg: baseTheme.headerBg,
    headerText: baseTheme.headerText,
    accentBg: baseTheme.accentBg,
    accentText: baseTheme.accentText,
    bannerBg: baseTheme.bannerBg,
    bannerText: baseTheme.bannerText,
    zebraBg: baseTheme.zebraBg,
    borderColor: baseTheme.borderColor,
    footerBg: baseTheme.footerBg,
    selectedAccountId: defaultAccountId,
    balanceFilter: 'all',
    statusFilter: 'all',
    currencyFilter: 'all',
    accountTypeFilter: 'all',
    dateFrom: '',
    dateTo: '',
    sortField: '',
    sortDir: 'desc',
    rowLimit: 0,
  };

  switch (preset) {
    case 'account_statement':
      return {
        ...base,
        title: 'كشف حساب تفصيلي',
        subtitle: 'حركة الحساب التفصيلية مع الرصيد التراكمي',
        dataSource: 'account_statement',
        currencyFilter: 'all',
        columns: buildColumnsForSource('account_statement'),
      };
    case 'trial_balance':
      return {
        ...base,
        title: 'ميزان المراجعة',
        subtitle: 'ملخص أرصدة الحسابات المدينة والدائنة',
        dataSource: 'trial_balance',
        currencyFilter: 'IQD',
        columns: buildColumnsForSource('trial_balance'),
      };
    case 'issue_transfers':
      return {
        ...base,
        title: 'تقرير إصدار الحوالات',
        subtitle: 'سندات إصدار الحوالات الصادرة والعمولات وطريقة التسوية',
        dataSource: 'issue_transfers',
        columns: buildColumnsForSource('issue_transfers'),
      };
    case 'payout_transfers':
      return {
        ...base,
        title: 'تقرير تسليم الحوالات',
        subtitle: 'سندات التسليم المكتملة مع بيانات المستلم والوكيل المسلّم',
        dataSource: 'payout_transfers',
        columns: buildColumnsForSource('payout_transfers'),
      };
    case 'unpaid_incoming':
      return {
        ...base,
        title: 'حوالات واردة لم تسلم',
        subtitle: 'الحوالات المعلقة والجاهزة للاستلام بانتظار الصرف للمستفيدين',
        dataSource: 'unpaid_incoming',
        columns: buildColumnsForSource('unpaid_incoming'),
      };
    case 'exchange':
      return {
        ...base,
        title: 'تقرير الصرف وتبديل العملات',
        subtitle: 'سجل عمليات شراء وبيع العملات وأسعار الصرف المنفذة',
        dataSource: 'exchange',
        columns: buildColumnsForSource('exchange'),
      };
    case 'cash_flow':
      return {
        ...base,
        title: 'المقبوضات والمدفوعات النقدية',
        subtitle: 'سندات القبض والصرف النقدية على الصناديق والعملاء',
        dataSource: 'cash_flow',
        columns: buildColumnsForSource('cash_flow'),
      };
    case 'deposits_journal':
      return {
        ...base,
        title: 'الإيداعات والقيود المحاسبية',
        subtitle: 'كشف القيود المزدوجة والإيداعات البنكية والتحويلات الداخلية',
        dataSource: 'deposits_journal',
        columns: buildColumnsForSource('deposits_journal'),
      };
    case 'commissions_expenses':
      return {
        ...base,
        title: 'تقرير العمولات والمصروفات والإيرادات',
        subtitle: 'ملخص عمولات الحوالات وعمولات الوكلاء وحركات المصروفات',
        dataSource: 'commissions_expenses',
        columns: buildColumnsForSource('commissions_expenses'),
      };
    case 'cash_boxes':
      return {
        ...base,
        title: 'أرصدة الصناديق والخزائن',
        subtitle: 'الأرصدة النقدية الحالية في جميع الصناديق والخزن الرئيسية',
        dataSource: 'cash_boxes',
        orientation: 'portrait',
        columns: buildColumnsForSource('cash_boxes'),
      };
    case 'clients':
      return {
        ...base,
        title: 'دليل وأرصدة العملاء',
        subtitle: 'قائمة العملاء المعتمدين وأرصدتهم الحالية',
        dataSource: 'clients',
        orientation: 'portrait',
        columns: buildColumnsForSource('clients'),
      };
    case 'agents':
      return {
        ...base,
        title: 'كشف حسابات الوكلاء والمصارف',
        subtitle: 'قائمة الوكلاء المعتمدين مع أرصدتهم وبيانات التواصل',
        dataSource: 'agents',
        orientation: 'landscape',
        columns: buildColumnsForSource('agents'),
      };
    case 'currencies_rates':
      return {
        ...base,
        title: 'نشرة أسعار الصرف والعملات',
        subtitle: 'أسعار الشراء والبيع المعتمدة في النظام',
        dataSource: 'currencies',
        orientation: 'portrait',
        showTotalsRow: false,
        columns: buildColumnsForSource('currencies'),
      };
    case 'blank_custom':
      return {
        ...base,
        title: 'تقرير مخصص جديد',
        subtitle: '',
        dataSource: 'transfers',
        showSignatures: false,
        columns: buildColumnsForSource('transfers').map((c, idx) => ({
          ...c,
          visible: idx < 4 || c.field === 'amount' || c.field === 'currency',
        })),
      };
    case 'transfers_all':
    default:
      return {
        ...base,
        title: 'سجل الحوالات الشامل',
        subtitle: 'كشف بجميع الحوالات المسجلة وحالاتها الحالية',
        dataSource: 'transfers',
        columns: buildColumnsForSource('transfers'),
      };
  }
}

export function buildSourceRows(
  source: ReportDataSourceKey,
  accounts: AccountItem[],
  transactions: TransactionRecord[],
  currencies: CurrencyRate[],
  options: {
    selectedAccountId?: string;
    currencyFilter?: string;
    balanceFilter?: 'all' | 'creditor_only' | 'debtor_only';
    dateFrom?: string;
    dateTo?: string;
  } = {}
): Array<Record<string, any>> {
  const {
    selectedAccountId = '',
    currencyFilter = 'all',
    balanceFilter = 'all',
    dateFrom = '',
    dateTo = '',
  } = options;

  const filterByDate = (iso?: string) => {
    if (!dateFrom && !dateTo) return true;
    const d = (iso || '').slice(0, 10);
    if (!d) return true;
    if (dateFrom && d < dateFrom) return false;
    if (dateTo && d > dateTo) return false;
    return true;
  };

  switch (source) {
    case 'account_statement': {
      const acc = accounts.find((a) => a.id === selectedAccountId) || accounts[0];
      if (!acc) return [];
      const entries: Array<{
        id: string;
        date: string;
        code: string;
        activityType: string;
        details: string;
        currency: string;
        debit: number;
        credit: number;
        notes: string;
      }> = [];

      for (const t of transactions) {
        const impact = getTxImpactForAccount(t, acc, currencyFilter, true);
        if (!impact.matches) continue;
        if (!filterByDate(impact.eventDate)) continue;
        const details = [
          t.senderName ? `المرسل: ${t.senderName}` : '',
          t.receiverName ? `المستلم: ${t.receiverName}` : '',
          t.destinationCity ? `(${t.destinationCity})` : '',
        ]
          .filter(Boolean)
          .join(' • ');

        entries.push({
          id: t.id,
          date: impact.eventDate || t.createdAt || '',
          code: t.code || '',
          activityType: impact.activityType,
          details: details || t.titleAr || '',
          currency: t.currency || '',
          debit: impact.debit,
          credit: impact.credit,
          notes: t.notes || '',
        });
      }

      entries.sort((a, b) => (a.date || '').localeCompare(b.date || ''));
      let running = 0;
      return entries.map((e) => {
        running += e.credit - e.debit;
        return {
          ...e,
          runningBalance: Math.abs(running),
          balanceSide: running > 0 ? 'له (دائن)' : running < 0 ? 'عليه (مدين)' : 'متزن',
        };
      });
    }

    case 'trial_balance': {
      const targetCurr = currencyFilter && currencyFilter !== 'all' ? currencyFilter : 'IQD';
      const rows = accounts
        .map((acc) => {
          let totalDebitSum = 0;
          let totalCreditSum = 0;
          for (const t of transactions) {
            if (!filterByDate(t.completedAt && t.status === 'completed' ? t.completedAt : t.createdAt)) {
              continue;
            }
            const imp = getTxImpactForAccount(t, acc, targetCurr, true);
            if (imp.matches) {
              totalDebitSum += imp.debit;
              totalCreditSum += imp.credit;
            }
          }
          const net = totalCreditSum - totalDebitSum;
          const creditBalance = net > 0 ? net : 0;
          const debitBalance = net < 0 ? Math.abs(net) : 0;
          return {
            id: acc.id,
            code: acc.code || '',
            name: acc.name || '',
            type: acc.type || '',
            typeLabel: buildAccountTypeLabel(acc.type),
            city: acc.city || '',
            totalDebitSum,
            totalCreditSum,
            debitBalance,
            creditBalance,
            balanceSide: creditBalance > 0 ? 'دائن (له)' : debitBalance > 0 ? 'مدين (عليه)' : 'صفر',
          };
        })
        .filter((r) => {
          if (balanceFilter === 'creditor_only') return r.creditBalance > 0;
          if (balanceFilter === 'debtor_only') return r.debitBalance > 0;
          return true;
        });
      return rows;
    }

    case 'issue_transfers':
      return transactions
        .filter((t) => isTransferTx(t) && filterByDate(t.createdAt))
        .map(mapTransferRow);

    case 'payout_transfers':
      return transactions
        .filter((t) => isTransferTx(t) && t.status === 'completed' && filterByDate(t.completedAt || t.createdAt))
        .map(mapTransferRow);

    case 'unpaid_incoming':
      return transactions
        .filter(
          (t) =>
            isTransferTx(t) &&
            (t.status === 'pending' || t.status === 'processing' || t.status === 'ready_for_pickup') &&
            filterByDate(t.createdAt)
        )
        .map(mapTransferRow);

    case 'transfers':
      return transactions
        .filter((t) => isTransferTx(t) && filterByDate(t.createdAt))
        .map(mapTransferRow);

    case 'exchange':
      return transactions
        .filter((t) => t.type === 'exchange' && filterByDate(t.createdAt))
        .map((t) => ({
          id: t.id,
          code: t.code || '',
          createdAt: t.createdAt || '',
          exchangeOpLabel: t.exchangeOperationType === 'sell' ? 'بيع عملة' : 'شراء عملة',
          accountLabel: t.accountName || t.senderName || t.receiverName || 'نقدي مباشر',
          amount: Number(t.amount || 0),
          currency: t.currency || '',
          exchangeRate: Number(t.exchangeRate || 0),
          targetAmount: Number(t.targetAmount || 0),
          targetCurrency: t.targetCurrency || '',
          settlementLabel: buildSettlementTypeLabel(t.exchangeSettlementType) || 'نقدي',
          cashBoxName: t.cashBoxName || '',
          notes: t.notes || '',
        }));

    case 'cash_flow':
      return transactions
        .filter(
          (t) =>
            (t.type === 'cash_in' || t.type === 'cash_out' || t.type === 'deposit' || t.type === 'withdrawal') &&
            filterByDate(t.createdAt)
        )
        .map((t) => ({
          id: t.id,
          code: t.code || '',
          createdAt: t.createdAt || '',
          voucherTypeLabel:
            t.type === 'cash_in' || t.type === 'deposit' ? 'سند قبض نقدي' : 'سند صرف نقدي',
          partyName: t.accountName || t.senderName || t.receiverName || '',
          cashBoxName: t.cashBoxName || '',
          amount: Number(t.amount || 0),
          currency: t.currency || '',
          createdBy: t.createdBy || '',
          notes: t.notes || t.titleAr || '',
        }));

    case 'deposits_journal':
      return transactions
        .filter(
          (t) =>
            (t.type === 'journal' || t.type === 'bank_deposit' || t.type === 'fund_transfer') &&
            filterByDate(t.createdAt)
        )
        .map((t) => ({
          id: t.id,
          code: t.code || '',
          createdAt: t.createdAt || '',
          titleAr: t.titleAr || 'قيد محاسبي',
          receiverName: t.receiverName || t.accountName || '',
          senderName: t.senderName || '',
          amount: Number(t.amount || 0),
          currency: t.currency || '',
          createdBy: t.createdBy || '',
          notes: t.notes || '',
        }));

    case 'commissions_expenses': {
      const rows: Array<Record<string, any>> = [];
      for (const t of transactions) {
        if (!filterByDate(t.createdAt)) continue;
        const fee = Number(t.fee || 0);
        const agentComm = Number(t.agentCommission || 0);
        const isExpenseOrRev =
          (t.titleAr || '').includes('مصروف') ||
          (t.titleAr || '').includes('إيراد') ||
          (t.titleAr || '').includes('عمولة');
        if (fee > 0 || agentComm > 0 || isExpenseOrRev) {
          rows.push({
            id: t.id,
            code: t.code || '',
            createdAt: t.createdAt || '',
            categoryLabel: isExpenseOrRev
              ? t.titleAr || 'مصروف/إيراد'
              : fee > 0
              ? 'عمولة حوالة'
              : 'عمولة وكيل',
            description: `${t.senderName || ''} ← ${t.receiverName || ''} ${t.notes ? `(${t.notes})` : ''}`.trim(),
            amount: fee > 0 ? fee : isExpenseOrRev ? Number(t.amount || 0) : 0,
            agentCommission: agentComm,
            currency: t.currency || '',
            statusLabel: buildStatusLabel(t.status),
          });
        }
      }
      return rows;
    }

    case 'cash_boxes':
      return accounts
        .filter((a) => a.type === 'cash_box' || a.type === 'vault')
        .map(mapAccountRow);

    case 'clients':
      return accounts.filter((a) => a.type === 'client').map(mapAccountRow);

    case 'agents':
      return accounts.filter((a) => a.type === 'bank').map(mapAccountRow);

    case 'temporary_accounts':
      return accounts.filter((a) => a.type === 'temporary' || a.isSystem).map(mapAccountRow);

    case 'accounts':
      return accounts.map(mapAccountRow);

    case 'currencies':
      return currencies.map((c) => ({
        id: c.code,
        code: c.code || '',
        nameAr: c.nameAr || '',
        nameEn: c.nameEn || '',
        buyRate: Number(c.buyRate || 0),
        sellRate: Number(c.sellRate || 0),
      }));
  }
}

export function formatCellValue(value: any, format: ColumnFormat): string {
  if (value === null || value === undefined || value === '') return '';
  if (format === 'number') {
    const n = Number(value);
    if (!Number.isFinite(n)) return String(value);
    return n.toLocaleString('en-US', { maximumFractionDigits: 0 });
  }
  if (format === 'decimal') {
    const n = Number(value);
    if (!Number.isFinite(n)) return String(value);
    return n.toLocaleString('en-US', {
      minimumFractionDigits: n % 1 === 0 ? 0 : 2,
      maximumFractionDigits: 2,
    });
  }
  if (format === 'date') {
    const str = String(value);
    if (!str) return '';
    return str.replace('T', ' ').slice(0, 16);
  }
  return String(value);
}

export function computeAggregate(
  rows: Array<Record<string, any>>,
  col: ReportColumnConfig
): string {
  if (col.aggregate === 'none') return '';
  if (col.aggregate === 'count') {
    return `${rows.length.toLocaleString('en-US')} سجل`;
  }
  const nums = rows
    .map((r) => Number(col.isCustom ? col.customValue : r[col.field]))
    .filter((n) => Number.isFinite(n));
  if (nums.length === 0) return '0';
  const sum = nums.reduce((acc, n) => acc + n, 0);
  if (col.aggregate === 'avg') {
    const avg = sum / nums.length;
    return avg.toLocaleString('en-US', { maximumFractionDigits: 2 });
  }
  return col.format === 'decimal'
    ? sum.toLocaleString('en-US', {
        minimumFractionDigits: sum % 1 === 0 ? 0 : 2,
        maximumFractionDigits: 2,
      })
    : sum.toLocaleString('en-US', { maximumFractionDigits: 0 });
}

export function escapeHtml(str: string): string {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
