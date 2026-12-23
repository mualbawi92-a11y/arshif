import {
  Account,
  Agent,
  AppNotification,
  Commission,
  PeerPairRequest,
  PeerTransfer,
  SYSTEM_ACCOUNTS,
  Transaction,
} from './types';
import type { CFThemeName } from './theme';

const KEYS = {
  transactions: 'cf_mobile_transactions_v1',
  accounts: 'cf_mobile_accounts_v1',
  commissions: 'cf_mobile_commissions_v1',
  settings: 'cf_mobile_settings_v1',
  agents: 'cf_mobile_agents_v1',
  notifications: 'cf_mobile_notifications_v1',
  peerId: 'cf_mobile_peer_id_v1',
  deviceId: 'cf_mobile_device_id_v1',
  theme: 'cf_mobile_theme_v1',
};

export interface CompanyInfo {
  name: string;
  address: string;
  phone: string;
  logo?: string;
}

export interface CFAppSettings {
  activeCurrencies: string[];
  defaultCurrency: string;
  company: CompanyInfo;
  cities: string[];
  officeName: string;
  customServerUrl?: string;
  bottomBarShortcuts?: string[];
}

export const DEFAULT_CF_SETTINGS: CFAppSettings = {
  activeCurrencies: ['IQD', 'USD', 'EUR', 'TRY'],
  defaultCurrency: 'USD',
  company: {
    name: 'مكتب الصيرفة والحوالات',
    address: 'بغداد - العراق',
    phone: '',
  },
  cities: ['بغداد', 'البصرة', 'أربيل', 'النجف', 'كربلاء', 'الموصل', 'الأنبار', 'السليمانية', 'إسطنبول', 'دبي', 'عمان'],
  officeName: 'تطبيق الموبايل',
  customServerUrl: '',
  bottomBarShortcuts: [],
};

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota errors gracefully
  }
}

export function generateId(prefix = 'cf'): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export function generateTransferNumber(): string {
  return Math.floor(1000000000 + Math.random() * 9000000000).toString();
}

export function getApiBase(): string {
  const s = getSettings();
  const custom = (s.customServerUrl || '').trim().replace(/\/$/, '');
  if (custom) return custom;
  if (typeof window !== 'undefined') {
    const injected = String((window as unknown as { __CASHFLOW_SERVER_URL__?: string }).__CASHFLOW_SERVER_URL__ || '')
      .trim()
      .replace(/\/$/, '');
    if (injected && !injected.includes('appassets.local')) return injected;
    const origin = window.location.origin || '';
    if (origin && !origin.includes('appassets.local') && !origin.startsWith('file:')) {
      return origin;
    }
  }
  return '';
}

export function getMyPeerId(): string {
  let id = localStorage.getItem(KEYS.peerId);
  if (!id) {
    id = `MOB-${Math.random().toString(36).slice(2, 10).toUpperCase()}`;
    localStorage.setItem(KEYS.peerId, id);
  }
  return id;
}

export function setMyPeerId(nextId: string): string {
  const clean = nextId.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
  if (clean) localStorage.setItem(KEYS.peerId, clean);
  return getMyPeerId();
}

export function getMyDeviceId(): string {
  let id = localStorage.getItem(KEYS.deviceId);
  if (!id) {
    id = `DEV-${Math.random().toString(36).slice(2, 10).toUpperCase()}`;
    localStorage.setItem(KEYS.deviceId, id);
  }
  return id;
}

export function getCFTheme(): CFThemeName {
  const saved = localStorage.getItem(KEYS.theme) as CFThemeName | null;
  if (saved && ['dark', 'light', 'midnight', 'ocean', 'charcoal'].includes(saved)) return saved;
  return 'dark';
}

export function saveCFTheme(theme: CFThemeName): void {
  localStorage.setItem(KEYS.theme, theme);
}

