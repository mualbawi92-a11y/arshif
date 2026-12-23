import { Express, Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { DatabaseSync } from 'node:sqlite';

export type UserRole = 'admin' | 'employee';
export type EmployeeFileType = string;

export type SectionActionKey = 'view' | 'create' | 'edit' | 'delete' | 'print';

export interface SectionActionPerms {
  view: boolean;
  create: boolean;
  edit: boolean;
  delete: boolean;
  print: boolean;
}

export interface LedgerScreenActionPerms {
  view?: boolean;
  create?: boolean;
  edit?: boolean;
  delete?: boolean;
  cancel?: boolean;
  print?: boolean;
  viewLog?: boolean;
}

export const LEDGER_SECTION_KEYS = [
  'dashboard',
  'issue_transfer',
  'payout_transfer',
  'transfers',
  'deposit_withdrawal',
  'exchange',
  'double_entry',
  'fund_transfer',
  'statement',
  'accounts',
  'temporary_accounts',
  'commissions_expenses',
  'trial_balance',
  'clients_directory',
  'bank_accounts',
  'rate_display',
  'rate_screen',
  'rate_usd',
  'rate_currencies',
  'rate_ads',
  'rate_logs',
  'rate_links',
] as const;

export const ARCHIVE_SECTION_KEYS = [
  'archive_documents',
  'archive_books',
  'explorer',
  'departments',
  'template',
] as const;

export const SYSTEM_SECTION_KEYS = [
  'users',
  'settings',
  'audit_logs',
] as const;

export const ALL_UNIFIED_SECTION_KEYS = [
  ...LEDGER_SECTION_KEYS,
  ...ARCHIVE_SECTION_KEYS,
  ...SYSTEM_SECTION_KEYS,
] as const;

export interface GlobalBranch {
  id: string;
  name: string;
  slug?: string;
  address?: string;
  phone?: string;
  isDefault?: boolean;
}

export interface GlobalSystemSettings {
  primaryDomain: string;
  serverHost: string;
  serverPort: number;
  protocol: 'http' | 'https';
  apiBaseUrl: string;
  networkMode: 'local_lan' | 'domain_wan' | 'hybrid';
  corsAllowedOrigins: string[];
  syncIntervalMs: number;
  sslEnabled: boolean;
  sslCertPath: string;
  sslKeyPath: string;
  enforceHttps: boolean;
  regulaServiceUrl: string;
  scannerBridgeUrl: string;
  aiOcrEndpoint: string;
  branches: GlobalBranch[];
  companyName: string;
  companyPhone: string;
  companyAddress: string;
  companyLogo: string;
  updatedAt: string;
}

export interface UserPermissions {
  canAccessTransfers: boolean;
  canAccessTravelers: boolean;
  allowedFolderIds: string[];
  canArchiveBooks: boolean;
  canArchiveDocuments: boolean;
  canScan: boolean;
  canSearchSharedArchive: boolean;
  canAccessSmartLedger: boolean;
  canViewSensitiveDocs: boolean;
  canAddTransferDocs: boolean;
  canDeleteSensitiveDocs: boolean;
  canManageArchiveFolders: boolean;
  canViewAuditLogs: boolean;
  ledgerScreens: string[];
  sectionPermissions?: Record<string, SectionActionPerms>;
}

export type AccountKind = 'staff' | 'agent';

export const AGENT_ALLOWED_SECTION_KEYS = [
  'issue_transfer',
  'payout_transfer',
  'transfers',
  'statement',
] as const;

export interface AuthUserRecord {
  id: string;
  username: string;
  displayName: string;
  role: UserRole;
  accountKind: AccountKind;
  active: boolean;
  branchId?: string;
  branchName?: string;
  linkedCashBoxId?: string;
  linkedCashBoxName?: string;
  linkedAgentId?: string;
  linkedAgentName?: string;
  permissions: UserPermissions;
  createdAt: string;
}

export function isAgentAuthUser(user: AuthUserRecord | null | undefined): boolean {
  if (!user) return false;
  return user.accountKind === 'agent' || Boolean(String(user.linkedAgentId || '').trim());
}

export type FolderSection = 'books' | 'transactions';

export interface OrgDepartmentRecord {
  id: string;
  name: string;
  createdAt?: string;
}

export interface CentralFolderRecord {
  id: string;
  name: string;
  orgDepartmentId?: string | null;
  parentId?: string | null;
  section?: FolderSection;
  createdAt?: string;
}

export interface CentralArchiveSchema {
  orgDepartments: OrgDepartmentRecord[];
  departments: CentralFolderRecord[];
  books: any[];
  template: any | null;
  issuedBooks: any[];
  seededDefaultFolders?: boolean;
}

export interface AuthedRequest extends Request {
  authUser?: AuthUserRecord;
  authToken?: string;
}

const DATA_ROOT = process.env.ARCHIVE_DATA_DIR
  ? path.resolve(process.env.ARCHIVE_DATA_DIR)
  : path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_ROOT, 'archive_users.db');
const ARCHIVE_JSON_FILE = path.join(DATA_ROOT, 'archive.json');
const DATED_ARCHIVE_ROOT = path.join(DATA_ROOT, 'Archive');

let dbInstance: DatabaseSync | null = null;
let rawDbInstance: DatabaseSync | null = null;

function ensureDirs() {
  if (!fs.existsSync(DATA_ROOT)) {
    fs.mkdirSync(DATA_ROOT, { recursive: true });
  }
  if (!fs.existsSync(DATED_ARCHIVE_ROOT)) {
    fs.mkdirSync(DATED_ARCHIVE_ROOT, { recursive: true });
  }
}

const SYSTEM_SETTINGS_JSON_FILE = path.join(DATA_ROOT, 'system_settings.json');
const SMART_LEDGER_DB_FILE = process.env.SMART_LEDGER_DATA_DIR
  ? path.join(path.resolve(process.env.SMART_LEDGER_DATA_DIR), 'database.json')
  : path.join(DATA_ROOT, 'database.json');

function getRawDb(): DatabaseSync {
  if (rawDbInstance) return rawDbInstance;
  ensureDirs();
  const db = new DatabaseSync(DB_FILE);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS central_org_departments (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS central_folders (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      org_department_id TEXT,
      parent_id TEXT,
      section TEXT,
      created_at TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS global_system_settings (
      id TEXT PRIMARY KEY,
      settings_json TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT ''
    );
  `);
  rawDbInstance = db;
  return db;
}

export function getDefaultGlobalSystemSettings(): GlobalSystemSettings {
  let companyName = '';
  let companyPhone = '';
  let companyAddress = '';
  let companyLogo = '';
  try {
    if (fs.existsSync(SMART_LEDGER_DB_FILE)) {
      const ledger = JSON.parse(fs.readFileSync(SMART_LEDGER_DB_FILE, 'utf8')) || {};
      const cs = ledger.companySettings || ledger.companyInfo || {};
      companyName = String(cs.name || '').trim();
      companyPhone = String(cs.phone || '').trim();
      companyAddress = String(cs.address || '').trim();
      companyLogo = String(ledger.companySettings?.logo || '').trim();
    }
  } catch {}

  return {
    primaryDomain: 'localhost',
    serverHost: '0.0.0.0',
    serverPort: 3000,
    protocol: 'http',
    apiBaseUrl: '',
    networkMode: 'local_lan',
    corsAllowedOrigins: [],
    syncIntervalMs: 15000,
    sslEnabled: false,
    sslCertPath: '',
    sslKeyPath: '',
    enforceHttps: false,
    regulaServiceUrl: 'http://localhost:8080',
    scannerBridgeUrl: 'http://127.0.0.1:17777',
    aiOcrEndpoint: '/api/id-archive/extract-id-info',
    branches: [
      {
        id: 'branch_main',
        name: 'الفرع الرئيسي',
        address: companyAddress || '',
        phone: companyPhone || '',
        isDefault: true,
      },
    ],
    companyName,
    companyPhone,
    companyAddress,
    companyLogo,
    updatedAt: new Date().toISOString(),
  };
}

function sanitizeHttpUrlOrEmpty(val: unknown): string {
  const s = String(val ?? '').trim();
  if (!s) return '';
  if (s.startsWith('/')) return s;
  try {
    const u = new URL(s);
    if (u.protocol === 'http:' || u.protocol === 'https:') {
      return s.replace(/\/+$/, '');
    }
  } catch {}
  return '';
}

function sanitizeDomainHost(val: unknown, fallback = 'localhost'): string {
  const raw = String(val ?? '').trim().replace(/^https?:\/\//i, '').split('/')[0].split(':')[0];
  const cleaned = raw.replace(/[^a-zA-Z0-9\u0600-\u06FF._-]/g, '');
  return cleaned || fallback;
}

export function sanitizeGlobalSystemSettings(
  incoming: Partial<GlobalSystemSettings> | undefined,
  base?: GlobalSystemSettings
): GlobalSystemSettings {
  const current = base || getDefaultGlobalSystemSettings();
  const src = incoming || {};

  const protocol: 'http' | 'https' = src.protocol === 'https' ? 'https' : src.protocol === 'http' ? 'http' : current.protocol;
  const rawPort = Number(src.serverPort ?? current.serverPort);
  const serverPort = Number.isFinite(rawPort) ? Math.min(65535, Math.max(1, Math.round(rawPort))) : current.serverPort;
  const rawSync = Number(src.syncIntervalMs ?? current.syncIntervalMs);
  const syncIntervalMs = Number.isFinite(rawSync) ? Math.min(300000, Math.max(3000, Math.round(rawSync))) : current.syncIntervalMs;
  const networkMode: 'local_lan' | 'domain_wan' | 'hybrid' =
    src.networkMode === 'domain_wan' || src.networkMode === 'hybrid' || src.networkMode === 'local_lan'
      ? src.networkMode
      : current.networkMode;

  const corsAllowedOrigins = Array.isArray(src.corsAllowedOrigins)
    ? Array.from(
        new Set(
          src.corsAllowedOrigins
            .map((o) => sanitizeHttpUrlOrEmpty(o))
            .filter((o) => Boolean(o) && !o.startsWith('/'))
        )
      )
    : current.corsAllowedOrigins;

  const rawBranches = Array.isArray(src.branches) ? src.branches : current.branches;
  const branchesMap = new Map<string, GlobalBranch>();
  for (const b of rawBranches) {
    if (!b || !String(b.name || '').trim()) continue;
    const bid = String(b.id || '').trim().replace(/[^a-zA-Z0-9_-]/g, '_') || `branch_${branchesMap.size + 1}`;
    branchesMap.set(bid, {
      id: bid,
      name: String(b.name).trim(),
      address: String(b.address || '').trim(),
      phone: String(b.phone || '').trim(),
      isDefault: Boolean(b.isDefault),
    });
  }
  const branches = Array.from(branchesMap.values());
  if (branches.length === 0) {
    branches.push({ id: 'branch_main', name: 'الفرع الرئيسي', isDefault: true });
  } else if (!branches.some((b) => b.isDefault)) {
    branches[0].isDefault = true;
  }

  return {
    primaryDomain: sanitizeDomainHost(src.primaryDomain ?? current.primaryDomain, 'localhost'),
    serverHost: sanitizeDomainHost(src.serverHost ?? current.serverHost, '0.0.0.0'),
    serverPort,
    protocol,
    apiBaseUrl: src.apiBaseUrl !== undefined ? sanitizeHttpUrlOrEmpty(src.apiBaseUrl) : current.apiBaseUrl,
    networkMode,
    corsAllowedOrigins,
    syncIntervalMs,
    sslEnabled: typeof src.sslEnabled === 'boolean' ? src.sslEnabled : current.sslEnabled,
    sslCertPath: typeof src.sslCertPath === 'string' ? src.sslCertPath.trim().slice(0, 300) : current.sslCertPath,
    sslKeyPath: typeof src.sslKeyPath === 'string' ? src.sslKeyPath.trim().slice(0, 300) : current.sslKeyPath,
    enforceHttps: typeof src.enforceHttps === 'boolean' ? src.enforceHttps : current.enforceHttps,
    regulaServiceUrl:
      src.regulaServiceUrl !== undefined
        ? sanitizeHttpUrlOrEmpty(src.regulaServiceUrl) || 'http://localhost:8080'
        : current.regulaServiceUrl,
    scannerBridgeUrl:
      src.scannerBridgeUrl !== undefined
        ? sanitizeHttpUrlOrEmpty(src.scannerBridgeUrl) || 'http://127.0.0.1:17777'
        : current.scannerBridgeUrl,
    aiOcrEndpoint:
      src.aiOcrEndpoint !== undefined
        ? sanitizeHttpUrlOrEmpty(src.aiOcrEndpoint) || '/api/id-archive/extract-id-info'
        : current.aiOcrEndpoint,
    branches,
    companyName: typeof src.companyName === 'string' ? src.companyName.trim() : current.companyName,
    companyPhone: typeof src.companyPhone === 'string' ? src.companyPhone.trim() : current.companyPhone,
    companyAddress: typeof src.companyAddress === 'string' ? src.companyAddress.trim() : current.companyAddress,
    companyLogo: typeof src.companyLogo === 'string' ? src.companyLogo.trim() : current.companyLogo,
    updatedAt: new Date().toISOString(),
  };
}

export function readGlobalSystemSettingsSync(): GlobalSystemSettings {
  ensureDirs();
  const defaults = getDefaultGlobalSystemSettings();
  try {
    const db = getRawDb();
    const row = db
      .prepare("SELECT settings_json FROM global_system_settings WHERE id = 'global'")
      .get() as { settings_json?: string } | undefined;
    if (row?.settings_json) {
      const parsed = JSON.parse(row.settings_json);
      return sanitizeGlobalSystemSettings(parsed, defaults);
    }
  } catch {}

  try {
    if (fs.existsSync(SYSTEM_SETTINGS_JSON_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(SYSTEM_SETTINGS_JSON_FILE, 'utf8'));
      const sanitized = sanitizeGlobalSystemSettings(parsed, defaults);
      try {
        getRawDb()
          .prepare('INSERT OR REPLACE INTO global_system_settings (id, settings_json, updated_at) VALUES (?, ?, ?)')
          .run('global', JSON.stringify(sanitized), sanitized.updatedAt);
      } catch {}
      return sanitized;
    }
  } catch {}

  return defaults;
}

export function writeGlobalSystemSettingsSync(nextIncoming: Partial<GlobalSystemSettings>): GlobalSystemSettings {
  ensureDirs();
  const current = readGlobalSystemSettingsSync();
  const sanitized = sanitizeGlobalSystemSettings(nextIncoming, current);

  const db = getRawDb();
  db.prepare('INSERT OR REPLACE INTO global_system_settings (id, settings_json, updated_at) VALUES (?, ?, ?)').run(
    'global',
    JSON.stringify(sanitized),
    sanitized.updatedAt
  );

  try {
    const tmp = `${SYSTEM_SETTINGS_JSON_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(sanitized, null, 2), 'utf8');
    fs.renameSync(tmp, SYSTEM_SETTINGS_JSON_FILE);
  } catch {}

  // Mirror unified company settings into Smart Ledger database.json if present
  try {
    if (fs.existsSync(SMART_LEDGER_DB_FILE)) {
      const ledgerDb = JSON.parse(fs.readFileSync(SMART_LEDGER_DB_FILE, 'utf8')) || {};
      const lockCompany = Boolean(ledgerDb?.clientEdition?.lockCompanyName && ledgerDb?.clientEdition?.companyName);
      const nextCompanyName = lockCompany ? String(ledgerDb.clientEdition.companyName) : sanitized.companyName;
      ledgerDb.companySettings = {
        ...(ledgerDb.companySettings || {}),
        name: nextCompanyName,
        phone: sanitized.companyPhone,
        address: sanitized.companyAddress,
        logo: sanitized.companyLogo || ledgerDb.companySettings?.logo || '',
      };
      ledgerDb.companyInfo = {
        ...(ledgerDb.companyInfo || {}),
        name: nextCompanyName,
        phone: sanitized.companyPhone,
        address: sanitized.companyAddress,
      };
      const tmpDb = `${SMART_LEDGER_DB_FILE}.tmp`;
      fs.writeFileSync(tmpDb, JSON.stringify(ledgerDb, null, 2), 'utf8');
      fs.renameSync(tmpDb, SMART_LEDGER_DB_FILE);
    }
  } catch {}

  return sanitized;
}

function syncCentralStructureToSqlite(
  sqlDb: DatabaseSync,
  orgDepartments: OrgDepartmentRecord[],
  departments: CentralFolderRecord[]
): void {
  sqlDb.exec('BEGIN IMMEDIATE');
  try {
    sqlDb.exec('DELETE FROM central_org_departments');
    const insOrg = sqlDb.prepare(
      'INSERT INTO central_org_departments (id, name, created_at) VALUES (?, ?, ?)'
    );
    for (const org of orgDepartments) {
      if (org?.id && org?.name) {
        insOrg.run(String(org.id), String(org.name), String(org.createdAt || ''));
      }
    }

    sqlDb.exec('DELETE FROM central_folders');
    const insFolder = sqlDb.prepare(
      'INSERT INTO central_folders (id, name, org_department_id, parent_id, section, created_at) VALUES (?, ?, ?, ?, ?, ?)'
    );
    for (const d of departments) {
      if (d?.id && d?.name) {
        insFolder.run(
          String(d.id),
          String(d.name),
          d.orgDepartmentId ? String(d.orgDepartmentId) : null,
          d.parentId ? String(d.parentId) : null,
          d.section ? String(d.section) : null,
          String(d.createdAt || '')
        );
      }
    }
    sqlDb.exec('COMMIT');
  } catch (err) {
    try {
      sqlDb.exec('ROLLBACK');
    } catch {}
    throw err;
  }
}

export function readCentralArchiveSync(): CentralArchiveSchema {
  ensureDirs();
  let parsed: any = {};
  let fileExists = fs.existsSync(ARCHIVE_JSON_FILE);
  let parseFailed = false;

  if (fileExists) {
    try {
      const raw = fs.readFileSync(ARCHIVE_JSON_FILE, 'utf8');
      parsed = JSON.parse(raw) || {};
    } catch {
      parsed = {};
      parseFailed = true;
    }
  }

  const db: CentralArchiveSchema = {
    orgDepartments: Array.isArray(parsed.orgDepartments) ? parsed.orgDepartments : [],
    departments: Array.isArray(parsed.departments) ? parsed.departments : [],
    books: Array.isArray(parsed.books) ? parsed.books : [],
    template: parsed.template || null,
    issuedBooks: Array.isArray(parsed.issuedBooks) ? parsed.issuedBooks : [],
    seededDefaultFolders: true,
  };

  try {
    const sqlDb = getRawDb();
    const sqlOrgs = sqlDb
      .prepare('SELECT id, name, created_at AS createdAt FROM central_org_departments ORDER BY rowid ASC')
      .all() as unknown as OrgDepartmentRecord[];
    const sqlFolders = sqlDb
      .prepare(
        'SELECT id, name, org_department_id AS orgDepartmentId, parent_id AS parentId, section, created_at AS createdAt FROM central_folders ORDER BY rowid ASC'
      )
      .all() as unknown as CentralFolderRecord[];

    let recoveredFromSqlite = false;
    if ((!fileExists || parseFailed || db.orgDepartments.length === 0) && sqlOrgs.length > 0) {
      db.orgDepartments = sqlOrgs.map((o) => ({
        id: String(o.id),
        name: String(o.name),
        createdAt: String(o.createdAt || ''),
      }));
      recoveredFromSqlite = true;
    }
    if ((!fileExists || parseFailed || db.departments.length === 0) && sqlFolders.length > 0) {
      db.departments = sqlFolders.map((d) => ({
        id: String(d.id),
        name: String(d.name),
        orgDepartmentId: d.orgDepartmentId || null,
        parentId: d.parentId || null,
        section:
          d.section === 'books' || d.section === 'transactions' ? d.section : undefined,
        createdAt: String(d.createdAt || ''),
      }));
      recoveredFromSqlite = true;
    }

    if (recoveredFromSqlite && !parseFailed) {
      const tmp = `${ARCHIVE_JSON_FILE}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(db, null, 2), 'utf8');
      fs.renameSync(tmp, ARCHIVE_JSON_FILE);
    } else if (
      (sqlOrgs.length === 0 && db.orgDepartments.length > 0) ||
      (sqlFolders.length === 0 && db.departments.length > 0)
    ) {
      syncCentralStructureToSqlite(sqlDb, db.orgDepartments, db.departments);
    }
  } catch {
    // Keep JSON-loaded data if SQLite is not ready
  }

  for (const d of db.departments) {
    if (!d.section && (d.id === 'transfers' || d.id === 'travelers')) {
      d.section = 'transactions';
    }
  }

  return db;
}

export function resolveFolderSection(
  folder: CentralFolderRecord | undefined,
  allFolders: CentralFolderRecord[]
): FolderSection {
  if (!folder) return 'books';
  if (folder.section === 'books' || folder.section === 'transactions') {
    return folder.section;
  }
  const byId = new Map(allFolders.map((f) => [f.id, f]));
  const visited = new Set<string>();
  let curr: CentralFolderRecord | undefined = folder;
  while (curr && !visited.has(curr.id)) {
    visited.add(curr.id);
    if (curr.section === 'books' || curr.section === 'transactions') {
      return curr.section;
    }
    if (
      curr.id === 'transfers' ||
      curr.id === 'travelers' ||
      String(curr.name || '').trim() === 'الحوالات' ||
      String(curr.name || '').trim() === 'المسافرين'
    ) {
      return 'transactions';
    }
    curr = curr.parentId ? byId.get(curr.parentId) : undefined;
  }
  return 'books';
}

export function writeCentralArchiveSync(db: CentralArchiveSchema): void {
  ensureDirs();
  const payload: CentralArchiveSchema = {
    ...db,
    seededDefaultFolders: true,
  };
  const tmp = `${ARCHIVE_JSON_FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(payload, null, 2), 'utf8');
  fs.renameSync(tmp, ARCHIVE_JSON_FILE);

  try {
    const sqlDb = getRawDb();
    syncCentralStructureToSqlite(
      sqlDb,
      Array.isArray(payload.orgDepartments) ? payload.orgDepartments : [],
      Array.isArray(payload.departments) ? payload.departments : []
    );
  } catch {
    // JSON write already succeeded atomically
  }
}

function getCentralFoldersSync(): CentralFolderRecord[] {
  return readCentralArchiveSync().departments;
}

function resolveFolderName(folderId: string, folders?: CentralFolderRecord[]): string {
  if (folderId === 'general') return 'المعاملات العامة';
  const list = folders || getCentralFoldersSync();
  const match = list.find((f) => f.id === folderId);
  if (match?.name) return match.name;
  if (folderId === 'transfers') return 'الحوالات';
  if (folderId === 'travelers') return 'المسافرين';
  return folderId;
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  const parts = String(storedHash || '').split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const keyBuf = Buffer.from(keyHex, 'hex');
    if (derived.length !== keyBuf.length) return false;
    return crypto.timingSafeEqual(derived, keyBuf);
  } catch {
    return false;
  }
}

function parseAllowedFolderIds(row: Record<string, any>): string[] {
  const raw = row.allowed_folder_ids;
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return Array.from(
          new Set(parsed.map((x) => String(x || '').trim()).filter(Boolean))
        );
      }
    } catch {}
  }
  const fallback: string[] = [];
  if (Boolean(row.can_access_transfers)) fallback.push('transfers');
  if (Boolean(row.can_access_travelers)) fallback.push('travelers');
  return fallback;
}

