import { Express, Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import JSZip from 'jszip';
import { AuthedRequest, requireAuth, readGlobalSystemSettingsSync } from './idArchiveModule';

const DATA_DIR = process.env.SMART_LEDGER_DATA_DIR
  ? path.resolve(process.env.SMART_LEDGER_DATA_DIR)
  : process.env.ARCHIVE_DATA_DIR
  ? path.resolve(process.env.ARCHIVE_DATA_DIR)
  : path.resolve(process.cwd(), 'data');

const MOBILE_LINK_FILE = path.join(DATA_DIR, 'mobile_link.json');

export interface MobilePeerRecord {
  peerId: string;
  officeName: string;
  lastSeen: string;
}

export interface MobilePairRequest {
  id: string;
  fromPeerId: string;
  fromOfficeName: string;
  toPeerId: string;
  status: 'pending' | 'accepted' | 'rejected' | 'partnership_cancelled';
  createdAt: string;
}

export interface MobilePeerTransfer {
  id: string;
  fromPeerId: string;
  toPeerId: string;
  fromOfficeName: string;
  senderName: string;
  beneficiaryName: string;
  beneficiaryPhone: string | null;
  amount: number;
  currency: string;
  receivingCity: string | null;
  notes: string | null;
  commission: number;
  commissionCurrency: string;
  transferNumber: string;
  otp: string | null;
  otpExpiry: string | null;
  status: 'awaiting_approval' | 'pending' | 'otp_generated' | 'delivered' | 'cancelled' | 'rejected';
  createdAt: string;
  deliveredAt: string | null;
}

export interface MobileDeviceRecord {
  id: string;
  device_id: string;
  label?: string;
  status: 'pending' | 'activated';
  subscription_type: 'monthly' | 'annual' | 'lifetime';
  transaction_limit: number;
  activated_at: string | null;
  created_at: string;
  last_seen: string;
}

export interface MobileActivationCode {
  id: string;
  code: string;
  device_id: string | null;
  is_used: boolean;
  subscription_type: 'monthly' | 'annual' | 'lifetime';
  activated_at: string | null;
  created_at: string;
}

export interface MobileAnnouncement {
  id: string;
  title: string;
  body: string;
  is_active: boolean;
  created_at: string;
}

export interface MobileAppConfig {
  reviewMode: boolean;
  whatsapp: string;
  phone: string;
  facebook: string;
  website: string;
}

export interface MobileLinkStore {
  officePeerId: string;
  officeName: string;
  peers: MobilePeerRecord[];
  pairRequests: MobilePairRequest[];
  transfers: MobilePeerTransfer[];
  devices: MobileDeviceRecord[];
  activationCodes: MobileActivationCode[];
  announcements: MobileAnnouncement[];
  config: MobileAppConfig;
}

function generatePeerId(): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let out = 'PEER-';
  for (let i = 0; i < 8; i++) {
    out += chars.charAt(crypto.randomInt(0, chars.length));
  }
  return out;
}

function generateTransferId(): string {
  return 'TRF-' + crypto.randomInt(100000000, 999999999).toString();
}

function generateTransferNumber(): string {
  return crypto.randomInt(10000000, 99999999).toString();
}

function generateOTPCode(): string {
  return crypto.randomInt(100000, 999999).toString();
}

function generatePairRequestId(): string {
  return 'REQ-' + crypto.randomInt(100000000, 999999999).toString();
}

function generateActivationCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const seg = () =>
    Array.from({ length: 4 }, () => chars.charAt(crypto.randomInt(0, chars.length))).join('');
  return `${seg()}-${seg()}-${seg()}`;
}

function createDefaultStore(): MobileLinkStore {
  let companyName = 'المركز الرئيسي';
  let companyPhone = '';
  try {
    const gs = readGlobalSystemSettingsSync();
    if (gs?.companyName) companyName = gs.companyName;
    if (gs?.companyPhone) companyPhone = gs.companyPhone;
  } catch {}
  const officePeerId = generatePeerId();
  const now = new Date().toISOString();
  return {
    officePeerId,
    officeName: companyName,
    peers: [{ peerId: officePeerId, officeName: companyName, lastSeen: now }],
    pairRequests: [],
    transfers: [],
    devices: [],
    activationCodes: [],
    announcements: [],
    config: {
      reviewMode: false,
      whatsapp: companyPhone,
      phone: companyPhone,
      facebook: '',
      website: '',
    },
  };
}

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function readStore(): MobileLinkStore {
  ensureDataDir();
  if (!fs.existsSync(MOBILE_LINK_FILE)) {
    const initial = createDefaultStore();
    writeStore(initial);
    return initial;
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(MOBILE_LINK_FILE, 'utf-8')) as Partial<MobileLinkStore>;
    const fallback = createDefaultStore();
    const store: MobileLinkStore = {
      officePeerId: String(parsed.officePeerId || fallback.officePeerId).trim().toUpperCase(),
      officeName: String(parsed.officeName || fallback.officeName).trim(),
      peers: Array.isArray(parsed.peers) ? parsed.peers : [],
      pairRequests: Array.isArray(parsed.pairRequests) ? parsed.pairRequests : [],
      transfers: Array.isArray(parsed.transfers) ? parsed.transfers : [],
      devices: Array.isArray(parsed.devices) ? parsed.devices : [],
      activationCodes: Array.isArray(parsed.activationCodes) ? parsed.activationCodes : [],
      announcements: Array.isArray(parsed.announcements) ? parsed.announcements : [],
      config: {
        reviewMode: Boolean(parsed.config?.reviewMode),
        whatsapp: String(parsed.config?.whatsapp || ''),
        phone: String(parsed.config?.phone || ''),
        facebook: String(parsed.config?.facebook || ''),
        website: String(parsed.config?.website || ''),
      },
    };
    if (!store.peers.some((p) => p.peerId.toUpperCase() === store.officePeerId)) {
      store.peers.unshift({
        peerId: store.officePeerId,
        officeName: store.officeName,
        lastSeen: new Date().toISOString(),
      });
    }
    return store;
  } catch {
    const initial = createDefaultStore();
    writeStore(initial);
    return initial;
  }
}

