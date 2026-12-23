import { AccountItem, CurrencyRate, TransactionRecord } from '../../../types';
import {
  buildColumnsForSource,
  buildStatusLabel,
  DATA_SOURCE_META,
  ReportColumnConfig,
  ReportDataSourceKey,
} from './reportDesignerTypes';

export type CanvasElementKind =
  | 'text'
  | 'field'
  | 'rect'
  | 'line'
  | 'image'
  | 'qr'
  | 'signature'
  | 'table';

export type StudioPaperSize = 'A4' | 'A5' | 'Letter' | 'thermal_80' | 'thermal_58';
export type StudioOrientation = 'portrait' | 'landscape';

export interface CanvasElementStyle {
  fontSize: number;
  fontWeight: '400' | '600' | '700' | '800' | '900';
  fontStyle?: 'normal' | 'italic';
  textAlign: 'right' | 'center' | 'left';
  verticalAlign: 'top' | 'center' | 'bottom';
  color: string;
  backgroundColor: string;
  borderColor: string;
  borderWidth: number;
  borderStyle: 'solid' | 'dashed' | 'dotted';
  borderRadius: number;
  padding: number;
  opacity: number;
}

export interface CanvasTableConfig {
  dataSource: ReportDataSourceKey;
  columns: ReportColumnConfig[];
  headerBg: string;
  headerText: string;
  zebraBg: string;
  footerBg: string;
  borderColor: string;
  showRowNumbers: boolean;
  showTotalsRow: boolean;
  showZebra: boolean;
  showBorders: boolean;
  fontSize: number;
  density: 'compact' | 'normal' | 'comfortable';
}

export interface CanvasElement {
  id: string;
  kind: CanvasElementKind;
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  zIndex: number;
  text?: string;
  fieldExpr?: string; // e.g. "{Tx.Amount}" or "{Company.Name}"
  fieldLabel?: string;
  imageSrc?: string; // custom data URL or "__COMPANY_LOGO__"
  qrValue?: string; // token expression or fixed text
  style: CanvasElementStyle;
  tableConfig?: CanvasTableConfig;
}

export interface StudioPageConfig {
  paperSize: StudioPaperSize;
  orientation: StudioOrientation;
  backgroundColor: string;
  showGrid: boolean;
  snapToGrid: boolean;
  gridSize: number;
  showBorderFrame: boolean;
  borderFrameColor: string;
}

export interface StudioReportDocument {
  version: number; // 4 = freeform studio
  name: string;
  category: 'receipt' | 'table' | 'custom';
  primarySource: ReportDataSourceKey;
  page: StudioPageConfig;
  elements: CanvasElement[];
  // Active runtime filters
  selectedTxId: string;
  selectedAccountId: string;
  balanceFilter: 'all' | 'creditor_only' | 'debtor_only';
  statusFilter: string;
  currencyFilter: string;
  accountTypeFilter: string;
  dateFrom: string;
  dateTo: string;
  sortField: string;
  sortDir: 'asc' | 'desc';
  rowLimit: number;
}

export const PAPER_DIMENSIONS_PX: Record<
  StudioPaperSize,
  { label: string; portrait: { w: number; h: number }; landscape: { w: number; h: number } }
> = {
  A4: { label: 'A4 (210×297 مم)', portrait: { w: 794, h: 1123 }, landscape: { w: 1123, h: 794 } },
  A5: { label: 'A5 إيصال (148×210 مم)', portrait: { w: 559, h: 794 }, landscape: { w: 794, h: 559 } },
  Letter: { label: 'Letter', portrait: { w: 816, h: 1056 }, landscape: { w: 1056, h: 816 } },
  thermal_80: { label: 'حراري 80 مم', portrait: { w: 302, h: 640 }, landscape: { w: 302, h: 640 } },
  thermal_58: { label: 'حراري 58 مم', portrait: { w: 220, h: 560 }, landscape: { w: 220, h: 560 } },
};

export interface DictionaryFieldItem {
  label: string;
  expr: string;
  sampleWidth?: number;
  sampleHeight?: number;
}

export interface DictionaryGroup {
  id: string;
  label: string;
  fields: DictionaryFieldItem[];
}