function makeActionPerms(overrides?: Partial<SectionActionPerms>): SectionActionPerms {
  return {
    view: Boolean(overrides?.view),
    create: Boolean(overrides?.create),
    edit: Boolean(overrides?.edit),
    delete: Boolean(overrides?.delete),
    print: Boolean(overrides?.print),
  };
}

function fullActionPerms(): SectionActionPerms {
  return { view: true, create: true, edit: true, delete: true, print: true };
}

function parseSectionPermissionsFromRow(row: Record<string, any>): {
  sectionPermissions: Record<string, SectionActionPerms>;
  ledgerScreens: string[];
  isV2: boolean;
} {
  const isAdmin = row.role === 'admin';
  if (isAdmin) {
    const fullMap: Record<string, SectionActionPerms> = {};
    for (const k of ALL_UNIFIED_SECTION_KEYS) {
      fullMap[k] = fullActionPerms();
    }
    return {
      sectionPermissions: fullMap,
      ledgerScreens: [...LEDGER_SECTION_KEYS],
      isV2: true,
    };
  }

  let parsedVal: any = null;
  const raw = row.ledger_permissions_json;
  if (typeof raw === 'string' && raw.trim()) {
    try {
      parsedVal = JSON.parse(raw);
    } catch {
      parsedVal = null;
    }
  } else if (raw && typeof raw === 'object') {
    parsedVal = raw;
  }

  const map: Record<string, SectionActionPerms> = {};
  let isV2 = false;

  if (parsedVal && typeof parsedVal === 'object' && !Array.isArray(parsedVal) && parsedVal.version === 2 && parsedVal.sectionPermissions) {
    isV2 = true;
    const rawMap = parsedVal.sectionPermissions as Record<string, Partial<SectionActionPerms>>;
    for (const k of ALL_UNIFIED_SECTION_KEYS) {
      map[k] = makeActionPerms(rawMap[k]);
    }
  } else if (Array.isArray(parsedVal)) {
    const allowedSet = new Set(parsedVal.map((x) => String(x || '').trim()).filter(Boolean));
    for (const k of LEDGER_SECTION_KEYS) {
      const enabled = allowedSet.has(k);
      map[k] = makeActionPerms({
        view: enabled,
        create: enabled,
        edit: enabled,
        delete: false,
        print: enabled,
      });
    }
  } else if (parsedVal && typeof parsedVal === 'object' && Object.keys(parsedVal).length > 0) {
    for (const k of LEDGER_SECTION_KEYS) {
      const entry = (parsedVal as Record<string, LedgerScreenActionPerms>)[k];
      if (entry && entry.view !== false) {
        map[k] = makeActionPerms({
          view: entry.view ?? true,
          create: entry.create ?? true,
          edit: entry.edit ?? true,
          delete: entry.delete ?? false,
          print: entry.print ?? true,
        });
      } else {
        map[k] = makeActionPerms();
      }
    }
  } else {
    const legacyLedger = Boolean(row.can_access_smart_ledger);
    for (const k of LEDGER_SECTION_KEYS) {
      map[k] = makeActionPerms({
        view: legacyLedger,
        create: legacyLedger,
        edit: legacyLedger,
        delete: false,
        print: legacyLedger,
      });
    }
  }

  // Backfill archive & system keys from legacy columns when not V2
  if (!isV2) {
    const canDocs =
      row.can_archive_documents === undefined || row.can_archive_documents === null
        ? true
        : Boolean(row.can_archive_documents);
    const canScan = Boolean(row.can_scan);
    const canBooks = Boolean(row.can_archive_books);
    const canSearch = Boolean(row.can_search_shared_archive);
    const canViewSens =
      row.can_view_sensitive_docs === undefined || row.can_view_sensitive_docs === null
        ? true
        : Boolean(row.can_view_sensitive_docs);
    const canDelSens = Boolean(row.can_delete_sensitive_docs);
    const canManageFolders = Boolean(row.can_manage_archive_folders);
    const canAudit = Boolean(row.can_view_audit_logs);

    map.archive_documents = makeActionPerms({
      view: canDocs || canViewSens,
      create: canDocs && canScan,
      edit: canDocs && canScan,
      delete: canDelSens,
      print: canDocs || canViewSens,
    });
    map.archive_books = makeActionPerms({
      view: canBooks,
      create: canBooks,
      edit: canBooks,
      delete: canBooks && canDelSens,
      print: canBooks,
    });
    map.explorer = makeActionPerms({
      view: canSearch || canDocs || canBooks || canViewSens,
      create: false,
      edit: canBooks,
      delete: canDelSens,
      print: canSearch || canDocs || canBooks || canViewSens,
    });
    map.departments = makeActionPerms({
      view: canManageFolders,
      create: canManageFolders,
      edit: canManageFolders,
      delete: canManageFolders,
      print: canManageFolders,
    });
    map.template = makeActionPerms({
      view: false,
      create: false,
      edit: false,
      delete: false,
      print: false,
    });
    map.users = makeActionPerms();
    map.settings = makeActionPerms();
    map.audit_logs = makeActionPerms({ view: canAudit, print: canAudit });
  }

  const ledgerScreens = LEDGER_SECTION_KEYS.filter((k) => map[k]?.view);
  return { sectionPermissions: map, ledgerScreens, isV2 };
}

function parseLedgerScreens(raw: unknown): string[] {
  let parsedVal: unknown = raw;
  if (typeof raw === 'string' && raw.trim()) {
    try {
      parsedVal = JSON.parse(raw);
    } catch {
      parsedVal = [];
    }
  }
  if (Array.isArray(parsedVal)) {
    return Array.from(
      new Set(parsedVal.map((item) => String(item || '').trim()).filter(Boolean))
    );
  }
  if (parsedVal && typeof parsedVal === 'object') {
    const obj = parsedVal as Record<string, any>;
    if (obj.version === 2 && obj.sectionPermissions && typeof obj.sectionPermissions === 'object') {
      return LEDGER_SECTION_KEYS.filter((k) => Boolean(obj.sectionPermissions[k]?.view));
    }
    return Object.entries(obj as Record<string, LedgerScreenActionPerms>)
      .filter(([, v]) => v && v.view !== false)
      .map(([k]) => k);
  }
  return [];
}

export function hasSectionAction(
  user: AuthUserRecord | null | undefined,
  section: string,
  action: SectionActionKey = 'view'
): boolean {
  if (!user || !user.active) return false;
  if (user.role === 'admin') return true;
  const sp = user.permissions?.sectionPermissions;
  if (sp && sp[section]) {
    return Boolean(sp[section][action]);
  }
  if ((LEDGER_SECTION_KEYS as readonly string[]).includes(section)) {
    if (!user.permissions?.canAccessSmartLedger) return false;
    const screens = user.permissions?.ledgerScreens || [];
    if (screens.length > 0 && !screens.includes(section)) return false;
    return action !== 'delete';
  }
  switch (section) {
    case 'archive_documents':
      return action === 'delete'
        ? Boolean(user.permissions?.canDeleteSensitiveDocs)
        : Boolean(user.permissions?.canArchiveDocuments || user.permissions?.canViewSensitiveDocs);
    case 'archive_books':
      return Boolean(user.permissions?.canArchiveBooks);
    case 'explorer':
      return action === 'delete'
        ? Boolean(user.permissions?.canDeleteSensitiveDocs)
        : Boolean(
            user.permissions?.canSearchSharedArchive ||
              user.permissions?.canArchiveDocuments ||
              user.permissions?.canArchiveBooks ||
              user.permissions?.canViewSensitiveDocs
          );
    case 'departments':
      return Boolean(user.permissions?.canManageArchiveFolders);
    case 'audit_logs':
      return Boolean(user.permissions?.canViewAuditLogs);
    default:
      return false;
  }
}