export function getSettings(): CFAppSettings {
  const saved = readJson<Partial<CFAppSettings>>(KEYS.settings, {});
  return {
    ...DEFAULT_CF_SETTINGS,
    ...saved,
    company: { ...DEFAULT_CF_SETTINGS.company, ...(saved.company || {}) },
    activeCurrencies:
      Array.isArray(saved.activeCurrencies) && saved.activeCurrencies.length > 0
        ? saved.activeCurrencies
        : DEFAULT_CF_SETTINGS.activeCurrencies,
    cities: Array.isArray(saved.cities) ? saved.cities : DEFAULT_CF_SETTINGS.cities,
    bottomBarShortcuts: Array.isArray(saved.bottomBarShortcuts)
      ? saved.bottomBarShortcuts
      : [],
  };
}

export function saveSettings(patch: Partial<CFAppSettings>): CFAppSettings {
  const cur = getSettings();
  const next: CFAppSettings = {
    ...cur,
    ...patch,
    company: patch.company ? { ...cur.company, ...patch.company } : cur.company,
  };
  writeJson(KEYS.settings, next);
  return next;
}

export function ensureSystemAccounts(): Account[] {
  const accounts = readJson<Account[]>(KEYS.accounts, []);
  let changed = false;

  for (const sys of SYSTEM_ACCOUNTS) {
    const existing = accounts.find((a) => a.id === sys.id);
    if (!existing) {
      accounts.push({
        id: sys.id,
        name: sys.name,
        type: 'system',
        systemType: sys.systemType,
        currency: 'IQD',
        balance: 0,
        balances: {},
        isEssential: true,
        createdAt: new Date().toISOString(),
      });
      changed = true;
    }
  }

  if (changed) writeJson(KEYS.accounts, accounts);
  return accounts;
}

export function getAccounts(): Account[] {
  return ensureSystemAccounts();
}

export function saveAccount(account: Account): Account[] {
  const list = getAccounts();
  const idx = list.findIndex((a) => a.id === account.id);
  if (idx >= 0) list[idx] = account;
  else list.push(account);
  writeJson(KEYS.accounts, list);
  return recalculateAllBalances();
}

export function deleteAccount(id: string): Account[] {
  const list = getAccounts().filter((a) => a.id !== id || a.type === 'system');
  writeJson(KEYS.accounts, list);
  return recalculateAllBalances();
}

export function getTransactions(): Transaction[] {
  return readJson<Transaction[]>(KEYS.transactions, []);
}

export function saveTransaction(tx: Transaction): Transaction[] {
  const list = getTransactions();
  list.unshift(tx);
  writeJson(KEYS.transactions, list);
  recalculateAllBalances();
  return list;
}

export function updateTransaction(id: string, patch: Partial<Transaction>): Transaction[] {
  const list = getTransactions();
  const idx = list.findIndex((t) => t.id === id);
  if (idx >= 0) {
    list[idx] = { ...list[idx], ...patch, updatedAt: new Date().toISOString() };
    writeJson(KEYS.transactions, list);
    recalculateAllBalances();
  }
  return list;
}

export function deleteTransaction(id: string): Transaction[] {
  const list = getTransactions().filter((t) => t.id !== id);
  writeJson(KEYS.transactions, list);
  recalculateAllBalances();
  return list;
}

export function deleteAllClosingEntries(): number {
  const all = getTransactions();
  const kept = all.filter(
    (t) => !(t.isClosingEntry === true || t.notes?.includes('إقفال المصاريف والأرباح'))
  );
  const removed = all.length - kept.length;
  if (removed > 0) {
    writeJson(KEYS.transactions, kept);
    recalculateAllBalances();
  }
  return removed;
}

export function getCommissions(): Commission[] {
  return readJson<Commission[]>(KEYS.commissions, []);
}

export function saveCommission(c: Commission): Commission[] {
  const list = getCommissions();
  list.unshift(c);
  writeJson(KEYS.commissions, list);
  recalculateAllBalances();
  return list;
}

