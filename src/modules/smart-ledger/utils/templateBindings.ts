import { TransactionRecord } from '../types';
import { StudioReportDocument, isStudioDocument } from '../components/web/screens/designerCanvasTypes';
import { AuthArchiveService } from '../../../services/authArchive';

export type TemplateOptionKey =
  | 'receipt_issue'
  | 'receipt_payout'
  | 'receipt_exchange'
  | 'receipt_cash_in'
  | 'receipt_cash_out'
  | 'receipt_journal';

export interface TemplateOptionMeta {
  key: TemplateOptionKey;
  label: string;
  primarySources: string[];
  nameHints: string[];
}

export const TEMPLATE_OPTION_LIST: TemplateOptionMeta[] = [
  {
    key: 'receipt_issue',
    label: 'إيصال إصدار حوالة',
    primarySources: ['issue_transfers'],
    nameHints: ['إصدار', 'اصدار', 'إرسال', 'ارسال'],
  },
  {
    key: 'receipt_payout',
    label: 'إيصال تسليم حوالة',
    primarySources: ['payout_transfers'],
    nameHints: ['تسليم', 'صرف حوالة'],
  },
  {
    key: 'receipt_exchange',
    label: 'إيصال صيرفة وتبديل عملات',
    primarySources: ['exchange'],
    nameHints: ['صيرفة', 'مصارفة', 'تبديل عمل'],
  },
  {
    key: 'receipt_cash_in',
    label: 'سند قبض / إيداع',
    primarySources: ['cash_flow'],
    nameHints: ['سند قبض', 'قبض', 'إيداع', 'ايداع'],
  },
  {
    key: 'receipt_cash_out',
    label: 'سند صرف / سحب',
    primarySources: ['cash_flow'],
    nameHints: ['سند صرف', 'سحب'],
  },
  {
    key: 'receipt_journal',
    label: 'سند قيد مزدوج',
    primarySources: ['deposits_journal'],
    nameHints: ['قيد مزدوج', 'القيود', 'يومية'],
  },
];

export function getTemplateOptionLabel(key?: string | null): string {
  if (!key) return '';
  return TEMPLATE_OPTION_LIST.find((o) => o.key === key)?.label || '';
}

export function resolveOptionKeyForTransaction(tx: TransactionRecord): TemplateOptionKey {
  if (tx.type === 'exchange') return 'receipt_exchange';
  if (tx.type === 'journal') return 'receipt_journal';
  if (tx.type === 'cash_in' || tx.type === 'bank_deposit') return 'receipt_cash_in';
  if (tx.type === 'cash_out') return 'receipt_cash_out';
  if (
    tx.type === 'payout' ||
    (tx.status === 'completed' &&
      (tx.type === 'transfer' || tx.type === 'transfer_outgoing' || tx.type === 'transfer_incoming'))
  ) {
    return 'receipt_payout';
  }
  return 'receipt_issue';
}

export function inferOptionKeyFromDoc(doc: Partial<StudioReportDocument> | null | undefined): TemplateOptionKey | '' {
  if (!doc) return '';
  const name = String(doc.name || '').toLowerCase();
  const src = String(doc.primarySource || '');

  if (src === 'issue_transfers') return 'receipt_issue';
  if (src === 'payout_transfers') return 'receipt_payout';
  if (src === 'exchange') return 'receipt_exchange';
  if (src === 'deposits_journal') return 'receipt_journal';

  if (name.includes('تسليم')) return 'receipt_payout';
  if (name.includes('إصدار') || name.includes('اصدار') || name.includes('إرسال')) return 'receipt_issue';
  if (name.includes('صيرفة') || name.includes('مصارفة') || name.includes('تبديل')) return 'receipt_exchange';
  if (name.includes('قيد مزدوج')) return 'receipt_journal';
  if (name.includes('سند قبض') || name.includes('إيداع') || name.includes('قبض')) return 'receipt_cash_in';
  if (name.includes('سند صرف') || name.includes('سحب')) return 'receipt_cash_out';

  if (src === 'cash_flow' && doc.category === 'receipt') return 'receipt_cash_in';
  return '';
}

export interface BoundTemplateEntry {
  id: string;
  name: string;
  boundOption?: string;
  updatedAt?: string;
  doc: StudioReportDocument;
}

const CACHE_PREFIX = 'smart_ledger_bound_template_v1_';

export function getCachedBoundTemplate(optionKey: TemplateOptionKey): BoundTemplateEntry | null {
  try {
    if (typeof window === 'undefined') return null;
    const raw = localStorage.getItem(`${CACHE_PREFIX}${optionKey}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && isStudioDocument(parsed.doc)) {
      return parsed as BoundTemplateEntry;
    }
    return null;
  } catch {
    return null;
  }
}

export function setCachedBoundTemplate(optionKey: TemplateOptionKey, entry: BoundTemplateEntry | null): void {
  try {
    if (typeof window === 'undefined') return;
    if (!entry) {
      localStorage.removeItem(`${CACHE_PREFIX}${optionKey}`);
    } else {
      localStorage.setItem(`${CACHE_PREFIX}${optionKey}`, JSON.stringify(entry));
    }
  } catch {
    // ignore storage quota errors
  }
}

export async function fetchActiveTemplateForOption(
  optionKey: TemplateOptionKey
): Promise<BoundTemplateEntry | null> {
  try {
    const res = await fetch(`/api/report-templates/active/by-option/${encodeURIComponent(optionKey)}`, {
      headers: AuthArchiveService.getAuthHeaders(),
    });
    if (!res.ok) return getCachedBoundTemplate(optionKey);
    const data = await res.json();
    if (!data?.ok || !data?.template?.reportJson) {
      setCachedBoundTemplate(optionKey, null);
      return null;
    }
    const parsedDoc =
      typeof data.template.reportJson === 'string'
        ? JSON.parse(data.template.reportJson)
        : data.template.reportJson;
    if (!isStudioDocument(parsedDoc)) {
      return null;
    }
    const entry: BoundTemplateEntry = {
      id: data.template.id,
      name: data.template.name,
      boundOption: data.template.boundOption || optionKey,
      updatedAt: data.template.updatedAt || '',
      doc: parsedDoc,
    };
    setCachedBoundTemplate(optionKey, entry);
    return entry;
  } catch {
    return getCachedBoundTemplate(optionKey);
  }
}