function rowToUser(row: Record<string, any>): AuthUserRecord {
  const allowedFolderIds = parseAllowedFolderIds(row);
  const linkedAgentId = String(row.linked_agent_id || '').trim();
  const linkedAgentName = String(row.linked_agent_name || '').trim();
  const accountKind: AccountKind =
    row.account_kind === 'agent' || Boolean(linkedAgentId) ? 'agent' : 'staff';
  const isAdmin = accountKind === 'staff' && row.role === 'admin';
  const canAccessTransfers = isAdmin ? true : allowedFolderIds.includes('transfers');
  const canAccessTravelers = isAdmin ? true : allowedFolderIds.includes('travelers');

  const mergedFolderSet = new Set(allowedFolderIds);
  const { sectionPermissions, ledgerScreens, isV2 } = parseSectionPermissionsFromRow(row);
  if (accountKind === 'agent') {
    const allowedSet = new Set<string>(AGENT_ALLOWED_SECTION_KEYS);
    for (const k of Object.keys(sectionPermissions)) {
      if (!allowedSet.has(k)) {
        sectionPermissions[k] = makeActionPerms();
      }
    }
  }
  const filteredLedgerScreens =
    accountKind === 'agent'
      ? ledgerScreens.filter((k) => (AGENT_ALLOWED_SECTION_KEYS as readonly string[]).includes(k))
      : ledgerScreens;
  const anyLedgerView = LEDGER_SECTION_KEYS.some((k) => sectionPermissions[k]?.view);
  const canAccessSmartLedger = isAdmin
    ? true
    : accountKind === 'agent'
    ? true
    : isV2
    ? anyLedgerView
    : Boolean(row.can_access_smart_ledger);

  return {
    id: String(row.id),
    username: String(row.username),
    displayName: String(row.display_name),
    role: isAdmin ? 'admin' : 'employee',
    accountKind,
    active: Boolean(row.active),
    branchId: String(row.branch_id || ''),
    branchName: String(row.branch_name || ''),
    linkedCashBoxId: accountKind === 'agent' ? '' : String(row.linked_cash_box_id || ''),
    linkedCashBoxName: accountKind === 'agent' ? '' : String(row.linked_cash_box_name || ''),
    linkedAgentId,
    linkedAgentName,
    permissions: {
      canAccessTransfers,
      canAccessTravelers,
      allowedFolderIds: isAdmin
        ? getCentralFoldersSync().map((f) => f.id)
        : accountKind === 'agent'
        ? []
        : Array.from(mergedFolderSet),
      canArchiveBooks: isAdmin ? true : accountKind === 'agent' ? false : isV2 ? Boolean(sectionPermissions.archive_books?.view) : Boolean(row.can_archive_books),
      canArchiveDocuments: isAdmin
        ? true
        : accountKind === 'agent'
        ? false
        : isV2
        ? Boolean(sectionPermissions.archive_documents?.view || sectionPermissions.explorer?.view)
        : row.can_archive_documents === undefined || row.can_archive_documents === null
        ? true
        : Boolean(row.can_archive_documents),
      canScan: isAdmin
        ? true
        : accountKind === 'agent'
        ? Boolean(sectionPermissions.issue_transfer?.create || sectionPermissions.payout_transfer?.create)
        : isV2
        ? Boolean(sectionPermissions.archive_documents?.create || sectionPermissions.archive_documents?.edit || sectionPermissions.archive_books?.create || row.can_scan)
        : Boolean(row.can_scan),
      canSearchSharedArchive: isAdmin
        ? true
        : accountKind === 'agent'
        ? false
        : isV2
        ? Boolean(sectionPermissions.explorer?.view)
        : Boolean(row.can_search_shared_archive),
      canAccessSmartLedger,
      canViewSensitiveDocs: isAdmin
        ? true
        : accountKind === 'agent'
        ? false
        : isV2
        ? Boolean(sectionPermissions.archive_documents?.view || sectionPermissions.explorer?.view || row.can_view_sensitive_docs)
        : row.can_view_sensitive_docs === undefined || row.can_view_sensitive_docs === null
        ? true
        : Boolean(row.can_view_sensitive_docs),
      canAddTransferDocs: isAdmin
        ? true
        : isV2
        ? Boolean(sectionPermissions.issue_transfer?.create || sectionPermissions.payout_transfer?.create || sectionPermissions.archive_documents?.create || row.can_add_transfer_docs)
        : row.can_add_transfer_docs === undefined || row.can_add_transfer_docs === null
        ? true
        : Boolean(row.can_add_transfer_docs),
      canDeleteSensitiveDocs: isAdmin
        ? true
        : accountKind === 'agent'
        ? false
        : isV2
        ? Boolean(sectionPermissions.archive_documents?.delete || sectionPermissions.explorer?.delete)
        : Boolean(row.can_delete_sensitive_docs),
      canManageArchiveFolders: isAdmin
        ? true
        : accountKind === 'agent'
        ? false
        : isV2
        ? Boolean(sectionPermissions.departments?.view || sectionPermissions.departments?.create || sectionPermissions.departments?.edit)
        : Boolean(row.can_manage_archive_folders),
      canViewAuditLogs: isAdmin
        ? true
        : accountKind === 'agent'
        ? false
        : isV2
        ? Boolean(sectionPermissions.audit_logs?.view)
        : Boolean(row.can_view_audit_logs),
      ledgerScreens: filteredLedgerScreens,
      sectionPermissions,
    },
    createdAt: String(row.created_at),
  };
}

function inferMimeFromFilename(fileName: string): string {
  const lower = String(fileName || '').toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.pdf')) return 'application/pdf';
  return 'image/jpeg';
}

function rowToDocument(row: Record<string, any>, folders?: CentralFolderRecord[]) {
  const fileName = String(row.pdf_filename);
  const fullName = String(row.full_name || '').trim();
  const idNumber = String(row.id_number || '').trim();
  const documentLabel = String(row.document_label || '').trim();
  const fileType = String(row.file_type || 'transfers');
  const storedFolderName = String(row.folder_name || '').trim();
  const resolvedName = storedFolderName || resolveFolderName(fileType, folders);

  return {
    docId: String(row.doc_id),
    fileType,
    folderName: resolvedName,
    fullName: fullName || documentLabel,
    idNumber,
    documentLabel: documentLabel || [fullName, idNumber].filter(Boolean).join(' - '),
    scannedByUserId: String(row.scanned_by_user_id),
    scannedByName: String(row.scanned_by_name),
    scannedAt: String(row.scanned_at),
    dateFolder: String(row.date_folder),
    pdfFilename: fileName,
    fileName,
    mimeType: inferMimeFromFilename(fileName),
    relativePath: String(row.relative_path),
    pageCount: Number(row.page_count || 1),
    transferId: String(row.transfer_id || ''),
    transferCode: String(row.transfer_code || ''),
    clientAccountId: String(row.client_account_id || ''),
    clientPhone: String(row.client_phone || ''),
    docStage: String(row.doc_stage || ''),
    documentType: String(row.document_type || ''),
    dateOfBirth: String(row.date_of_birth || ''),
    expiryDate: String(row.expiry_date || ''),
    nationality: String(row.nationality || ''),
    scanSource: String(row.scan_source || ''),
    operationAt: String(row.operation_at || ''),
    linkedClientFolderId: String(row.linked_client_folder_id || ''),
    linkedTransferFolderId: String(row.linked_transfer_folder_id || ''),
    notes: String(row.notes || ''),
  };
}

function getDb(): DatabaseSync {
  if (dbInstance) return dbInstance;
  const db = getRawDb();
  readCentralArchiveSync();

  db.exec(`

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT NOT NULL UNIQUE COLLATE NOCASE,
      display_name TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('admin', 'employee')),
      password_hash TEXT NOT NULL,
      can_access_transfers INTEGER NOT NULL DEFAULT 1,
      can_access_travelers INTEGER NOT NULL DEFAULT 1,
      allowed_folder_ids TEXT NOT NULL DEFAULT '["transfers","travelers"]',
      can_archive_books INTEGER NOT NULL DEFAULT 0,
      can_archive_documents INTEGER NOT NULL DEFAULT 1,
      can_scan INTEGER NOT NULL DEFAULT 1,
      can_search_shared_archive INTEGER NOT NULL DEFAULT 1,
      can_access_smart_ledger INTEGER NOT NULL DEFAULT 0,
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL,
      expires_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS id_documents (
      doc_id TEXT PRIMARY KEY,
      file_type TEXT NOT NULL,
      folder_name TEXT NOT NULL DEFAULT '',
      full_name TEXT NOT NULL DEFAULT '',
      id_number TEXT NOT NULL DEFAULT '',
      document_label TEXT NOT NULL DEFAULT '',
      scanned_by_user_id TEXT NOT NULL REFERENCES users(id),
      scanned_by_name TEXT NOT NULL,
      scanned_at TEXT NOT NULL,
      date_folder TEXT NOT NULL,
      pdf_filename TEXT NOT NULL,
      relative_path TEXT NOT NULL UNIQUE,
      page_count INTEGER NOT NULL DEFAULT 1
    );

    CREATE INDEX IF NOT EXISTS idx_id_docs_user ON id_documents(scanned_by_user_id, scanned_at DESC);
    CREATE INDEX IF NOT EXISTS idx_id_docs_date ON id_documents(date_folder, scanned_at DESC);
    CREATE INDEX IF NOT EXISTS idx_id_docs_type ON id_documents(file_type, scanned_at DESC);

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      actor_user_id TEXT NOT NULL,
      actor_name TEXT NOT NULL,
      actor_role TEXT NOT NULL,
      action_type TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL DEFAULT '',
      entity_code TEXT NOT NULL DEFAULT '',
      summary TEXT NOT NULL,
      details_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_audit_logs_entity ON audit_logs(entity_type, entity_code);
  `);

  // Safe migration for users table columns
  const userCols = db.prepare('PRAGMA table_info(users)').all() as Array<{ name: string }>;
  const userColNames = new Set(userCols.map((c) => c.name));
  let migratedAllowedFolders = false;
  if (!userColNames.has('allowed_folder_ids')) {
    db.exec(`ALTER TABLE users ADD COLUMN allowed_folder_ids TEXT NOT NULL DEFAULT '["transfers","travelers"]'`);
    migratedAllowedFolders = true;
  }
  if (!userColNames.has('can_archive_books')) {
    db.exec('ALTER TABLE users ADD COLUMN can_archive_books INTEGER NOT NULL DEFAULT 0');
  }
  if (!userColNames.has('can_archive_documents')) {
    db.exec('ALTER TABLE users ADD COLUMN can_archive_documents INTEGER NOT NULL DEFAULT 1');
  }
  if (!userColNames.has('can_access_smart_ledger')) {
    db.exec('ALTER TABLE users ADD COLUMN can_access_smart_ledger INTEGER NOT NULL DEFAULT 0');
  }
  if (!userColNames.has('branch_id')) {
    db.exec("ALTER TABLE users ADD COLUMN branch_id TEXT NOT NULL DEFAULT ''");
  }
  if (!userColNames.has('branch_name')) {
    db.exec("ALTER TABLE users ADD COLUMN branch_name TEXT NOT NULL DEFAULT ''");
  }
  if (!userColNames.has('linked_cash_box_id')) {
    db.exec("ALTER TABLE users ADD COLUMN linked_cash_box_id TEXT NOT NULL DEFAULT ''");
  }
  if (!userColNames.has('linked_cash_box_name')) {
    db.exec("ALTER TABLE users ADD COLUMN linked_cash_box_name TEXT NOT NULL DEFAULT ''");
  }
  if (!userColNames.has('can_view_sensitive_docs')) {
    db.exec('ALTER TABLE users ADD COLUMN can_view_sensitive_docs INTEGER NOT NULL DEFAULT 1');
  }
  if (!userColNames.has('can_add_transfer_docs')) {
    db.exec('ALTER TABLE users ADD COLUMN can_add_transfer_docs INTEGER NOT NULL DEFAULT 1');
  }
  if (!userColNames.has('can_delete_sensitive_docs')) {
    db.exec('ALTER TABLE users ADD COLUMN can_delete_sensitive_docs INTEGER NOT NULL DEFAULT 0');
  }
  if (!userColNames.has('can_manage_archive_folders')) {
    db.exec('ALTER TABLE users ADD COLUMN can_manage_archive_folders INTEGER NOT NULL DEFAULT 0');
  }
  if (!userColNames.has('can_view_audit_logs')) {
    db.exec('ALTER TABLE users ADD COLUMN can_view_audit_logs INTEGER NOT NULL DEFAULT 0');
  }
  if (!userColNames.has('ledger_permissions_json')) {
    db.exec("ALTER TABLE users ADD COLUMN ledger_permissions_json TEXT NOT NULL DEFAULT '{}'");
  }
  if (!userColNames.has('account_kind')) {
    db.exec("ALTER TABLE users ADD COLUMN account_kind TEXT NOT NULL DEFAULT 'staff'");
  }
  if (!userColNames.has('linked_agent_id')) {
    db.exec("ALTER TABLE users ADD COLUMN linked_agent_id TEXT NOT NULL DEFAULT ''");
  }
  if (!userColNames.has('linked_agent_name')) {
    db.exec("ALTER TABLE users ADD COLUMN linked_agent_name TEXT NOT NULL DEFAULT ''");
  }

  if (migratedAllowedFolders) {
    const existingUsers = db
      .prepare('SELECT id, can_access_transfers, can_access_travelers FROM users')
      .all() as Array<{ id: string; can_access_transfers: number; can_access_travelers: number }>;
    const upd = db.prepare('UPDATE users SET allowed_folder_ids = ? WHERE id = ?');
    for (const u of existingUsers) {
      const arr: string[] = [];
      if (u.can_access_transfers) arr.push('transfers');
      if (u.can_access_travelers) arr.push('travelers');
      upd.run(JSON.stringify(arr), u.id);
    }
  }

  // Safe migration for id_documents: remove legacy CHECK(file_type IN ('transfers', 'travelers')) constraint & add folder_name
  const tblMeta = db
    .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'id_documents'")
    .get() as { sql?: string } | undefined;
  const createSql = String(tblMeta?.sql || '');

  const docCols = db.prepare('PRAGMA table_info(id_documents)').all() as Array<{ name: string }>;
  const docColNames = new Set(docCols.map((c) => c.name));
  if (!docColNames.has('full_name')) {
    db.exec("ALTER TABLE id_documents ADD COLUMN full_name TEXT NOT NULL DEFAULT ''");
  }
  if (!docColNames.has('id_number')) {
    db.exec("ALTER TABLE id_documents ADD COLUMN id_number TEXT NOT NULL DEFAULT ''");
  }
  if (!docColNames.has('folder_name')) {
    db.exec("ALTER TABLE id_documents ADD COLUMN folder_name TEXT NOT NULL DEFAULT ''");
  }
  if (!docColNames.has('transfer_id')) {
    db.exec("ALTER TABLE id_documents ADD COLUMN transfer_id TEXT NOT NULL DEFAULT ''");
  }
  if (!docColNames.has('transfer_code')) {
    db.exec("ALTER TABLE id_documents ADD COLUMN transfer_code TEXT NOT NULL DEFAULT ''");
  }
  if (!docColNames.has('client_account_id')) {
    db.exec("ALTER TABLE id_documents ADD COLUMN client_account_id TEXT NOT NULL DEFAULT ''");
  }
  if (!docColNames.has('client_phone')) {
    db.exec("ALTER TABLE id_documents ADD COLUMN client_phone TEXT NOT NULL DEFAULT ''");
  }
  if (!docColNames.has('doc_stage')) {
    db.exec("ALTER TABLE id_documents ADD COLUMN doc_stage TEXT NOT NULL DEFAULT ''");
  }
  if (!docColNames.has('document_type')) {
    db.exec("ALTER TABLE id_documents ADD COLUMN document_type TEXT NOT NULL DEFAULT ''");
  }
  if (!docColNames.has('date_of_birth')) {
    db.exec("ALTER TABLE id_documents ADD COLUMN date_of_birth TEXT NOT NULL DEFAULT ''");
  }
  if (!docColNames.has('expiry_date')) {
    db.exec("ALTER TABLE id_documents ADD COLUMN expiry_date TEXT NOT NULL DEFAULT ''");
  }
  if (!docColNames.has('nationality')) {
    db.exec("ALTER TABLE id_documents ADD COLUMN nationality TEXT NOT NULL DEFAULT ''");
  }
  if (!docColNames.has('scan_source')) {
    db.exec("ALTER TABLE id_documents ADD COLUMN scan_source TEXT NOT NULL DEFAULT ''");
  }
  if (!docColNames.has('operation_at')) {
    db.exec("ALTER TABLE id_documents ADD COLUMN operation_at TEXT NOT NULL DEFAULT ''");
  }
  if (!docColNames.has('linked_client_folder_id')) {
    db.exec("ALTER TABLE id_documents ADD COLUMN linked_client_folder_id TEXT NOT NULL DEFAULT ''");
  }
  if (!docColNames.has('linked_transfer_folder_id')) {
    db.exec("ALTER TABLE id_documents ADD COLUMN linked_transfer_folder_id TEXT NOT NULL DEFAULT ''");
  }
  if (!docColNames.has('notes')) {
    db.exec("ALTER TABLE id_documents ADD COLUMN notes TEXT NOT NULL DEFAULT ''");
  }

  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_id_docs_transfer_code ON id_documents(transfer_code, scanned_at DESC);
    CREATE INDEX IF NOT EXISTS idx_id_docs_client_id ON id_documents(client_account_id, scanned_at DESC);
    CREATE INDEX IF NOT EXISTS idx_id_docs_id_num ON id_documents(id_number);
    CREATE INDEX IF NOT EXISTS idx_id_docs_linked_client ON id_documents(linked_client_folder_id);
    CREATE INDEX IF NOT EXISTS idx_id_docs_linked_transfer ON id_documents(linked_transfer_folder_id);
  `);

  const countRow = db.prepare('SELECT COUNT(*) AS cnt FROM users').get() as { cnt: number };
  if (!countRow || countRow.cnt === 0) {
    const now = new Date().toISOString();
    const emptyFoldersJson = JSON.stringify([]);
    const insert = db.prepare(`
      INSERT INTO users (
        id, username, display_name, role, password_hash,
        can_access_transfers, can_access_travelers, allowed_folder_ids,
        can_archive_books, can_archive_documents, can_scan, can_search_shared_archive,
        active, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    insert.run('usr_admin_a', 'admin', 'مدير النظام (A)', 'admin', hashPassword('admin123'), 1, 1, emptyFoldersJson, 1, 1, 1, 1, 1, now);
    insert.run('usr_emp_b', 'employee_b', 'الموظف B', 'employee', hashPassword('123456'), 0, 0, emptyFoldersJson, 0, 1, 1, 1, 1, now);
    insert.run('usr_emp_c', 'employee_c', 'الموظف C', 'employee', hashPassword('123456'), 0, 0, emptyFoldersJson, 0, 1, 1, 1, 1, now);
  }

  dbInstance = db;
  return db;
}