function writeStore(store: MobileLinkStore) {
  ensureDataDir();
  const tempPath = `${MOBILE_LINK_FILE}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(store, null, 2), 'utf-8');
  fs.renameSync(tempPath, MOBILE_LINK_FILE);
}

function normalizePeerId(raw: unknown): string {
  return String(raw || '').trim().toUpperCase().slice(0, 64);
}

function resolveRequestBaseUrl(req: Request): string {
  try {
    const gs = readGlobalSystemSettingsSync();
    if (gs?.primaryDomain) {
      const proto = gs.sslEnabled ? 'https' : 'http';
      const portSuffix =
        gs.serverPort && gs.serverPort !== 80 && gs.serverPort !== 443 ? `:${gs.serverPort}` : '';
      return `${proto}://${gs.primaryDomain}${portSuffix}`;
    }
  } catch {}
  const proto = (req.headers['x-forwarded-proto'] as string)?.split(',')[0]?.trim() || req.protocol || 'http';
  const host = (req.headers['x-forwarded-host'] as string)?.split(',')[0]?.trim() || req.headers.host || 'localhost:3000';
  return `${proto}://${host}`;
}

export function isMobilePublicApiPath(pathname: string): boolean {
  return (
    pathname.startsWith('/api/network/') ||
    pathname === '/api/app-config' ||
    pathname === '/api/contact-info' ||
    pathname === '/api/device-limit' ||
    pathname === '/api/announcements' ||
    pathname === '/api/register-device' ||
    pathname === '/api/check-activation' ||
    pathname === '/api/activate'
  );
}

