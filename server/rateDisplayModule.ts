import express, { Express, Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import os from 'os';
import net from 'net';
import https from 'https';
import AdmZip from 'adm-zip';
import { execSync, spawn } from 'child_process';
import {
  readGlobalSystemSettingsSync,
  writeGlobalSystemSettingsSync,
} from './idArchiveModule';
import {
  backupSingleSslFileBeforeDelete,
  chmodSecureFile,
  clearSslStaging,
  ensureSecureCertsDir,
  formatPortBindErrorArabic,
  generateCsrAndPrivateKey,
  getCsrForDownload,
  getGeneratedKeysDir,
  getPrivateKeyForAdminDownload,
  getSslStagingDir,
  importOrRestoreCsrFile,
  inspectAndValidateSsl,
  isAllowedSslFileName,
  listKeyVaultEntries,
  listRecoverableSslFiles,
  listSslStagingFiles,
  listWindowsStoreCertificates,
  pairCertificateWithWindowsStore,
  performLiveHttpsCheck,
  promoteStagedCertFiles,
  readSslConfig,
  restoreCertFilesFromBackup,
  restoreDeletedSslFile,
  sanitizeSslFileName,
  SslListenerState,
  SslValidationReport,
  syncMatchedGeneratedKeyIntoActiveDir,
  verifyAdminAuthorization,
  writeSslConfig,
} from './sslManager';
import {
  calculateTrialStatus,
  generateProductKey,
  validateProductKey,
} from '../src/modules/rate-display/utils/licenseEngine';
import {
  initialCurrencies as defaultCurrencies,
  initialShopInfo as defaultShopInfo,
  initialUsdData as defaultUsdData,
  initialUsers as defaultUsers,
} from '../src/modules/rate-display/data/defaultData';

const defaultHistoryLogs = [
  {
    id: '1',
    timestamp: new Date().toLocaleTimeString('ar-IQ'),
    title: 'افتتاح البورصة',
    detail: 'تم بدء شاشة عرض أسعار الصرف بنجاح.',
  },
];

interface BranchItem {
  name: string;
  slug: string;
  subtitle?: string;
  shopInfo?: any;
  createdAt?: string;
}

interface ExportedClientLicense {
  id: string;
  companyName: string;
  clientPhone?: string;
  notes?: string;
  exportDate: string;
  version: number;
  licenseKey: string;
  trialDays: number;
  trialEndsAt: string;
  status: 'trial' | 'activated' | 'expired';
}

interface LocalClientLicense {
  companyName: string;
  edition: 'master_admin' | 'client';
  firstRunDate: string;
  trialDays: number;
  isActivated: boolean;
  licenseKey?: string;
  activatedAt?: string;
}

interface SseClient {
  res: Response;
  branch: string;
}

const APP_ROOT = process.env.ARCHIVE_DATA_DIR
  ? path.resolve(process.env.ARCHIVE_DATA_DIR, '..')
  : process.cwd();
const DATA_DIR = process.env.ARCHIVE_DATA_DIR
  ? path.resolve(process.env.ARCHIVE_DATA_DIR)
  : path.join(APP_ROOT, 'data');
const DATABASE_FILE = path.join(DATA_DIR, 'exchange_rates_database.json');
const BRANCHES_FILE = path.join(DATA_DIR, 'branches.json');
const EXPORTED_LICENSES_FILE = path.join(DATA_DIR, 'exported_licenses.json');
const LOCAL_LICENSE_FILE = path.join(DATA_DIR, 'client_license.json');
const CHUNKS_DIR = path.join(DATA_DIR, 'upload_chunks');
const AD_CHUNKS_DIR = path.join(DATA_DIR, 'ad_upload_chunks');

let currentState: any = {
  usdData: { ...defaultUsdData },
  currencies: [...defaultCurrencies],
  shopInfo: { ...defaultShopInfo },
  historyLogs: [...defaultHistoryLogs],
  users: [...defaultUsers],
  lastUpdated: new Date().toISOString(),
  lastUpdatedTimestamp: Date.now(),
  version: 100,
};

const sseClients = new Set<SseClient>();
let port443Server: https.Server | null = null;
const port443Sockets = new Set<net.Socket>();
let activeHttpsHandler: https.Server | null = null;

const sslRuntime: SslListenerState = {
  port443Active: false,
  port443Error: null,
  port8844Active: false,
  port8844HttpsReady: false,
  port8844Error: null,
  isHttpsActive: false,
  lastReloadAt: null,
  activeFingerprint: null,
};

function syncRuntimeHttpsFlag() {
  sslRuntime.port8844HttpsReady = sslRuntime.port8844Active && Boolean(activeHttpsHandler);
  sslRuntime.isHttpsActive = sslRuntime.port443Active || sslRuntime.port8844HttpsReady;
}

function getCertsDir(): string {
  return ensureSecureCertsDir(path.join(APP_ROOT, 'certs'));
}

function ensureDataDirs() {
  for (const d of [DATA_DIR, CHUNKS_DIR, AD_CHUNKS_DIR]) {
    try {
      if (!fs.existsSync(d)) fs.mkdirSync(d, { recursive: true });
    } catch {}
  }
}

function ensureUploadsDirs(): string {
  const adsUploads = path.join(APP_ROOT, 'public', 'uploads', 'ads');
  try {
    if (!fs.existsSync(adsUploads)) fs.mkdirSync(adsUploads, { recursive: true });
  } catch {}
  return adsUploads;
}

function saveStateToDisk() {
  try {
    ensureDataDirs();
    const tmp = `${DATABASE_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(currentState, null, 2), 'utf-8');
    fs.renameSync(tmp, DATABASE_FILE);
  } catch (e) {
    console.error('[RateDisplay] Failed to save state:', e);
  }
}

function initServerDatabase() {
  ensureDataDirs();
  ensureUploadsDirs();
  try {
    if (fs.existsSync(DATABASE_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(DATABASE_FILE, 'utf-8'));
      if (parsed && typeof parsed === 'object') {
        currentState = {
          ...currentState,
          ...parsed,
          usdData: parsed.usdData || currentState.usdData,
          currencies: Array.isArray(parsed.currencies) ? parsed.currencies : currentState.currencies,
          shopInfo: parsed.shopInfo ? { ...currentState.shopInfo, ...parsed.shopInfo } : currentState.shopInfo,
          historyLogs: Array.isArray(parsed.historyLogs) ? parsed.historyLogs : currentState.historyLogs,
          users: Array.isArray(parsed.users) && parsed.users.length > 0 ? parsed.users : currentState.users,
          lastUpdatedTimestamp: parsed.lastUpdatedTimestamp || Date.now(),
          version: Math.max(parsed.version || 100, 100),
        };
      }
    }
  } catch (e) {
    console.warn('[RateDisplay] Init state warning:', e);
  }

  // Hydrate branding/network settings from unified GlobalSystemSettings if empty/default
  try {
    const gs = readGlobalSystemSettingsSync();
    if (gs.companyName && (!currentState.shopInfo?.name || currentState.shopInfo.name === defaultShopInfo.name)) {
      currentState.shopInfo.name = gs.companyName;
    }
    if (gs.companyPhone && !currentState.shopInfo?.phone) {
      currentState.shopInfo.phone = gs.companyPhone;
    }
    if (gs.companyAddress && !currentState.shopInfo?.address) {
      currentState.shopInfo.address = gs.companyAddress;
    }
    if (gs.companyLogo && !currentState.shopInfo?.logoUrl) {
      currentState.shopInfo.logoUrl = gs.companyLogo;
    }
    if (gs.primaryDomain && gs.primaryDomain !== 'localhost') {
      currentState.shopInfo.customDomain = gs.primaryDomain;
    }
    if (gs.serverPort) {
      currentState.shopInfo.serverPort = gs.serverPort;
    }
    currentState.shopInfo.enableHttps = Boolean(gs.sslEnabled || gs.enforceHttps);
  } catch {}

  saveStateToDisk();
}

function syncGlobalSettingsFromRateNetwork(shopInfo: any) {
  try {
    const updates: any = {};
    if (shopInfo?.customDomain !== undefined) {
      updates.primaryDomain = String(shopInfo.customDomain || '').trim() || 'localhost';
    }
    if (shopInfo?.serverPort !== undefined) {
      const p = Number(shopInfo.serverPort);
      if (Number.isFinite(p) && p > 0 && p <= 65535) updates.serverPort = p;
    }
    if (shopInfo?.enableHttps !== undefined) {
      const httpsOn = Boolean(shopInfo.enableHttps);
      updates.sslEnabled = httpsOn;
      updates.enforceHttps = httpsOn;
      updates.protocol = httpsOn ? 'https' : 'http';
    }
    if (Object.keys(updates).length > 0) {
      writeGlobalSystemSettingsSync(updates);
    }
  } catch (e) {
    console.warn('[RateDisplay] Could not mirror network settings to GlobalSystemSettings:', e);
  }
}

function generateCleanSlug(name: string): string {
  const lower = name.toLowerCase();
  let base = '';
  if (lower.includes('رئيسي') || lower.includes('main')) base = 'main';
  else if (lower.includes('مثنى') || lower.includes('muthanna')) base = 'muthanna';
  else if (lower.includes('كوفة') || lower.includes('kufa')) base = 'kufa';
  else if (lower.includes('نجف') || lower.includes('najaf')) base = 'najaf';
  else if (lower.includes('بغداد') || lower.includes('baghdad')) base = 'baghdad';
  else if (lower.includes('بصرة') || lower.includes('basra')) base = 'basra';
  else if (lower.includes('كربلاء') || lower.includes('karbala')) base = 'karbala';
  const asciiLetters = name.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (asciiLetters.length >= 3) return asciiLetters.slice(0, 30);
  const suffix = Date.now().toString().slice(-4);
  return base ? `${base}-${suffix}` : `branch-${suffix}`;
}

function sanitizeBranchSlug(slug: string, fallbackName?: string): string {
  let s = '';
  try {
    s = decodeURIComponent(String(slug || '')).trim().toLowerCase();
  } catch {
    s = String(slug || '').trim().toLowerCase();
  }
  s = s.replace(/[^\p{L}\p{N}_-]/gu, '').slice(0, 60);
  if (!s || s.replace(/[-_]/g, '').length === 0) {
    s = fallbackName ? generateCleanSlug(fallbackName) : 'main';
  }
  if (s === '-----') s = 'muthanna';
  return s || 'main';
}

function getBranchesList(): BranchItem[] {
  try {
    if (fs.existsSync(BRANCHES_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(BRANCHES_FILE, 'utf-8'));
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {}
  return [
    {
      name: currentState.shopInfo?.name || 'الفرع الرئيسي',
      slug: 'main',
      shopInfo: currentState.shopInfo,
      createdAt: new Date().toISOString(),
    },
  ];
}

function saveBranchesList(list: BranchItem[]) {
  try {
    ensureDataDirs();
    fs.writeFileSync(BRANCHES_FILE, JSON.stringify(list, null, 2), 'utf-8');
  } catch {}
}

function getBranchStatePath(slug: string): string {
  const safeSlug = sanitizeBranchSlug(slug);
  if (safeSlug === 'main') return DATABASE_FILE;
  return path.join(DATA_DIR, `exchange_rates_branch_${safeSlug}.json`);
}

function getBranchState(slug: string): any {
  const safeSlug = sanitizeBranchSlug(slug);
  if (safeSlug === 'main') return currentState;
  const branches = getBranchesList();
  const b = branches.find((x) => x.slug === safeSlug);
  const branchFilePath = getBranchStatePath(safeSlug);
  if (fs.existsSync(branchFilePath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(branchFilePath, 'utf-8'));
      if (b && parsed.shopInfo && (!parsed.shopInfo.name || parsed.shopInfo.name === 'الفرع الرئيسي')) {
        parsed.shopInfo.name = b.name;
      }
      return parsed;
    } catch {}
  }
  const cloned = JSON.parse(JSON.stringify(currentState));
  if (b) {
    cloned.shopInfo = {
      ...cloned.shopInfo,
      ...(b.shopInfo || {}),
      name: b.name || b.shopInfo?.name || cloned.shopInfo?.name,
    };
  }
  saveBranchState(safeSlug, cloned);
  return cloned;
}

function saveBranchState(slug: string, state: any) {
  const safeSlug = sanitizeBranchSlug(slug);
  if (safeSlug === 'main') {
    currentState = state;
    saveStateToDisk();
    return;
  }
  try {
    ensureDataDirs();
    fs.writeFileSync(getBranchStatePath(safeSlug), JSON.stringify(state, null, 2), 'utf-8');
  } catch {}
}

function broadcastSseUpdate(branchSlug = 'main', stateToBroadcast?: any) {
  const safeSlug = sanitizeBranchSlug(branchSlug);
  const finalState = stateToBroadcast || getBranchState(safeSlug);
  const dataStr = `data: ${JSON.stringify(finalState)}\n\n`;
  for (const client of sseClients) {
    if (client.branch === safeSlug || client.branch === '*') {
      try {
        client.res.write(dataStr);
      } catch {
        sseClients.delete(client);
      }
    }
  }
}

function getExportedLicenses(): ExportedClientLicense[] {
  try {
    if (fs.existsSync(EXPORTED_LICENSES_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(EXPORTED_LICENSES_FILE, 'utf-8'));
      return Array.isArray(parsed) ? parsed : [];
    }
  } catch {}
  return [];
}

function saveExportedLicenses(licenses: ExportedClientLicense[]) {
  try {
    ensureDataDirs();
    fs.writeFileSync(EXPORTED_LICENSES_FILE, JSON.stringify(licenses, null, 2), 'utf-8');
  } catch {}
}

function getLocalClientLicense(): LocalClientLicense {
  try {
    if (fs.existsSync(LOCAL_LICENSE_FILE)) {
      return JSON.parse(fs.readFileSync(LOCAL_LICENSE_FILE, 'utf-8'));
    }
  } catch {}
  const initial: LocalClientLicense = {
    companyName: currentState.shopInfo?.name || 'الفرع الرئيسي',
    edition: 'master_admin',
    firstRunDate: new Date().toISOString(),
    trialDays: 30,
    isActivated: true,
  };
  try {
    ensureDataDirs();
    fs.writeFileSync(LOCAL_LICENSE_FILE, JSON.stringify(initial, null, 2), 'utf-8');
  } catch {}
  return initial;
}

function saveLocalClientLicense(lic: LocalClientLicense) {
  try {
    ensureDataDirs();
    fs.writeFileSync(LOCAL_LICENSE_FILE, JSON.stringify(lic, null, 2), 'utf-8');
  } catch {}
}

function injectBranchConfigToApk(
  baseApkBuf: Buffer,
  config: { displayUrl: string; branchSlug: string; branchName: string; companyName: string; generatedAt: string }
): Buffer {
  try {
    const jsonBytes = Buffer.from(JSON.stringify(config), 'utf8');
    const magic = Buffer.from('APK Sig Block 42', 'ascii');
    const idBuf = Buffer.alloc(4);
    idBuf.writeUInt32LE(0x41544141, 0);
    const pairContent = Buffer.concat([idBuf, jsonBytes]);
    const pairLen = BigInt(pairContent.length);
    const pairLenBuf = Buffer.alloc(8);
    pairLenBuf.writeBigUInt64LE(pairLen, 0);
    const pairBuf = Buffer.concat([pairLenBuf, pairContent]);

    let eocdIdx = -1;
    for (let i = baseApkBuf.length - 22; i >= Math.max(0, baseApkBuf.length - 65560); i--) {
      if (
        baseApkBuf[i] === 0x50 &&
        baseApkBuf[i + 1] === 0x4b &&
        baseApkBuf[i + 2] === 0x05 &&
        baseApkBuf[i + 3] === 0x06
      ) {
        eocdIdx = i;
        break;
      }
    }
    if (eocdIdx !== -1) {
      const cdOffset = baseApkBuf.readUInt32LE(eocdIdx + 16);
      if (cdOffset > 0 && cdOffset <= eocdIdx) {
        const blockSize = BigInt(pairBuf.length + 8 + 16);
        const blockSizeBuf = Buffer.alloc(8);
        blockSizeBuf.writeBigUInt64LE(blockSize, 0);
        const fullBlock = Buffer.concat([blockSizeBuf, pairBuf, blockSizeBuf, magic]);
        const newCdOffset = cdOffset + fullBlock.length;
        const beforeCd = baseApkBuf.subarray(0, cdOffset);
        const cdAndEocd = Buffer.from(baseApkBuf.subarray(cdOffset));
        const eocdOffsetInSlice = eocdIdx - cdOffset;
        cdAndEocd.writeUInt32LE(newCdOffset, eocdOffsetInSlice + 16);
        return Buffer.concat([beforeCd, fullBlock, cdAndEocd]);
      }
    }
    return baseApkBuf;
  } catch {
    return baseApkBuf;
  }
}

function generateProjectUpdateBundle(): Buffer {
  const zip = new AdmZip();
  const addDir = (dir: string, prefix: string) => {
    if (!fs.existsSync(dir)) return;
    try {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const lower = entry.name.toLowerCase();
        if (
          lower === 'downloads' ||
          lower === 'uploads' ||
          lower === 'node_modules' ||
          lower === '.git' ||
          lower === 'data' ||
          lower === '.vite' ||
          lower === 'packages' ||
          lower.endsWith('.idsig') ||
          lower.endsWith('.map') ||
          lower.endsWith('.tsbuildinfo') ||
          lower.endsWith('.zip') ||
          lower.endsWith('.exe')
        ) {
          continue;
        }
        const full = path.join(dir, entry.name);
        const targetPrefix = prefix ? `${prefix}/${entry.name}` : entry.name;
        if (entry.isDirectory()) {
          addDir(full, targetPrefix);
        } else {
          try {
            zip.addLocalFile(full, prefix);
          } catch {}
        }
      }
    } catch {}
  };
  addDir(path.join(APP_ROOT, 'src'), 'src');
  addDir(path.join(APP_ROOT, 'server'), 'server');
  addDir(path.join(APP_ROOT, 'public'), 'public');
  if (fs.existsSync(path.join(APP_ROOT, 'dist'))) {
    addDir(path.join(APP_ROOT, 'dist'), 'dist');
  }
  for (const f of ['index.html', 'package.json', 'server.ts', 'tsconfig.json', 'vite.config.ts']) {
    const p = path.join(APP_ROOT, f);
    if (fs.existsSync(p)) {
      try {
        zip.addLocalFile(p);
      } catch {}
    }
  }
  return zip.toBuffer();
}

export function getRateDisplayHealthMeta() {
  return {
    database: 'ready',
    clients: sseClients.size,
    currenciesCount: Array.isArray(currentState.currencies) ? currentState.currencies.length : 0,
    version: currentState.version || 100,
    lastUpdatedTimestamp: currentState.lastUpdatedTimestamp || Date.now(),
  };
}

export function registerRateDisplayRoutes(app: Express, mainHttpPort: number) {
  initServerDatabase();

  // Serve uploaded ad media files statically
  const publicUploadsDir = path.join(APP_ROOT, 'public', 'uploads');
  ensureUploadsDirs();
  app.use('/uploads', express.static(publicUploadsDir, { maxAge: '7d' }));
  app.use('/display/uploads', express.static(publicUploadsDir, { maxAge: '7d' }));

  // Raw body middleware ONLY on binary/chunk upload paths
  app.use(
    [
      '/api/upload-ad-media-chunk',
      '/api/upload-ad-media',
      '/api/system/upload-chunk',
      '/api/system/update',
    ],
    express.raw({
      type: ['application/octet-stream', 'application/zip', 'application/x-zip-compressed', 'video/*', 'image/*'],
      limit: '500mb',
    })
  );

  // Close & bind optional HTTPS 443 listener
  const closePort443Server = async (): Promise<void> => {
    const srv = port443Server;
    port443Server = null;
    sslRuntime.port443Active = false;
    if (!srv) {
      syncRuntimeHttpsFlag();
      return;
    }
    await new Promise<void>((resolve) => {
      let finished = false;
      const done = () => {
        if (!finished) {
          finished = true;
          resolve();
        }
      };
      const t = setTimeout(() => {
        for (const s of port443Sockets) {
          try { s.destroy(); } catch {}
        }
        port443Sockets.clear();
        done();
      }, 450);
      try {
        srv.close(() => {
          clearTimeout(t);
          port443Sockets.clear();
          done();
        });
      } catch {
        clearTimeout(t);
        done();
      }
    });
    syncRuntimeHttpsFlag();
  };

  const bindPort443Server = async (
    opts: https.ServerOptions
  ): Promise<{ active: boolean; error: string | null }> => {
    await closePort443Server();
    return new Promise((resolve) => {
      let settled = false;
      const finish = (active: boolean, error: string | null) => {
        if (settled) return;
        settled = true;
        sslRuntime.port443Active = active;
        sslRuntime.port443Error = error;
        syncRuntimeHttpsFlag();
        resolve({ active, error });
      };
      try {
        const srv = https.createServer(opts, app);
        srv.on('connection', (sock: net.Socket) => {
          port443Sockets.add(sock);
          sock.on('close', () => port443Sockets.delete(sock));
        });
        srv.on('clientError', (_err, sock) => {
          try { if (!sock.destroyed) sock.destroy(); } catch {}
        });
        srv.on('error', (err: any) => {
          const friendly = formatPortBindErrorArabic(err, 443);
          if (!settled) {
            try { srv.close(); } catch {}
            port443Server = null;
            finish(false, friendly);
          } else {
            sslRuntime.port443Active = false;
            sslRuntime.port443Error = friendly;
            syncRuntimeHttpsFlag();
          }
        });
        srv.listen(443, '0.0.0.0', () => {
          port443Server = srv;
          finish(true, null);
        });
      } catch (e: any) {
        finish(false, formatPortBindErrorArabic(e, 443));
      }
    });
  };

  let reloadMutex: Promise<any> = Promise.resolve();
  const reloadHttpsListeners = async (options?: {
    forceDisable?: boolean;
    overridePfxPassword?: string;
    targetDomain?: string;
  }): Promise<{ validation: SslValidationReport; runtime: SslListenerState }> => {
    const task = reloadMutex.then(async () => {
      const certsDir = getCertsDir();
      const targetDomain =
        options?.targetDomain || currentState.shopInfo?.customDomain || 'localhost';
      const validation = await inspectAndValidateSsl(
        certsDir,
        targetDomain,
        options?.overridePfxPassword
      );
      const shouldEnable =
        !options?.forceDisable &&
        currentState.shopInfo?.enableHttps === true &&
        validation.canActivate &&
        Boolean(validation.secureOptions);

      const prevHandler = activeHttpsHandler;
      if (shouldEnable && validation.secureOptions) {
        try {
          const nextHandler = https.createServer(validation.secureOptions, app);
          nextHandler.on('clientError', (_err, sock) => {
            try { if (!sock.destroyed) sock.destroy(); } catch {}
          });
          activeHttpsHandler = nextHandler;
          sslRuntime.activeFingerprint = validation.certDetails?.fingerprint256 || null;
        } catch {
          activeHttpsHandler = null;
          sslRuntime.activeFingerprint = null;
        }
      } else {
        activeHttpsHandler = null;
        sslRuntime.activeFingerprint = null;
      }
      if (prevHandler && prevHandler !== activeHttpsHandler) {
        try { prevHandler.close(); } catch {}
      }

      if (shouldEnable && validation.secureOptions) {
        await bindPort443Server(validation.secureOptions);
      } else {
        await closePort443Server();
        sslRuntime.port443Error = null;
      }
      sslRuntime.lastReloadAt = new Date().toISOString();
      syncRuntimeHttpsFlag();
      return { validation, runtime: { ...sslRuntime } };
    });
    reloadMutex = task.catch(() => {});
    return task;
  };

  // Heartbeat for SSE connections
  setInterval(() => {
    for (const client of sseClients) {
      try {
        client.res.write(': heartbeat\n\n');
      } catch {
        sseClients.delete(client);
      }
    }
  }, 15000);

  // 1. SSE Streams
  const handleSseStream = (req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();
    const branchSlug = sanitizeBranchSlug(String(req.query.branch || 'main'));
    const initialState = getBranchState(branchSlug);
    res.write(`data: ${JSON.stringify(initialState)}\n\n`);
    const clientObj: SseClient = { res, branch: branchSlug };
    sseClients.add(clientObj);
    req.on('close', () => sseClients.delete(clientObj));
  };
  app.get(['/api/events', '/api/stream'], handleSseStream);

  // 2. Rate State Endpoints (Note: intentionally excludes /api/database which belongs to Smart Ledger)
  const stateRoutes = [
    '/api/state',
    '/api/state/',
    '/api/rates',
    '/api/rates/',
    '/api/rates/state',
    '/api/db',
    '/api/db/',
    '/app_storage_state.json',
  ];

  app.get(stateRoutes, (req: Request, res: Response) => {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0');
    const branchSlug = sanitizeBranchSlug(String(req.query.branch || 'main'));
    const state = getBranchState(branchSlug);
    return res.json(state);
  });

  const handlePostState = (req: Request, res: Response) => {
    if (!req.body || typeof req.body !== 'object') {
      return res.status(400).json({ success: false, error: 'Invalid payload received' });
    }
    const branchSlug = sanitizeBranchSlug(String(req.query.branch || req.body?.branch || 'main'));
    const targetState = getBranchState(branchSlug);
    const { usdData, currencies, shopInfo, historyLogs, users, currencySettings } = req.body;

    if (usdData && typeof usdData === 'object') {
      targetState.usdData = { ...targetState.usdData, ...usdData };
    }
    if (currencies !== undefined && Array.isArray(currencies)) {
      targetState.currencies = currencies;
    }

    const bRate = (targetState.usdData?.buy100 || 0) / 100;
    const sRate = (targetState.usdData?.sell100 || 0) / 100;
    if (Array.isArray(targetState.currencies) && bRate > 0 && sRate > 0) {
      targetState.currencies = targetState.currencies.map((c: any) => {
        if (c.priceCalculationMode !== 'manual_iqd') {
          const rawBUsd = bRate > 0 ? c.buyPrice / bRate : 0;
          const rawSUsd = sRate > 0 ? c.sellPrice / sRate : 0;
          const bUsd =
            c.buyPriceUsd !== undefined && c.buyPriceUsd > 0
              ? c.buyPriceUsd
              : c.buyPrice && bRate > 0
              ? rawBUsd >= 1
                ? Number(rawBUsd.toFixed(4))
                : Number(rawBUsd.toFixed(12))
              : 0;
          const sUsd =
            c.sellPriceUsd !== undefined && c.sellPriceUsd > 0
              ? c.sellPriceUsd
              : c.sellPrice && sRate > 0
              ? rawSUsd >= 1
                ? Number(rawSUsd.toFixed(4))
                : Number(rawSUsd.toFixed(12))
              : 0;
          return {
            ...c,
            buyPriceUsd: bUsd,
            sellPriceUsd: sUsd,
            buyPrice:
              bUsd > 0
                ? bUsd >= 1
                  ? Math.round(bUsd * bRate)
                  : Number((bUsd * bRate).toFixed(12))
                : c.buyPrice,
            sellPrice:
              sUsd > 0
                ? sUsd >= 1
                  ? Math.round(sUsd * sRate)
                  : Number((sUsd * sRate).toFixed(12))
                : c.sellPrice,
          };
        }
        return c;
      });
    }

    if (shopInfo && typeof shopInfo === 'object') {
      targetState.shopInfo = { ...targetState.shopInfo, ...shopInfo };
      if (branchSlug === 'main') {
        syncGlobalSettingsFromRateNetwork(targetState.shopInfo);
      }
      if (shopInfo.name && typeof shopInfo.name === 'string' && shopInfo.name.trim()) {
        const branches = getBranchesList();
        const bIdx = branches.findIndex((b) => b.slug === branchSlug);
        if (bIdx >= 0) {
          branches[bIdx].name = shopInfo.name.trim();
          if (shopInfo.subTitle) branches[bIdx].subtitle = shopInfo.subTitle;
          branches[bIdx].shopInfo = targetState.shopInfo;
          saveBranchesList(branches);
        }
      }
    }
    if (currencySettings && typeof currencySettings === 'object') {
      targetState.currencySettings = { ...targetState.currencySettings, ...currencySettings };
    }
    if (historyLogs && Array.isArray(historyLogs)) {
      targetState.historyLogs = historyLogs;
    }
    if (users && Array.isArray(users)) {
      targetState.users = users;
      if (branchSlug !== 'main') {
        currentState.users = users;
        saveStateToDisk();
      }
    }

    const previousVersion = typeof targetState.version === 'number' ? targetState.version : 100;
    targetState.version = Math.max(previousVersion, 100) + 1;
    targetState.lastUpdatedTimestamp = Date.now();
    targetState.lastUpdated = new Date().toISOString();

    saveBranchState(branchSlug, targetState);
    broadcastSseUpdate(branchSlug, targetState);

    return res.json({
      success: true,
      message: `Data successfully persisted for branch ${branchSlug}`,
      lastUpdated: targetState.lastUpdated,
      lastUpdatedTimestamp: targetState.lastUpdatedTimestamp,
      version: targetState.version,
      state: targetState,
    });
  };
  app.post(stateRoutes, handlePostState);
  app.put(stateRoutes, handlePostState);

  // 3. Ad Media Upload & Listing
  app.post('/api/upload-ad-media-chunk', (req: Request, res: Response) => {
    try {
      const uploadId = String(req.headers['x-upload-id'] || 'ad_default').replace(/[^a-zA-Z0-9_-]/g, '');
      const chunkIndex = parseInt(String(req.headers['x-chunk-index'] || '0'), 10);
      const totalChunks = parseInt(String(req.headers['x-total-chunks'] || '1'), 10);
      const rawName = req.headers['x-filename']
        ? decodeURIComponent(String(req.headers['x-filename']))
        : 'ad_media.mp4';
      const safeOrigName = path
        .basename(rawName)
        .replace(/[^a-zA-Z0-9._-]/g, '_')
        .replace(/^\.+/, '');
      const ext = path.extname(safeOrigName).toLowerCase() || '.bin';
      if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
        return res.status(400).json({ success: false, error: 'لم يتم استلام بيانات الجزء المرفوع' });
      }
      const sessionDir = path.join(AD_CHUNKS_DIR, uploadId);
      if (!fs.existsSync(sessionDir)) fs.mkdirSync(sessionDir, { recursive: true });
      fs.writeFileSync(path.join(sessionDir, `part_${chunkIndex.toString().padStart(5, '0')}.tmp`), req.body);

      const parts = fs.readdirSync(sessionDir).filter((f) => f.startsWith('part_') && f.endsWith('.tmp'));
      if (parts.length >= totalChunks) {
        parts.sort();
        const buffers = parts.map((f) => fs.readFileSync(path.join(sessionDir, f)));
        const fullBuffer = Buffer.concat(buffers);
        try { fs.rmSync(sessionDir, { recursive: true, force: true }); } catch {}

        const adsDir = ensureUploadsDirs();
        const finalName = `ad_${Date.now()}_${Math.random().toString(36).slice(2, 7)}${ext}`;
        fs.writeFileSync(path.join(adsDir, finalName), fullBuffer);
        const isVideo = ['.mp4', '.webm', '.mov', '.m4v', '.mkv'].includes(ext);
        return res.json({
          success: true,
          isComplete: true,
          url: `/uploads/ads/${finalName}`,
          filename: finalName,
          size: fullBuffer.length,
          type: isVideo ? 'video' : 'image',
        });
      }
      return res.json({ success: true, isComplete: false, chunkReceived: chunkIndex, totalChunks });
    } catch (e: any) {
      return res.status(500).json({ success: false, error: e?.message || 'فشل رفع جزء الإعلان' });
    }
  });

  app.post('/api/upload-ad-media', (req: Request, res: Response) => {
    try {
      const adsDir = ensureUploadsDirs();
      let buffer: Buffer | null = null;
      let rawName = req.headers['x-filename']
        ? decodeURIComponent(String(req.headers['x-filename']))
        : 'ad_media.bin';
      if (Buffer.isBuffer(req.body) && req.body.length > 0) {
        buffer = req.body;
      } else if (req.body && typeof req.body === 'object') {
        const b64Input = req.body.fileBase64 || req.body.dataUrl || req.body.base64;
        if (req.body.filename) rawName = String(req.body.filename);
        if (typeof b64Input === 'string' && b64Input.length > 0) {
          const commaIdx = b64Input.indexOf(',');
          const rawB64 = b64Input.startsWith('data:') && commaIdx > -1 ? b64Input.slice(commaIdx + 1) : b64Input;
          buffer = Buffer.from(rawB64, 'base64');
        }
      }
      if (!buffer || buffer.length === 0) {
        return res.status(400).json({ success: false, error: 'لم يتم استلام ملف الإعلان' });
      }
      const ext = path.extname(path.basename(rawName)).toLowerCase() || '.bin';
      const finalName = `ad_${Date.now()}_${Math.random().toString(36).slice(2, 7)}${ext}`;
      fs.writeFileSync(path.join(adsDir, finalName), buffer);
      const isVideo = ['.mp4', '.webm', '.mov', '.m4v', '.mkv'].includes(ext);
      return res.json({
        success: true,
        url: `/uploads/ads/${finalName}`,
        filename: finalName,
        size: buffer.length,
        type: isVideo ? 'video' : 'image',
      });
    } catch (e: any) {
      return res.status(500).json({ success: false, error: e?.message || 'فشل رفع ملف الإعلان' });
    }
  });

  app.get('/api/ad-media-files', (_req: Request, res: Response) => {
    try {
      const adsDir = ensureUploadsDirs();
      const files = fs.readdirSync(adsDir).filter((f) => !f.startsWith('.tmp_'));
      const list = files
        .map((filename) => {
          try {
            const stat = fs.statSync(path.join(adsDir, filename));
            const ext = path.extname(filename).toLowerCase();
            const isVideo = ['.mp4', '.webm', '.mov', '.m4v', '.mkv'].includes(ext);
            return {
              filename,
              url: `/uploads/ads/${filename}`,
              size: stat.size,
              mtime: stat.mtimeMs,
              type: isVideo ? 'video' : 'image',
            };
          } catch {
            return null;
          }
        })
        .filter(Boolean)
        .sort((a: any, b: any) => b.mtime - a.mtime);
      return res.json({ success: true, files: list });
    } catch (e: any) {
      return res.status(500).json({ success: false, error: e?.message || 'Failed to list ad files' });
    }
  });

  // 4. Branches Management
  app.get('/api/branches', (_req: Request, res: Response) => {
    res.json({ success: true, branches: getBranchesList() });
  });

  app.post('/api/branches', (req: Request, res: Response) => {
    const { name, slug, subtitle, shopInfo, preserveCompanyName, phone, location } = req.body || {};
    if (!name || typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({ success: false, error: 'Branch name is required' });
    }
    const trimmedName = name.trim();
    const safeSlug = sanitizeBranchSlug(slug, trimmedName);
    const branches = getBranchesList();
    const existingIndex = branches.findIndex((b) => b.slug === safeSlug);
    const resolvedCompanyName =
      preserveCompanyName && shopInfo?.name && String(shopInfo.name).trim()
        ? String(shopInfo.name).trim()
        : trimmedName;
    const effectiveShopInfo = {
      ...(currentState.shopInfo || {}),
      ...(shopInfo || {}),
      name: resolvedCompanyName,
      phone: (phone !== undefined ? String(phone) : shopInfo?.phone) ?? currentState.shopInfo?.phone ?? '',
      location: (location !== undefined ? String(location) : shopInfo?.location) ?? currentState.shopInfo?.location ?? '',
      subTitle: (subtitle || '').trim() || shopInfo?.subTitle || currentState.shopInfo?.subTitle || 'أسعار الصرف والعملات الأجنبية المباشرة',
    };
    const newBranch: BranchItem = {
      name: trimmedName,
      slug: safeSlug,
      subtitle: (subtitle || '').trim(),
      shopInfo: effectiveShopInfo,
      createdAt: existingIndex >= 0 ? branches[existingIndex].createdAt : new Date().toISOString(),
    };
    if (existingIndex >= 0) branches[existingIndex] = newBranch;
    else branches.push(newBranch);
    saveBranchesList(branches);
    const bState = getBranchState(safeSlug);
    bState.shopInfo = { ...bState.shopInfo, ...effectiveShopInfo };
    saveBranchState(safeSlug, bState);
    return res.json({ success: true, branch: newBranch, branches });
  });

  app.delete('/api/branches/:slug', (req: Request, res: Response) => {
    const slug = String(req.params.slug || '').toLowerCase().replace(/[^a-z0-9_-]/g, '');
    if (!slug || slug === 'main') {
      return res.status(400).json({ success: false, error: 'Cannot delete the main branch' });
    }
    const branches = getBranchesList().filter((b) => b.slug !== slug);
    saveBranchesList(branches);
    const branchFile = getBranchStatePath(slug);
    if (fs.existsSync(branchFile)) {
      try { fs.unlinkSync(branchFile); } catch {}
    }
    return res.json({ success: true, branches });
  });

  app.post('/api/branches/apply-settings-all', (req: Request, res: Response) => {
    const { shopInfo } = req.body || {};
    if (!shopInfo || typeof shopInfo !== 'object') {
      return res.status(400).json({ success: false, error: 'shopInfo settings object is required' });
    }
    const candidateSettings: Record<string, any> = {
      name: shopInfo.name,
      subTitle: shopInfo.subTitle,
      phone: shopInfo.phone,
      location: shopInfo.location,
      logoImageUrl: shopInfo.logoImageUrl,
      fontFamily: shopInfo.fontFamily,
      fontSize: shopInfo.fontSize,
      fontSizePx: shopInfo.fontSizePx,
      fontWeight: shopInfo.fontWeight,
      theme: shopInfo.theme,
      tickerSpeedSeconds: shopInfo.tickerSpeedSeconds,
      tickerBadgeText: shopInfo.tickerBadgeText,
      tickerText: shopInfo.tickerText,
      tickerBranchesText: shopInfo.tickerBranchesText,
      showTickerBranches: shopInfo.showTickerBranches,
      tickerMottoText: shopInfo.tickerMottoText,
      showTickerMotto: shopInfo.showTickerMotto,
      tickerCustomText: shopInfo.tickerCustomText,
      tickerDirection: shopInfo.tickerDirection,
      showTickerPhone: shopInfo.showTickerPhone,
      showTickerLocation: shopInfo.showTickerLocation,
      currencyPriceFontSizePx: shopInfo.currencyPriceFontSizePx,
      currencyPriceFontFamily: shopInfo.currencyPriceFontFamily,
      currencyPriceFontWeight: shopInfo.currencyPriceFontWeight,
      currencyNameFontSizePx: shopInfo.currencyNameFontSizePx,
      usdPriceFontSizePx: shopInfo.usdPriceFontSizePx,
      flagWidthPx: shopInfo.flagWidthPx,
      usdFlagWidthPx: shopInfo.usdFlagWidthPx,
      tableRowHeightPx: shopInfo.tableRowHeightPx,
      showOfficialRate: shopInfo.showOfficialRate,
      showTicker: shopInfo.showTicker,
      showGoldSection: shopInfo.showGoldSection,
    };
    const settingsToPropagate = Object.fromEntries(
      Object.entries(candidateSettings).filter(([, val]) => val !== undefined)
    );
    currentState.shopInfo = { ...currentState.shopInfo, ...settingsToPropagate };
    currentState.version = (currentState.version || 0) + 1;
    currentState.lastUpdatedTimestamp = Date.now();
    currentState.lastUpdated = new Date().toISOString();
    saveStateToDisk();
    broadcastSseUpdate('main', currentState);

    const branches = getBranchesList();
    for (const b of branches) {
      b.shopInfo = { ...(b.shopInfo || {}), ...settingsToPropagate };
      const safeSlug = sanitizeBranchSlug(b.slug);
      if (safeSlug !== 'main') {
        const bState = getBranchState(safeSlug);
        bState.shopInfo = { ...bState.shopInfo, ...settingsToPropagate };
        bState.version = (bState.version || 0) + 1;
        bState.lastUpdatedTimestamp = Date.now();
        bState.lastUpdated = new Date().toISOString();
        saveBranchState(safeSlug, bState);
        broadcastSseUpdate(safeSlug, bState);
      }
    }
    saveBranchesList(branches);
    return res.json({
      success: true,
      message: `تم تطبيق إعدادات الشركة والمظهر والخطوط على جميع الفروع (${branches.length + 1}) بنجاح!`,
      appliedSettings: settingsToPropagate,
    });
  });

  app.post('/api/branches/users', (req: Request, res: Response) => {
    const { userId, branches } = req.body || {};
    if (!userId) return res.status(400).json({ success: false, error: 'userId is required' });
    const branchList = Array.isArray(branches) ? branches : [branches || 'main'];
    if (Array.isArray(currentState.users)) {
      const user = currentState.users.find((u: any) => u.id === userId);
      if (user) {
        user.assignedBranches = branchList;
        saveStateToDisk();
      }
    }
    return res.json({ success: true, message: 'User branch permissions updated' });
  });

  // 5. Safe HTTP Proxy
  app.all('/api/proxy', async (req: Request, res: Response) => {
    const targetUrl = String((req.query.url as string) || (req.body?.targetUrl as string) || '').trim();
    if (!targetUrl) return res.status(400).json({ error: "Missing 'url' query parameter" });
    try {
      const fetchMethod = req.method === 'POST' ? 'POST' : 'GET';
      const fetchOptions: RequestInit = {
        method: fetchMethod,
        headers: { Accept: 'application/json, text/plain, */*' },
      };
      if (fetchMethod === 'POST' && req.body) {
        (fetchOptions.headers as Record<string, string>)['Content-Type'] = 'application/json';
        fetchOptions.body = typeof req.body === 'string' ? req.body : JSON.stringify(req.body);
      }
      const remoteRes = await fetch(targetUrl, fetchOptions);
      res.setHeader('Content-Type', remoteRes.headers.get('content-type') || 'application/json');
      const data = await remoteRes.text();
      return res.status(remoteRes.status).send(data);
    } catch (err: any) {
      return res.status(502).json({
        error: 'Failed to proxy request to remote server',
        details: err?.message || String(err),
        targetUrl,
      });
    }
  });

  // 6. Discovery & TV APK Endpoints
  app.get(['/api/discovery', '/api/system/discovery', '/api/tv-discovery'], (_req: Request, res: Response) => {
    res.json({
      app: 'ATAA-Rates',
      name: currentState.shopInfo?.name || 'نظام إدارة الصيرفة ونشرة الأسعار',
      port: mainHttpPort,
      version: currentState.version || 100,
      branches: getBranchesList(),
      status: 'online',
      timestamp: Date.now(),
    });
  });

  const findApkTemplatePath = () => {
    const candidates = [
      path.join(APP_ROOT, 'public', 'ATAA-Rates-TV.apk'),
      path.join(APP_ROOT, 'ATAA-Rates-TV.apk'),
      path.join(process.cwd(), 'public', 'ATAA-Rates-TV.apk'),
      path.join(APP_ROOT, 'dist', 'ATAA-Rates-TV.apk'),
    ];
    return candidates.find((p) => fs.existsSync(p));
  };

  app.get('/ATAA-Rates-TV.apk', (_req: Request, res: Response) => {
    const found = findApkTemplatePath();
    if (!found) return res.status(404).send('ATAA-Rates-TV.apk not found');
    const stat = fs.statSync(found);
    res.setHeader('Content-Type', 'application/vnd.android.package-archive');
    res.setHeader('Content-Disposition', 'attachment; filename="ATAA-Rates-TV.apk"');
    res.setHeader('Content-Length', stat.size.toString());
    fs.createReadStream(found).pipe(res);
  });

  app.get(
    [
      '/api/system/download-android-tv-apk',
      '/api/system/download-android-tv-apk/',
      '/api/system/export-android-tv-apk',
      '/api/system/export-tv-apk',
    ],
    (req: Request, res: Response) => {
      const found = findApkTemplatePath();
      if (!found) return res.status(404).json({ success: false, error: 'قالب ملف APK غير موجود' });
      const displayUrl = String(req.query.url || '').trim();
      const branchSlug = String(req.query.branch || 'main').trim();
      const branchName = String(req.query.branchName || '').trim() || 'الفرع الرئيسي';
      const companyName = String(req.query.company || currentState.shopInfo?.name || '').trim();
      const baseBuf = fs.readFileSync(found);
      const outBuf = displayUrl
        ? injectBranchConfigToApk(baseBuf, {
            displayUrl,
            branchSlug,
            branchName,
            companyName,
            generatedAt: new Date().toISOString(),
          })
        : baseBuf;
      const safeName = (branchName || branchSlug || 'TV').replace(/[/\\?%*:|"<>]/g, '_').replace(/\s+/g, '_');
      res.setHeader('Content-Type', 'application/vnd.android.package-archive');
      res.setHeader('Content-Disposition', `attachment; filename="ATAA-Rates-TV-${safeName}.apk"`);
      res.setHeader('Content-Length', outBuf.length.toString());
      return res.send(outBuf);
    }
  );

  app.post('/api/system/export-custom-tv-apk', (req: Request, res: Response) => {
    try {
      const found = findApkTemplatePath();
      if (!found) {
        return res.status(404).json({
          success: false,
          error: 'ملف قالب تطبيق التلفزيون الأساسي (ATAA-Rates-TV.apk) غير موجود على السيرفر.',
        });
      }
      let { displayUrl, branchSlug, branchName, companyName } = req.body || {};
      displayUrl = typeof displayUrl === 'string' ? displayUrl.trim() : '';
      branchSlug = typeof branchSlug === 'string' ? branchSlug.trim() : '';
      branchName = typeof branchName === 'string' ? branchName.trim() : '';
      companyName = typeof companyName === 'string' ? companyName.trim() : '';
      if (displayUrl && !displayUrl.startsWith('http://') && !displayUrl.startsWith('https://')) {
        displayUrl = 'http://' + displayUrl;
      }
      if (displayUrl && !branchSlug) {
        const m = displayUrl.match(/[?&]branch=([a-zA-Z0-9_-]+)/);
        if (m?.[1]) branchSlug = m[1];
      }
      if (branchSlug && !branchName) {
        const b = getBranchesList().find((x) => x.slug === branchSlug);
        branchName = b ? b.name : branchSlug === 'main' ? 'الفرع الرئيسي' : `فرع ${branchSlug}`;
      }
      const config = {
        displayUrl: displayUrl || '',
        branchSlug: branchSlug || 'main',
        branchName: branchName || 'الفرع الرئيسي',
        companyName: companyName || currentState.shopInfo?.name || 'شركة الصرافة',
        generatedAt: new Date().toISOString(),
      };
      const outBuf = injectBranchConfigToApk(fs.readFileSync(found), config);
      const cleanName = (branchName || branchSlug || 'custom').replace(/[/\\?%*:|"<>]/g, '_').replace(/\s+/g, '_');
      return res.json({
        success: true,
        message: 'تم تجهيز وتخصيص تطبيق التلفزيون بالرابط المحدد بنجاح!',
        filename: `ATAA-Rates-TV-${cleanName}.apk`,
        size: outBuf.length,
        sizeFormatted: (outBuf.length / (1024 * 1024)).toFixed(2) + ' MB',
        downloadUrl: `/api/system/download-android-tv-apk?url=${encodeURIComponent(displayUrl)}&branch=${encodeURIComponent(branchSlug)}&branchName=${encodeURIComponent(branchName)}&company=${encodeURIComponent(companyName)}`,
        config,
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: `فشل بناء ملف APK: ${err?.message}` });
    }
  });

  // 7. System Info, Cloud Check, Export Packages & Licenses
  app.get(['/api/system/info', '/api/system/info/', '/api/info', '/api/info/', '/api/version'], (_req: Request, res: Response) => {
    let dbSize = 0;
    try {
      if (fs.existsSync(DATABASE_FILE)) dbSize = fs.statSync(DATABASE_FILE).size;
    } catch {}
    const localLic = getLocalClientLicense();
    const isMaster = localLic.edition === 'master_admin' || Boolean(process.env.K_SERVICE || process.env.AI_STUDIO_APPLET);
    res.json({
      success: true,
      version: currentState.version || 100,
      lastUpdated: currentState.lastUpdated,
      databaseSize: dbSize,
      uptimeSeconds: Math.floor(process.uptime()),
      nodeVersion: process.version,
      isPlatform: isMaster,
      isAdminMaster: isMaster,
      isClientEdition: !isMaster,
      edition: isMaster ? 'master_admin' : 'client',
      companyName: currentState.shopInfo?.name || localLic.companyName,
      capabilities: {
        restart: true,
        csrReissue: true,
      },
    });
  });

  app.post('/api/system/license/set-edition', (req: Request, res: Response) => {
    const edition = req.body?.edition === 'client' ? 'client' : 'master_admin';
    const localLic = getLocalClientLicense();
    localLic.edition = edition;
    saveLocalClientLicense(localLic);
    res.json({ success: true, edition, isAdminMaster: edition === 'master_admin' });
  });

  app.get('/api/system/licenses', (_req: Request, res: Response) => {
    res.json({ success: true, licenses: getExportedLicenses() });
  });

  app.post('/api/system/licenses/export-client', (req: Request, res: Response) => {
    const { companyName, clientPhone = '', notes = '', customKey = '', preActivated = false } = req.body || {};
    if (!companyName || !String(companyName).trim()) {
      return res.status(400).json({ success: false, error: 'اسم الشركة أو العميل مطلوب' });
    }
    const cleanName = String(companyName).trim();
    const licenseKey =
      customKey && String(customKey).trim().length >= 25
        ? String(customKey).trim().toUpperCase()
        : generateProductKey(cleanName);
    const newLicense: ExportedClientLicense = {
      id: `lic_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      companyName: cleanName,
      clientPhone: String(clientPhone).trim(),
      notes: String(notes).trim(),
      exportDate: new Date().toISOString(),
      version: currentState.version || 100,
      licenseKey,
      trialDays: 30,
      trialEndsAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
      status: preActivated ? 'activated' : 'trial',
    };
    const existing = getExportedLicenses();
    saveExportedLicenses([newLicense, ...existing]);
    return res.json({ success: true, message: 'تم تسجيل وتصدير نسخة العميل بنجاح!', license: newLicense });
  });

  app.post('/api/system/licenses/update-status', (req: Request, res: Response) => {
    const { id, status } = req.body || {};
    const licenses = getExportedLicenses();
    const idx = licenses.findIndex((l) => l.id === id);
    if (idx === -1) return res.status(404).json({ success: false, error: 'سجل الترخيص غير موجود' });
    licenses[idx].status = status;
    saveExportedLicenses(licenses);
    return res.json({ success: true, license: licenses[idx] });
  });

  app.delete('/api/system/licenses/:id', (req: Request, res: Response) => {
    const filtered = getExportedLicenses().filter((l) => l.id !== req.params.id);
    saveExportedLicenses(filtered);
    return res.json({ success: true, message: 'تم حذف السجل بنجاح' });
  });

  app.get(['/api/system/licenses/download-client-setup/:id', '/api/system/licenses/download-package/:id'], (req: Request, res: Response) => {
    const lic = getExportedLicenses().find((l) => l.id === req.params.id);
    const safeName = (lic?.companyName || 'Client').replace(/[^a-zA-Z0-9\u0600-\u06FF]/g, '_').slice(0, 30);
    const buf = generateProjectUpdateBundle();
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(`Client_Package_${safeName}.zip`)}"`);
    return res.send(buf);
  });

  app.get('/api/system/licenses/download-doc/:id', (req: Request, res: Response) => {
    const lic = getExportedLicenses().find((l) => l.id === req.params.id);
    if (!lic) return res.status(404).send('السجل غير موجود');
    const docText = [
      '========================================================================',
      'وثيقة ترخيص رسمية - نظام شاشة أسعار الصرف والنظام الموحد',
      '========================================================================',
      `اسم العميل / الشركة : ${lic.companyName}`,
      lic.clientPhone ? `رقم هاتف العميل     : ${lic.clientPhone}` : '',
      `تاريخ تصدير النسخة  : ${new Date(lic.exportDate).toLocaleDateString('ar-IQ')}`,
      `رقم الإصدار         : v${lic.version}`,
      `حالة الترخيص        : ${lic.status === 'activated' ? 'مفعل مدى الحياة' : 'تجريبي لمدة 30 يوماً'}`,
      '------------------------------------------------------------------------',
      `كود التفعيل: ${lic.licenseKey}`,
      '========================================================================',
    ]
      .filter(Boolean)
      .join('\n');
    const safeName = lic.companyName.replace(/[^a-zA-Z0-9\u0600-\u06FF]/g, '_').slice(0, 30);
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(`وثيقة_ترخيص_${safeName}.txt`)}"`);
    return res.send(Buffer.from(docText, 'utf-8'));
  });

  app.get(['/api/system/licenses/export-master-setup', '/api/system/licenses/export-master-package', '/api/system/licenses/export-master-zip'], (_req: Request, res: Response) => {
    const buf = generateProjectUpdateBundle();
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="Unified-Admin-Master-Package.zip"');
    return res.send(buf);
  });

  app.get('/api/system/license/status', (_req: Request, res: Response) => {
    const localLic = getLocalClientLicense();
    const isMaster = localLic.edition === 'master_admin' || Boolean(process.env.K_SERVICE || process.env.AI_STUDIO_APPLET);
    const trialStatus = calculateTrialStatus(localLic.firstRunDate, localLic.trialDays || 30);
    res.json({
      success: true,
      companyName: localLic.companyName,
      edition: localLic.edition,
      isAdminMaster: isMaster,
      isActivated: isMaster || localLic.isActivated,
      firstRunDate: localLic.firstRunDate,
      trialDays: localLic.trialDays || 30,
      remainingDays: isMaster || localLic.isActivated ? 9999 : trialStatus.remainingDays,
      isExpired: isMaster || localLic.isActivated ? false : trialStatus.isExpired,
      licenseKey: localLic.licenseKey || '',
    });
  });

  app.post('/api/system/license/activate', (req: Request, res: Response) => {
    const { licenseKey, companyName } = req.body || {};
    if (!licenseKey) return res.status(400).json({ success: false, error: 'كود التفعيل مطلوب' });
    const localLic = getLocalClientLicense();
    const targetCompany = companyName || localLic.companyName;
    if (!validateProductKey(targetCompany, String(licenseKey))) {
      return res.status(400).json({ success: false, error: 'كود التفعيل غير صالح لاسم هذه الشركة.' });
    }
    localLic.isActivated = true;
    localLic.licenseKey = String(licenseKey).trim().toUpperCase();
    localLic.activatedAt = new Date().toISOString();
    saveLocalClientLicense(localLic);
    return res.json({ success: true, message: 'تم تفعيل البرنامج بنجاح مدى الحياة!', license: localLic });
  });

  app.get(['/api/system/cloud-check', '/api/system/cloud-check/', '/api/cloud-check', '/api/cloud-check/'], (_req: Request, res: Response) => {
    res.json({
      success: true,
      cloudConnected: true,
      cloudVersion: currentState.version || 100,
      localVersion: currentState.version || 100,
      hasUpdate: false,
      cloudLastUpdated: currentState.lastUpdated,
      isSelf: true,
    });
  });

  app.get('/api/system/backup', (_req: Request, res: Response) => {
    const ts = new Date().toISOString().slice(0, 10);
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="exchange_rates_backup_${ts}.json"`);
    res.send(JSON.stringify(currentState, null, 2));
  });

  app.get(['/api/download/windows-exe', '/api/download/windows-package', '/api/system/download-installer', '/downloads/exchange_rates_update.zip', '/downloads/ExchangeRates_Package.zip', '/downloads/ATAA-Rates-Admin-Master-Setup.zip'], (req: Request, res: Response) => {
    const baseName = path.basename(req.path) || 'Unified_System_Package.zip';
    const fileName = baseName.endsWith('.zip') ? baseName : 'Unified_System_Package.zip';
    const buf = generateProjectUpdateBundle();
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    res.setHeader('Content-Length', buf.length.toString());
    return res.send(buf);
  });

  app.get('/api/system/github-check', async (req: Request, res: Response) => {
    try {
      const repoUrl = String(req.query.repo || 'https://github.com/mualbawi92-a11y/Iraqi-Dinar-Exchange-Rate-Display').trim();
      const match = repoUrl.match(/github\.com\/([^/]+)\/([^/]+?)(?:\.git|\/|$)/i);
      if (!match) return res.json({ success: false, error: 'رابط GitHub غير صالح' });
      const [, owner, repo] = match;
      const r = await fetch(`https://api.github.com/repos/${owner}/${repo}/commits?per_page=1`, {
        headers: { 'User-Agent': 'Unified-Exchange-System' },
        signal: AbortSignal.timeout(7000),
      });
      if (!r.ok) {
        return res.json({ success: false, error: 'تعذر الوصول إلى مستودع GitHub حالياً.' });
      }
      const commits = (await r.json()) as any[];
      const latest = Array.isArray(commits) && commits[0] ? commits[0] : null;
      return res.json({
        success: true,
        repo: `${owner}/${repo}`,
        latestCommit: latest?.sha?.slice(0, 7) || '',
        commitMessage: latest?.commit?.message || '',
        commitDate: latest?.commit?.author?.date || '',
      });
    } catch (e: any) {
      return res.json({ success: false, error: e?.message || 'تعذر الفحص على GitHub' });
    }
  });

  app.post('/api/system/github-sync', async (_req: Request, res: Response) => {
    return res.json({
      success: false,
      error: 'يرجى استخدام حزمة التحديث المحلية (.zip) لتطبيق التعديلات بأمان دون الكتابة فوق النظام الموحد.',
    });
  });

  const executeSystemUpdate = async (buffer: Buffer, filename: string, updateType: string, res: Response) => {
    const isZip =
      filename.toLowerCase().endsWith('.zip') ||
      updateType === 'zip' ||
      (buffer.length >= 4 && buffer[0] === 0x50 && buffer[1] === 0x4b);
    if (!isZip) {
      return res.status(400).json({ success: false, error: 'ملف التحديث يجب أن يكون بصيغة ZIP صالحة' });
    }
    const zip = new AdmZip(buffer);
    const entries = zip.getEntries();
    let extractedCount = 0;
    for (const entry of entries) {
      const entryName = entry.entryName.replace(/\\/g, '/').replace(/^\.\//, '');
      if (!entryName || entryName.includes('..') || entryName.startsWith('/')) continue;
      if (entryName.startsWith('node_modules/') || entryName.startsWith('.git/') || entryName.includes('exchange_rates_database.json')) continue;
      const dest = path.resolve(APP_ROOT, entryName);
      if (!dest.startsWith(path.resolve(APP_ROOT) + path.sep)) continue;
      if (entry.isDirectory) {
        fs.mkdirSync(dest, { recursive: true });
      } else {
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        fs.writeFileSync(dest, entry.getData());
        extractedCount++;
      }
    }
    currentState.version = (currentState.version || 100) + 1;
    currentState.lastUpdated = new Date().toISOString();
    currentState.lastUpdatedTimestamp = Date.now();
    saveStateToDisk();
    broadcastSseUpdate();
    return res.json({
      success: true,
      message: `تم تثبيت التحديث بنجاح (${extractedCount} ملف محدث)!`,
      version: currentState.version,
      filesCount: extractedCount,
    });
  };

  app.post(['/api/system/upload-chunk', '/api/system/upload-chunk/'], async (req: Request, res: Response) => {
    try {
      const uploadId = String(req.headers['x-upload-id'] || 'default').replace(/[^a-zA-Z0-9_-]/g, '');
      const chunkIndex = parseInt(String(req.headers['x-chunk-index'] || '0'), 10);
      const totalChunks = parseInt(String(req.headers['x-total-chunks'] || '1'), 10);
      const filename = req.headers['x-filename'] ? decodeURIComponent(String(req.headers['x-filename'])) : 'update.zip';
      const updateType = String(req.headers['x-update-type'] || 'zip');
      if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
        return res.status(400).json({ success: false, error: 'لم يتم استلام محتوى الجزء المرفوع' });
      }
      const sessionDir = path.join(CHUNKS_DIR, uploadId);
      if (!fs.existsSync(sessionDir)) fs.mkdirSync(sessionDir, { recursive: true });
      fs.writeFileSync(path.join(sessionDir, `part_${chunkIndex.toString().padStart(5, '0')}.tmp`), req.body);
      const files = fs.readdirSync(sessionDir).filter((f) => f.startsWith('part_') && f.endsWith('.tmp'));
      if (files.length >= totalChunks) {
        files.sort();
        const fullBuffer = Buffer.concat(files.map((f) => fs.readFileSync(path.join(sessionDir, f))));
        try { fs.rmSync(sessionDir, { recursive: true, force: true }); } catch {}
        return await executeSystemUpdate(fullBuffer, filename, updateType, res);
      }
      return res.json({ success: true, chunkReceived: chunkIndex, totalChunks, isComplete: false });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || 'فشل رفع الجزء' });
    }
  });

  app.post(['/api/system/update', '/api/system/update/', '/api/update', '/api/update/'], async (req: Request, res: Response) => {
    try {
      let buffer: Buffer;
      let filename = req.headers['x-filename'] ? decodeURIComponent(String(req.headers['x-filename'])) : 'update.zip';
      let updateType = String(req.headers['x-update-type'] || 'zip');
      if (Buffer.isBuffer(req.body) && req.body.length > 0) {
        buffer = req.body;
      } else if (req.body && req.body.fileBase64) {
        buffer = Buffer.from(req.body.fileBase64, 'base64');
        if (req.body.filename) filename = req.body.filename;
        if (req.body.updateType) updateType = req.body.updateType;
      } else {
        return res.status(400).json({ success: false, error: 'لم يتم استلام ملف التحديث' });
      }
      return await executeSystemUpdate(buffer, filename, updateType, res);
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || 'فشل التحديث' });
    }
  });

  app.post(['/api/system/restart', '/api/system/restart/'], (_req: Request, res: Response) => {
    res.json({
      success: true,
      restarting: false,
      message: 'خادم النظام الموحد يعمل بأحدث نسخة تلقائياً.',
    });
  });

  // 8. Network Configuration (Synced directly with GlobalSystemSettings!)
  app.get('/api/system/network-config', (_req: Request, res: Response) => {
    const interfaces = os.networkInterfaces();
    const localIps: string[] = [];
    for (const name of Object.keys(interfaces)) {
      for (const netIf of interfaces[name] || []) {
        if (netIf.family === 'IPv4' && !netIf.internal) {
          localIps.push(netIf.address);
        }
      }
    }
    const gs = readGlobalSystemSettingsSync();
    syncRuntimeHttpsFlag();
    const configuredDomain = currentState.shopInfo?.customDomain || (gs.primaryDomain !== 'localhost' ? gs.primaryDomain : '') || 'localhost';
    const configuredPort = currentState.shopInfo?.serverPort || gs.serverPort || mainHttpPort;
    return res.json({
      success: true,
      currentPort: mainHttpPort,
      customDomain: configuredDomain,
      serverPort: configuredPort,
      enableHttps: Boolean(currentState.shopInfo?.enableHttps || gs.sslEnabled),
      isHttpsActive: sslRuntime.isHttpsActive,
      port443Active: sslRuntime.port443Active,
      port8844Active: sslRuntime.port8844Active,
      localIps,
      activeConnections: sseClients.size,
    });
  });

  app.post('/api/system/network-config', async (req: Request, res: Response) => {
    try {
      const { customDomain, serverPort, customPort, enableHttps } = req.body || {};
      if (!currentState.shopInfo) currentState.shopInfo = { ...defaultShopInfo };
      if (customDomain !== undefined) {
        currentState.shopInfo.customDomain = String(customDomain)
          .trim()
          .toLowerCase()
          .replace(/^https?:\/\//, '')
          .replace(/\/.*$/, '');
      }
      const rawPortInput = serverPort !== undefined ? serverPort : customPort;
      if (rawPortInput !== undefined) {
        const p = parseInt(String(rawPortInput), 10);
        if (!isNaN(p) && p > 0 && p <= 65535) {
          currentState.shopInfo.serverPort = p;
        }
      }
      if (!currentState.shopInfo.serverPort) {
        currentState.shopInfo.serverPort = currentState.shopInfo.enableHttps ? 443 : mainHttpPort;
      }
      if (enableHttps !== undefined) {
        const wantsHttps = Boolean(enableHttps);
        if (wantsHttps) {
          currentState.shopInfo.enableHttps = true;
          const { validation, runtime } = await reloadHttpsListeners({
            targetDomain: currentState.shopInfo.customDomain,
          });
          if (!validation.canActivate || !runtime.isHttpsActive) {
            currentState.shopInfo.enableHttps = false;
            await reloadHttpsListeners({ forceDisable: true });
            const reason =
              validation.missingFiles[0] ||
              validation.validationErrors[0] ||
              runtime.port443Error ||
              'تعذر تفعيل HTTPS لأن الشهادة غير مكتملة أو غير مفعلة على السيرفر.';
            return res.status(400).json({ success: false, error: reason, validation, runtime });
          }
        } else {
          currentState.shopInfo.enableHttps = false;
          await reloadHttpsListeners({ forceDisable: true });
        }
      }

      currentState.version = (currentState.version || 100) + 1;
      currentState.lastUpdated = new Date().toISOString();
      currentState.lastUpdatedTimestamp = Date.now();
      saveStateToDisk();
      syncGlobalSettingsFromRateNetwork(currentState.shopInfo);
      broadcastSseUpdate();
      syncRuntimeHttpsFlag();

      const protoLabel = currentState.shopInfo.enableHttps ? 'HTTPS' : 'HTTP';
      return res.json({
        success: true,
        message: `تم حفظ وتطبيق إعدادات الشبكة والدومين (${protoLabel}) على كامل البرنامج بنجاح!`,
        customDomain: currentState.shopInfo.customDomain,
        serverPort: currentState.shopInfo.serverPort,
        enableHttps: Boolean(currentState.shopInfo.enableHttps),
        isHttpsActive: sslRuntime.isHttpsActive,
        port443Active: sslRuntime.port443Active,
        port8844Active: sslRuntime.port8844Active,
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || 'فشل حفظ إعدادات الشبكة' });
    }
  });

  // 9. Complete SSL Lifecycle Routes
  app.post('/api/system/upload-ssl', async (req: Request, res: Response) => {
    try {
      const { fileName, fileContent, autoSetDomain, pfxPassword, autoActivate } = req.body || {};
      if (!fileName || !fileContent) {
        return res.status(400).json({ success: false, error: 'الملف أو محتواه غير موجود.' });
      }
      const safeName = sanitizeSslFileName(fileName);
      if (!isAllowedSslFileName(safeName)) {
        return res.status(400).json({ success: false, error: 'صيغة الملف غير مدعومة.' });
      }
      const certsDir = getCertsDir();
      const lowerName = safeName.toLowerCase();
      let buffer: Buffer;
      if (typeof fileContent === 'string' && fileContent.startsWith('data:')) {
        buffer = Buffer.from(fileContent.split(',')[1] || '', 'base64');
      } else if (
        typeof fileContent === 'string' &&
        (lowerName.endsWith('.pfx') || lowerName.endsWith('.p12') || lowerName.endsWith('.p7b') || lowerName.endsWith('.cer'))
      ) {
        buffer = fileContent.trim().startsWith('-----BEGIN ')
          ? Buffer.from(fileContent, 'utf-8')
          : Buffer.from(fileContent, 'base64');
      } else {
        buffer = Buffer.from(String(fileContent), 'utf-8');
      }
      if (!buffer || buffer.length === 0) {
        return res.status(400).json({ success: false, error: 'الملف المرفوع فارغ.' });
      }
      if (pfxPassword !== undefined) writeSslConfig(certsDir, { pfxPassword: String(pfxPassword) });
      const targetDomain = currentState.shopInfo?.customDomain || 'localhost';

      if (lowerName.endsWith('.csr')) {
        const csrImported = importOrRestoreCsrFile(certsDir, safeName, buffer);
        const domainToCheck = autoSetDomain && csrImported.domain ? csrImported.domain : targetDomain;
        const validation = await inspectAndValidateSsl(certsDir, domainToCheck);
        return res.json({
          success: true,
          fileName: safeName,
          message: 'تم استيراد ملف CSR وفحص المفاتيح المطابقة بنجاح.',
          validation,
          isHttpsActive: sslRuntime.isHttpsActive,
          listeners: { ...sslRuntime },
        });
      }

      const targetFilePath = path.join(certsDir, safeName);
      fs.writeFileSync(targetFilePath, buffer, { mode: 0o600 });
      chmodSecureFile(targetFilePath);

      let validation = await inspectAndValidateSsl(certsDir, targetDomain);
      if (autoSetDomain && validation.extractedDomains.length > 0) {
        if (!currentState.shopInfo) currentState.shopInfo = { ...defaultShopInfo };
        const primary = validation.extractedDomains[0].replace(/^\*\./, '');
        currentState.shopInfo.customDomain = primary;
        validation = await inspectAndValidateSsl(certsDir, primary);
      }
      if (validation.matchedGeneratedKeyFile) {
        syncMatchedGeneratedKeyIntoActiveDir(certsDir, validation.matchedGeneratedKeyFile);
        validation = await inspectAndValidateSsl(certsDir, currentState.shopInfo?.customDomain || targetDomain);
      }
      let runtimeSnapshot: SslListenerState = { ...sslRuntime };
      if (validation.canActivate && (autoActivate || currentState.shopInfo?.enableHttps)) {
        if (!currentState.shopInfo) currentState.shopInfo = { ...defaultShopInfo };
        currentState.shopInfo.enableHttps = true;
        const reloaded = await reloadHttpsListeners({ targetDomain: currentState.shopInfo.customDomain });
        runtimeSnapshot = reloaded.runtime;
        validation = reloaded.validation;
        if (runtimeSnapshot.isHttpsActive) {
          saveStateToDisk();
          syncGlobalSettingsFromRateNetwork(currentState.shopInfo);
          broadcastSseUpdate();
        }
      }
      return res.json({
        success: true,
        staged: false,
        message: validation.canActivate
          ? 'تم رفع الشهادة واجتياز التحقق بنجاح!'
          : `تم حفظ (${safeName}) داخل مجلد certs. استكمل الملفات المطلوبة لتفعيل HTTPS.`,
        fileName: safeName,
        sizeBytes: buffer.length,
        extractedDomains: validation.extractedDomains,
        certDetails: validation.certDetails,
        appliedDomain: currentState.shopInfo?.customDomain,
        validation,
        isHttpsActive: runtimeSnapshot.isHttpsActive,
        listeners: runtimeSnapshot,
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || 'فشل رفع ملف الشهادة' });
    }
  });

  app.delete('/api/system/ssl-staging', (_req: Request, res: Response) => {
    clearSslStaging(getCertsDir());
    res.json({ success: true, message: 'تم مسح مسودة الشهادة المؤقتة بنجاح.' });
  });

  app.post('/api/system/ssl-generate-csr', async (req: Request, res: Response) => {
    try {
      const certsDir = getCertsDir();
      const targetDomain = String(req.body?.domain || currentState.shopInfo?.customDomain || 'localhost').trim().toLowerCase();
      const keySize = Number(req.body?.keySize) === 4096 ? 4096 : 2048;
      const csrResult = generateCsrAndPrivateKey(certsDir, {
        domain: targetDomain,
        keySize,
        includeWww: req.body?.includeWww !== false,
        extraDomains: Array.isArray(req.body?.extraDomains) ? req.body.extraDomains : undefined,
        country: req.body?.country || 'IQ',
        state: req.body?.state || 'NAJAF',
        locality: req.body?.locality || 'NAJAF',
        organization: req.body?.organization || currentState.shopInfo?.name || 'ATAA',
        organizationalUnit: req.body?.organizationalUnit || 'IT',
      });
      const validation = await inspectAndValidateSsl(certsDir, currentState.shopInfo?.customDomain || targetDomain);
      return res.json({
        success: true,
        message: `تم توليد المفتاح الخاص (RSA ${keySize}-bit) وإنشاء ملف CSR بنجاح!`,
        ...csrResult,
        validation,
        listeners: { ...sslRuntime },
      });
    } catch (err: any) {
      return res.status(400).json({ success: false, error: err?.message || 'تعذر إنشاء طلب الشهادة (CSR).' });
    }
  });

  app.get('/api/system/ssl-download-csr', (req: Request, res: Response) => {
    const fileName = typeof req.query.fileName === 'string' ? req.query.fileName : undefined;
    const csrData = getCsrForDownload(getCertsDir(), fileName);
    if (!csrData) return res.status(404).json({ success: false, error: 'لم يتم العثور على ملف CSR مُنشأ بعد.' });
    res.setHeader('Content-Type', 'application/pkcs10; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${csrData.fileName}"`);
    return res.send(csrData.csrPem);
  });

  app.post('/api/system/ssl-download-key', (req: Request, res: Response) => {
    const auth = verifyAdminAuthorization(currentState as any, {
      adminUsername: req.body?.adminUsername,
      adminPassword: req.body?.adminPassword,
      pinCode: req.body?.pinCode,
      requesterRole: req.body?.requesterRole,
    });
    if (!auth.authorized) {
      return res.status(403).json({ success: false, error: auth.error || 'غير مصرح بتنزيل المفتاح الخاص.' });
    }
    const keyData = getPrivateKeyForAdminDownload(
      getCertsDir(),
      typeof req.body?.keyFileName === 'string' ? req.body.keyFileName : undefined,
      typeof req.body?.spkiSha256 === 'string' ? req.body.spkiSha256 : undefined
    );
    if (!keyData) return res.status(404).json({ success: false, error: 'لم يتم العثور على ملف مفتاح خاص.' });
    return res.json({ success: true, fileName: keyData.fileName, keyPem: keyData.keyPem });
  });

  app.get('/api/system/ssl-windows-certs', (_req: Request, res: Response) => {
    try {
      res.json({ success: true, ...listWindowsStoreCertificates() });
    } catch (err: any) {
      res.status(500).json({ success: false, supported: process.platform === 'win32', certs: [], error: err?.message });
    }
  });

  app.post('/api/system/ssl-pair-windows', async (req: Request, res: Response) => {
    try {
      const certsDir = getCertsDir();
      const targetDomain = String(req.body?.domain || currentState.shopInfo?.customDomain || 'localhost').trim().toLowerCase();
      const pairResult = await pairCertificateWithWindowsStore(certsDir, {
        targetDomain,
        thumbprint: typeof req.body?.thumbprint === 'string' ? req.body.thumbprint : undefined,
        pfxPassword: typeof req.body?.pfxPassword === 'string' ? req.body.pfxPassword : undefined,
      });
      const validation = await inspectAndValidateSsl(certsDir, targetDomain);
      return res.json({ ...pairResult, validation, listeners: { ...sslRuntime } });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || 'فشل الربط مع مخزن شهادات ويندوز' });
    }
  });

  app.post('/api/system/ssl-pfx-password', async (req: Request, res: Response) => {
    try {
      const certsDir = getCertsDir();
      const pwd = String(req.body?.pfxPassword ?? '');
      writeSslConfig(certsDir, { pfxPassword: pwd });
      const targetDomain = currentState.shopInfo?.customDomain || 'localhost';
      const reloaded = await reloadHttpsListeners({ overridePfxPassword: pwd, targetDomain });
      if (!reloaded.validation.canActivate) {
        return res.status(400).json({
          success: false,
          error: reloaded.validation.validationErrors[0] || 'كلمة مرور PFX غير صالحة.',
          validation: reloaded.validation,
          listeners: reloaded.runtime,
        });
      }
      return res.json({
        success: true,
        message: 'تم التحقق من كلمة مرور PFX بنجاح!',
        validation: reloaded.validation,
        isHttpsActive: reloaded.runtime.isHttpsActive,
        listeners: reloaded.runtime,
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message });
    }
  });

  app.post('/api/system/ssl-activate', async (req: Request, res: Response) => {
    try {
      const enable = req.body?.enable !== false;
      const targetDomain = String(req.body?.domain || currentState.shopInfo?.customDomain || 'localhost').trim().toLowerCase();
      if (!currentState.shopInfo) currentState.shopInfo = { ...defaultShopInfo };
      if (!enable) {
        currentState.shopInfo.enableHttps = false;
        const reloaded = await reloadHttpsListeners({ forceDisable: true, targetDomain });
        saveStateToDisk();
        syncGlobalSettingsFromRateNetwork(currentState.shopInfo);
        broadcastSseUpdate();
        return res.json({
          success: true,
          message: 'تم إيقاف HTTPS وإرجاع السيرفر إلى HTTP بأمان.',
          isHttpsActive: false,
          listeners: reloaded.runtime,
          validation: reloaded.validation,
        });
      }
      const certsDir = getCertsDir();
      const preCheck = await inspectAndValidateSsl(certsDir, targetDomain);
      if (preCheck.matchedGeneratedKeyFile) {
        syncMatchedGeneratedKeyIntoActiveDir(certsDir, preCheck.matchedGeneratedKeyFile);
      }
      currentState.shopInfo.enableHttps = true;
      const reloaded = await reloadHttpsListeners({ targetDomain });
      if (!reloaded.validation.canActivate) {
        currentState.shopInfo.enableHttps = false;
        await reloadHttpsListeners({ forceDisable: true, targetDomain });
        return res.status(400).json({
          success: false,
          error: reloaded.validation.missingFiles[0] || reloaded.validation.validationErrors[0] || 'فشل التحقق من الشهادة.',
          validation: reloaded.validation,
          listeners: reloaded.runtime,
          isHttpsActive: false,
        });
      }
      saveStateToDisk();
      syncGlobalSettingsFromRateNetwork(currentState.shopInfo);
      broadcastSseUpdate();
      return res.json({
        success: true,
        message: 'تم تفعيل شهادة SSL بنجاح!',
        isHttpsActive: reloaded.runtime.isHttpsActive,
        port443Active: reloaded.runtime.port443Active,
        port443Error: reloaded.runtime.port443Error,
        listeners: reloaded.runtime,
        validation: reloaded.validation,
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message });
    }
  });

  app.delete('/api/system/ssl-file', async (req: Request, res: Response) => {
    const fileName = String(req.query.fileName || req.body?.fileName || '');
    if (!fileName) return res.status(400).json({ success: false, error: 'اسم الملف مطلوب.' });
    const safeName = sanitizeSslFileName(fileName);
    const certsDir = getCertsDir();
    const filePath = path.join(certsDir, safeName);
    if (!fs.existsSync(filePath)) return res.status(404).json({ success: false, error: 'الملف غير موجود.' });
    backupSingleSslFileBeforeDelete(certsDir, safeName);
    fs.unlinkSync(filePath);
    const reloaded = await reloadHttpsListeners();
    return res.json({
      success: true,
      message: `تم حذف الملف ${safeName} (مع حفظ نسخة احتياطية) بنجاح.`,
      isHttpsActive: reloaded.runtime.isHttpsActive,
      listeners: reloaded.runtime,
      validation: reloaded.validation,
    });
  });

  app.post('/api/system/ssl-restore-file', async (req: Request, res: Response) => {
    const fileName = String(req.body?.fileName || req.query.fileName || '');
    const spkiSha256 = typeof req.body?.spkiSha256 === 'string' ? req.body.spkiSha256 : undefined;
    const restoreAsName = typeof req.body?.restoreAsName === 'string' ? req.body.restoreAsName : undefined;
    const certsDir = getCertsDir();
    const restored = restoreDeletedSslFile(certsDir, fileName, { spkiSha256, restoreAsName });
    if (!restored.success) return res.status(404).json({ success: false, error: restored.error || 'تعذر استرجاع الملف.' });
    const targetDomain = currentState.shopInfo?.customDomain || 'localhost';
    const validation = await inspectAndValidateSsl(certsDir, targetDomain);
    return res.json({
      success: true,
      fileName: restored.fileName,
      message: `تم استرجاع الملف (${restored.fileName}) بنجاح!`,
      validation,
      isHttpsActive: sslRuntime.isHttpsActive,
      listeners: { ...sslRuntime },
    });
  });

  app.get('/api/system/ssl-status', async (req: Request, res: Response) => {
    try {
      const certsDir = getCertsDir();
      const targetDomain = String(req.query.domain || currentState.shopInfo?.customDomain || 'localhost').trim().toLowerCase();
      const validation = await inspectAndValidateSsl(certsDir, targetDomain);
      const sslCfg = readSslConfig(certsDir);
      syncRuntimeHttpsFlag();
      const configuredPort = currentState.shopInfo?.serverPort || mainHttpPort;
      const proto = sslRuntime.isHttpsActive ? 'https' : 'http';
      const suffix =
        (proto === 'https' && configuredPort === 443) || (proto === 'http' && configuredPort === 80)
          ? ''
          : `:${configuredPort}`;
      return res.json({
        success: true,
        platform: process.platform,
        isWindowsServer: process.platform === 'win32',
        configuredDomain: targetDomain,
        targetUrl: `${proto}://${targetDomain}${suffix}/`,
        currentPort: mainHttpPort,
        serverPort: configuredPort,
        enableHttps: Boolean(currentState.shopInfo?.enableHttps),
        isHttpsActive: sslRuntime.isHttpsActive,
        listeners: { ...sslRuntime, httpPrimaryPort: mainHttpPort },
        activeMode: validation.activeMode,
        canActivate: validation.canActivate,
        hasCertificate: validation.hasCertificate,
        hasPrivateKey: validation.hasPrivateKey,
        keyMatchesCert: validation.keyMatchesCert,
        matchedGeneratedKeyFile: validation.matchedGeneratedKeyFile || null,
        caChainValid: validation.caChainValid,
        caChainTrustedToRoot: validation.caChainTrustedToRoot,
        caChainError: validation.caChainError,
        caCertCount: validation.caCertCount,
        isSelfSigned: validation.isSelfSigned,
        domainMatches: validation.domainMatches,
        isExpired: validation.isExpired,
        notYetValid: validation.notYetValid,
        daysRemaining: validation.daysRemaining,
        hasPfxPassword: validation.hasPfxPassword,
        pfxPasswordValid: validation.pfxPasswordValid,
        pfxPasswordRequired: validation.pfxPasswordRequired,
        missingFiles: validation.missingFiles,
        validationErrors: validation.validationErrors,
        warnings: validation.warnings,
        uploadedFiles: validation.uploadedFiles,
        stagingFiles: listSslStagingFiles(certsDir),
        recoverableFiles: listRecoverableSslFiles(certsDir),
        certPublicKeySha256: validation.certPublicKeySha256 || null,
        keyVault: listKeyVaultEntries(certsDir, validation.certPublicKeySha256),
        files: validation.files,
        certDetails: validation.certDetails,
        extractedDomains: validation.extractedDomains,
        lastCsr: sslCfg.lastCsrPem
          ? {
              csrPem: sslCfg.lastCsrPem,
              domain: sslCfg.lastCsrDomain || targetDomain,
              csrFileName: sslCfg.lastCsrFileName || `${targetDomain}.csr`,
              keyFileName: sslCfg.lastCsrKeyFileName || `${targetDomain}.key`,
              keyBits: sslCfg.lastCsrKeyBits || 2048,
              publicKeySpkiSha256: sslCfg.lastCsrPublicKeySha256 || null,
              createdAt: sslCfg.lastCsrCreatedAt || null,
            }
          : null,
        generatedCsrs: Array.isArray(sslCfg.generatedKeys) ? sslCfg.generatedKeys : [],
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || 'خطأ أثناء فحص الحالة' });
    }
  });

  app.post('/api/system/test-ssl', async (req: Request, res: Response) => {
    const domain = String(req.body?.domain || currentState.shopInfo?.customDomain || 'localhost');
    const rawPort = req.body?.port || (sslRuntime.port443Active ? 443 : 8844);
    const parsedPort = parseInt(String(rawPort || '443'), 10);
    const testPort = !isNaN(parsedPort) && parsedPort > 0 && parsedPort <= 65535 ? parsedPort : 443;
    const result = await performLiveHttpsCheck(domain, testPort);
    return res.json(result);
  });

  app.post('/api/system/test-http', async (req: Request, res: Response) => {
    const domain = String(req.body?.domain || currentState.shopInfo?.customDomain || 'localhost');
    const cleanDomain = domain.trim().replace(/^https?:\/\//i, '').replace(/\/.*$/, '');
    const rawPort = req.body?.port || currentState.shopInfo?.serverPort || mainHttpPort;
    const parsedPort = parseInt(String(rawPort || mainHttpPort), 10);
    const effectivePort = !isNaN(parsedPort) && parsedPort > 0 && parsedPort !== 443 ? parsedPort : 80;
    const portSuffix = effectivePort !== 80 ? `:${effectivePort}` : '';
    const url = `http://${cleanDomain}${portSuffix}/api/health`;
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(6000) });
      return res.json({
        success: true,
        testedUrl: url,
        status: response.status,
        statusText: response.statusText,
        ok: response.ok,
        message: `تم الاتصال بالدومين (${cleanDomain}) عبر HTTP بنجاح!`,
      });
    } catch (err: any) {
      return res.json({
        success: false,
        testedUrl: url,
        error: err?.message || `تعذر الوصول المباشر للدومين (${cleanDomain}) عبر HTTP حالياً`,
      });
    }
  });

  // 10. Clear / Restore Defaults
  app.post(['/api/clear', '/api/wipe', '/api/empty-data'], (_req: Request, res: Response) => {
    currentState.currencies = [];
    currentState.usdData = { buy100: 0, sell100: 0, officialRate100: 0, trend: 'stable', lastUpdated: '', notes: '', unitMode: '100usd' };
    currentState.historyLogs = [];
    currentState.version = (currentState.version || 100) + 1;
    currentState.lastUpdated = new Date().toISOString();
    currentState.lastUpdatedTimestamp = Date.now();
    saveStateToDisk();
    broadcastSseUpdate('main', currentState);
    res.json({ success: true, message: 'تم تفريغ بيانات نشرة الأسعار بنجاح', state: currentState });
  });

  app.post(['/api/restore-defaults', '/api/reset'], (_req: Request, res: Response) => {
    currentState.currencies = [...defaultCurrencies];
    currentState.usdData = { ...defaultUsdData };
    currentState.historyLogs = [...defaultHistoryLogs];
    currentState.shopInfo = { ...defaultShopInfo };
    currentState.version = (currentState.version || 100) + 1;
    currentState.lastUpdated = new Date().toISOString();
    currentState.lastUpdatedTimestamp = Date.now();
    saveStateToDisk();
    broadcastSseUpdate('main', currentState);
    res.json({ success: true, message: 'تمت استعادة البيانات الافتراضية لنشرة الأسعار بنجاح', state: currentState });
  });

  // Keep unused imports referenced safely
  void execSync;
  void spawn;
}