function getTodayDateFolder(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function extractTokenFromRequest(req: Request): string {
  const auth = req.headers.authorization;
  if (auth && auth.startsWith('Bearer ')) {
    return auth.slice(7).trim();
  }
  const qToken = req.query?.token;
  if (typeof qToken === 'string' && qToken.trim()) {
    return qToken.trim();
  }
  return '';
}

export function resolveAuthUserFromReq(req: Request): AuthUserRecord | null {
  const token = extractTokenFromRequest(req);
  if (!token) return null;

  const db = getDb();
  const row = db
    .prepare(
      `SELECT u.*, s.expires_at
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token = ?`
    )
    .get(token) as Record<string, any> | undefined;

  if (!row) return null;

  if (new Date(row.expires_at).getTime() <= Date.now()) {
    db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    return null;
  }

  if (!row.active) {
    db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    return null;
  }

  return rowToUser(row);
}

export function appendAuditLog(params: {
  actorUser?: AuthUserRecord | null;
  actionType: string;
  entityType: string;
  entityId?: string;
  entityCode?: string;
  summary: string;
  details?: Record<string, any>;
}): void {
  try {
    const db = getDb();
    const id = `aud_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
    const actor = params.actorUser;
    db.prepare(
      `INSERT INTO audit_logs (
        id, actor_user_id, actor_name, actor_role, action_type,
        entity_type, entity_id, entity_code, summary, details_json, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      actor?.id || 'system',
      actor?.displayName || 'النظام',
      actor?.role || 'system',
      String(params.actionType || 'event'),
      String(params.entityType || 'system'),
      String(params.entityId || ''),
      String(params.entityCode || ''),
      String(params.summary || ''),
      JSON.stringify(params.details || {}),
      new Date().toISOString()
    );
  } catch (err) {
    console.error('[AuditLog] Failed to record audit log:', err);
  }
}

function slugSafeKey(val: string, fallback: string): string {
  const cleaned = String(val || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\u0600-\u06FF_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (!cleaned) return fallback;
  const hash = crypto.createHash('sha1').update(String(val || '').trim()).digest('hex').slice(0, 8);
  return `${cleaned.slice(0, 20).replace(/[^a-zA-Z0-9_-]/g, '') || fallback}_${hash}`;
}

export function ensureClientAndTransferFolders(opts: {
  clientName?: string;
  clientAccountId?: string;
  clientPhone?: string;
  idNumber?: string;
  transferCode?: string;
}): { clientFolderId: string; transferFolderId: string; allFolders: CentralFolderRecord[] } {
  const archiveDb = readCentralArchiveSync();
  const now = new Date().toISOString();
  let modified = false;

  const ensureFolder = (
    id: string,
    name: string,
    parentId: string | null,
    section: FolderSection = 'transactions'
  ): CentralFolderRecord => {
    const existing = archiveDb.departments.find((d) => d.id === id);
    if (existing) return existing;
    const created: CentralFolderRecord = {
      id,
      name,
      orgDepartmentId: null,
      parentId,
      section,
      createdAt: now,
    };
    archiveDb.departments.push(created);
    modified = true;
    return created;
  };

  ensureFolder('clients_root', 'ملفات العملاء', null, 'transactions');
  ensureFolder('transfers_root', 'ملفات الحوالات', null, 'transactions');

  let clientFolderId = '';
  const cleanClientName = String(opts.clientName || '').trim();
  const cleanClientKey = String(opts.clientAccountId || opts.idNumber || opts.clientPhone || cleanClientName).trim();
  if (cleanClientKey) {
    const existingById = opts.clientAccountId
      ? archiveDb.departments.find(
          (d) =>
            d.parentId === 'clients_root' &&
            d.id === `cli_${String(opts.clientAccountId).replace(/[^a-zA-Z0-9_-]/g, '_')}`
        )
      : undefined;
    const existingByName =
      !existingById && cleanClientName
        ? archiveDb.departments.find(
            (d) =>
              d.parentId === 'clients_root' &&
              (d.name === cleanClientName || d.name.startsWith(`${cleanClientName} ·`))
          )
        : undefined;

    if (existingById) {
      clientFolderId = existingById.id;
    } else if (existingByName) {
      clientFolderId = existingByName.id;
    } else {
      const candId = opts.clientAccountId
        ? `cli_${String(opts.clientAccountId).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 48)}`
        : `cli_${slugSafeKey(cleanClientKey, 'client')}`;
      const labelParts = [cleanClientName || 'عميل', opts.idNumber || opts.clientPhone || ''].filter(Boolean);
      ensureFolder(candId, labelParts.join(' · '), 'clients_root', 'transactions');
      clientFolderId = candId;
    }
  }

  let transferFolderId = '';
  const cleanTransferCode = String(opts.transferCode || '').trim();
  if (cleanTransferCode) {
    const safeCode = cleanTransferCode.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 48);
    const candTrfId = `trf_${safeCode}`;
    ensureFolder(candTrfId, `حوالة #${cleanTransferCode}`, 'transfers_root', 'transactions');
    transferFolderId = candTrfId;
  }

  if (modified) {
    writeCentralArchiveSync(archiveDb);
  }

  return {
    clientFolderId,
    transferFolderId,
    allFolders: archiveDb.departments,
  };
}

export function getEffectiveAllowedFolderIds(
  user: AuthUserRecord,
  allFoldersOverride?: CentralFolderRecord[]
): string[] {
  const allFolders = allFoldersOverride || getCentralFoldersSync();
  if (user.role === 'admin') {
    return allFolders.map((f) => f.id);
  }

  const allowed = new Set<string>(user.permissions.allowedFolderIds || []);
  if (user.permissions.canAccessSmartLedger || user.permissions.canAddTransferDocs || user.permissions.canViewSensitiveDocs) {
    allowed.add('clients_root');
    allowed.add('transfers_root');
  }

  // Expand to include child folders of any permitted parent folder
  const childrenByParent = new Map<string, string[]>();
  for (const folder of allFolders) {
    if (folder.parentId) {
      const list = childrenByParent.get(folder.parentId) || [];
      list.push(folder.id);
      childrenByParent.set(folder.parentId, list);
    }
  }

  const queue = Array.from(allowed);
  while (queue.length > 0) {
    const current = queue.shift()!;
    const children = childrenByParent.get(current) || [];
    for (const cid of children) {
      if (!allowed.has(cid)) {
        allowed.add(cid);
        queue.push(cid);
      }
    }
  }

  return Array.from(allowed);
}

export function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const token = extractTokenFromRequest(req);
  if (!token) {
    return res.status(401).json({ ok: false, error: 'يرجى تسجيل الدخول للمتابعة' });
  }

  const db = getDb();
  const row = db
    .prepare(
      `SELECT u.*, s.expires_at
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token = ?`
    )
    .get(token) as Record<string, any> | undefined;

  if (!row) {
    return res.status(401).json({ ok: false, error: 'انتهت جلسة العمل أو غير صالحة، يرجى تسجيل الدخول مجدداً' });
  }

  if (new Date(row.expires_at).getTime() <= Date.now()) {
    db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    return res.status(401).json({ ok: false, error: 'انتهت مدة الجلسة، يرجى تسجيل الدخول' });
  }

  if (!row.active) {
    db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    return res.status(403).json({ ok: false, error: 'تم تعطيل هذا الحساب من قبل مدير النظام' });
  }

  req.authUser = rowToUser(row);
  req.authToken = token;
  return next();
}

export function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
  return requireAuth(req, res, () => {
    if (req.authUser?.role !== 'admin') {
      return res.status(403).json({ ok: false, error: 'هذه العملية مخصصة لمدير النظام فقط' });
    }
    return next();
  });
}