export function deleteCommission(id: string): Commission[] {
  const list = getCommissions().filter((c) => c.id !== id);
  writeJson(KEYS.commissions, list);
  recalculateAllBalances();
  return list;
}

export function getAgents(): Agent[] {
  return readJson<Agent[]>(KEYS.agents, []);
}

export function saveAgent(agent: Agent): Agent[] {
  const list = getAgents();
  const idx = list.findIndex((a) => a.id === agent.id || a.peerId === agent.peerId);
  if (idx >= 0) list[idx] = agent;
  else list.unshift(agent);
  writeJson(KEYS.agents, list);
  return list;
}

export function deleteAgent(id: string): Agent[] {
  const list = getAgents().filter((a) => a.id !== id);
  writeJson(KEYS.agents, list);
  return list;
}

export function getNotifications(): AppNotification[] {
  return readJson<AppNotification[]>(KEYS.notifications, []);
}

export function addNotification(title: string, body: string): void {
  const list = getNotifications();
  list.unshift({
    id: generateId('ntf'),
    title,
    body,
    source: 'local',
    read: false,
    createdAt: new Date().toISOString(),
  });
  writeJson(KEYS.notifications, list.slice(0, 80));
}

export function markAllNotificationsRead(): AppNotification[] {
  const list = getNotifications().map((n) => ({ ...n, read: true }));
  writeJson(KEYS.notifications, list);
  return list;
}