export const DICTIONARY_GROUPS: DictionaryGroup[] = [
  {
    id: 'company',
    label: 'بيانات الشركة والطباعة',
    fields: [
      { label: 'اسم الشركة', expr: '{Company.Name}', sampleWidth: 220, sampleHeight: 34 },
      { label: 'هاتف الشركة', expr: '{Company.Phone}', sampleWidth: 160, sampleHeight: 26 },
      { label: 'عنوان الشركة', expr: '{Company.Address}', sampleWidth: 220, sampleHeight: 26 },
      { label: 'تاريخ الطباعة', expr: '{Print.Date}', sampleWidth: 160, sampleHeight: 24 },
      { label: 'الوقت', expr: '{Print.Time}', sampleWidth: 110, sampleHeight: 24 },
      { label: 'اسم المستخدم', expr: '{Print.User}', sampleWidth: 160, sampleHeight: 24 },
    ],
  },
  {
    id: 'transfer',
    label: 'بيانات الحوالة / الإيصال الحالي',
    fields: [
      { label: 'رقم الحوالة', expr: '{Tx.Code}', sampleWidth: 150, sampleHeight: 30 },
      { label: 'نوع العملية', expr: '{Tx.Title}', sampleWidth: 170, sampleHeight: 28 },
      { label: 'تاريخ الإصدار', expr: '{Tx.CreatedAt}', sampleWidth: 160, sampleHeight: 26 },
      { label: 'تاريخ التسليم', expr: '{Tx.CompletedAt}', sampleWidth: 160, sampleHeight: 26 },
      { label: 'اسم المرسل', expr: '{Tx.SenderName}', sampleWidth: 200, sampleHeight: 28 },
      { label: 'هاتف المرسل', expr: '{Tx.SenderPhone}', sampleWidth: 150, sampleHeight: 26 },
      { label: 'اسم المستلم', expr: '{Tx.ReceiverName}', sampleWidth: 200, sampleHeight: 28 },
      { label: 'هاتف المستلم', expr: '{Tx.ReceiverPhone}', sampleWidth: 150, sampleHeight: 26 },
      { label: 'رقم هوية المستلم', expr: '{Tx.ReceiverIdNumber}', sampleWidth: 160, sampleHeight: 26 },
      { label: 'مدينة الإرسال', expr: '{Tx.OriginCity}', sampleWidth: 130, sampleHeight: 26 },
      { label: 'مدينة الاستلام', expr: '{Tx.DestinationCity}', sampleWidth: 130, sampleHeight: 26 },
      { label: 'اسم الوكيل المسلّم', expr: '{Tx.AgentName}', sampleWidth: 190, sampleHeight: 28 },
      { label: 'هاتف الوكيل', expr: '{Tx.AgentPhone}', sampleWidth: 150, sampleHeight: 26 },
      { label: 'عنوان الوكيل', expr: '{Tx.AgentAddress}', sampleWidth: 210, sampleHeight: 26 },
      { label: 'المبلغ', expr: '{Tx.Amount}', sampleWidth: 160, sampleHeight: 34 },
      { label: 'المبلغ مع العملة', expr: '{Tx.AmountWithCurrency}', sampleWidth: 200, sampleHeight: 36 },
      { label: 'العمولة', expr: '{Tx.Fee}', sampleWidth: 130, sampleHeight: 26 },
      { label: 'العملة', expr: '{Tx.Currency}', sampleWidth: 90, sampleHeight: 26 },
      { label: 'حالة الحوالة', expr: '{Tx.Status}', sampleWidth: 130, sampleHeight: 28 },
      { label: 'طريقة التسليم', expr: '{Tx.PayoutMethod}', sampleWidth: 150, sampleHeight: 26 },
      { label: 'سلّمها المستخدم', expr: '{Tx.PayoutBy}', sampleWidth: 150, sampleHeight: 26 },
      { label: 'أصدرها المستخدم', expr: '{Tx.CreatedBy}', sampleWidth: 150, sampleHeight: 26 },
      { label: 'الملاحظات', expr: '{Tx.Notes}', sampleWidth: 260, sampleHeight: 36 },
      { label: 'سعر الصرف', expr: '{Tx.ExchangeRate}', sampleWidth: 130, sampleHeight: 26 },
      { label: 'المبلغ المقابل', expr: '{Tx.TargetAmount}', sampleWidth: 160, sampleHeight: 28 },
      { label: 'العملة المقابلة', expr: '{Tx.TargetCurrency}', sampleWidth: 100, sampleHeight: 26 },
    ],
  },
  {
    id: 'account',
    label: 'بيانات الحساب المحدد',
    fields: [
      { label: 'اسم الحساب', expr: '{Account.Name}', sampleWidth: 210, sampleHeight: 28 },
      { label: 'رمز الحساب', expr: '{Account.Code}', sampleWidth: 110, sampleHeight: 26 },
      { label: 'هاتف الحساب', expr: '{Account.Phone}', sampleWidth: 150, sampleHeight: 26 },
      { label: 'مدينة الحساب', expr: '{Account.City}', sampleWidth: 130, sampleHeight: 26 },
      { label: 'الرصيد بالدينار', expr: '{Account.BalanceIQD}', sampleWidth: 170, sampleHeight: 28 },
      { label: 'الرصيد بالدولار', expr: '{Account.BalanceUSD}', sampleWidth: 150, sampleHeight: 28 },
    ],
  },
];

export interface ResolveContext {
  companyName: string;
  companyPhone: string;
  companyAddress: string;
  systemUser: string;
  tx: TransactionRecord | null;
  account: AccountItem | null;
}

export function buildTokenMap(ctx: ResolveContext): Record<string, string> {
  const now = new Date();
  const dateStr = now.toISOString().slice(0, 10);
  const timeStr = now.toTimeString().slice(0, 5);
  const tx = ctx.tx;
  const acc = ctx.account;

  const fmtAmt = (val?: number) => {
    const n = Number(val || 0);
    return n.toLocaleString('en-US', {
      minimumFractionDigits: n % 1 === 0 ? 0 : 2,
      maximumFractionDigits: 2,
    });
  };

  return {
    'Company.Name': ctx.companyName || 'الشركة المالية',
    'Company.Phone': ctx.companyPhone || '',
    'Company.Address': ctx.companyAddress || '',
    'Print.Date': dateStr,
    'Print.Time': timeStr,
    'Print.User': ctx.systemUser || '',

    'Tx.Code': tx?.code || '---',
    'Tx.Title': tx?.titleAr || 'إيصال مالي',
    'Tx.CreatedAt': tx?.createdAt ? tx.createdAt.replace('T', ' ').slice(0, 16) : dateStr,
    'Tx.CompletedAt': tx?.completedAt ? tx.completedAt.replace('T', ' ').slice(0, 16) : '---',
    'Tx.SenderName': tx?.senderName || '---',
    'Tx.SenderPhone': tx?.senderPhone || '---',
    'Tx.ReceiverName': tx?.receiverName || '---',
    'Tx.ReceiverPhone': tx?.receiverPhone || '---',
    'Tx.ReceiverIdNumber': tx?.receiverIdNumber || '---',
    'Tx.OriginCity': tx?.originCity || '---',
    'Tx.DestinationCity': tx?.destinationCity || '---',
    'Tx.AgentName': tx?.payoutAccountName || tx?.agentName || '---',
    'Tx.AgentPhone': tx?.agentPhone || '---',
    'Tx.AgentAddress': tx?.agentAddress || '---',
    'Tx.Amount': tx ? fmtAmt(tx.amount) : '0',
    'Tx.AmountWithCurrency': tx ? `${fmtAmt(tx.amount)} ${tx.currency}` : '0 USD',
    'Tx.Fee': tx ? fmtAmt(tx.fee) : '0',
    'Tx.Currency': tx?.currency || '',
    'Tx.Status': tx ? buildStatusLabel(tx.status) : '---',
    'Tx.PayoutMethod':
      tx?.payoutMethod === 'agent_account'
        ? 'حساب وكيل/عميل'
        : tx?.payoutMethod === 'cash'
        ? 'نقدي'
        : '---',
    'Tx.PayoutBy': tx?.payoutBy || '---',
    'Tx.CreatedBy': tx?.createdBy || ctx.systemUser || '---',
    'Tx.Notes': tx?.notes || '',
    'Tx.ExchangeRate': tx?.exchangeRate ? fmtAmt(tx.exchangeRate) : '---',
    'Tx.TargetAmount': tx?.targetAmount ? fmtAmt(tx.targetAmount) : '---',
    'Tx.TargetCurrency': tx?.targetCurrency || '',

    'Account.Name': acc?.name || '---',
    'Account.Code': acc?.code || '---',
    'Account.Phone': acc?.phone || '---',
    'Account.City': acc?.city || '---',
    'Account.BalanceIQD': acc ? fmtAmt(acc.balanceIQD) : '0',
    'Account.BalanceUSD': acc ? fmtAmt(acc.balanceUSD) : '0',
  };
}