function normalizeIncomingFolderPermissions(
  role: UserRole,
  perms: Partial<UserPermissions> | undefined,
  existing?: Record<string, any>,
  accountKind: AccountKind = 'staff'
) {
  if (role === 'admin' && accountKind !== 'agent') {
    const allIds = getCentralFoldersSync().map((f) => f.id);
    const fullMap: Record<string, SectionActionPerms> = {};
    for (const k of ALL_UNIFIED_SECTION_KEYS) {
      fullMap[k] = fullActionPerms();
    }
    return {
      canTransfers: 1,
      canTravelers: 1,
      allowedFolderIdsJson: JSON.stringify(Array.from(new Set(allIds))),
      canArchiveBooks: 1,
      canArchiveDocuments: 1,
      canScan: 1,
      canSearch: 1,
      canAccessSmartLedger: 1,
      canViewSensitiveDocs: 1,
      canAddTransferDocs: 1,
      canDeleteSensitiveDocs: 1,
      canManageArchiveFolders: 1,
      canViewAuditLogs: 1,
      ledgerPermissionsJson: JSON.stringify({
        version: 2,
        sectionPermissions: fullMap,
      }),
    };
  }

  let folderSet = new Set<string>(
    existing ? parseAllowedFolderIds(existing) : []
  );

  if (Array.isArray(perms?.allowedFolderIds)) {
    folderSet = new Set(
      perms.allowedFolderIds.map((x) => String(x || '').trim()).filter(Boolean)
    );
  }

  const canTransfers = folderSet.has('transfers') ? 1 : 0;
  const canTravelers = folderSet.has('travelers') ? 1 : 0;

  // Resolve sectionPermissions v2 if provided, or construct from existing + legacy booleans
  const existingParsed = existing ? parseSectionPermissionsFromRow(existing) : null;
  const hasIncomingSectionPerms =
    perms?.sectionPermissions && typeof perms.sectionPermissions === 'object';

  const sectionPermissions: Record<string, SectionActionPerms> = {};
  if (hasIncomingSectionPerms) {
    const src = perms!.sectionPermissions!;
    for (const k of ALL_UNIFIED_SECTION_KEYS) {
      const item = src[k] ?? existingParsed?.sectionPermissions[k];
      sectionPermissions[k] = makeActionPerms(item);
    }
  } else if (existingParsed) {
    for (const k of ALL_UNIFIED_SECTION_KEYS) {
      sectionPermissions[k] = makeActionPerms(existingParsed.sectionPermissions[k]);
    }
    if (Array.isArray(perms?.ledgerScreens)) {
      const screenSet = new Set(parseLedgerScreens(perms.ledgerScreens));
      for (const k of LEDGER_SECTION_KEYS) {
        const enabled = screenSet.has(k);
        sectionPermissions[k] = makeActionPerms({
          view: enabled,
          create: enabled,
          edit: enabled,
          delete: sectionPermissions[k]?.delete ?? false,
          print: enabled,
        });
      }
    }
  } else {
    const incomingScreens = Array.isArray(perms?.ledgerScreens)
      ? new Set(parseLedgerScreens(perms.ledgerScreens))
      : null;
    for (const k of ALL_UNIFIED_SECTION_KEYS) {
      if ((LEDGER_SECTION_KEYS as readonly string[]).includes(k) && incomingScreens) {
        const enabled = incomingScreens.has(k);
        sectionPermissions[k] = makeActionPerms({
          view: enabled,
          create: enabled,
          edit: enabled,
          delete: false,
          print: enabled,
        });
      } else {
        sectionPermissions[k] = makeActionPerms();
      }
    }
  }

  const pickBool = (incoming: unknown, existingVal: unknown, fallback: number) =>
    typeof incoming === 'boolean'
      ? incoming
        ? 1
        : 0
      : existing && existingVal !== undefined && existingVal !== null
      ? Number(existingVal)
      : fallback;

  const anyLedgerView = LEDGER_SECTION_KEYS.some((k) => sectionPermissions[k]?.view);

  const canArchiveBooks = hasIncomingSectionPerms
    ? sectionPermissions.archive_books?.view
      ? 1
      : 0
    : pickBool(perms?.canArchiveBooks, existing?.can_archive_books, 0);

  const canArchiveDocuments = hasIncomingSectionPerms
    ? sectionPermissions.archive_documents?.view || sectionPermissions.explorer?.view
      ? 1
      : 0
    : pickBool(perms?.canArchiveDocuments, existing?.can_archive_documents, 1);

  const canScan = hasIncomingSectionPerms
    ? sectionPermissions.archive_documents?.create ||
      sectionPermissions.archive_documents?.edit ||
      sectionPermissions.archive_books?.create ||
      Boolean(perms?.canScan)
      ? 1
      : 0
    : pickBool(perms?.canScan, existing?.can_scan, 1);

  const canSearch = hasIncomingSectionPerms
    ? sectionPermissions.explorer?.view
      ? 1
      : 0
    : pickBool(perms?.canSearchSharedArchive, existing?.can_search_shared_archive, 1);

  const canAccessSmartLedger = hasIncomingSectionPerms
    ? anyLedgerView
      ? 1
      : 0
    : pickBool(perms?.canAccessSmartLedger, existing?.can_access_smart_ledger, 0);

  const canViewSensitiveDocs = hasIncomingSectionPerms
    ? sectionPermissions.archive_documents?.view ||
      sectionPermissions.explorer?.view ||
      Boolean(perms?.canViewSensitiveDocs)
      ? 1
      : 0
    : pickBool(perms?.canViewSensitiveDocs, existing?.can_view_sensitive_docs, 1);

  const canAddTransferDocs = hasIncomingSectionPerms
    ? sectionPermissions.issue_transfer?.create ||
      sectionPermissions.payout_transfer?.create ||
      sectionPermissions.archive_documents?.create ||
      Boolean(perms?.canAddTransferDocs)
      ? 1
      : 0
    : pickBool(perms?.canAddTransferDocs, existing?.can_add_transfer_docs, 1);

  const canDeleteSensitiveDocs = hasIncomingSectionPerms
    ? sectionPermissions.archive_documents?.delete ||
      sectionPermissions.explorer?.delete
      ? 1
      : 0
    : pickBool(perms?.canDeleteSensitiveDocs, existing?.can_delete_sensitive_docs, 0);

  const canManageArchiveFolders = hasIncomingSectionPerms
    ? sectionPermissions.departments?.view ||
      sectionPermissions.departments?.create ||
      sectionPermissions.departments?.edit
      ? 1
      : 0
    : pickBool(perms?.canManageArchiveFolders, existing?.can_manage_archive_folders, 0);

  const canViewAuditLogs = hasIncomingSectionPerms
    ? sectionPermissions.audit_logs?.view
      ? 1
      : 0
    : pickBool(perms?.canViewAuditLogs, existing?.can_view_audit_logs, 0);

  // Sync legacy booleans back onto sectionPermissions if caller only passed booleans
  if (!hasIncomingSectionPerms) {
    sectionPermissions.archive_documents = makeActionPerms({
      view: Boolean(canArchiveDocuments || canViewSensitiveDocs),
      create: Boolean(canArchiveDocuments && canScan),
      edit: Boolean(canArchiveDocuments && canScan),
      delete: Boolean(canDeleteSensitiveDocs),
      print: Boolean(canArchiveDocuments || canViewSensitiveDocs),
    });
    sectionPermissions.archive_books = makeActionPerms({
      view: Boolean(canArchiveBooks),
      create: Boolean(canArchiveBooks),
      edit: Boolean(canArchiveBooks),
      delete: Boolean(canArchiveBooks && canDeleteSensitiveDocs),
      print: Boolean(canArchiveBooks),
    });
    sectionPermissions.explorer = makeActionPerms({
      view: Boolean(canSearch || canArchiveDocuments || canArchiveBooks || canViewSensitiveDocs),
      create: false,
      edit: Boolean(canArchiveBooks),
      delete: Boolean(canDeleteSensitiveDocs),
      print: Boolean(canSearch || canArchiveDocuments || canArchiveBooks || canViewSensitiveDocs),
    });
    sectionPermissions.departments = makeActionPerms({
      view: Boolean(canManageArchiveFolders),
      create: Boolean(canManageArchiveFolders),
      edit: Boolean(canManageArchiveFolders),
      delete: Boolean(canManageArchiveFolders),
      print: Boolean(canManageArchiveFolders),
    });
    sectionPermissions.audit_logs = makeActionPerms({
      view: Boolean(canViewAuditLogs),
      print: Boolean(canViewAuditLogs),
    });
  }

  if (accountKind === 'agent') {
    const allowedAgentSet = new Set<string>(AGENT_ALLOWED_SECTION_KEYS);
    for (const k of ALL_UNIFIED_SECTION_KEYS) {
      if (!allowedAgentSet.has(k)) {
        sectionPermissions[k] = makeActionPerms();
      } else {
        // Default agent permissions if nothing was toggled yet
        if (!hasIncomingSectionPerms && !existingParsed) {
          sectionPermissions[k] = makeActionPerms({
            view: true,
            create: k === 'issue_transfer' || k === 'payout_transfer',
            edit: false,
            delete: false,
            print: true,
          });
        } else {
          sectionPermissions[k] = makeActionPerms({
            ...sectionPermissions[k],
            delete: false,
          });
        }
      }
    }
    const agentCanAddDocs =
      sectionPermissions.issue_transfer?.create || sectionPermissions.payout_transfer?.create ? 1 : 0;
    return {
      canTransfers: 0,
      canTravelers: 0,
      allowedFolderIdsJson: '[]',
      canArchiveBooks: 0,
      canArchiveDocuments: 0,
      canScan: agentCanAddDocs,
      canSearch: 0,
      canAccessSmartLedger: 1,
      canViewSensitiveDocs: 0,
      canAddTransferDocs: agentCanAddDocs,
      canDeleteSensitiveDocs: 0,
      canManageArchiveFolders: 0,
      canViewAuditLogs: 0,
      ledgerPermissionsJson: JSON.stringify({
        version: 2,
        sectionPermissions,
      }),
    };
  }

  return {
    canTransfers,
    canTravelers,
    allowedFolderIdsJson: JSON.stringify(Array.from(folderSet)),
    canArchiveBooks,
    canArchiveDocuments,
    canScan,
    canSearch,
    canAccessSmartLedger,
    canViewSensitiveDocs,
    canAddTransferDocs,
    canDeleteSensitiveDocs,
    canManageArchiveFolders,
    canViewAuditLogs,
    ledgerPermissionsJson: JSON.stringify({
      version: 2,
      sectionPermissions,
    }),
  };
}