export function recalculateAllBalances(): Account[] {
  const accounts = ensureSystemAccounts();
  const transactions = getTransactions();
  const commissions = getCommissions();

  for (const acc of accounts) {
    acc.balance = 0;
    acc.balances = {};
  }

  const bump = (acc: Account | undefined, currency: string, delta: number) => {
    if (!acc || !Number.isFinite(delta) || delta === 0) return;
    if (!acc.balances) acc.balances = {};
    acc.balances[currency] = (acc.balances[currency] || 0) + delta;
  };

  const sorted = [...transactions].sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
  );

  for (const t of sorted) {
    if (t.status === 'cancelled') continue;
    const currency = t.currency || 'USD';

    if (t.type === 'currency_exchange') {
      const isSell = Boolean(t.notes?.includes('بيع'));
      const isBuy = Boolean(t.notes?.includes('شراء'));
      const isCash = Boolean(t.notes?.includes('نقدي'));
      const toCurrency = t.toCurrency || 'IQD';
      const trading = accounts.find((a) => a.id === 'sys_currency_trading');
      if (isCash) {
        const cashBox = accounts.find((a) => a.id === 'sys_cash_box');
        if (isSell) {
          bump(trading, currency, -t.amount);
          bump(cashBox, currency, t.amount);
          if (t.toAmount) {
            bump(trading, toCurrency, t.toAmount);
            bump(cashBox, toCurrency, -t.toAmount);
          }
        } else if (isBuy) {
          bump(trading, currency, t.amount);
          bump(cashBox, currency, -t.amount);
          if (t.toAmount) {
            bump(trading, toCurrency, -t.toAmount);
            bump(cashBox, toCurrency, t.toAmount);
          }
        }
      } else {
        const clientAcc = accounts.find((a) => a.id === t.accountId);
        if (isSell) {
          bump(trading, currency, -t.amount);
          bump(clientAcc, currency, t.amount);
          if (t.toAmount) {
            bump(clientAcc, toCurrency, -t.toAmount);
            bump(trading, toCurrency, t.toAmount);
          }
        } else if (isBuy) {
          bump(clientAcc, currency, -t.amount);
          bump(trading, currency, t.amount);
          if (t.toAmount) {
            bump(trading, toCurrency, -t.toAmount);
            bump(clientAcc, toCurrency, t.toAmount);
          }
        }
      }
      continue;
    }

    const isCashTransaction = Boolean(t.senderName && !t.accountId);

    if (t.type === 'bank_deposit' && isCashTransaction) {
      bump(accounts.find((a) => a.id === 'sys_cash_box'), currency, -t.amount);
      bump(accounts.find((a) => a.id === t.toAccountId), currency, t.amount);
      continue;
    }

    if ((t.type === 'transfer' || t.type === 'outgoing_transfer') && isCashTransaction) {
      const cashBox = accounts.find((a) => a.id === 'sys_cash_box');
      const deliveryAcc = accounts.find((a) => a.id === t.toAccountId);
      if (t.type === 'transfer') {
        bump(cashBox, currency, t.amount);
        bump(deliveryAcc, currency, -t.amount);
      } else {
        bump(cashBox, currency, -t.amount);
        bump(deliveryAcc, currency, t.amount);
      }
      continue;
    }

    if (t.type === 'receipt') {
      bump(accounts.find((a) => a.id === t.accountId), currency, t.amount);
      bump(accounts.find((a) => a.id === t.toAccountId), currency, -t.amount);
    } else if (t.type === 'payment') {
      bump(accounts.find((a) => a.id === t.toAccountId), currency, -t.amount);
      bump(accounts.find((a) => a.id === t.accountId), currency, t.amount);
    } else if ((t.type === 'journal_entry' || t.type === 'accounting_entry') && t.journalLines?.length) {
      for (const line of t.journalLines) {
        const lineCur = line.currency || currency;
        bump(accounts.find((a) => a.id === line.accountId), lineCur, (line.credit || 0) - (line.debit || 0));
      }
    } else {
      const debitAcc = t.accountId ? accounts.find((a) => a.id === t.accountId) : undefined;
      const creditAcc = t.toAccountId ? accounts.find((a) => a.id === t.toAccountId) : undefined;
      bump(debitAcc, currency, -t.amount);
      bump(creditAcc, currency, t.amount);
      if (debitAcc && !creditAcc) {
        bump(accounts.find((a) => a.id === 'sys_cash_box'), currency, t.amount);
      } else if (!debitAcc && creditAcc) {
        bump(accounts.find((a) => a.id === 'sys_cash_box'), currency, -t.amount);
      }
    }
  }

  for (const c of commissions) {
    if (!c.amount || c.amount <= 0) continue;
    const isEarned = c.type === 'earned';
    const commAcc =
      (c.commissionAccountId ? accounts.find((a) => a.id === c.commissionAccountId) : undefined) ||
      accounts.find((a) => a.systemType === (isEarned ? 'commission_earned' : 'commission_paid'));
    if (isEarned) {
      bump(commAcc, c.currency, c.amount);
      if (c.accountId) bump(accounts.find((a) => a.id === c.accountId), c.currency, -c.amount);
    } else {
      bump(commAcc, c.currency, -c.amount);
      if (c.accountId) bump(accounts.find((a) => a.id === c.accountId), c.currency, c.amount);
    }
  }

  for (const acc of accounts) {
    const primary = acc.balances?.[acc.currency];
    acc.balance = typeof primary === 'number' ? primary : 0;
  }

  writeJson(KEYS.accounts, accounts);
  return accounts;
}

export function getTransactionsForAccount(accountId: string): Transaction[] {
  return getTransactions().filter((t) => {
    if (t.accountId === accountId || t.toAccountId === accountId) return true;
    if (
      (t.type === 'accounting_entry' || t.type === 'journal_entry') &&
      t.journalLines?.some((l) => l.accountId === accountId)
    ) {
      return true;
    }
    if (accountId === 'sys_cash_box') {
      const isCash = Boolean(t.senderName && !t.accountId);
      if (isCash && (t.type === 'transfer' || t.type === 'outgoing_transfer' || t.type === 'bank_deposit')) return true;
      if (t.type === 'currency_exchange' && t.notes?.includes('نقدي')) return true;
    }
    if (accountId === 'sys_currency_trading' && t.type === 'currency_exchange') return true;
    return false;
  });
}