export function resolveTokens(template: string, tokenMap: Record<string, string>): string {
  if (!template) return '';
  return template.replace(/\{([A-Za-z0-9_.]+)\}/g, (match, key) =>
    key in tokenMap ? tokenMap[key] : match
  );
}

export function makeDefaultStyle(overrides: Partial<CanvasElementStyle> = {}): CanvasElementStyle {
  return {
    fontSize: 13,
    fontWeight: '700',
    fontStyle: 'normal',
    textAlign: 'right',
    verticalAlign: 'center',
    color: '#071115',
    backgroundColor: 'transparent',
    borderColor: '#cbd5e1',
    borderWidth: 0,
    borderStyle: 'solid',
    borderRadius: 0,
    padding: 4,
    opacity: 1,
    ...overrides,
  };
}

let uidCounter = 1;
export function genElId(prefix = 'el'): string {
  uidCounter += 1;
  return `${prefix}_${Date.now().toString(36)}_${uidCounter}`;
}

function el(
  kind: CanvasElementKind,
  name: string,
  x: number,
  y: number,
  w: number,
  h: number,
  zIndex: number,
  extra: Partial<CanvasElement> = {},
  styleOverrides: Partial<CanvasElementStyle> = {}
): CanvasElement {
  return {
    id: genElId(kind),
    kind,
    name,
    x,
    y,
    w,
    h,
    zIndex,
    ...extra,
    style: makeDefaultStyle(styleOverrides),
  };
}

export type StudioTemplatePresetId =
  | 'receipt_issue_a5'
  | 'receipt_payout_a5'
  | 'receipt_thermal_80'
  | 'receipt_cash_voucher'
  | 'table_statement'
  | 'table_trial_balance'
  | 'table_transfers'
  | 'table_issue_transfers'
  | 'table_payout_transfers'
  | 'table_unpaid'
  | 'table_exchange'
  | 'table_cash_flow'
  | 'table_journal'
  | 'table_commissions'
  | 'table_agents'
  | 'table_clients'
  | 'table_cash_boxes'
  | 'table_currencies'
  | 'blank_canvas';

export const STUDIO_TEMPLATE_CATALOG: Array<{
  id: StudioTemplatePresetId;
  label: string;
  group: 'receipts' | 'tables' | 'blank';
}> = [
  { id: 'receipt_issue_a5', label: 'إيصال إصدار حوالة', group: 'receipts' },
  { id: 'receipt_payout_a5', label: 'إيصال تسليم حوالة', group: 'receipts' },
  { id: 'receipt_thermal_80', label: 'إيصال حراري 80mm', group: 'receipts' },
  { id: 'receipt_cash_voucher', label: 'سند قبض / صرف', group: 'receipts' },
  { id: 'table_statement', label: 'كشف الحساب', group: 'tables' },
  { id: 'table_trial_balance', label: 'ميزان المراجعة', group: 'tables' },
  { id: 'table_issue_transfers', label: 'جدول إصدار الحوالات', group: 'tables' },
  { id: 'table_payout_transfers', label: 'جدول تسليم الحوالات', group: 'tables' },
  { id: 'table_unpaid', label: 'حوالات لم تسلم', group: 'tables' },
  { id: 'table_transfers', label: 'سجل الحوالات', group: 'tables' },
  { id: 'table_exchange', label: 'جدول المصارفة', group: 'tables' },
  { id: 'table_cash_flow', label: 'القبض والصرف', group: 'tables' },
  { id: 'table_journal', label: 'القيود والإيداعات', group: 'tables' },
  { id: 'table_commissions', label: 'العمولات والمصروفات', group: 'tables' },
  { id: 'table_cash_boxes', label: 'الصناديق والخزائن', group: 'tables' },
  { id: 'table_clients', label: 'العملاء', group: 'tables' },
  { id: 'table_agents', label: 'الوكلاء', group: 'tables' },
  { id: 'table_currencies', label: 'أسعار الصرف', group: 'tables' },
  { id: 'blank_canvas', label: 'صفحة فارغة', group: 'blank' },
];