export function registerIdArchiveRoutes(app: Express) {
  getDb();

  // --- Auth Routes ---
  app.post('/api/auth/login', (req: Request, res: Response) => {
    try {
      const username = String(req.body?.username || '').trim();
      const password = String(req.body?.password || '');
      if (!username || !password) {
        return res.status(400).json({ ok: false, error: 'يرجى إدخال اسم المستخدم وكلمة المرور' });
      }

      const db = getDb();
      const row = db
        .prepare('SELECT * FROM users WHERE username = ?')
        .get(username) as Record<string, any> | undefined;
      if (!row || !verifyPassword(password, String(row.password_hash))) {
        return res.status(401).json({ ok: false, error: 'اسم المستخدم أو كلمة المرور غير صحيحة' });
      }
      if (!row.active) {
        return res.status(403).json({ ok: false, error: 'هذا الحساب معطل حالياً. راجع مدير النظام.' });
      }

      const token = crypto.randomBytes(32).toString('hex');
      const now = new Date();
      const expires = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
      db.prepare('INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)')
        .run(token, row.id, now.toISOString(), expires.toISOString());

      return res.json({ ok: true, token, user: rowToUser(row) });
    } catch (err: any) {
      return res.status(500).json({ ok: false, error: err?.message || 'خطأ في تسجيل الدخول' });
    }
  });

  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res: Response) => {
    return res.json({ ok: true, user: req.authUser });
  });

  app.post('/api/auth/logout', (req: Request, res: Response) => {
    const token = extractTokenFromRequest(req);
    if (token) {
      try {
        getDb().prepare('DELETE FROM sessions WHERE token = ?').run(token);
      } catch {}
    }
    return res.json({ ok: true });
  });

  // --- Global System Settings Routes (Domain, Network, Server, SSL, API, Branches, Company) ---
  app.get('/api/system/global-settings', (req: Request, res: Response) => {
    try {
      const authUser = resolveAuthUserFromReq(req);
      const full = readGlobalSystemSettingsSync();
      if (!authUser) {
        return res.json({
          ok: true,
          settings: {
            primaryDomain: full.primaryDomain,
            protocol: full.protocol,
            apiBaseUrl: full.apiBaseUrl,
            networkMode: full.networkMode,
            syncIntervalMs: full.syncIntervalMs,
            sslEnabled: full.sslEnabled,
            enforceHttps: full.enforceHttps,
            regulaServiceUrl: full.regulaServiceUrl,
            scannerBridgeUrl: full.scannerBridgeUrl,
            aiOcrEndpoint: full.aiOcrEndpoint,
            branches: full.branches,
            companyName: full.companyName,
            companyPhone: full.companyPhone,
            companyAddress: full.companyAddress,
            companyLogo: full.companyLogo,
            updatedAt: full.updatedAt,
          },
        });
      }
      return res.json({ ok: true, settings: full });
    } catch (err: any) {
      return res.status(500).json({ ok: false, error: err?.message || 'تعذر قراءة الإعدادات العامة للنظام' });
    }
  });

  app.put('/api/system/global-settings', requireAuth, (req: AuthedRequest, res: Response) => {
    try {
      const user = req.authUser!;
      if (user.role !== 'admin' && !hasSectionAction(user, 'settings', 'edit')) {
        return res.status(403).json({ ok: false, error: 'ليس لديك صلاحية تعديل الإعدادات العامة للنظام' });
      }
      const saved = writeGlobalSystemSettingsSync(req.body || {});
      appendAuditLog({
        actorUser: user,
        actionType: 'system_settings_update',
        entityType: 'system',
        summary: `تحديث الإعدادات العامة للنظام (الدومين: ${saved.primaryDomain}, الشبكة: ${saved.networkMode})`,
      });
      return res.json({ ok: true, settings: saved });
    } catch (err: any) {
      return res.status(500).json({ ok: false, error: err?.message || 'تعذر حفظ الإعدادات العامة للنظام' });
    }
  });

  // --- Unified User & Permissions Management Routes ---
  const resolveAgentAccountById = (agentId: string): { id: string; name: string } | null => {
    const cleanId = String(agentId || '').trim();
    if (!cleanId) return null;
    try {
      if (!fs.existsSync(SMART_LEDGER_DB_FILE)) return null;
      const ledger = JSON.parse(fs.readFileSync(SMART_LEDGER_DB_FILE, 'utf8')) || {};
      const accounts: any[] = Array.isArray(ledger?.accounts) ? ledger.accounts : [];
      const found = accounts.find((a) => String(a?.id || '') === cleanId && a?.type === 'bank');
      if (found) {
        return { id: String(found.id), name: String(found.name || '').trim() };
      }
    } catch {}
    return null;
  };

  const isTransferOwnedByAgent = (transferCodeOrId: string, agentId: string, agentName: string): boolean => {
    const clean = String(transferCodeOrId || '').trim();
    if (!clean || !agentId) return false;
    try {
      if (!fs.existsSync(SMART_LEDGER_DB_FILE)) return false;
      const ledger = JSON.parse(fs.readFileSync(SMART_LEDGER_DB_FILE, 'utf8')) || {};
      const txs: any[] = Array.isArray(ledger?.transactions) ? ledger.transactions : [];
      const cleanAgentName = String(agentName || '').trim();
      return txs.some((t) => {
        const matchesCode = String(t?.code || '').trim() === clean || String(t?.id || '').trim() === clean;
        if (!matchesCode) return false;
        return (
          t?.agentBankId === agentId ||
          t?.originAgentId === agentId ||
          t?.payoutAccountId === agentId ||
          t?.payoutAgentId === agentId ||
          t?.accountId === agentId ||
          (cleanAgentName && (t?.agentName === cleanAgentName || t?.originAgentName === cleanAgentName))
        );
      });
    } catch {
      return false;
    }
  };

  app.get('/api/users', requireAuth, (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    const scope = String(req.query?.scope || '').trim();
    const db = getDb();

    if (scope === 'agents') {
      if (
        user.role !== 'admin' &&
        !hasSectionAction(user, 'users', 'view') &&
        !hasSectionAction(user, 'bank_accounts', 'view')
      ) {
        return res.status(403).json({ ok: false, error: 'ليس لديك صلاحية عرض حسابات الوكلاء' });
      }
      const agentRows = db
        .prepare("SELECT * FROM users WHERE account_kind = 'agent' OR linked_agent_id != '' ORDER BY created_at DESC")
        .all() as Record<string, any>[];
      return res.json({ ok: true, users: agentRows.map(rowToUser) });
    }

    if (user.role !== 'admin' && !hasSectionAction(user, 'users', 'view')) {
      return res.status(403).json({ ok: false, error: 'ليس لديك صلاحية عرض المستخدمين والصلاحيات' });
    }
    const rows = db
      .prepare('SELECT * FROM users ORDER BY role ASC, created_at ASC')
      .all() as Record<string, any>[];
    return res.json({ ok: true, users: rows.map(rowToUser) });
  });

  app.post('/api/users', requireAuth, (req: AuthedRequest, res: Response) => {
    try {
      const actor = req.authUser!;
      const reqAccountKind: AccountKind =
        req.body?.accountKind === 'agent' || String(req.body?.linkedAgentId || '').trim()
          ? 'agent'
          : 'staff';

      if (actor.role !== 'admin' && !hasSectionAction(actor, 'users', 'create')) {
        return res.status(403).json({ ok: false, error: 'ليس لديك صلاحية إضافة مستخدمين جدد' });
      }

      const username = String(req.body?.username || '').trim();
      const displayName = String(req.body?.displayName || '').trim() || username;
      const password = String(req.body?.password || '');
      const role: UserRole =
        reqAccountKind === 'agent'
          ? 'employee'
          : req.body?.role === 'admin'
          ? 'admin'
          : 'employee';

      if (role === 'admin' && actor.role !== 'admin') {
        return res.status(403).json({ ok: false, error: 'إنشاء حساب مدير نظام محصور بالمدير فقط' });
      }
      const perms = req.body?.permissions || {};

      let linkedAgentId = '';
      let linkedAgentName = '';
      if (reqAccountKind === 'agent') {
        linkedAgentId = String(req.body?.linkedAgentId || '').trim();
        if (!linkedAgentId) {
          return res.status(400).json({ ok: false, error: 'يجب اختيار الوكيل المراد ربط اليوزر به' });
        }
        const resolvedAgent = resolveAgentAccountById(linkedAgentId);
        linkedAgentName =
          resolvedAgent?.name || String(req.body?.linkedAgentName || '').trim() || displayName;
        if (!resolvedAgent && !String(req.body?.linkedAgentName || '').trim()) {
          return res.status(400).json({ ok: false, error: 'حساب الوكيل المحدد غير موجود' });
        }
      }

      if (!username || password.length < 4) {
        return res.status(400).json({
          ok: false,
          error: 'يرجى إدخال اسم المستخدم وكلمة مرور (4 أحرف على الأقل)',
        });
      }

      const db = getDb();
      const exists = db.prepare('SELECT id FROM users WHERE username = ?').get(username);
      if (exists) {
        return res.status(409).json({ ok: false, error: 'اسم المستخدم مستخدم مسبقاً' });
      }

      const id = 'usr_' + crypto.randomUUID();
      const now = new Date().toISOString();
      const normalized = normalizeIncomingFolderPermissions(role, perms, undefined, reqAccountKind);
      const branchId = String(req.body?.branchId || '').trim();
      const branchName = String(req.body?.branchName || '').trim();
      const linkedCashBoxId = reqAccountKind === 'agent' ? '' : String(req.body?.linkedCashBoxId || '').trim();
      const linkedCashBoxName = reqAccountKind === 'agent' ? '' : String(req.body?.linkedCashBoxName || '').trim();

      db.prepare(`
        INSERT INTO users (
          id, username, display_name, role, password_hash,
          can_access_transfers, can_access_travelers, allowed_folder_ids,
          can_archive_books, can_archive_documents, can_scan, can_search_shared_archive, can_access_smart_ledger,
          branch_id, branch_name, linked_cash_box_id, linked_cash_box_name,
          account_kind, linked_agent_id, linked_agent_name,
          can_view_sensitive_docs, can_add_transfer_docs, can_delete_sensitive_docs, can_manage_archive_folders, can_view_audit_logs, ledger_permissions_json,
          active, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
      `).run(
        id,
        username,
        displayName,
        role,
        hashPassword(password),
        normalized.canTransfers,
        normalized.canTravelers,
        normalized.allowedFolderIdsJson,
        normalized.canArchiveBooks,
        normalized.canArchiveDocuments,
        normalized.canScan,
        normalized.canSearch,
        normalized.canAccessSmartLedger,
        branchId,
        branchName,
        linkedCashBoxId,
        linkedCashBoxName,
        reqAccountKind,
        linkedAgentId,
        linkedAgentName,
        normalized.canViewSensitiveDocs,
        normalized.canAddTransferDocs,
        normalized.canDeleteSensitiveDocs,
        normalized.canManageArchiveFolders,
        normalized.canViewAuditLogs,
        normalized.ledgerPermissionsJson,
        now
      );

      const created = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as Record<string, any>;
      appendAuditLog({
        actorUser: req.authUser,
        actionType: 'user_create',
        entityType: 'user',
        entityId: id,
        entityCode: username,
        summary:
          reqAccountKind === 'agent'
            ? `إنشاء حساب دخول للوكيل (${linkedAgentName}): ${displayName} (${username})`
            : `إنشاء حساب موظف جديد: ${displayName} (${username})`,
      });
      return res.json({ ok: true, user: rowToUser(created) });
    } catch (err: any) {
      return res.status(500).json({ ok: false, error: err?.message || 'تعذر إنشاء المستخدم' });
    }
  });

  app.put('/api/users/:id', requireAuth, (req: AuthedRequest, res: Response) => {
    try {
      const actor = req.authUser!;
      if (actor.role !== 'admin' && !hasSectionAction(actor, 'users', 'edit')) {
        return res.status(403).json({ ok: false, error: 'ليس لديك صلاحية تعديل بيانات وصلاحيات المستخدمين' });
      }
      const targetId = String(req.params.id || '');
      const db = getDb();
      const existing = db
        .prepare('SELECT * FROM users WHERE id = ?')
        .get(targetId) as Record<string, any> | undefined;
      if (!existing) {
        return res.status(404).json({ ok: false, error: 'المستخدم غير موجود' });
      }

      if (existing.role === 'admin' && actor.role !== 'admin') {
        return res.status(403).json({ ok: false, error: 'لا يمكن لغير مدير النظام تعديل حساب مدير نظام' });
      }

      const existingKind: AccountKind =
        existing.account_kind === 'agent' || Boolean(String(existing.linked_agent_id || '').trim())
          ? 'agent'
          : 'staff';
      const nextAccountKind: AccountKind =
        req.body?.accountKind === 'agent'
          ? 'agent'
          : req.body?.accountKind === 'staff'
          ? 'staff'
          : existingKind;

      const nextDisplayName =
        typeof req.body?.displayName === 'string' && req.body.displayName.trim()
          ? req.body.displayName.trim()
          : existing.display_name;
      const nextRole: UserRole =
        nextAccountKind === 'agent'
          ? 'employee'
          : req.body?.role === 'admin' || req.body?.role === 'employee'
          ? req.body.role
          : existing.role;
      if (nextRole === 'admin' && actor.role !== 'admin') {
        return res.status(403).json({ ok: false, error: 'لا يمكن ترقية الحساب إلى مدير نظام إلا بواسطة المدير' });
      }
      const nextActive =
        typeof req.body?.active === 'boolean' ? (req.body.active ? 1 : 0) : existing.active;

      if (targetId === req.authUser?.id && (!nextActive || nextRole !== 'admin')) {
        return res
          .status(400)
          .json({ ok: false, error: 'لا يمكنك تعطيل حسابك أو خفض صلاحيتك كمدير نظام' });
      }

      let linkedAgentId = nextAccountKind === 'agent' ? String(existing.linked_agent_id || '').trim() : '';
      let linkedAgentName = nextAccountKind === 'agent' ? String(existing.linked_agent_name || '').trim() : '';
      if (nextAccountKind === 'agent') {
        if (typeof req.body?.linkedAgentId === 'string') {
          linkedAgentId = req.body.linkedAgentId.trim();
        }
        if (!linkedAgentId) {
          return res.status(400).json({ ok: false, error: 'يجب تحديد حساب الوكيل المرتبط' });
        }
        const resolvedAgent = resolveAgentAccountById(linkedAgentId);
        linkedAgentName =
          resolvedAgent?.name ||
          (typeof req.body?.linkedAgentName === 'string' && req.body.linkedAgentName.trim()) ||
          linkedAgentName ||
          nextDisplayName;
      }

      const normalized = normalizeIncomingFolderPermissions(
        nextRole,
        req.body?.permissions,
        existing,
        nextAccountKind
      );
      const newPassword = typeof req.body?.password === 'string' ? req.body.password : '';
      const nextPassHash = newPassword.length >= 4 ? hashPassword(newPassword) : existing.password_hash;
      const branchId = typeof req.body?.branchId === 'string' ? req.body.branchId.trim() : String(existing.branch_id || '');
      const branchName = typeof req.body?.branchName === 'string' ? req.body.branchName.trim() : String(existing.branch_name || '');
      const linkedCashBoxId = nextAccountKind === 'agent'
        ? ''
        : typeof req.body?.linkedCashBoxId === 'string'
        ? req.body.linkedCashBoxId.trim()
        : String(existing.linked_cash_box_id || '');
      const linkedCashBoxName = nextAccountKind === 'agent'
        ? ''
        : typeof req.body?.linkedCashBoxName === 'string'
        ? req.body.linkedCashBoxName.trim()
        : String(existing.linked_cash_box_name || '');

      db.prepare(`
        UPDATE users
        SET display_name = ?, role = ?, password_hash = ?,
            can_access_transfers = ?, can_access_travelers = ?, allowed_folder_ids = ?,
            can_archive_books = ?, can_archive_documents = ?, can_scan = ?, can_search_shared_archive = ?, can_access_smart_ledger = ?,
            branch_id = ?, branch_name = ?, linked_cash_box_id = ?, linked_cash_box_name = ?,
            account_kind = ?, linked_agent_id = ?, linked_agent_name = ?,
            can_view_sensitive_docs = ?, can_add_transfer_docs = ?, can_delete_sensitive_docs = ?, can_manage_archive_folders = ?, can_view_audit_logs = ?, ledger_permissions_json = ?,
            active = ?
        WHERE id = ?
      `).run(
        nextDisplayName,
        nextRole,
        nextPassHash,
        normalized.canTransfers,
        normalized.canTravelers,
        normalized.allowedFolderIdsJson,
        normalized.canArchiveBooks,
        normalized.canArchiveDocuments,
        normalized.canScan,
        normalized.canSearch,
        normalized.canAccessSmartLedger,
        branchId,
        branchName,
        linkedCashBoxId,
        linkedCashBoxName,
        nextAccountKind,
        linkedAgentId,
        linkedAgentName,
        normalized.canViewSensitiveDocs,
        normalized.canAddTransferDocs,
        normalized.canDeleteSensitiveDocs,
        normalized.canManageArchiveFolders,
        normalized.canViewAuditLogs,
        normalized.ledgerPermissionsJson,
        nextActive,
        targetId
      );

      if (!nextActive) {
        db.prepare('DELETE FROM sessions WHERE user_id = ?').run(targetId);
      }

      const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(targetId) as Record<string, any>;
      appendAuditLog({
        actorUser: req.authUser,
        actionType: 'user_perm_change',
        entityType: 'user',
        entityId: targetId,
        entityCode: String(existing.username),
        summary: `تحديث بيانات وصلاحيات ${nextAccountKind === 'agent' ? 'حساب الوكيل' : 'الموظف'}: ${nextDisplayName}`,
        details: { branchName, linkedCashBoxName, accountKind: nextAccountKind, linkedAgentId, linkedAgentName, role: nextRole, active: Boolean(nextActive) },
      });
      return res.json({ ok: true, user: rowToUser(updated) });
    } catch (err: any) {
      return res.status(500).json({ ok: false, error: err?.message || 'تعذر تحديث بيانات المستخدم' });
    }
  });

  app.delete('/api/users/:id', requireAuth, (req: AuthedRequest, res: Response) => {
    const actor = req.authUser!;
    if (actor.role !== 'admin' && !hasSectionAction(actor, 'users', 'delete')) {
      return res.status(403).json({ ok: false, error: 'ليس لديك صلاحية حذف المستخدمين' });
    }
    const targetId = String(req.params.id || '');
    if (targetId === req.authUser?.id) {
      return res.status(400).json({ ok: false, error: 'لا يمكنك حذف حسابك الحالي' });
    }
    const db = getDb();
    const target = db.prepare('SELECT role FROM users WHERE id = ?').get(targetId) as { role: string } | undefined;
    if (!target) {
      return res.status(404).json({ ok: false, error: 'المستخدم غير موجود' });
    }
    if (target.role === 'admin') {
      if (actor.role !== 'admin') {
        return res.status(403).json({ ok: false, error: 'لا يمكن لغير مدير النظام حذف حساب مدير' });
      }
      const adminCount = db
        .prepare("SELECT COUNT(*) AS cnt FROM users WHERE role = 'admin' AND active = 1")
        .get() as { cnt: number };
      if (adminCount.cnt <= 1) {
        return res.status(400).json({ ok: false, error: 'يجب الإبقاء على مدير نظام واحد على الأقل' });
      }
    }
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(targetId);
    db.prepare('DELETE FROM users WHERE id = ?').run(targetId);
    return res.json({ ok: true });
  });

  // --- Shared Dated Archive: Save Scanned Document Image ---
  app.post('/api/id-archive/scan', requireAuth, (req: AuthedRequest, res: Response) => {
    try {
      const user = req.authUser!;
      if (user.role !== 'admin') {
        const canCreateDocs =
          hasSectionAction(user, 'archive_documents', 'create') ||
          hasSectionAction(user, 'archive_documents', 'edit') ||
          (user.permissions.canArchiveDocuments && user.permissions.canScan);
        if (!canCreateDocs) {
          return res.status(403).json({ ok: false, error: 'ليس لديك صلاحية إضافة أو مسح المستمسكات في الأرشيف' });
        }
      }

      const folderId = String(req.body?.folderId || req.body?.fileType || '').trim();
      if (!folderId || folderId === 'general') {
        return res.status(400).json({ ok: false, error: 'يجب اختيار مجلد صالح من المجلدات المفعّلة' });
      }
      const centralFolders = getCentralFoldersSync();
      const targetFolder = centralFolders.find((f) => f.id === folderId);
      if (!targetFolder) {
        return res.status(400).json({ ok: false, error: 'المجلد المحدد غير موجود في النظام' });
      }

      const effectiveAllowed = getEffectiveAllowedFolderIds(user, centralFolders);
      if (user.role !== 'admin' && !effectiveAllowed.includes(folderId)) {
        return res.status(403).json({
          ok: false,
          error: `ليس لديك صلاحية الوصول إلى مجلد (${resolveFolderName(folderId, centralFolders)})`,
        });
      }

      const folderName = resolveFolderName(folderId, centralFolders);
      const fullName = String(req.body?.fullName || '').trim();
      const idNumber = String(req.body?.idNumber || '').trim();
      const documentLabel =
        String(req.body?.documentLabel || '').trim() ||
        [fullName, idNumber].filter(Boolean).join(' - ');
      const pageCount = Math.max(1, Number(req.body?.pageCount || 1));
      const rawImage = String(req.body?.imageDataUrl || '');

      const match = rawImage.match(/^data:(application\/pdf|image\/(?:jpeg|jpg|png|webp))(?:;[^;]+)*;base64,(.+)$/i);
      if (!match || !match[2] || match[2].length < 32) {
        return res.status(400).json({ ok: false, error: 'يجب إرسال الوثيقة الممسوحة بصيغة PDF أو صورة صالحة' });
      }

      const mime = match[1].toLowerCase();
      const ext =
        mime === 'application/pdf'
          ? 'pdf'
          : mime === 'image/png'
          ? 'png'
          : mime === 'image/webp'
          ? 'webp'
          : 'jpg';
      const imgBuffer = Buffer.from(match[2], 'base64');

      // 1. Dated shared folder for today inside the selected folder (Archive/<folderId>/YYYY-MM-DD/)
      const dateFolder = getTodayDateFolder();
      const safeFolderPrefix = folderId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 48) || 'folder';
      const targetFolderAbs = path.join(DATED_ARCHIVE_ROOT, safeFolderPrefix, dateFolder);
      if (!fs.existsSync(targetFolderAbs)) {
        fs.mkdirSync(targetFolderAbs, { recursive: true });
      }

      // 2. Collision-free unique Document ID and exclusive image write
      const compactDate = dateFolder.replace(/-/g, '');
      const db = getDb();
      let docId = '';
      let imageFilename = '';
      let absFilePath = '';

      for (let attempt = 0; attempt < 10; attempt++) {
        const randHex = crypto.randomBytes(4).toString('hex').toUpperCase();
        const candId = `DOC-${compactDate}-${randHex}`;
        const candFile = `${safeFolderPrefix}_${candId}.${ext}`;
        const candAbs = path.join(targetFolderAbs, candFile);
        const dupRow = db.prepare('SELECT doc_id FROM id_documents WHERE doc_id = ?').get(candId);
        if (!dupRow && !fs.existsSync(candAbs)) {
          docId = candId;
          imageFilename = candFile;
          absFilePath = candAbs;
          break;
        }
      }

      if (!docId || !absFilePath) {
        return res.status(500).json({ ok: false, error: 'تعذر توليد معرف فريد للوثيقة' });
      }

      fs.writeFileSync(absFilePath, imgBuffer, { flag: 'wx' });

      const scannedAt = new Date().toISOString();
      const relativePath = `Archive/${safeFolderPrefix}/${dateFolder}/${imageFilename}`;

      db.prepare(`
        INSERT INTO id_documents (
          doc_id, file_type, folder_name, full_name, id_number, document_label,
          scanned_by_user_id, scanned_by_name, scanned_at, date_folder,
          pdf_filename, relative_path, page_count
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        docId,
        folderId,
        folderName,
        fullName,
        idNumber,
        documentLabel || docId,
        user.id,
        user.displayName,
        scannedAt,
        dateFolder,
        imageFilename,
        relativePath,
        pageCount
      );

      const savedRow = db.prepare('SELECT * FROM id_documents WHERE doc_id = ?').get(docId) as Record<string, any>;
      return res.json({ ok: true, document: rowToDocument(savedRow, centralFolders) });
    } catch (err: any) {
      return res.status(500).json({ ok: false, error: err?.message || 'تعذر حفظ الوثيقة في المجلد المؤرخ المركزي' });
    }
  });

  // --- Employee's Own Isolated Scans ONLY + Shared Dated Folder Structure ---
  app.get('/api/id-archive/my-scans', requireAuth, (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    if (
      user.role !== 'admin' &&
      !user.permissions.canArchiveDocuments &&
      !user.permissions.canAddTransferDocs &&
      !user.permissions.canViewSensitiveDocs
    ) {
      return res.json({ ok: true, documents: [], datedFolders: [] });
    }

    const centralFolders = getCentralFoldersSync();
    const allowedFolders = getEffectiveAllowedFolderIds(user, centralFolders);
    if (allowedFolders.length === 0) {
      return res.json({ ok: true, documents: [], datedFolders: [] });
    }

    const reqFolder = String(req.query?.folderId || req.query?.fileType || '').trim();
    let targetFolders = allowedFolders;
    if (reqFolder) {
      if (user.role !== 'admin' && !allowedFolders.includes(reqFolder)) {
        return res.status(403).json({ ok: false, error: 'ليس لديك صلاحية الوصول لهذا المجلد' });
      }
      targetFolders = [reqFolder];
    }

    const db = getDb();
    const rows =
      user.role === 'admin' && !reqFolder
        ? (db
            .prepare(
              `SELECT * FROM id_documents
               WHERE scanned_by_user_id = ?
               ORDER BY scanned_at DESC
               LIMIT 250`
            )
            .all(user.id) as Record<string, any>[])
        : (db
            .prepare(
              `SELECT * FROM id_documents
               WHERE scanned_by_user_id = ? AND file_type IN (${targetFolders.map(() => '?').join(', ')})
               ORDER BY scanned_at DESC
               LIMIT 250`
            )
            .all(user.id, ...targetFolders) as Record<string, any>[]);

    // Collect shared dated folders (YYYY-MM-DD) created by ANY user inside targetFolders
    // without exposing other users' document contents.
    const folderRows =
      user.role === 'admin' && !reqFolder
        ? (db
            .prepare(
              `SELECT file_type AS folderId, date_folder AS dateFolder
               FROM id_documents
               GROUP BY file_type, date_folder
               ORDER BY date_folder DESC`
            )
            .all() as Array<{ folderId: string; dateFolder: string }>)
        : (db
            .prepare(
              `SELECT file_type AS folderId, date_folder AS dateFolder
               FROM id_documents
               WHERE file_type IN (${targetFolders.map(() => '?').join(', ')})
               GROUP BY file_type, date_folder
               ORDER BY date_folder DESC`
            )
            .all(...targetFolders) as Array<{ folderId: string; dateFolder: string }>);

    const datedFolderSet = new Map<string, { folderId: string; dateFolder: string }>();
    for (const r of folderRows) {
      const fId = String(r.folderId || '').trim();
      const dStr = String(r.dateFolder || '').trim();
      if (fId && dStr) {
        datedFolderSet.set(`${fId}::${dStr}`, { folderId: fId, dateFolder: dStr });
      }
    }

    // Also include any dated subdirectories directly present under Archive/<folderPrefix>/ on disk
    for (const fId of targetFolders) {
      const safePrefix = fId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 48) || 'folder';
      const parentAbs = path.join(DATED_ARCHIVE_ROOT, safePrefix);
      try {
        if (fs.existsSync(parentAbs) && fs.statSync(parentAbs).isDirectory()) {
          for (const entry of fs.readdirSync(parentAbs, { withFileTypes: true })) {
            if (entry.isDirectory() && /^\d{4}-\d{2}-\d{2}$/.test(entry.name)) {
              datedFolderSet.set(`${fId}::${entry.name}`, { folderId: fId, dateFolder: entry.name });
            }
          }
        }
      } catch {
        // ignore fs read errors
      }
    }

    const datedFolders = Array.from(datedFolderSet.values()).sort((a, b) =>
      b.dateFolder.localeCompare(a.dateFolder)
    );

    return res.json({
      ok: true,
      documents: rows.map((r) => rowToDocument(r, centralFolders)),
      datedFolders,
    });
  });

  // --- Shared Central Archive Search (All IDs in DB when canSearchSharedArchive is enabled, otherwise strictly own scans) ---
  app.get('/api/id-archive/search', requireAuth, (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    if (
      user.role !== 'admin' &&
      !user.permissions.canArchiveDocuments &&
      !user.permissions.canSearchSharedArchive &&
      !user.permissions.canViewSensitiveDocs &&
      !user.permissions.canAccessSmartLedger
    ) {
      return res.status(403).json({ ok: false, error: 'صلاحية البحث في الأرشيف غير مفعلة لهذا الحساب' });
    }

    const centralFolders = getCentralFoldersSync();
    const allowedFolders = getEffectiveAllowedFolderIds(user, centralFolders);
    const canSearchAll =
      user.role === 'admin' ||
      Boolean(user.permissions.canSearchSharedArchive || user.permissions.canViewSensitiveDocs);

    if (user.role !== 'admin' && allowedFolders.length === 0) {
      return res.json({ ok: true, documents: [] });
    }

    const q = String(req.query?.q || '').trim();
    const dateFolder = String(req.query?.dateFolder || '').trim();
    const folderParam = String(req.query?.folderId || req.query?.fileType || '').trim();
    const transferCodeParam = String(req.query?.transferCode || '').trim();
    const phoneParam = String(req.query?.phone || '').trim();
    const docStageParam = String(req.query?.docStage || req.query?.stage || '').trim();
    const maxLimit = Math.min(500, Math.max(1, Number(req.query?.limit) || 250));

    if (
      user.role !== 'admin' &&
      !q &&
      !dateFolder &&
      !folderParam &&
      !transferCodeParam &&
      !phoneParam &&
      !docStageParam &&
      !req.query?.limit
    ) {
      return res.json({ ok: true, documents: [] });
    }

    const expandFolderSubtree = (rootId: string): string[] => {
      const result = new Set<string>([rootId]);
      const childrenByParent = new Map<string, string[]>();
      for (const f of centralFolders) {
        if (f.parentId) {
          const arr = childrenByParent.get(f.parentId) || [];
          arr.push(f.id);
          childrenByParent.set(f.parentId, arr);
        }
      }
      const queue = [rootId];
      while (queue.length > 0) {
        const curr = queue.shift()!;
        for (const cid of childrenByParent.get(curr) || []) {
          if (!result.has(cid)) {
            result.add(cid);
            queue.push(cid);
          }
        }
      }
      return Array.from(result);
    };

    const whereClauses: string[] = [];
    const params: any[] = [];

    if (user.role !== 'admin') {
      if (!canSearchAll) {
        whereClauses.push('scanned_by_user_id = ?');
        params.push(user.id);
      }

      if (folderParam) {
        const subtree = expandFolderSubtree(folderParam);
        const permittedInSubtree = subtree.filter((id) => allowedFolders.includes(id));
        if (permittedInSubtree.length === 0) {
          return res.status(403).json({ ok: false, error: 'ليس لديك صلاحية البحث في هذا المجلد' });
        }
        const ph = permittedInSubtree.map(() => '?').join(', ');
        whereClauses.push(
          `(file_type IN (${ph}) OR linked_client_folder_id IN (${ph}) OR linked_transfer_folder_id IN (${ph}))`
        );
        params.push(...permittedInSubtree, ...permittedInSubtree, ...permittedInSubtree);
      } else {
        const ph = allowedFolders.map(() => '?').join(', ');
        whereClauses.push(
          `(file_type IN (${ph}) OR linked_client_folder_id IN (${ph}) OR linked_transfer_folder_id IN (${ph}))`
        );
        params.push(...allowedFolders, ...allowedFolders, ...allowedFolders);
      }
    } else if (folderParam) {
      const subtree = expandFolderSubtree(folderParam);
      const ph = subtree.map(() => '?').join(', ');
      whereClauses.push(
        `(file_type IN (${ph}) OR linked_client_folder_id IN (${ph}) OR linked_transfer_folder_id IN (${ph}))`
      );
      params.push(...subtree, ...subtree, ...subtree);
    }

    if (dateFolder) {
      whereClauses.push('date_folder = ?');
      params.push(dateFolder);
    }

    const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';
    const db = getDb();
    const rows = db
      .prepare(
        `SELECT * FROM id_documents
         ${whereSql}
         ORDER BY scanned_at DESC
         LIMIT 2000`
      )
      .all(...params) as Record<string, any>[];

    const normalizeSearchText = (val: unknown): string =>
      String(val ?? '')
        .trim()
        .toLowerCase()
        .replace(/[\u064B-\u065F\u0670]/g, '')
        .replace(/[أإآٱ]/g, 'ا')
        .replace(/ة/g, 'ه')
        .replace(/ى/g, 'ي')
        .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
        .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
        .replace(/\s+/g, ' ');

    const mapped = rows.map((r) => rowToDocument(r, centralFolders));
    const normQ = normalizeSearchText(q);
    const normTransfer = normalizeSearchText(transferCodeParam);
    const normPhone = normalizeSearchText(phoneParam);
    const normStage = normalizeSearchText(docStageParam);

    const filtered = mapped
      .filter((doc) => {
        if (normTransfer && !normalizeSearchText(doc.transferCode).includes(normTransfer)) {
          return false;
        }
        if (normPhone && !normalizeSearchText(doc.clientPhone).includes(normPhone)) {
          return false;
        }
        if (normStage && normalizeSearchText(doc.docStage) !== normStage) {
          return false;
        }
        if (!normQ) return true;
        const haystack = normalizeSearchText(
          [
            doc.docId,
            doc.folderName,
            doc.fullName,
            doc.idNumber,
            doc.documentLabel,
            doc.scannedByName,
            doc.dateFolder,
            doc.pdfFilename,
            doc.transferCode,
            doc.clientPhone,
            doc.documentType,
            doc.docStage,
          ].join(' ')
        );
        const tokens = normQ.split(' ').filter(Boolean);
        return tokens.every((tok) => haystack.includes(tok));
      })
      .slice(0, maxLimit);

    return res.json({ ok: true, documents: filtered });
  });

  // --- Auto-Link & Attach Documents to Transfer + Client in Existing Archive ---
  app.post('/api/id-archive/transfer-attach', requireAuth, (req: AuthedRequest, res: Response) => {
    try {
      const user = req.authUser!;
      if (
        user.role !== 'admin' &&
        !user.permissions.canAddTransferDocs &&
        !user.permissions.canArchiveDocuments
      ) {
        return res.status(403).json({
          ok: false,
          error: 'ليس لديك صلاحية إرفاق أو مسح مستندات الحوالات والعملاء',
        });
      }

      const transferId = String(req.body?.transferId || '').trim();
      const transferCode = String(req.body?.transferCode || '').trim();

      if (isAgentAuthUser(user)) {
        const refCodeOrId = transferCode || transferId;
        if (
          !refCodeOrId ||
          !isTransferOwnedByAgent(refCodeOrId, user.linkedAgentId || '', user.linkedAgentName || '')
        ) {
          return res.status(403).json({
            ok: false,
            error: 'لا يمكنك إرفاق مستندات إلا للحوالات المرتبطة بحساب الوكيل الخاص بك',
          });
        }
      }

      const clientAccountId = isAgentAuthUser(user)
        ? String(user.linkedAgentId || '')
        : String(req.body?.clientAccountId || '').trim();
      const clientName = String(req.body?.clientName || '').trim();
      const clientPhone = String(req.body?.clientPhone || '').trim();
      const operationAt = String(req.body?.operationAt || new Date().toISOString()).trim();
      const rawDocs = Array.isArray(req.body?.documents) ? req.body.documents : [];

      if (rawDocs.length === 0) {
        return res.status(400).json({ ok: false, error: 'لا توجد مستندات مرفقة للحفظ' });
      }

      const primaryIdNum = String(rawDocs[0]?.idNumber || '').trim();
      const { clientFolderId, transferFolderId, allFolders } = ensureClientAndTransferFolders({
        clientName,
        clientAccountId,
        clientPhone,
        idNumber: primaryIdNum,
        transferCode,
      });

      const primaryFolderId = transferFolderId || clientFolderId || 'transfers_root';
      const primaryFolderName = resolveFolderName(primaryFolderId, allFolders);
      const dateFolder = getTodayDateFolder();
      const safeFolderPrefix = primaryFolderId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 48) || 'transfers';
      const targetFolderAbs = path.join(DATED_ARCHIVE_ROOT, safeFolderPrefix, dateFolder);
      if (!fs.existsSync(targetFolderAbs)) {
        fs.mkdirSync(targetFolderAbs, { recursive: true });
      }

      const db = getDb();
      const savedDocs: any[] = [];
      const compactDate = dateFolder.replace(/-/g, '');

      for (const item of rawDocs) {
        const rawDataUrl = String(item?.dataUrl || item?.imageDataUrl || '');
        const match = rawDataUrl.match(
          /^data:(application\/pdf|image\/(?:jpeg|jpg|png|webp))(?:;[^;]+)*;base64,(.+)$/i
        );
        if (!match || !match[2] || match[2].length < 16) continue;

        const mime = match[1].toLowerCase();
        const ext =
          mime === 'application/pdf'
            ? 'pdf'
            : mime === 'image/png'
            ? 'png'
            : mime === 'image/webp'
            ? 'webp'
            : 'jpg';
        const imgBuffer = Buffer.from(match[2], 'base64');

        let docId = '';
        let imageFilename = '';
        let absFilePath = '';
        for (let attempt = 0; attempt < 10; attempt++) {
          const randHex = crypto.randomBytes(4).toString('hex').toUpperCase();
          const candId = `DOC-${compactDate}-${randHex}`;
          const candFile = `${safeFolderPrefix}_${candId}.${ext}`;
          const candAbs = path.join(targetFolderAbs, candFile);
          const dupRow = db.prepare('SELECT doc_id FROM id_documents WHERE doc_id = ?').get(candId);
          if (!dupRow && !fs.existsSync(candAbs)) {
            docId = candId;
            imageFilename = candFile;
            absFilePath = candAbs;
            break;
          }
        }
        if (!docId || !absFilePath) continue;

        fs.writeFileSync(absFilePath, imgBuffer, { flag: 'wx' });
        const relativePath = `Archive/${safeFolderPrefix}/${dateFolder}/${imageFilename}`;
        const scannedAt = new Date().toISOString();
        const docFullName = String(item?.fullName || clientName || '').trim();
        const docIdNumber = String(item?.idNumber || '').trim();
        const docStage = String(item?.docStage || 'issue_doc').trim();
        const docLabel =
          String(item?.documentLabel || '').trim() ||
          [transferCode ? `حوالة #${transferCode}` : '', docFullName, docIdNumber].filter(Boolean).join(' - ') ||
          docId;

        db.prepare(
          `INSERT INTO id_documents (
            doc_id, file_type, folder_name, full_name, id_number, document_label,
            scanned_by_user_id, scanned_by_name, scanned_at, date_folder,
            pdf_filename, relative_path, page_count,
            transfer_id, transfer_code, client_account_id, client_phone,
            doc_stage, document_type, date_of_birth, expiry_date, nationality,
            scan_source, operation_at, linked_client_folder_id, linked_transfer_folder_id, notes
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          docId,
          primaryFolderId,
          primaryFolderName,
          docFullName,
          docIdNumber,
          docLabel,
          user.id,
          user.displayName,
          scannedAt,
          dateFolder,
          imageFilename,
          relativePath,
          Math.max(1, Number(item?.pageCount || 1)),
          transferId,
          transferCode,
          clientAccountId,
          clientPhone,
          docStage,
          String(item?.documentType || '').trim(),
          String(item?.dateOfBirth || '').trim(),
          String(item?.expiryDate || '').trim(),
          String(item?.nationality || '').trim(),
          String(item?.scanSource || 'upload_image').trim(),
          operationAt,
          clientFolderId,
          transferFolderId,
          String(item?.notes || '').trim()
        );

        const row = db.prepare('SELECT * FROM id_documents WHERE doc_id = ?').get(docId) as Record<string, any>;
        savedDocs.push(rowToDocument(row, allFolders));
      }

      appendAuditLog({
        actorUser: user,
        actionType: 'upload_doc',
        entityType: transferCode ? 'transfer' : 'client',
        entityId: transferId || clientAccountId,
        entityCode: transferCode || clientName,
        summary: `أرشفة (${savedDocs.length}) مستند وربطها تلقائياً ${transferCode ? `بالحوالة #${transferCode}` : ''} ${clientName ? `والعميل ${clientName}` : ''}`.trim(),
        details: {
          docIds: savedDocs.map((d) => d.docId),
          clientFolderId,
          transferFolderId,
        },
      });

      return res.json({
        ok: true,
        documents: savedDocs,
        clientFolderId,
        transferFolderId,
      });
    } catch (err: any) {
      return res.status(500).json({ ok: false, error: err?.message || 'تعذر حفظ وأرشفة مستندات العملية' });
    }
  });

  // --- Fetch Documents Linked to a Transfer Code ---
  app.get('/api/id-archive/by-transfer/:transferCode', requireAuth, (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    const transferCode = String(req.params.transferCode || '').trim();
    const isAgent = isAgentAuthUser(user);
    if (isAgent) {
      if (!transferCode || !isTransferOwnedByAgent(transferCode, user.linkedAgentId || '', user.linkedAgentName || '')) {
        return res.status(403).json({ ok: false, error: 'ليس لديك صلاحية عرض مستندات هذه الحوالة' });
      }
    } else if (
      user.role !== 'admin' &&
      !user.permissions.canViewSensitiveDocs &&
      !user.permissions.canArchiveDocuments
    ) {
      return res.status(403).json({ ok: false, error: 'ليس لديك صلاحية عرض مستندات الحوالات' });
    }
    if (!transferCode) return res.json({ ok: true, documents: [] });

    const centralFolders = getCentralFoldersSync();
    const db = getDb();
    const rows = db
      .prepare(
        `SELECT * FROM id_documents
         WHERE transfer_code = ? OR transfer_id = ? OR linked_transfer_folder_id = ?
         ORDER BY scanned_at DESC`
      )
      .all(transferCode, transferCode, `trf_${transferCode.replace(/[^a-zA-Z0-9_-]/g, '_')}`) as Record<string, any>[];

    return res.json({
      ok: true,
      documents: rows.map((r) => rowToDocument(r, centralFolders)),
    });
  });

  // --- Fetch Documents Linked to a Client ---
  app.get('/api/id-archive/by-client', requireAuth, (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    if (
      user.role !== 'admin' &&
      !user.permissions.canViewSensitiveDocs &&
      !user.permissions.canArchiveDocuments
    ) {
      return res.status(403).json({ ok: false, error: 'ليس لديك صلاحية عرض مستندات العملاء' });
    }
    const clientId = String(req.query?.clientId || '').trim();
    const clientName = String(req.query?.name || '').trim();
    const idNumber = String(req.query?.idNumber || '').trim();
    const phone = String(req.query?.phone || '').trim();

    const clauses: string[] = [];
    const params: any[] = [];
    if (clientId) {
      clauses.push('client_account_id = ?');
      params.push(clientId);
    }
    if (idNumber) {
      clauses.push('id_number = ?');
      params.push(idNumber);
    }
    if (phone) {
      clauses.push('client_phone = ?');
      params.push(phone);
    }
    if (clientName) {
      clauses.push('full_name LIKE ?');
      params.push(`%${clientName}%`);
    }

    if (clauses.length === 0) return res.json({ ok: true, documents: [] });

    const centralFolders = getCentralFoldersSync();
    const db = getDb();
    const rows = db
      .prepare(
        `SELECT * FROM id_documents
         WHERE ${clauses.join(' OR ')}
         ORDER BY scanned_at DESC
         LIMIT 250`
      )
      .all(...params) as Record<string, any>[];

    return res.json({
      ok: true,
      documents: rows.map((r) => rowToDocument(r, centralFolders)),
    });
  });

  // --- Protected Sensitive Document Deletion (Audit Logged) ---
  app.delete('/api/id-archive/documents/:docId', requireAuth, (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    if (
      user.role !== 'admin' &&
      !hasSectionAction(user, 'archive_documents', 'delete') &&
      !hasSectionAction(user, 'explorer', 'delete') &&
      !user.permissions.canDeleteSensitiveDocs
    ) {
      return res.status(403).json({
        ok: false,
        error: 'حذف المستندات الحساسة محمي ومحصور بالمدير أو من يمتلك صلاحية الحذف الصريحة',
      });
    }

    const docId = String(req.params.docId || '').trim();
    const reason = String(req.body?.reason || req.query?.reason || 'حذف إداري').trim();
    const db = getDb();
    const row = db.prepare('SELECT * FROM id_documents WHERE doc_id = ?').get(docId) as Record<string, any> | undefined;
    if (!row) {
      return res.status(404).json({ ok: false, error: 'الوثيقة غير موجودة' });
    }

    const safeRel = String(row.relative_path || '').replace(/^Archive[\\/]/i, '');
    const resolved = path.resolve(DATED_ARCHIVE_ROOT, safeRel);
    db.prepare('DELETE FROM id_documents WHERE doc_id = ?').run(docId);

    if (resolved.startsWith(DATED_ARCHIVE_ROOT + path.sep) && fs.existsSync(resolved)) {
      try {
        fs.unlinkSync(resolved);
      } catch {}
    }

    appendAuditLog({
      actorUser: user,
      actionType: 'delete_doc',
      entityType: 'document',
      entityId: docId,
      entityCode: String(row.transfer_code || row.id_number || docId),
      summary: `حذف وثيقة: ${row.document_label || docId} (${reason})`,
      details: {
        fullName: row.full_name,
        idNumber: row.id_number,
        transferCode: row.transfer_code,
        reason,
      },
    });

    return res.json({ ok: true });
  });

  // --- Audit Logs Endpoints ---
  app.get('/api/audit-logs', requireAuth, (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    if (user.role !== 'admin' && !hasSectionAction(user, 'audit_logs', 'view') && !user.permissions.canViewAuditLogs) {
      return res.status(403).json({ ok: false, error: 'ليس لديك صلاحية استعراض سجل التدقيق' });
    }
    const q = String(req.query?.q || '').trim().toLowerCase();
    const entityType = String(req.query?.entityType || '').trim();
    const limit = Math.min(500, Math.max(20, Number(req.query?.limit || 200)));

    const clauses: string[] = [];
    const params: any[] = [];
    if (entityType) {
      clauses.push('entity_type = ?');
      params.push(entityType);
    }
    const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    const db = getDb();
    const rows = db
      .prepare(`SELECT * FROM audit_logs ${whereSql} ORDER BY created_at DESC LIMIT ?`)
      .all(...params, limit) as Record<string, any>[];

    const mapped = rows
      .map((r) => {
        let details = {};
        try {
          details = JSON.parse(String(r.details_json || '{}'));
        } catch {}
        return {
          id: String(r.id),
          actorUserId: String(r.actor_user_id),
          actorName: String(r.actor_name),
          actorRole: String(r.actor_role),
          actionType: String(r.action_type),
          entityType: String(r.entity_type),
          entityId: String(r.entity_id),
          entityCode: String(r.entity_code),
          summary: String(r.summary),
          details,
          createdAt: String(r.created_at),
        };
      })
      .filter((item) =>
        !q
          ? true
          : [item.actorName, item.entityCode, item.summary, item.actionType]
              .join(' ')
              .toLowerCase()
              .includes(q)
      );

    return res.json({ ok: true, logs: mapped });
  });

  app.post('/api/audit-logs', requireAuth, (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    appendAuditLog({
      actorUser: user,
      actionType: String(req.body?.actionType || 'event'),
      entityType: String(req.body?.entityType || 'system'),
      entityId: String(req.body?.entityId || ''),
      entityCode: String(req.body?.entityCode || ''),
      summary: String(req.body?.summary || 'عملية نظام'),
      details: typeof req.body?.details === 'object' && req.body.details ? req.body.details : {},
    });
    return res.json({ ok: true });
  });

  // --- Permission-Enforced Document Image Retrieval ---
  app.get('/api/id-archive/documents/:docId/file', requireAuth, (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    const docId = String(req.params.docId || '').trim();
    const db = getDb();
    const row = db
      .prepare('SELECT * FROM id_documents WHERE doc_id = ?')
      .get(docId) as Record<string, any> | undefined;

    if (!row) {
      return res.status(404).json({ ok: false, error: 'الوثيقة غير موجودة' });
    }

    const centralFolders = getCentralFoldersSync();
    const doc = rowToDocument(row, centralFolders);
    const allowedFolders = getEffectiveAllowedFolderIds(user, centralFolders);

    if (isAgentAuthUser(user)) {
      const ownsTransferDoc =
        (doc.transferCode &&
          isTransferOwnedByAgent(doc.transferCode, user.linkedAgentId || '', user.linkedAgentName || '')) ||
        doc.scannedByUserId === user.id;
      if (!ownsTransferDoc) {
        return res.status(403).json({ ok: false, error: 'ليس لديك صلاحية فتح مستندات لا تخص حوالات الوكيل' });
      }
    } else if (user.role !== 'admin') {
      if (
        !hasSectionAction(user, 'archive_documents', 'view') &&
        !hasSectionAction(user, 'explorer', 'view') &&
        !user.permissions.canViewSensitiveDocs &&
        !user.permissions.canArchiveDocuments
      ) {
        return res.status(403).json({ ok: false, error: 'ليس لديك صلاحية فتح المستمسكات الحساسة' });
      }
      const folderAuthorized =
        allowedFolders.includes(doc.fileType) ||
        (doc.linkedClientFolderId && allowedFolders.includes(doc.linkedClientFolderId)) ||
        (doc.linkedTransferFolderId && allowedFolders.includes(doc.linkedTransferFolderId));
      if (!folderAuthorized) {
        return res.status(403).json({ ok: false, error: 'ليس لديك صلاحية فتح وثائق هذا المجلد' });
      }
      const isOwner = doc.scannedByUserId === user.id;
      const canShared = Boolean(
        hasSectionAction(user, 'explorer', 'view') ||
          user.permissions.canSearchSharedArchive ||
          user.permissions.canViewSensitiveDocs
      );
      if (!canShared && !isOwner) {
        return res.status(403).json({ ok: false, error: 'ليس لديك صلاحية فتح وثائق الموظفين الآخرين' });
      }
    }

    const safeRel = doc.relativePath.replace(/^Archive[\\/]/i, '');
    const resolved = path.resolve(DATED_ARCHIVE_ROOT, safeRel);
    if (!resolved.startsWith(DATED_ARCHIVE_ROOT + path.sep)) {
      return res.status(403).json({ ok: false, error: 'مسار غير مصرح به' });
    }
    if (!fs.existsSync(resolved)) {
      return res.status(404).json({ ok: false, error: 'ملف الوثيقة غير موجود في التخزين المركزي' });
    }

    res.setHeader('Content-Type', doc.mimeType || 'image/jpeg');
    res.setHeader('Content-Disposition', `inline; filename="${doc.pdfFilename}"`);
    return res.sendFile(resolved);
  });

  // --- Shared Archive Overview of Dated Folders (Archive/YYYY-MM-DD/) ---
  app.get('/api/id-archive/admin/overview', requireAuth, (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    if (
      user.role !== 'admin' &&
      !hasSectionAction(user, 'explorer', 'view') &&
      !hasSectionAction(user, 'archive_documents', 'view') &&
      !user.permissions.canSearchSharedArchive
    ) {
      return res.status(403).json({ ok: false, error: 'ليس لديك صلاحية استعراض نظرة الأرشيف المؤرخ' });
    }

    const db = getDb();
    const centralFolders = getCentralFoldersSync();
    const allowedFolders = getEffectiveAllowedFolderIds(user, centralFolders);

    if (user.role !== 'admin' && allowedFolders.length === 0) {
      return res.json({
        ok: true,
        todayFolder: getTodayDateFolder(),
        folders: [],
        documents: [],
      });
    }

    const folderFilterSql =
      user.role === 'admin'
        ? ''
        : `WHERE file_type IN (${allowedFolders.map(() => '?').join(', ')})`;
    const folderFilterParams = user.role === 'admin' ? [] : allowedFolders;

    const folderRows = db
      .prepare(
        `SELECT date_folder AS dateFolder,
                COUNT(*) AS totalCount,
                SUM(CASE WHEN file_type = 'transfers' THEN 1 ELSE 0 END) AS transfersCount,
                SUM(CASE WHEN file_type = 'travelers' THEN 1 ELSE 0 END) AS travelersCount
         FROM id_documents
         ${folderFilterSql}
         GROUP BY date_folder
         ORDER BY date_folder DESC`
      )
      .all(...folderFilterParams) as Record<string, any>[];

    const breakdownRows = db
      .prepare(
        `SELECT date_folder AS dateFolder, file_type AS fileType, COUNT(*) AS cnt
         FROM id_documents
         ${folderFilterSql}
         GROUP BY date_folder, file_type`
      )
      .all(...folderFilterParams) as Array<{ dateFolder: string; fileType: string; cnt: number }>;

    const countsMap = new Map<string, Record<string, number>>();
    for (const br of breakdownRows) {
      const df = String(br.dateFolder);
      const existing = countsMap.get(df) || {};
      existing[String(br.fileType)] = Number(br.cnt || 0);
      countsMap.set(df, existing);
    }

    const docRows = db
      .prepare(`SELECT * FROM id_documents ${folderFilterSql} ORDER BY scanned_at DESC LIMIT 300`)
      .all(...folderFilterParams) as Record<string, any>[];

    return res.json({
      ok: true,
      todayFolder: getTodayDateFolder(),
      folders: folderRows.map((f) => {
        const df = String(f.dateFolder);
        return {
          dateFolder: df,
          folderPath: `Archive/${df}/`,
          totalCount: Number(f.totalCount || 0),
          transfersCount: Number(f.transfersCount || 0),
          travelersCount: Number(f.travelersCount || 0),
          folderCounts: countsMap.get(df) || {},
        };
      }),
      documents: docRows.map((r) => rowToDocument(r, centralFolders)),
    });
  });
}