export function exportMobileBackupJson(): string {
  return JSON.stringify(
    {
      app: 'cash-flow-mobile',
      version: 1,
      exportedAt: new Date().toISOString(),
      peerId: getMyPeerId(),
      settings: getSettings(),
      accounts: getAccounts(),
      transactions: getTransactions(),
      commissions: getCommissions(),
      agents: getAgents(),
      notifications: getNotifications(),
    },
    null,
    2
  );
}

export function importMobileBackupJson(raw: string): { ok: boolean; error?: string } {
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return { ok: false, error: 'ملف النسخة الاحتياطية غير صالح' };
    if (Array.isArray(parsed.accounts)) writeJson(KEYS.accounts, parsed.accounts);
    if (Array.isArray(parsed.transactions)) writeJson(KEYS.transactions, parsed.transactions);
    if (Array.isArray(parsed.commissions)) writeJson(KEYS.commissions, parsed.commissions);
    if (Array.isArray(parsed.agents)) writeJson(KEYS.agents, parsed.agents);
    if (Array.isArray(parsed.notifications)) writeJson(KEYS.notifications, parsed.notifications);
    if (parsed.settings) writeJson(KEYS.settings, parsed.settings);
    recalculateAllBalances();
    return { ok: true };
  } catch {
    return { ok: false, error: 'تعذر قراءة ملف JSON' };
  }
}

export function clearAllMobileData(): void {
  Object.values(KEYS).forEach((k) => {
    if (k !== KEYS.deviceId && k !== KEYS.peerId) localStorage.removeItem(k);
  });
  ensureSystemAccounts();
}

// ===== Live API Calls to the integrated Express backend (server/mobileLinkModule.ts) =====