function buildTableDocument(
  title: string,
  subtitleExpr: string,
  source: ReportDataSourceKey,
  orientation: StudioOrientation = 'landscape',
  currencyFilter = 'all',
  defaultAccountId = ''
): StudioReportDocument {
  const dims = PAPER_DIMENSIONS_PX.A4[orientation];
  const pw = dims.w;
  const ph = dims.h;
  const margin = 24;
  const innerW = pw - margin * 2;

  return {
    version: 4,
    name: title,
    category: 'table',
    primarySource: source,
    page: {
      paperSize: 'A4',
      orientation,
      backgroundColor: '#ffffff',
      showGrid: true,
      snapToGrid: true,
      gridSize: 10,
      showBorderFrame: false,
      borderFrameColor: '#0f1a21',
    },
    selectedTxId: '',
    selectedAccountId: defaultAccountId,
    balanceFilter: 'all',
    statusFilter: 'all',
    currencyFilter,
    accountTypeFilter: 'all',
    dateFrom: '',
    dateTo: '',
    sortField: '',
    sortDir: 'desc',
    rowLimit: 0,
    elements: [
      el('rect', 'شريط الترويسة', margin, 20, innerW, 76, 1, {}, {
        backgroundColor: '#0f1a21',
        borderRadius: 8,
      }),
      el('image', 'شعار الشركة', pw - margin - 70, 30, 56, 56, 2, {
        imageSrc: '__COMPANY_LOGO__',
      }, { backgroundColor: '#ffffff', borderRadius: 6, padding: 3 }),
      el('text', 'عنوان التقرير', margin + 220, 28, innerW - 300, 34, 3, {
        text: title,
      }, { fontSize: 20, fontWeight: '900', color: '#ffffff', textAlign: 'right' }),
      el('field', 'العنوان الفرعي', margin + 220, 62, innerW - 300, 24, 3, {
        fieldExpr: subtitleExpr,
      }, { fontSize: 11, fontWeight: '600', color: '#2ee6d5', textAlign: 'right' }),
      el('field', 'اسم الشركة', margin + 16, 28, 200, 26, 3, {
        fieldExpr: '{Company.Name}',
      }, { fontSize: 13, fontWeight: '800', color: '#ffffff', textAlign: 'left' }),
      el('field', 'هاتف الشركة', margin + 16, 56, 200, 22, 3, {
        fieldExpr: 'هاتف: {Company.Phone}',
      }, { fontSize: 11, fontWeight: '600', color: '#cbd5e1', textAlign: 'left' }),
      el('rect', 'شريط المعلومات', margin, 96, innerW, 28, 1, {}, {
        backgroundColor: '#00d2be',
        borderRadius: 0,
      }),
      el('field', 'تاريخ الطباعة', pw - margin - 260, 99, 250, 22, 3, {
        fieldExpr: 'تاريخ الطباعة: {Print.Date}  {Print.Time}',
      }, { fontSize: 11, fontWeight: '800', color: '#071115', textAlign: 'right' }),
      el('field', 'اسم المستخدم', margin + 10, 99, 240, 22, 3, {
        fieldExpr: 'أعدّه: {Print.User}',
      }, { fontSize: 11, fontWeight: '800', color: '#071115', textAlign: 'left' }),
      el('table', `جدول ${DATA_SOURCE_META[source].shortLabel}`, margin, 136, innerW, Math.max(280, ph - 260), 2, {
        tableConfig: {
          dataSource: source,
          columns: buildColumnsForSource(source),
          headerBg: '#252a34',
          headerText: '#2ee6d5',
          zebraBg: '#f8fafc',
          footerBg: '#eef2f6',
          borderColor: '#cbd5e1',
          showRowNumbers: true,
          showTotalsRow: source !== 'currencies',
          showZebra: true,
          showBorders: true,
          fontSize: 11,
          density: 'normal',
        },
      }),
      el('signature', 'توقيع المحاسب', pw - margin - 190, ph - 98, 175, 58, 3, {
        text: 'توقيع المحاسب',
      }, { fontSize: 12, fontWeight: '800', textAlign: 'center', color: '#1e293b' }),
      el('signature', 'تدقيق الحسابات', Math.round((pw - 175) / 2), ph - 98, 175, 58, 3, {
        text: 'تدقيق الحسابات',
      }, { fontSize: 12, fontWeight: '800', textAlign: 'center', color: '#1e293b' }),
      el('signature', 'اعتماد الإدارة', margin + 15, ph - 98, 175, 58, 3, {
        text: 'اعتماد الإدارة والختم',
      }, { fontSize: 12, fontWeight: '800', textAlign: 'center', color: '#1e293b' }),
    ],
  };
}