export function registerMobileLinkRoutes(app: Express) {
  // Ensure initial store file exists so the desktop office has a stable Peer ID immediately
  readStore();

  // ═══════════════════════════════════════════════════════════════════════════
  // 1) Cash-Flow Mobile App Public Compatible Routes (Exact JSON contract)
  // ═══════════════════════════════════════════════════════════════════════════

  app.get('/api/app-config', (_req: Request, res: Response) => {
    const store = readStore();
    return res.json({
      reviewMode: store.config.reviewMode,
      officePeerId: store.officePeerId,
      officeName: store.officeName,
      linkedSystem: 'unified-desktop',
    });
  });

  app.get('/api/contact-info', (_req: Request, res: Response) => {
    const store = readStore();
    let fallbackPhone = '';
    try {
      const gs = readGlobalSystemSettingsSync();
      fallbackPhone = gs?.companyPhone || '';
    } catch {}
    return res.json({
      whatsapp: store.config.whatsapp || fallbackPhone,
      phone: store.config.phone || fallbackPhone,
      facebook: store.config.facebook || '',
      website: store.config.website || '',
    });
  });

  app.get('/api/device-limit', (req: Request, res: Response) => {
    const deviceId = String(req.query.device_id || '').trim();
    if (!deviceId) return res.json({ limit: 100 });
    const store = readStore();
    const dev = store.devices.find((d) => d.device_id === deviceId);
    const limit = dev && typeof dev.transaction_limit === 'number' ? dev.transaction_limit : 100;
    return res.json({ limit });
  });

  app.get('/api/announcements', (_req: Request, res: Response) => {
    const store = readStore();
    return res.json(store.announcements.filter((a) => a.is_active));
  });

  app.post('/api/register-device', (req: Request, res: Response) => {
    const deviceId = String(req.body?.device_id || '').trim().slice(0, 128);
    if (!deviceId) return res.json({ success: false });
    const store = readStore();
    const now = new Date().toISOString();
    const existing = store.devices.find((d) => d.device_id === deviceId);
    if (existing) {
      existing.last_seen = now;
    } else {
      store.devices.unshift({
        id: 'DEV-' + crypto.randomBytes(4).toString('hex').toUpperCase(),
        device_id: deviceId,
        label: String(req.body?.label || req.body?.device_name || '').trim().slice(0, 80) || undefined,
        status: 'pending',
        subscription_type: 'annual',
        transaction_limit: 100,
        activated_at: null,
        created_at: now,
        last_seen: now,
      });
    }
    writeStore(store);
    return res.json({ success: true });
  });

  app.post('/api/check-activation', (req: Request, res: Response) => {
    const deviceId = String(req.body?.device_id || '').trim();
    if (!deviceId) return res.json({ activated: false });
    const store = readStore();

    const codeMatch = store.activationCodes.find((c) => c.is_used && c.device_id === deviceId);
    if (codeMatch) {
      return res.json({
        activated: true,
        code: codeMatch.code,
        activated_at: codeMatch.activated_at,
        subscription_type: codeMatch.subscription_type || 'lifetime',
      });
    }

    const devMatch = store.devices.find((d) => d.device_id === deviceId && d.status === 'activated');
    if (devMatch) {
      devMatch.last_seen = new Date().toISOString();
      writeStore(store);
      return res.json({
        activated: true,
        activated_at: devMatch.activated_at,
        subscription_type: devMatch.subscription_type || 'lifetime',
      });
    }

    return res.json({ activated: false });
  });

  app.post('/api/activate', (req: Request, res: Response) => {
    const code = String(req.body?.code || '').toUpperCase().trim();
    const deviceId = String(req.body?.device_id || '').trim();
    if (!code || !deviceId) {
      return res.status(400).json({ error: 'Code and device ID required', success: false });
    }
    const store = readStore();
    const record = store.activationCodes.find((c) => c.code.toUpperCase() === code);
    if (!record) {
      return res.status(404).json({ error: 'Invalid code', success: false });
    }
    if (record.is_used && record.device_id !== deviceId) {
      return res.status(403).json({ error: 'Code already used on another device', success: false });
    }
    if (!record.is_used) {
      record.is_used = true;
      record.device_id = deviceId;
      record.activated_at = new Date().toISOString();
    }
    const now = new Date().toISOString();
    const dev = store.devices.find((d) => d.device_id === deviceId);
    if (dev) {
      dev.status = 'activated';
      dev.subscription_type = record.subscription_type;
      dev.activated_at = record.activated_at;
      dev.last_seen = now;
    } else {
      store.devices.unshift({
        id: 'DEV-' + crypto.randomBytes(4).toString('hex').toUpperCase(),
        device_id: deviceId,
        status: 'activated',
        subscription_type: record.subscription_type,
        transaction_limit: -1,
        activated_at: record.activated_at,
        created_at: now,
        last_seen: now,
      });
    }
    writeStore(store);
    return res.json({
      success: true,
      message: 'Activated successfully',
      activated_at: record.activated_at,
      subscription_type: record.subscription_type || 'annual',
    });
  });

  // ── P2P Agent Network & Mobile Transfers ───────────────────────────────────

  app.post('/api/network/register-peer', (req: Request, res: Response) => {
    const peerId = normalizePeerId(req.body?.peerId);
    const officeName = String(req.body?.officeName || '').trim().slice(0, 120);
    if (!peerId) return res.status(400).json({ error: 'peerId مطلوب' });
    const store = readStore();
    const now = new Date().toISOString();
    const existing = store.peers.find((p) => p.peerId.toUpperCase() === peerId);
    if (existing) {
      if (officeName) existing.officeName = officeName;
      existing.lastSeen = now;
    } else {
      store.peers.unshift({ peerId, officeName: officeName || peerId, lastSeen: now });
    }
    writeStore(store);
    return res.json({ success: true, officePeerId: store.officePeerId, officeName: store.officeName });
  });

  app.post('/api/network/transfers', (req: Request, res: Response) => {
    const fromPeerId = normalizePeerId(req.body?.fromPeerId);
    const toPeerId = normalizePeerId(req.body?.toPeerId);
    const fromOfficeName = String(req.body?.fromOfficeName || '').trim().slice(0, 120);
    const senderName = String(req.body?.senderName || '').trim().slice(0, 120);
    const beneficiaryName = String(req.body?.beneficiaryName || '').trim().slice(0, 120);
    const beneficiaryPhone = req.body?.beneficiaryPhone ? String(req.body.beneficiaryPhone).trim().slice(0, 40) : null;
    const amount = Number(req.body?.amount);
    const currency = String(req.body?.currency || 'USD').trim().toUpperCase().slice(0, 12);
    const receivingCity = req.body?.receivingCity ? String(req.body.receivingCity).trim().slice(0, 80) : null;
    const notes = req.body?.notes ? String(req.body.notes).trim().slice(0, 400) : null;
    const commission = Number(req.body?.commission || 0) || 0;
    const commissionCurrency = String(req.body?.commissionCurrency || currency).trim().toUpperCase().slice(0, 12);

    if (!fromPeerId || !toPeerId || !senderName || !beneficiaryName || !Number.isFinite(amount) || amount <= 0 || !currency) {
      return res.status(400).json({ error: 'بيانات غير مكتملة' });
    }

    const store = readStore();
    const record: MobilePeerTransfer = {
      id: generateTransferId(),
      fromPeerId,
      toPeerId,
      fromOfficeName: fromOfficeName || store.peers.find((p) => p.peerId === fromPeerId)?.officeName || fromPeerId,
      senderName,
      beneficiaryName,
      beneficiaryPhone,
      amount,
      currency,
      receivingCity,
      notes,
      commission,
      commissionCurrency,
      transferNumber: generateTransferNumber(),
      otp: generateOTPCode(),
      otpExpiry: null,
      status: req.body?.status === 'awaiting_approval' ? 'awaiting_approval' : 'pending',
      createdAt: new Date().toISOString(),
      deliveredAt: null,
    };

    store.transfers.unshift(record);
    writeStore(store);
    return res.json(record);
  });

  app.get('/api/network/transfers/incoming/:peerId', (req: Request, res: Response) => {
    const peerId = normalizePeerId(req.params.peerId);
    const store = readStore();
    const list = store.transfers.filter((t) => t.toPeerId.toUpperCase() === peerId);
    return res.json(list);
  });

  app.get('/api/network/transfers/outgoing/:peerId', (req: Request, res: Response) => {
    const peerId = normalizePeerId(req.params.peerId);
    const store = readStore();
    const list = store.transfers.filter((t) => t.fromPeerId.toUpperCase() === peerId);
    return res.json(list);
  });

  app.post('/api/network/transfers/:id/otp', (req: Request, res: Response) => {
    const id = String(req.params.id || '').trim();
    const store = readStore();
    const tx = store.transfers.find((t) => t.id === id);
    if (!tx) return res.status(404).json({ error: 'الحوالة غير موجودة' });
    if (tx.status === 'delivered') return res.status(400).json({ error: 'الحوالة مُسلَّمة مسبقاً' });
    if (tx.status === 'cancelled') return res.status(400).json({ error: 'الحوالة ملغية' });
    if (tx.otp) {
      return res.json({
        otp: tx.otp,
        expiry: tx.otpExpiry || new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString(),
      });
    }
    tx.otp = generateOTPCode();
    tx.otpExpiry = new Date(Date.now() + 30 * 60 * 1000).toISOString();
    tx.status = 'otp_generated';
    writeStore(store);
    return res.json({ otp: tx.otp, expiry: tx.otpExpiry });
  });

  app.post('/api/network/transfers/:id/deliver', (req: Request, res: Response) => {
    const id = String(req.params.id || '').trim();
    const otp = String(req.body?.otp || '').trim();
    if (!otp) return res.status(400).json({ error: 'الرمز مطلوب' });
    const store = readStore();
    const tx = store.transfers.find((t) => t.id === id);
    if (!tx) return res.status(404).json({ error: 'الحوالة غير موجودة' });
    if (tx.status === 'delivered') return res.status(400).json({ error: 'الحوالة مُسلَّمة مسبقاً' });
    if (tx.status === 'cancelled') return res.status(400).json({ error: 'الحوالة ملغية' });
    if (tx.otp !== otp) return res.status(400).json({ error: 'الرمز غير صحيح' });
    if (tx.otpExpiry && new Date(tx.otpExpiry) < new Date()) {
      return res.status(400).json({ error: 'انتهت صلاحية الرمز' });
    }
    tx.status = 'delivered';
    tx.deliveredAt = new Date().toISOString();
    writeStore(store);
    return res.json(tx);
  });

  app.post('/api/network/transfers/:id/cancel', (req: Request, res: Response) => {
    const id = String(req.params.id || '').trim();
    const store = readStore();
    const tx = store.transfers.find((t) => t.id === id);
    if (!tx) return res.status(404).json({ error: 'الحوالة غير موجودة' });
    if (tx.status === 'delivered') return res.status(400).json({ error: 'لا يمكن إلغاء حوالة مُسلَّمة' });
    tx.status = 'cancelled';
    writeStore(store);
    return res.json({ success: true });
  });

  app.post('/api/network/transfers/:id/approve', (req: Request, res: Response) => {
    const id = String(req.params.id || '').trim();
    const store = readStore();
    const tx = store.transfers.find((t) => t.id === id);
    if (!tx) return res.status(404).json({ error: 'الحوالة غير موجودة' });
    if (tx.status !== 'awaiting_approval') {
      return res.status(400).json({ error: 'الحوالة ليست بانتظار الموافقة' });
    }
    tx.status = 'pending';
    writeStore(store);
    return res.json(tx);
  });

  app.post('/api/network/transfers/:id/reject', (req: Request, res: Response) => {
    const id = String(req.params.id || '').trim();
    const store = readStore();
    const tx = store.transfers.find((t) => t.id === id);
    if (!tx) return res.status(404).json({ error: 'الحوالة غير موجودة' });
    if (tx.status === 'delivered') return res.status(400).json({ error: 'لا يمكن رفض حوالة مُسلَّمة' });
    tx.status = 'rejected';
    writeStore(store);
    return res.json({ success: true });
  });

  app.get('/api/network/transfers/:id', (req: Request, res: Response) => {
    const id = String(req.params.id || '').trim();
    const store = readStore();
    const tx = store.transfers.find((t) => t.id === id);
    if (!tx) return res.status(404).json({ error: 'الحوالة غير موجودة' });
    return res.json(tx);
  });

  app.get('/api/network/pair-requests/sent', (req: Request, res: Response) => {
    const fromPeerId = normalizePeerId(req.query.fromPeerId);
    if (!fromPeerId) return res.status(400).json({ error: 'fromPeerId مطلوب' });
    const store = readStore();
    return res.json(
      store.pairRequests.filter((r) => r.fromPeerId.toUpperCase() === fromPeerId).slice(0, 50)
    );
  });

  app.post('/api/network/pair-requests', (req: Request, res: Response) => {
    const fromPeerId = normalizePeerId(req.body?.fromPeerId);
    const toPeerId = normalizePeerId(req.body?.toPeerId);
    const fromOfficeName = String(req.body?.fromOfficeName || '').trim().slice(0, 120);
    if (!fromPeerId || !toPeerId) {
      return res.status(400).json({ error: 'بيانات ناقصة: fromPeerId و toPeerId مطلوبان' });
    }
    if (fromPeerId === toPeerId) {
      return res.status(400).json({ error: 'لا يمكن إرسال طلب ربط لنفسك' });
    }
    const store = readStore();
    const targetExists =
      toPeerId === store.officePeerId ||
      store.peers.some((p) => p.peerId.toUpperCase() === toPeerId);
    if (!targetExists) {
      return res.status(404).json({
        error: 'لا يوجد مكتب بهذا المعرف — تأكد من صحة الكود',
        code: 'PEER_NOT_FOUND',
      });
    }
    const dup = store.pairRequests.find(
      (r) =>
        r.fromPeerId.toUpperCase() === fromPeerId &&
        r.toPeerId.toUpperCase() === toPeerId &&
        r.status === 'pending'
    );
    if (dup) {
      return res.status(409).json({ error: 'يوجد طلب ربط معلق مسبقاً لهذا المكتب' });
    }
    const reqObj: MobilePairRequest = {
      id: generatePairRequestId(),
      fromPeerId,
      fromOfficeName: fromOfficeName || fromPeerId,
      toPeerId,
      status: 'pending',
      createdAt: new Date().toISOString(),
    };
    store.pairRequests.unshift(reqObj);
    writeStore(store);
    return res.json(reqObj);
  });

  app.get('/api/network/pair-requests', (req: Request, res: Response) => {
    const toPeerId = normalizePeerId(req.query.toPeerId);
    if (!toPeerId) return res.status(400).json({ error: 'toPeerId مطلوب' });
    const store = readStore();
    return res.json(
      store.pairRequests.filter((r) => r.toPeerId.toUpperCase() === toPeerId && r.status === 'pending')
    );
  });

  app.put('/api/network/pair-requests/:id', (req: Request, res: Response) => {
    const id = String(req.params.id || '').trim();
    const status = String(req.body?.status || '').trim();
    if (!['accepted', 'rejected'].includes(status)) {
      return res.status(400).json({ error: 'حالة غير صالحة' });
    }
    const store = readStore();
    const reqObj = store.pairRequests.find((r) => r.id === id && r.status === 'pending');
    if (!reqObj) {
      return res.status(404).json({ error: 'الطلب غير موجود أو تمت معالجته مسبقاً' });
    }
    reqObj.status = status as 'accepted' | 'rejected';
    writeStore(store);
    return res.json(reqObj);
  });

  app.post('/api/network/pair-requests/cancel-partnership', (req: Request, res: Response) => {
    const myPeerId = normalizePeerId(req.body?.myPeerId);
    const agentPeerId = normalizePeerId(req.body?.agentPeerId);
    if (!myPeerId || !agentPeerId) {
      return res.status(400).json({ error: 'myPeerId و agentPeerId مطلوبان' });
    }
    const store = readStore();
    let cancelled = 0;
    for (const r of store.pairRequests) {
      const samePair =
        (r.fromPeerId.toUpperCase() === myPeerId && r.toPeerId.toUpperCase() === agentPeerId) ||
        (r.fromPeerId.toUpperCase() === agentPeerId && r.toPeerId.toUpperCase() === myPeerId);
      if (samePair && (r.status === 'accepted' || r.status === 'pending')) {
        r.status = 'partnership_cancelled';
        cancelled += 1;
      }
    }
    writeStore(store);
    return res.json({ cancelled });
  });

  app.get('/api/network/pair-requests/cancelled', (req: Request, res: Response) => {
    const peerId = normalizePeerId(req.query.peerId);
    if (!peerId) return res.status(400).json({ error: 'peerId مطلوب' });
    const store = readStore();
    return res.json(
      store.pairRequests.filter(
        (r) =>
          r.status === 'partnership_cancelled' &&
          (r.fromPeerId.toUpperCase() === peerId || r.toPeerId.toUpperCase() === peerId)
      )
    );
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // 2) Protected Desktop Admin Panel Routes (/api/mobile-link/*)
  // ═══════════════════════════════════════════════════════════════════════════

  app.get('/api/mobile-link/overview', requireAuth, (req: AuthedRequest, res: Response) => {
    const store = readStore();
    return res.json({
      ok: true,
      serverUrl: resolveRequestBaseUrl(req),
      ...store,
    });
  });

  app.put('/api/mobile-link/office', requireAuth, (req: AuthedRequest, res: Response) => {
    const store = readStore();
    const officeName = String(req.body?.officeName || '').trim().slice(0, 120);
    const regenerate = Boolean(req.body?.regeneratePeerId);
    if (officeName) {
      store.officeName = officeName;
    }
    if (regenerate) {
      store.officePeerId = generatePeerId();
    }
    const now = new Date().toISOString();
    const existing = store.peers.find((p) => p.peerId === store.officePeerId);
    if (existing) {
      existing.officeName = store.officeName;
      existing.lastSeen = now;
    } else {
      store.peers.unshift({ peerId: store.officePeerId, officeName: store.officeName, lastSeen: now });
    }
    writeStore(store);
    return res.json({ ok: true, officePeerId: store.officePeerId, officeName: store.officeName });
  });

  app.put('/api/mobile-link/config', requireAuth, (req: AuthedRequest, res: Response) => {
    const store = readStore();
    if (typeof req.body?.reviewMode === 'boolean') store.config.reviewMode = req.body.reviewMode;
    if (typeof req.body?.whatsapp === 'string') store.config.whatsapp = req.body.whatsapp.trim().slice(0, 60);
    if (typeof req.body?.phone === 'string') store.config.phone = req.body.phone.trim().slice(0, 60);
    if (typeof req.body?.facebook === 'string') store.config.facebook = req.body.facebook.trim().slice(0, 200);
    if (typeof req.body?.website === 'string') store.config.website = req.body.website.trim().slice(0, 200);
    writeStore(store);
    return res.json({ ok: true, config: store.config });
  });

  app.post('/api/mobile-link/devices/:id/activate', requireAuth, (req: AuthedRequest, res: Response) => {
    const id = String(req.params.id || '').trim();
    const subType = (['monthly', 'annual', 'lifetime'].includes(req.body?.subscription_type)
      ? req.body.subscription_type
      : 'annual') as 'monthly' | 'annual' | 'lifetime';
    const store = readStore();
    const dev = store.devices.find((d) => d.id === id);
    if (!dev) return res.status(404).json({ ok: false, error: 'الجهاز غير موجود' });
    dev.status = 'activated';
    dev.subscription_type = subType;
    dev.activated_at = new Date().toISOString();
    dev.transaction_limit = -1;
    writeStore(store);
    return res.json({ ok: true, device: dev });
  });

  app.post('/api/mobile-link/devices/:id/deactivate', requireAuth, (req: AuthedRequest, res: Response) => {
    const id = String(req.params.id || '').trim();
    const store = readStore();
    const dev = store.devices.find((d) => d.id === id);
    if (!dev) return res.status(404).json({ ok: false, error: 'الجهاز غير موجود' });
    dev.status = 'pending';
    dev.activated_at = null;
    writeStore(store);
    return res.json({ ok: true, device: dev });
  });

  app.put('/api/mobile-link/devices/:id/limit', requireAuth, (req: AuthedRequest, res: Response) => {
    const id = String(req.params.id || '').trim();
    const limit = parseInt(String(req.body?.transaction_limit), 10);
    if (!Number.isFinite(limit)) return res.status(400).json({ ok: false, error: 'حد غير صالح' });
    const store = readStore();
    const dev = store.devices.find((d) => d.id === id);
    if (!dev) return res.status(404).json({ ok: false, error: 'الجهاز غير موجود' });
    dev.transaction_limit = limit;
    writeStore(store);
    return res.json({ ok: true, device: dev });
  });

  app.delete('/api/mobile-link/devices/:id', requireAuth, (req: AuthedRequest, res: Response) => {
    const id = String(req.params.id || '').trim();
    const store = readStore();
    store.devices = store.devices.filter((d) => d.id !== id);
    writeStore(store);
    return res.json({ ok: true });
  });

  app.post('/api/mobile-link/codes', requireAuth, (req: AuthedRequest, res: Response) => {
    const subType = (['monthly', 'annual', 'lifetime'].includes(req.body?.subscription_type)
      ? req.body.subscription_type
      : 'annual') as 'monthly' | 'annual' | 'lifetime';
    const store = readStore();
    const codeObj: MobileActivationCode = {
      id: 'COD-' + crypto.randomBytes(4).toString('hex').toUpperCase(),
      code: generateActivationCode(),
      device_id: null,
      is_used: false,
      subscription_type: subType,
      activated_at: null,
      created_at: new Date().toISOString(),
    };
    store.activationCodes.unshift(codeObj);
    writeStore(store);
    return res.json({ ok: true, code: codeObj });
  });

  app.delete('/api/mobile-link/codes/:id', requireAuth, (req: AuthedRequest, res: Response) => {
    const id = String(req.params.id || '').trim();
    const store = readStore();
    store.activationCodes = store.activationCodes.filter((c) => c.id !== id);
    writeStore(store);
    return res.json({ ok: true });
  });

  app.post('/api/mobile-link/announcements', requireAuth, (req: AuthedRequest, res: Response) => {
    const title = String(req.body?.title || '').trim().slice(0, 120);
    const body = String(req.body?.body || '').trim().slice(0, 600);
    if (!title || !body) {
      return res.status(400).json({ ok: false, error: 'العنوان والنص مطلوبان' });
    }
    const store = readStore();
    const ann: MobileAnnouncement = {
      id: 'ANN-' + crypto.randomBytes(4).toString('hex').toUpperCase(),
      title,
      body,
      is_active: true,
      created_at: new Date().toISOString(),
    };
    store.announcements.unshift(ann);
    writeStore(store);
    return res.json({ ok: true, announcement: ann });
  });

  app.put('/api/mobile-link/announcements/:id', requireAuth, (req: AuthedRequest, res: Response) => {
    const id = String(req.params.id || '').trim();
    const store = readStore();
    const ann = store.announcements.find((a) => a.id === id);
    if (!ann) return res.status(404).json({ ok: false, error: 'الإعلان غير موجود' });
    if (typeof req.body?.is_active === 'boolean') ann.is_active = req.body.is_active;
    if (typeof req.body?.title === 'string' && req.body.title.trim()) ann.title = req.body.title.trim().slice(0, 120);
    if (typeof req.body?.body === 'string' && req.body.body.trim()) ann.body = req.body.body.trim().slice(0, 600);
    writeStore(store);
    return res.json({ ok: true, announcement: ann });
  });

  app.delete('/api/mobile-link/announcements/:id', requireAuth, (req: AuthedRequest, res: Response) => {
    const id = String(req.params.id || '').trim();
    const store = readStore();
    store.announcements = store.announcements.filter((a) => a.id !== id);
    writeStore(store);
    return res.json({ ok: true });
  });

  const escapeXml = (str: string) =>
    String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');

  const sanitizeAppId = (raw: unknown) => {
    const cleaned = String(raw || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9.]/g, '');
    if (!cleaned || !cleaned.includes('.') || cleaned.startsWith('.') || cleaned.endsWith('.')) {
      return 'com.cashflow.smartledger';
    }
    return cleaned.slice(0, 80);
  };

  const sanitizeServerUrl = (raw: unknown, fallback: string) => {
    const val = String(raw || '').trim().replace(/\/+$/, '');
    if (/^https?:\/\/[a-zA-Z0-9.:-]+/.test(val)) return val.slice(0, 200);
    return fallback.replace(/\/+$/, '');
  };

  const addBundledIconsToZip = (zip: JSZip) => {
    const publicDir = path.join(process.cwd(), 'public');
    const iconPairs: Array<[string, string]> = [
      ['cashflow-192.png', 'www/icon-192.png'],
      ['cashflow-512.png', 'www/icon-512.png'],
      ['cashflow-maskable-512.png', 'www/icon-maskable-512.png'],
      ['cashflow-apple-touch.png', 'www/apple-touch-icon.png'],
    ];
    for (const [srcName, destName] of iconPairs) {
      const fullPath = path.join(publicDir, srcName);
      if (fs.existsSync(fullPath)) {
        zip.file(destName, fs.readFileSync(fullPath));
      }
    }
  };

  const buildLauncherHtml = (appName: string, mobileUrl: string, isIos: boolean) => `<!doctype html>
<html lang="ar" dir="rtl">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover" />
    <meta name="theme-color" content="#007a65" />
    <link rel="icon" type="image/png" href="icon-192.png" />
    <link rel="apple-touch-icon" href="apple-touch-icon.png" />
    ${isIos ? '<meta name="apple-mobile-web-app-capable" content="yes" />\n    <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />\n    <meta name="apple-mobile-web-app-title" content="' + escapeXml(appName) + '" />' : '<link rel="manifest" href="manifest.json" />'}
    <title>${escapeXml(appName)}</title>
    <style>
      body { margin: 0; font-family: Tahoma, Arial, sans-serif; background: linear-gradient(180deg,#007d70,#001f1b); color: #e6fbf6; min-height: 100vh; display: flex; align-items: center; justify-content: center; text-align: center; padding: 24px; box-sizing: border-box; }
      .card { background: rgba(0,48,40,0.85); border: 1px solid rgba(0,201,167,0.3); border-radius: 22px; padding: 28px 22px; max-width: 340px; width: 100%; }
      h1 { font-size: 20px; margin: 0 0 8px; }
      p { font-size: 13px; color: #8cd1c5; margin: 0 0 18px; line-height: 1.6; }
      a { display: inline-block; padding: 12px 22px; border-radius: 12px; background: linear-gradient(135deg,#00a68a,#007a65); color: #fff; text-decoration: none; font-weight: bold; font-size: 14px; }
    </style>
  </head>
  <body>
    <div class="card">
      <h1>${escapeXml(appName)}</h1>
      <p>جاري الاتصال بالخادم وفتح التطبيق...</p>
      <a href="${escapeXml(mobileUrl)}">فتح التطبيق الآن</a>
    </div>
    <script>
      setTimeout(function () { window.location.replace(${JSON.stringify(mobileUrl)}); }, 300);
    </script>
  </body>
</html>
`;

  const findMobileApkTemplatePath = () => {
    const candidates = [
      path.join(process.cwd(), 'public', 'CashFlow-Mobile.apk'),
      path.join(process.cwd(), 'dist', 'CashFlow-Mobile.apk'),
      path.join(process.cwd(), 'CashFlow-Mobile.apk'),
    ];
    return candidates.find((p) => fs.existsSync(p));
  };

  // Direct download of genuine signed CashFlow-Mobile.apk (exact zipaligned v1/v2/v3 signed binary)
  app.get(
    ['/CashFlow-Mobile.apk', '/api/mobile-link/export/android-apk', '/api/mobile-link/export/apk'],
    (_req: Request, res: Response) => {
      try {
        const apkPath = findMobileApkTemplatePath();
        if (!apkPath) {
          return res.status(404).json({ ok: false, error: 'ملف CashFlow-Mobile.apk غير موجود على الخادم' });
        }
        const outBuf = fs.readFileSync(apkPath);

        res.setHeader('Content-Type', 'application/vnd.android.package-archive');
        res.setHeader('Content-Disposition', 'attachment; filename="CashFlow-Mobile-v6.apk"');
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
        res.setHeader('Pragma', 'no-cache');
        res.setHeader('Content-Length', outBuf.length.toString());
        return res.send(outBuf);
      } catch (err: any) {
        return res.status(500).json({ ok: false, error: err?.message || 'تعذر تجهيز ملف APK' });
      }
    }
  );

  // Export Android Capacitor + Expo ready-to-build ZIP bundle
  app.get('/api/mobile-link/export/android', requireAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const store = readStore();
      const baseUrl = sanitizeServerUrl(req.query.serverUrl, resolveRequestBaseUrl(req));
      const mobileUrl = `${baseUrl}/mobile`;
      const appName = String(req.query.appName || store.officeName || 'Cash-Flow Mobile').trim().slice(0, 80);
      const appId = sanitizeAppId(req.query.appId || 'com.cashflow.mobile');
      const allowHttp = baseUrl.startsWith('http://');

      const zip = new JSZip();

      zip.file(
        'package.json',
        JSON.stringify(
          {
            name: 'cashflow-mobile-android',
            version: '1.0.0',
            private: true,
            scripts: {
              'android:add': 'npx cap add android',
              'android:sync': 'npx cap sync android',
              'android:open': 'npx cap open android',
              'android:apk': 'cd android && ./gradlew assembleDebug',
            },
            dependencies: {
              '@capacitor/core': '^6.2.0',
              '@capacitor/android': '^6.2.0',
            },
            devDependencies: {
              '@capacitor/cli': '^6.2.0',
            },
          },
          null,
          2
        )
      );

      zip.file(
        'capacitor.config.json',
        JSON.stringify(
          {
            appId,
            appName,
            webDir: 'www',
            server: {
              url: mobileUrl,
              cleartext: allowHttp,
              allowNavigation: [new URL(baseUrl).hostname],
            },
            android: {
              allowMixedContent: allowHttp,
              backgroundColor: '#002920',
            },
          },
          null,
          2
        )
      );

      zip.file(
        'app.json',
        JSON.stringify(
          {
            expo: {
              name: appName,
              slug: 'cashflow-mobile',
              version: '1.0.0',
              orientation: 'portrait',
              userInterfaceStyle: 'dark',
              android: {
                package: appId,
                usesCleartextTraffic: allowHttp,
                permissions: ['INTERNET', 'CAMERA'],
              },
              extra: {
                serverUrl: baseUrl,
                mobileUrl,
                officePeerId: store.officePeerId,
              },
            },
          },
          null,
          2
        )
      );

      zip.file(
        '.env',
        `EXPO_PUBLIC_DOMAIN=${baseUrl.replace(/^https?:\/\//, '')}\nSERVER_URL=${baseUrl}\nMOBILE_APP_URL=${mobileUrl}\nOFFICE_PEER_ID=${store.officePeerId}\n`
      );

      zip.file('www/index.html', buildLauncherHtml(appName, mobileUrl, false));
      addBundledIconsToZip(zip);
      zip.file(
        'www/manifest.json',
        JSON.stringify(
          {
            id: '/mobile',
            name: appName,
            short_name: appName.slice(0, 12),
            start_url: mobileUrl,
            display: 'standalone',
            orientation: 'portrait',
            dir: 'rtl',
            lang: 'ar',
            background_color: '#002920',
            theme_color: '#007a65',
            icons: [
              { src: 'icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
              { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
              { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
            ],
          },
          null,
          2
        )
      );

      zip.file(
        '.github/workflows/build-apk.yml',
        `name: Build Android APK

on:
  push:
    branches: [ main, master ]
  workflow_dispatch:

jobs:
  build-apk:
    runs-on: ubuntu-latest
    steps:
      - name: Checkout repository
        uses: actions/checkout@v4

      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: '20'

      - name: Setup Java 17
        uses: actions/setup-java@v4
        with:
          distribution: 'temurin'
          java-version: '17'

      - name: Install Capacitor dependencies
        run: npm install

      - name: Generate and sync Android project
        run: |
          if [ ! -f android/gradlew ]; then
            rm -rf android
            npx cap add android
          fi
          npx cap sync android

      - name: Copy app name strings
        run: |
          mkdir -p android/app/src/main/res/values
          cat <<'EOF' > android/app/src/main/res/values/strings.xml
          <?xml version="1.0" encoding="utf-8"?>
          <resources>
              <string name="app_name">${escapeXml(appName)}</string>
              <string name="title_activity_main">${escapeXml(appName)}</string>
              <string name="package_name">${escapeXml(appId)}</string>
              <string name="custom_url_scheme">${escapeXml(appId)}</string>
          </resources>
          EOF

      - name: Build Debug APK
        run: |
          chmod +x android/gradlew
          cd android && ./gradlew assembleDebug --no-daemon

      - name: Upload APK Artifact
        uses: actions/upload-artifact@v4
        with:
          name: CashFlow-Mobile-APK
          path: android/app/build/outputs/apk/debug/app-debug.apk
          retention-days: 30
`
      );

      zip.file(
        'android/app/src/main/res/values/strings.xml',
        `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <string name="app_name">${escapeXml(appName)}</string>
    <string name="title_activity_main">${escapeXml(appName)}</string>
    <string name="package_name">${escapeXml(appId)}</string>
    <string name="custom_url_scheme">${escapeXml(appId)}</string>
</resources>
`
      );

      zip.file(
        'android/app/src/main/AndroidManifest.xml',
        `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">
    <uses-permission android:name="android.permission.INTERNET" />
    <uses-permission android:name="android.permission.CAMERA" />
    <application
        android:allowBackup="true"
        android:label="@string/app_name"
        android:supportsRtl="true"
        android:usesCleartextTraffic="${allowHttp ? 'true' : 'false'}">
    </application>
</manifest>
`
      );

      zip.file(
        'build-android.bat',
        `@echo off\necho Installing dependencies...\ncall npm install\necho Syncing Android project...\ncall npx cap add android\ncall npx cap sync android\necho Opening Android Studio...\ncall npx cap open android\npause\n`
      );
      zip.file(
        'build-android.sh',
        `#!/usr/bin/env bash\nset -e\nnpm install\nnpx cap add android || true\nnpx cap sync android\ncd android && ./gradlew assembleDebug\necho "APK built at: android/app/build/outputs/apk/debug/app-debug.apk"\n`
      );

      zip.file(
        'README-ANDROID-AR.md',
        `# حزمة تصدير تطبيق الموبايل — Android (${appName})

## بيانات الربط المضمّنة تلقائياً
- رابط التطبيق: ${mobileUrl}
- رابط الخادم: ${baseUrl}
- معرّف المكتب (Peer ID): ${store.officePeerId}
- معرّف الحزمة (Package ID): ${appId}

## الطريقة 1 (الأسرع — بدون APK وبدون كمبيوتر)
افتح الرابط التالي في متصفح **Chrome** على هاتف Android:
${mobileUrl}
ثم اضغط **تثبيت التطبيق الآن على الجوال** (أو قائمة ⋮ ← تثبيت التطبيق / إضافة إلى الشاشة الرئيسية).
سيعمل بملء الشاشة وبأيقونته الخاصة مباشرة.

## الطريقة 2 (استخراج ملف APK تلقائياً عبر السحابة — بدون Android Studio)
تحتوي هذه الحزمة على ملف \`.github/workflows/build-apk.yml\` الجاهز لبناء APK مجاناً:
1. أنشئ مستودع جديد (Repo) على GitHub وارفع محتويات هذا المجلد (بما فيها مجلد \`.github\`).
2. ادخل إلى تبويب **Actions** ثم شغّل **Build Android APK** (أو يُبنى تلقائياً بعد الرفع).
3. بعد دقيقتين ستجد ملف **CashFlow-Mobile-APK** جاهزاً للتنزيل والتثبيت مباشرة على هاتفك!

## الطريقة 3 (استخراج ملف APK مباشرة عبر PWABuilder.com)
1. افتح الموقع: https://www.pwabuilder.com
2. الصق رابط التطبيق: \`${mobileUrl}\`
3. اختر **Package for Stores → Android** ونزّل ملف **.apk** الموقع والجاهز للتثبيت فوراً.

## الطريقة 4 (محلياً عبر Android Studio)
1. فك الضغط عن الملف.
2. شغّل \`build-android.bat\` (على ويندوز) أو \`bash build-android.sh\` (على ماك/لينكس).
3. من داخل **Android Studio** اختر: **Build → Build Bundle(s) / APK(s) → Build APK(s)**.
4. ستجد ملف APK في: \`android/app/build/outputs/apk/debug/app-debug.apk\`.
`
      );

      const buffer = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', 'attachment; filename="CashFlow-Mobile-Android.zip"');
      return res.send(buffer);
    } catch (err: any) {
      return res.status(500).json({ ok: false, error: err?.message || 'تعذر تجهيز حزمة Android' });
    }
  });

  // Export iOS Capacitor + Expo ready-to-build ZIP bundle
  app.get('/api/mobile-link/export/ios', requireAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const store = readStore();
      const baseUrl = sanitizeServerUrl(req.query.serverUrl, resolveRequestBaseUrl(req));
      const mobileUrl = `${baseUrl}/mobile`;
      const appName = String(req.query.appName || store.officeName || 'Cash-Flow Mobile').trim().slice(0, 80);
      const appId = sanitizeAppId(req.query.appId || 'com.cashflow.mobile');
      const allowHttp = baseUrl.startsWith('http://');

      const zip = new JSZip();

      zip.file(
        'package.json',
        JSON.stringify(
          {
            name: 'cashflow-mobile-ios',
            version: '1.0.0',
            private: true,
            scripts: {
              'ios:add': 'npx cap add ios',
              'ios:sync': 'npx cap sync ios',
              'ios:open': 'npx cap open ios',
              'ios:eas': 'npx eas build --platform ios',
            },
            dependencies: {
              '@capacitor/core': '^6.2.0',
              '@capacitor/ios': '^6.2.0',
            },
            devDependencies: {
              '@capacitor/cli': '^6.2.0',
            },
          },
          null,
          2
        )
      );

      zip.file(
        'capacitor.config.json',
        JSON.stringify(
          {
            appId,
            appName,
            webDir: 'www',
            server: {
              url: mobileUrl,
              cleartext: allowHttp,
              allowNavigation: [new URL(baseUrl).hostname],
            },
            ios: {
              backgroundColor: '#002920',
              contentInset: 'automatic',
            },
          },
          null,
          2
        )
      );

      zip.file(
        'app.json',
        JSON.stringify(
          {
            expo: {
              name: appName,
              slug: 'cashflow-mobile',
              version: '1.0.0',
              orientation: 'portrait',
              userInterfaceStyle: 'dark',
              ios: {
                bundleIdentifier: appId,
                supportsTablet: true,
                infoPlist: {
                  CFBundleDisplayName: appName,
                  NSCameraUsageDescription: 'مطلوب لتصوير المستندات ورموز QR',
                  NSPhotoLibraryUsageDescription: 'مطلوب لاختيار الصور والشعارات',
                },
              },
              extra: {
                serverUrl: baseUrl,
                mobileUrl,
                officePeerId: store.officePeerId,
              },
            },
          },
          null,
          2
        )
      );

      zip.file(
        'eas.json',
        JSON.stringify(
          {
            build: {
              preview: {
                distribution: 'internal',
                ios: { simulator: false },
              },
              production: {
                ios: { autoIncrement: true },
              },
            },
          },
          null,
          2
        )
      );

      zip.file(
        '.env',
        `EXPO_PUBLIC_DOMAIN=${baseUrl.replace(/^https?:\/\//, '')}\nSERVER_URL=${baseUrl}\nMOBILE_APP_URL=${mobileUrl}\nOFFICE_PEER_ID=${store.officePeerId}\n`
      );

      zip.file('www/index.html', buildLauncherHtml(appName, mobileUrl, true));
      addBundledIconsToZip(zip);

      zip.file(
        'ios/App/App/Info.plist',
        `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>CFBundleDisplayName</key>
    <string>${escapeXml(appName)}</string>
    <key>CFBundleIdentifier</key>
    <string>${escapeXml(appId)}</string>
    <key>NSCameraUsageDescription</key>
    <string>مطلوب لمسح رمز QR وتصوير المستندات</string>
    <key>NSPhotoLibraryUsageDescription</key>
    <string>مطلوب لاختيار الصور من المعرض</string>
    <key>NSAppTransportSecurity</key>
    <dict>
        <key>NSAllowsArbitraryLoads</key>
        <${allowHttp ? 'true' : 'false'}/>
    </dict>
</dict>
</plist>
`
      );

      zip.file(
        'build-ios.sh',
        `#!/usr/bin/env bash\nset -e\nnpm install\nnpx cap add ios || true\nnpx cap sync ios\nnpx cap open ios\n`
      );

      zip.file(
        'README-IOS-AR.md',
        `# حزمة تصدير تطبيق الموبايل — iOS (${appName})

## بيانات الربط المضمّنة تلقائياً
- رابط التطبيق: ${mobileUrl}
- رابط الخادم: ${baseUrl}
- معرّف المكتب (Peer ID): ${store.officePeerId}
- Bundle ID: ${appId}

## الخيار 1: التثبيت السريع على الآيفون (بدون Mac)
افتح الرابط التالي في متصفح **Safari** على الآيفون:
${mobileUrl}
ثم اضغط زر **المشاركة (Share) → إضافة إلى الشاشة الرئيسية (Add to Home Screen)**.

## الخيار 2: البناء عبر Xcode (على جهاز Mac)
1. فك الضغط عن الملف.
2. شغّل \`bash build-ios.sh\`.
3. داخل **Xcode** اختر حساب Apple Developer ثم **Product → Archive** لتصدير ملف \`.ipa\` أو الرفع إلى TestFlight / App Store.

## الخيار 3: البناء السحابي عبر EAS (بدون Mac)
شغّل:
\`npx eas build --platform ios --profile preview\`
`
      );

      const buffer = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', 'attachment; filename="CashFlow-Mobile-iOS.zip"');
      return res.send(buffer);
    } catch (err: any) {
      return res.status(500).json({ ok: false, error: err?.message || 'تعذر تجهيز حزمة iOS' });
    }
  });
}