export async function fetchAppConfig(): Promise<{
  reviewMode: boolean;
  officePeerId?: string;
  officeName?: string;
} | null> {
  try {
    const res = await fetch(`${getApiBase()}/api/app-config`);
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export async function fetchContactInfo(): Promise<{
  whatsapp: string;
  phone: string;
  facebook: string;
  website: string;
}> {
  try {
    const res = await fetch(`${getApiBase()}/api/contact-info`);
    if (!res.ok) return { whatsapp: '', phone: '', facebook: '', website: '' };
    return await res.json();
  } catch {
    return { whatsapp: '', phone: '', facebook: '', website: '' };
  }
}

export async function fetchServerAnnouncements(): Promise<AppNotification[]> {
  try {
    const res = await fetch(`${getApiBase()}/api/announcements`);
    if (!res.ok) return [];
    const data = await res.json();
    const list = Array.isArray(data) ? data : [];
    return list.map((a: any) => ({
      id: a.id || generateId('ann'),
      title: a.title || 'إعلان',
      body: a.body || '',
      source: 'server' as const,
      read: true,
      createdAt: a.created_at || new Date().toISOString(),
    }));
  } catch {
    return [];
  }
}

export async function registerMobileDevice(): Promise<{
  status?: string;
  subscription_type?: string;
  transaction_limit?: number;
} | null> {
  try {
    const res = await fetch(`${getApiBase()}/api/register-device`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ deviceId: getMyDeviceId(), label: getSettings().officeName }),
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export async function activateMobileDevice(code: string): Promise<{ ok: boolean; message: string }> {
  try {
    const res = await fetch(`${getApiBase()}/api/activate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ deviceId: getMyDeviceId(), code: code.trim() }),
    });
    const data = await res.json();
    if (!res.ok || data?.success === false) {
      return { ok: false, message: data?.message || data?.error || 'كود التفعيل غير صالح' };
    }
    return { ok: true, message: data?.message || 'تم تفعيل الجهاز بنجاح' };
  } catch {
    return { ok: false, message: 'تعذر الاتصال بالخادم' };
  }
}

export async function registerPeerOnServer(): Promise<void> {
  try {
    await fetch(`${getApiBase()}/api/network/register-peer`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        peerId: getMyPeerId(),
        officeName: getSettings().officeName || getSettings().company.name,
      }),
    });
  } catch {
    // ignore offline error
  }
}

export async function fetchIncomingPairRequests(): Promise<PeerPairRequest[]> {
  try {
    const res = await fetch(
      `${getApiBase()}/api/network/pair-requests?peerId=${encodeURIComponent(getMyPeerId())}`
    );
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

export async function fetchSentPairRequests(): Promise<PeerPairRequest[]> {
  try {
    const res = await fetch(
      `${getApiBase()}/api/network/pair-requests/sent?peerId=${encodeURIComponent(getMyPeerId())}`
    );
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

export async function sendPairRequest(toPeerId: string): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetch(`${getApiBase()}/api/network/pair-requests`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fromPeerId: getMyPeerId(),
        fromOfficeName: getSettings().officeName || getSettings().company.name,
        toPeerId: toPeerId.trim().toUpperCase(),
      }),
    });
    const data = await res.json();
    if (!res.ok) return { ok: false, error: data?.error || 'فشل إرسال طلب الربط' };
    return { ok: true };
  } catch {
    return { ok: false, error: 'تعذر الاتصال بالخادم' };
  }
}

export async function respondPairRequest(
  id: string,
  status: 'accepted' | 'rejected'
): Promise<boolean> {
  try {
    const res = await fetch(`${getApiBase()}/api/network/pair-requests/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function cancelPartnership(agentPeerId: string): Promise<void> {
  try {
    await fetch(`${getApiBase()}/api/network/pair-requests/cancel-partnership`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ myPeerId: getMyPeerId(), agentPeerId }),
    });
  } catch {
    // ignore
  }
}

export async function fetchIncomingNetworkTransfers(): Promise<PeerTransfer[]> {
  try {
    const res = await fetch(
      `${getApiBase()}/api/network/transfers/incoming/${encodeURIComponent(getMyPeerId())}`
    );
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

export async function fetchOutgoingNetworkTransfers(): Promise<PeerTransfer[]> {
  try {
    const res = await fetch(
      `${getApiBase()}/api/network/transfers/outgoing/${encodeURIComponent(getMyPeerId())}`
    );
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

export async function sendNetworkTransfer(payload: {
  toPeerId: string;
  senderName: string;
  beneficiaryName: string;
  beneficiaryPhone?: string;
  receivingCity?: string;
  amount: number;
  currency: string;
  transferNumber?: string;
  notes?: string;
}): Promise<{ ok: boolean; transfer?: PeerTransfer; error?: string }> {
  try {
    const res = await fetch(`${getApiBase()}/api/network/transfers`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fromPeerId: getMyPeerId(),
        fromOfficeName: getSettings().officeName || getSettings().company.name,
        ...payload,
        transferNumber: payload.transferNumber || generateTransferNumber(),
      }),
    });
    const data = await res.json();
    if (!res.ok) return { ok: false, error: data?.error || 'تعذر إرسال الحوالة' };
    return { ok: true, transfer: data };
  } catch {
    return { ok: false, error: 'تعذر الاتصال بالخادم' };
  }
}

export async function networkTransferAction(
  id: string,
  action: 'approve' | 'reject' | 'cancel' | 'deliver',
  otp?: string
): Promise<{ ok: boolean; error?: string; data?: any }> {
  try {
    const res = await fetch(
      `${getApiBase()}/api/network/transfers/${encodeURIComponent(id)}/${action}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(otp ? { otp } : {}),
      }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, error: data?.error || 'تعذر تنفيذ العملية' };
    return { ok: true, data };
  } catch {
    return { ok: false, error: 'تعذر الاتصال بالخادم' };
  }
}