export function buildStudioPreset(
  preset: StudioTemplatePresetId,
  defaultAccountId = '',
  defaultTxId = ''
): StudioReportDocument {
  switch (preset) {
    case 'receipt_issue_a5':
    case 'receipt_payout_a5': {
      const isPayout = preset === 'receipt_payout_a5';
      const w = 794;
      const h = 559;
      return {
        version: 4,
        name: isPayout ? 'إيصال تسليم حوالة' : 'إيصال إصدار حوالة',
        category: 'receipt',
        primarySource: isPayout ? 'payout_transfers' : 'issue_transfers',
        page: {
          paperSize: 'A5',
          orientation: 'landscape',
          backgroundColor: '#ffffff',
          showGrid: true,
          snapToGrid: true,
          gridSize: 10,
          showBorderFrame: true,
          borderFrameColor: '#0f1a21',
        },
        selectedTxId: defaultTxId,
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
        elements: [
          // Header banner
          el('rect', 'شريط علوي', 20, 18, w - 40, 74, 1, {}, {
            backgroundColor: '#0f1a21',
            borderRadius: 10,
          }),
          el('image', 'الشعار', w - 92, 27, 56, 56, 2, {
            imageSrc: '__COMPANY_LOGO__',
          }, { backgroundColor: '#ffffff', borderRadius: 8, padding: 3 }),
          el('text', 'عنوان الإيصال', 260, 26, 430, 32, 3, {
            text: isPayout ? 'سند / إيصال تسليم حوالة مالية' : 'سند / إيصال إصدار حوالة مالية',
          }, { fontSize: 19, fontWeight: '900', color: '#2ee6d5', textAlign: 'right' }),
          el('field', 'اسم الشركة', 260, 58, 430, 24, 3, {
            fieldExpr: '{Company.Name} — {Company.Phone}',
          }, { fontSize: 12, fontWeight: '700', color: '#e2e8f0', textAlign: 'right' }),
          el('rect', 'شريط رقم الحوالة', 32, 28, 195, 54, 2, {}, {
            backgroundColor: '#00d2be',
            borderRadius: 8,
          }),
          el('text', 'تسمية الرقم', 32, 31, 195, 18, 3, {
            text: 'رقم الحوالة (MTCN)',
          }, { fontSize: 10, fontWeight: '800', color: '#071115', textAlign: 'center' }),
          el('field', 'رقم الحوالة', 32, 49, 195, 28, 3, {
            fieldExpr: '{Tx.Code}',
          }, { fontSize: 16, fontWeight: '900', color: '#071115', textAlign: 'center' }),

          // Date & Status row
          el('rect', 'خلفية التاريخ', 20, 102, w - 40, 32, 1, {}, {
            backgroundColor: '#f1f5f9',
            borderColor: '#cbd5e1',
            borderWidth: 1,
            borderRadius: 6,
          }),
          el('field', 'التاريخ', 460, 106, 300, 24, 3, {
            fieldExpr: isPayout ? 'تاريخ التسليم: {Tx.CompletedAt}' : 'تاريخ الإصدار: {Tx.CreatedAt}',
          }, { fontSize: 12, fontWeight: '700', color: '#1e293b', textAlign: 'right' }),
          el('field', 'الحالة', 240, 106, 200, 24, 3, {
            fieldExpr: 'الحالة: {Tx.Status}',
          }, { fontSize: 12, fontWeight: '800', color: '#0f766e', textAlign: 'center' }),
          el('field', 'المدينة', 32, 106, 195, 24, 3, {
            fieldExpr: 'الوجهة: {Tx.DestinationCity}',
          }, { fontSize: 12, fontWeight: '800', color: '#1e293b', textAlign: 'left' }),

          // Sender & Receiver cards
          el('rect', 'بطاقة المرسل', 404, 146, 370, 96, 1, {}, {
            backgroundColor: '#f8fafc',
            borderColor: '#cbd5e1',
            borderWidth: 1,
            borderRadius: 8,
          }),
          el('text', 'عنوان المرسل', 416, 152, 344, 22, 3, {
            text: 'بيانات المرسل',
          }, { fontSize: 11, fontWeight: '900', color: '#b45309', textAlign: 'right' }),
          el('field', 'اسم المرسل', 416, 176, 344, 28, 3, {
            fieldExpr: 'الاسم: {Tx.SenderName}',
          }, { fontSize: 14, fontWeight: '800', color: '#071115', textAlign: 'right' }),
          el('field', 'هاتف المرسل', 416, 206, 344, 24, 3, {
            fieldExpr: 'الهاتف: {Tx.SenderPhone}',
          }, { fontSize: 12, fontWeight: '700', color: '#475569', textAlign: 'right' }),

          el('rect', 'بطاقة المستلم', 20, 146, 370, 96, 1, {}, {
            backgroundColor: '#f8fafc',
            borderColor: '#cbd5e1',
            borderWidth: 1,
            borderRadius: 8,
          }),
          el('text', 'عنوان المستلم', 32, 152, 344, 22, 3, {
            text: 'بيانات المستلم',
          }, { fontSize: 11, fontWeight: '900', color: '#047857', textAlign: 'right' }),
          el('field', 'اسم المستلم', 32, 176, 344, 28, 3, {
            fieldExpr: 'الاسم: {Tx.ReceiverName}',
          }, { fontSize: 14, fontWeight: '800', color: '#071115', textAlign: 'right' }),
          el('field', 'هاتف/هوية المستلم', 32, 206, 344, 24, 3, {
            fieldExpr: isPayout ? 'الهوية: {Tx.ReceiverIdNumber} | {Tx.ReceiverPhone}' : 'الهاتف: {Tx.ReceiverPhone}',
          }, { fontSize: 12, fontWeight: '700', color: '#475569', textAlign: 'right' }),

          // Amount hero card + QR
          el('rect', 'بطاقة المبلغ', 150, 256, w - 170, 88, 1, {}, {
            backgroundColor: '#fffbeb',
            borderColor: '#00d2be',
            borderWidth: 2,
            borderRadius: 10,
          }),
          el('text', 'تسمية المبلغ', 164, 264, 594, 20, 3, {
            text: isPayout ? 'المبلغ المسلّم للمستفيد' : 'مبلغ الحوالة',
          }, { fontSize: 12, fontWeight: '800', color: '#92400e', textAlign: 'center' }),
          el('field', 'قيمة المبلغ', 164, 286, 594, 40, 3, {
            fieldExpr: '{Tx.AmountWithCurrency}',
          }, { fontSize: 28, fontWeight: '900', color: '#071115', textAlign: 'center' }),
          el('field', 'العمولة', 164, 322, 594, 20, 3, {
            fieldExpr: isPayout ? 'طريقة التسليم: {Tx.PayoutMethod} • سلّمها: {Tx.PayoutBy}' : 'العمولة: {Tx.Fee} {Tx.Currency} • الوكيل: {Tx.AgentName}',
          }, { fontSize: 11, fontWeight: '700', color: '#475569', textAlign: 'center' }),

          el('qr', 'رمز QR', 20, 256, 114, 114, 3, {
            qrValue: 'CODE:{Tx.Code}|AMT:{Tx.Amount} {Tx.Currency}',
          }, { backgroundColor: '#ffffff', borderColor: '#cbd5e1', borderWidth: 1, borderRadius: 8, padding: 6 }),

          // Notes line
          el('rect', 'صندوق الملاحظات', 150, 354, w - 170, 44, 1, {}, {
            backgroundColor: '#ffffff',
            borderColor: '#cbd5e1',
            borderWidth: 1,
            borderRadius: 6,
          }),
          el('field', 'الملاحظات', 162, 360, w - 194, 32, 3, {
            fieldExpr: 'ملاحظات: {Tx.Notes}',
          }, { fontSize: 12, fontWeight: '600', color: '#334155', textAlign: 'right' }),

          // Divider & Signatures
          el('line', 'خط فاصل', 20, 418, w - 40, 4, 2, {}, {
            borderColor: '#cbd5e1',
            borderWidth: 1,
            borderStyle: 'dashed',
          }),
          el('signature', 'توقيع المستلم', 40, 442, 190, 68, 3, {
            text: isPayout ? 'توقيع المستلم وبصمته' : 'توقيع المرسل',
          }, { fontSize: 12, fontWeight: '800', textAlign: 'center', color: '#1e293b' }),
          el('signature', 'توقيع الصراف', 302, 442, 190, 68, 3, {
            text: 'توقيع الموظف / الوكيل',
          }, { fontSize: 12, fontWeight: '800', textAlign: 'center', color: '#1e293b' }),
          el('signature', 'الختم', 564, 442, 190, 68, 3, {
            text: 'ختم الشركة',
          }, { fontSize: 12, fontWeight: '800', textAlign: 'center', color: '#1e293b' }),

          el('field', 'تذييل', 20, 520, w - 40, 22, 3, {
            fieldExpr: '{Company.Address} • طُبع بواسطة {Print.User} في {Print.Date} {Print.Time}',
          }, { fontSize: 10, fontWeight: '600', color: '#64748b', textAlign: 'center' }),
        ],
      };
    }

    case 'receipt_thermal_80': {
      const w = 302;
      return {
        version: 4,
        name: 'إيصال حراري 80mm',
        category: 'receipt',
        primarySource: 'transfers',
        page: {
          paperSize: 'thermal_80',
          orientation: 'portrait',
          backgroundColor: '#ffffff',
          showGrid: true,
          snapToGrid: true,
          gridSize: 5,
          showBorderFrame: false,
          borderFrameColor: '#111827',
        },
        selectedTxId: defaultTxId,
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
        elements: [
          el('field', 'اسم الشركة', 12, 14, w - 24, 30, 2, {
            fieldExpr: '{Company.Name}',
          }, { fontSize: 16, fontWeight: '900', color: '#111827', textAlign: 'center' }),
          el('field', 'هاتف', 12, 44, w - 24, 20, 2, {
            fieldExpr: '{Company.Phone}',
          }, { fontSize: 11, fontWeight: '700', color: '#374151', textAlign: 'center' }),
          el('line', 'فاصل 1', 12, 70, w - 24, 4, 2, {}, { borderColor: '#111827', borderWidth: 1, borderStyle: 'dashed' }),
          el('text', 'عنوان الإيصال', 12, 78, w - 24, 24, 2, {
            text: 'إيصال حوالة مالية',
          }, { fontSize: 14, fontWeight: '900', color: '#111827', textAlign: 'center' }),
          el('field', 'الرقم', 12, 104, w - 24, 28, 2, {
            fieldExpr: '#{Tx.Code}',
          }, { fontSize: 16, fontWeight: '900', color: '#111827', textAlign: 'center', backgroundColor: '#f3f4f6', borderRadius: 4 }),
          el('field', 'التاريخ', 12, 138, w - 24, 20, 2, {
            fieldExpr: 'التاريخ: {Tx.CreatedAt}',
          }, { fontSize: 10, fontWeight: '700', color: '#111827', textAlign: 'center' }),
          el('line', 'فاصل 2', 12, 164, w - 24, 4, 2, {}, { borderColor: '#111827', borderWidth: 1, borderStyle: 'dashed' }),
          el('field', 'المرسل', 12, 174, w - 24, 24, 2, {
            fieldExpr: 'المرسل: {Tx.SenderName}',
          }, { fontSize: 12, fontWeight: '700', color: '#111827', textAlign: 'right' }),
          el('field', 'المستلم', 12, 200, w - 24, 24, 2, {
            fieldExpr: 'المستلم: {Tx.ReceiverName}',
          }, { fontSize: 12, fontWeight: '700', color: '#111827', textAlign: 'right' }),
          el('field', 'الهاتف', 12, 226, w - 24, 22, 2, {
            fieldExpr: 'هاتف المستلم: {Tx.ReceiverPhone}',
          }, { fontSize: 11, fontWeight: '600', color: '#374151', textAlign: 'right' }),
          el('field', 'الوجهة', 12, 250, w - 24, 22, 2, {
            fieldExpr: 'المدينة: {Tx.DestinationCity}',
          }, { fontSize: 11, fontWeight: '700', color: '#111827', textAlign: 'right' }),
          el('field', 'الوكيل', 12, 274, w - 24, 22, 2, {
            fieldExpr: 'الوكيل: {Tx.AgentName}',
          }, { fontSize: 11, fontWeight: '700', color: '#111827', textAlign: 'right' }),
          el('line', 'فاصل 3', 12, 304, w - 24, 4, 2, {}, { borderColor: '#111827', borderWidth: 2, borderStyle: 'solid' }),
          el('text', 'المبلغ', 12, 314, w - 24, 18, 2, {
            text: 'المبلغ المستحق',
          }, { fontSize: 11, fontWeight: '800', color: '#111827', textAlign: 'center' }),
          el('field', 'قيمة المبلغ', 12, 334, w - 24, 34, 2, {
            fieldExpr: '{Tx.AmountWithCurrency}',
          }, { fontSize: 22, fontWeight: '900', color: '#111827', textAlign: 'center' }),
          el('field', 'العمولة', 12, 370, w - 24, 20, 2, {
            fieldExpr: 'العمولة: {Tx.Fee} {Tx.Currency}',
          }, { fontSize: 11, fontWeight: '700', color: '#374151', textAlign: 'center' }),
          el('line', 'فاصل 4', 12, 398, w - 24, 4, 2, {}, { borderColor: '#111827', borderWidth: 1, borderStyle: 'dashed' }),
          el('qr', 'QR', 96, 412, 110, 110, 2, {
            qrValue: 'CODE:{Tx.Code}|AMT:{Tx.Amount}',
          }, { backgroundColor: '#ffffff', padding: 4 }),
          el('text', 'شكر', 12, 534, w - 24, 24, 2, {
            text: 'شكراً لتعاملكم معنا',
          }, { fontSize: 12, fontWeight: '800', color: '#111827', textAlign: 'center' }),
          el('field', 'الوقت', 12, 560, w - 24, 18, 2, {
            fieldExpr: '{Print.Date} {Print.Time} • {Print.User}',
          }, { fontSize: 9, fontWeight: '600', color: '#6b7280', textAlign: 'center' }),
        ],
      };
    }

    case 'receipt_cash_voucher': {
      const w = 794;
      return {
        version: 4,
        name: 'سند قبض / صرف نقدي',
        category: 'receipt',
        primarySource: 'cash_flow',
        page: {
          paperSize: 'A5',
          orientation: 'landscape',
          backgroundColor: '#ffffff',
          showGrid: true,
          snapToGrid: true,
          gridSize: 10,
          showBorderFrame: true,
          borderFrameColor: '#1e3a5f',
        },
        selectedTxId: defaultTxId,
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
        elements: [
          el('rect', 'ترويسة السند', 20, 20, w - 40, 72, 1, {}, {
            backgroundColor: '#0f2942',
            borderRadius: 10,
          }),
          el('field', 'نوع السند', 260, 28, 490, 32, 3, {
            fieldExpr: '{Tx.Title}',
          }, { fontSize: 20, fontWeight: '900', color: '#2ee6d5', textAlign: 'right' }),
          el('field', 'اسم الشركة', 260, 60, 490, 22, 3, {
            fieldExpr: '{Company.Name} • {Company.Phone}',
          }, { fontSize: 12, fontWeight: '700', color: '#e2e8f0', textAlign: 'right' }),
          el('rect', 'صندوق الرقم', 34, 30, 180, 50, 2, {}, {
            backgroundColor: '#ffffff',
            borderRadius: 8,
          }),
          el('field', 'رقم السند', 34, 42, 180, 28, 3, {
            fieldExpr: 'سند رقم: {Tx.Code}',
          }, { fontSize: 13, fontWeight: '900', color: '#0f2942', textAlign: 'center' }),
          el('field', 'التاريخ', 460, 110, 300, 26, 3, {
            fieldExpr: 'التاريخ: {Tx.CreatedAt}',
          }, { fontSize: 13, fontWeight: '700', color: '#1e293b', textAlign: 'right' }),
          el('rect', 'إطار المبلغ', 30, 108, 280, 52, 1, {}, {
            backgroundColor: '#f8fafc',
            borderColor: '#0f2942',
            borderWidth: 2,
            borderRadius: 8,
          }),
          el('field', 'المبلغ', 36, 116, 268, 36, 3, {
            fieldExpr: '{Tx.AmountWithCurrency}',
          }, { fontSize: 22, fontWeight: '900', color: '#0f2942', textAlign: 'center' }),
          el('rect', 'إطار التفاصيل', 24, 178, w - 48, 170, 1, {}, {
            backgroundColor: '#f8fafc',
            borderColor: '#cbd5e1',
            borderWidth: 1,
            borderRadius: 8,
          }),
          el('field', 'الجهة / الحساب', 42, 198, w - 84, 34, 3, {
            fieldExpr: 'استلمنا من / دفعنا إلى السيد: {Account.Name} / {Tx.SenderName}',
          }, { fontSize: 14, fontWeight: '800', color: '#071115', textAlign: 'right' }),
          el('line', 'سطر 1', 42, 236, w - 84, 4, 2, {}, { borderColor: '#cbd5e1', borderWidth: 1, borderStyle: 'dotted' }),
          el('field', 'البيان', 42, 254, w - 84, 42, 3, {
            fieldExpr: 'وذلك عن: {Tx.Notes}',
          }, { fontSize: 13, fontWeight: '700', color: '#334155', textAlign: 'right' }),
          el('line', 'سطر 2', 42, 300, w - 84, 4, 2, {}, { borderColor: '#cbd5e1', borderWidth: 1, borderStyle: 'dotted' }),
          el('field', 'بواسطة', 42, 312, w - 84, 24, 3, {
            fieldExpr: 'المستخدم المنفذ: {Tx.CreatedBy}',
          }, { fontSize: 11, fontWeight: '700', color: '#475569', textAlign: 'right' }),
          el('signature', 'المستلم', 44, 398, 190, 68, 3, { text: 'توقيع المستلم' }, { fontSize: 12, fontWeight: '800', textAlign: 'center' }),
          el('signature', 'المحاسب', 302, 398, 190, 68, 3, { text: 'توقيع أمين الصندوق' }, { fontSize: 12, fontWeight: '800', textAlign: 'center' }),
          el('signature', 'المدير', 560, 398, 190, 68, 3, { text: 'اعتماد الإدارة والختم' }, { fontSize: 12, fontWeight: '800', textAlign: 'center' }),
          el('field', 'العنوان', 24, 512, w - 48, 22, 3, {
            fieldExpr: '{Company.Address} • تاريخ الطباعة: {Print.Date}',
          }, { fontSize: 10, fontWeight: '600', color: '#64748b', textAlign: 'center' }),
        ],
      };
    }

    case 'table_statement':
      return buildTableDocument(
        'كشف حساب تفصيلي',
        'الحساب: {Account.Name} • الهاتف: {Account.Phone}',
        'account_statement',
        'landscape',
        'all',
        defaultAccountId
      );
    case 'table_trial_balance':
      return buildTableDocument(
        'ميزان المراجعة',
        'ملخص أرصدة الحسابات المدينة والدائنة',
        'trial_balance',
        'landscape',
        'IQD',
        defaultAccountId
      );
    case 'table_issue_transfers':
      return buildTableDocument(
        'تقرير إصدار الحوالات',
        'سندات الحوالات الصادرة والعمولات وطريقة التسوية',
        'issue_transfers',
        'landscape',
        'all',
        defaultAccountId
      );
    case 'table_payout_transfers':
      return buildTableDocument(
        'تقرير تسليم الحوالات',
        'سندات التسليم المكتملة للمستفيدين والوكلاء',
        'payout_transfers',
        'landscape',
        'all',
        defaultAccountId
      );
    case 'table_unpaid':
      return buildTableDocument(
        'حوالات واردة لم تسلم',
        'الحوالات المعلقة والجاهزة للاستلام',
        'unpaid_incoming',
        'landscape',
        'all',
        defaultAccountId
      );
    case 'table_exchange':
      return buildTableDocument(
        'تقرير الصرف وتبديل العملات',
        'عمليات شراء وبيع العملات وأسعار الصرف المنفذة',
        'exchange',
        'landscape',
        'all',
        defaultAccountId
      );
    case 'table_cash_flow':
      return buildTableDocument(
        'المقبوضات والمدفوعات النقدية',
        'سندات القبض والصرف على الصناديق والعملاء',
        'cash_flow',
        'landscape',
        'all',
        defaultAccountId
      );
    case 'table_journal':
      return buildTableDocument(
        'الإيداعات والقيود المحاسبية',
        'القيود المزدوجة والإيداعات والتحويلات الداخلية',
        'deposits_journal',
        'landscape',
        'all',
        defaultAccountId
      );
    case 'table_commissions':
      return buildTableDocument(
        'العمولات والمصروفات والإيرادات',
        'ملخص عمولات الحوالات والوكلاء وحركات المصروفات',
        'commissions_expenses',
        'landscape',
        'all',
        defaultAccountId
      );
    case 'table_cash_boxes':
      return buildTableDocument(
        'أرصدة الصناديق والخزائن',
        'الأرصدة النقدية الحالية بالدينار والدولار',
        'cash_boxes',
        'portrait',
        'all',
        defaultAccountId
      );
    case 'table_clients':
      return buildTableDocument(
        'دليل وأرصدة العملاء',
        'قائمة العملاء المعتمدين وأرصدتهم الحالية',
        'clients',
        'portrait',
        'all',
        defaultAccountId
      );
    case 'table_agents':
      return buildTableDocument(
        'كشف الوكلاء والمصارف',
        'الوكلاء المعتمدين مع الأرصدة وبيانات التواصل',
        'agents',
        'landscape',
        'all',
        defaultAccountId
      );
    case 'table_currencies':
      return buildTableDocument(
        'نشرة أسعار الصرف والعملات',
        'أسعار الشراء والبيع المعتمدة',
        'currencies',
        'portrait',
        'all',
        defaultAccountId
      );
    case 'blank_canvas':
      return {
        version: 4,
        name: 'تصميم جديد فارغ',
        category: 'custom',
        primarySource: 'transfers',
        page: {
          paperSize: 'A4',
          orientation: 'portrait',
          backgroundColor: '#ffffff',
          showGrid: true,
          snapToGrid: true,
          gridSize: 10,
          showBorderFrame: false,
          borderFrameColor: '#0f1a21',
        },
        selectedTxId: defaultTxId,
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
        elements: [],
      };
    case 'table_transfers':
    default:
      return buildTableDocument(
        'سجل الحوالات الشامل',
        'جميع الحوالات المسجلة وحالاتها الحالية',
        'transfers',
        'landscape',
        'all',
        defaultAccountId
      );
  }
}

export function createToolboxElement(
  kind: CanvasElementKind,
  x: number,
  y: number,
  zIndex: number,
  defaultSource: ReportDataSourceKey = 'transfers'
): CanvasElement {
  switch (kind) {
    case 'text':
      return el('text', 'نص حر', x, y, 180, 34, zIndex, { text: 'نص قابل للتعديل' }, {
        fontSize: 14,
        fontWeight: '700',
        textAlign: 'right',
        color: '#071115',
      });
    case 'field':
      return el('field', 'حقل بيانات', x, y, 190, 30, zIndex, { fieldExpr: '{Tx.AmountWithCurrency}' }, {
        fontSize: 14,
        fontWeight: '800',
        textAlign: 'center',
        color: '#071115',
        backgroundColor: '#f8fafc',
        borderColor: '#cbd5e1',
        borderWidth: 1,
        borderRadius: 6,
      });
    case 'rect':
      return el('rect', 'إطار / مربع', x, y, 220, 90, zIndex, {}, {
        backgroundColor: '#f8fafc',
        borderColor: '#0f1a21',
        borderWidth: 1,
        borderRadius: 8,
      });
    case 'line':
      return el('line', 'خط فاصل', x, y, 260, 6, zIndex, {}, {
        borderColor: '#64748b',
        borderWidth: 1,
        borderStyle: 'dashed',
      });
    case 'image':
      return el('image', 'شعار / صورة', x, y, 80, 80, zIndex, { imageSrc: '__COMPANY_LOGO__' }, {
        backgroundColor: '#ffffff',
        borderColor: '#cbd5e1',
        borderWidth: 1,
        borderRadius: 6,
        padding: 4,
      });
    case 'qr':
      return el('qr', 'رمز QR', x, y, 100, 100, zIndex, { qrValue: 'CODE:{Tx.Code}|AMT:{Tx.Amount}' }, {
        backgroundColor: '#ffffff',
        borderColor: '#cbd5e1',
        borderWidth: 1,
        borderRadius: 6,
        padding: 4,
      });
    case 'signature':
      return el('signature', 'خانة توقيع', x, y, 175, 64, zIndex, { text: 'التوقيع والختم' }, {
        fontSize: 12,
        fontWeight: '800',
        textAlign: 'center',
        color: '#1e293b',
      });
    case 'table':
      return el('table', 'جدول بيانات', x, y, 540, 220, zIndex, {
        tableConfig: {
          dataSource: defaultSource,
          columns: buildColumnsForSource(defaultSource),
          headerBg: '#252a34',
          headerText: '#2ee6d5',
          zebraBg: '#f8fafc',
          footerBg: '#eef2f6',
          borderColor: '#cbd5e1',
          showRowNumbers: true,
          showTotalsRow: true,
          showZebra: true,
          showBorders: true,
          fontSize: 11,
          density: 'normal',
        },
      });
  }
}

export function isStudioDocument(raw: any): raw is StudioReportDocument {
  return Boolean(raw && raw.version === 4 && Array.isArray(raw.elements) && raw.page);
}
