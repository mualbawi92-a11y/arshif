import { Express, Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { DatabaseSync } from 'node:sqlite';

export type UserRole = 'admin' | 'employee';
export type EmployeeFileType = string;

export interface UserPermissions {
  canAccessTransfers: boolean;
  canAccessTravelers: boolean;
  allowedFolderIds: string[];
  canArchiveBooks: boolean;
  canArchiveDocuments: boolean;
  canScan: boolean;
  canSearchSharedArchive: boolean;
}

export interface AuthUserRecord {
  id: string;
  username: string;
  displayName: string;
  role: UserRole;
  active: boolean;
  permissions: UserPermissions;
  createdAt: string;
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
  `);
  rawDbInstance = db;
  return db;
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

function rowToUser(row: Record<string, any>): AuthUserRecord {
  const allowedFolderIds = parseAllowedFolderIds(row);
  const isAdmin = row.role === 'admin';
  const canAccessTransfers = isAdmin ? true : allowedFolderIds.includes('transfers');
  const canAccessTravelers = isAdmin ? true : allowedFolderIds.includes('travelers');

  const mergedFolderSet = new Set(allowedFolderIds);

  return {
    id: String(row.id),
    username: String(row.username),
    displayName: String(row.display_name),
    role: isAdmin ? 'admin' : 'employee',
    active: Boolean(row.active),
    permissions: {
      canAccessTransfers,
      canAccessTravelers,
      allowedFolderIds: isAdmin
        ? getCentralFoldersSync().map((f) => f.id)
        : Array.from(mergedFolderSet),
      canArchiveBooks: isAdmin ? true : Boolean(row.can_archive_books),
      canArchiveDocuments: isAdmin
        ? true
        : row.can_archive_documents === undefined || row.can_archive_documents === null
        ? true
        : Boolean(row.can_archive_documents),
      canScan: isAdmin ? true : Boolean(row.can_scan),
      canSearchSharedArchive: isAdmin ? true : Boolean(row.can_search_shared_archive),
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

  if (/CHECK\s*\(\s*file_type\s+IN/i.test(createSql)) {
    db.exec(`
      PRAGMA foreign_keys = OFF;
      BEGIN TRANSACTION;
      CREATE TABLE id_documents_new (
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
      INSERT INTO id_documents_new (
        doc_id, file_type, folder_name, full_name, id_number, document_label,
        scanned_by_user_id, scanned_by_name, scanned_at, date_folder,
        pdf_filename, relative_path, page_count
      )
      SELECT
        doc_id,
        file_type,
        CASE
          WHEN folder_name <> '' THEN folder_name
          WHEN file_type = 'transfers' THEN 'الحوالات'
          WHEN file_type = 'travelers' THEN 'المسافرين'
          ELSE file_type
        END,
        full_name,
        id_number,
        document_label,
        scanned_by_user_id,
        scanned_by_name,
        scanned_at,
        date_folder,
        pdf_filename,
        relative_path,
        page_count
      FROM id_documents;
      DROP TABLE id_documents;
      ALTER TABLE id_documents_new RENAME TO id_documents;
      CREATE INDEX IF NOT EXISTS idx_id_docs_user ON id_documents(scanned_by_user_id, scanned_at DESC);
      CREATE INDEX IF NOT EXISTS idx_id_docs_date ON id_documents(date_folder, scanned_at DESC);
      CREATE INDEX IF NOT EXISTS idx_id_docs_type ON id_documents(file_type, scanned_at DESC);
      COMMIT;
      PRAGMA foreign_keys = ON;
    `);
  }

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

export function getEffectiveAllowedFolderIds(
  user: AuthUserRecord,
  allFoldersOverride?: CentralFolderRecord[]
): string[] {
  const allFolders = allFoldersOverride || getCentralFoldersSync();
  if (user.role === 'admin') {
    return allFolders.map((f) => f.id);
  }

  const allowed = new Set<string>(user.permissions.allowedFolderIds || []);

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
  existing?: Record<string, any>
) {
  if (role === 'admin') {
    const allIds = getCentralFoldersSync().map((f) => f.id);
    return {
      canTransfers: 1,
      canTravelers: 1,
      allowedFolderIdsJson: JSON.stringify(Array.from(new Set(allIds))),
      canArchiveBooks: 1,
      canArchiveDocuments: 1,
      canScan: 1,
      canSearch: 1,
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

  const canArchiveBooks =
    typeof perms?.canArchiveBooks === 'boolean'
      ? perms.canArchiveBooks
        ? 1
        : 0
      : existing
      ? Number(existing.can_archive_books || 0)
      : 0;

  const canArchiveDocuments =
    typeof perms?.canArchiveDocuments === 'boolean'
      ? perms.canArchiveDocuments
        ? 1
        : 0
      : existing
      ? existing.can_archive_documents === undefined || existing.can_archive_documents === null
        ? 1
        : Number(existing.can_archive_documents)
      : 1;

  const canScan =
    typeof perms?.canScan === 'boolean'
      ? perms.canScan
        ? 1
        : 0
      : existing
      ? Number(existing.can_scan ?? 1)
      : 1;

  const canSearch =
    typeof perms?.canSearchSharedArchive === 'boolean'
      ? perms.canSearchSharedArchive
        ? 1
        : 0
      : existing
      ? Number(existing.can_search_shared_archive ?? 1)
      : 1;

  return {
    canTransfers,
    canTravelers,
    allowedFolderIdsJson: JSON.stringify(Array.from(folderSet)),
    canArchiveBooks,
    canArchiveDocuments,
    canScan,
    canSearch,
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

  // --- Admin User Management Routes ---
  app.get('/api/users', requireAdmin, (_req: AuthedRequest, res: Response) => {
    const db = getDb();
    const rows = db
      .prepare('SELECT * FROM users ORDER BY role ASC, created_at ASC')
      .all() as Record<string, any>[];
    return res.json({ ok: true, users: rows.map(rowToUser) });
  });

  app.post('/api/users', requireAdmin, (req: AuthedRequest, res: Response) => {
    try {
      const username = String(req.body?.username || '').trim();
      const displayName = String(req.body?.displayName || '').trim() || username;
      const password = String(req.body?.password || '');
      const role: UserRole = req.body?.role === 'admin' ? 'admin' : 'employee';
      const perms = req.body?.permissions || {};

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
      const normalized = normalizeIncomingFolderPermissions(role, perms);

      db.prepare(`
        INSERT INTO users (
          id, username, display_name, role, password_hash,
          can_access_transfers, can_access_travelers, allowed_folder_ids,
          can_archive_books, can_archive_documents, can_scan, can_search_shared_archive,
          active, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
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
        now
      );

      const created = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as Record<string, any>;
      return res.json({ ok: true, user: rowToUser(created) });
    } catch (err: any) {
      return res.status(500).json({ ok: false, error: err?.message || 'تعذر إنشاء المستخدم' });
    }
  });

  app.put('/api/users/:id', requireAdmin, (req: AuthedRequest, res: Response) => {
    try {
      const targetId = String(req.params.id || '');
      const db = getDb();
      const existing = db
        .prepare('SELECT * FROM users WHERE id = ?')
        .get(targetId) as Record<string, any> | undefined;
      if (!existing) {
        return res.status(404).json({ ok: false, error: 'المستخدم غير موجود' });
      }

      const nextDisplayName =
        typeof req.body?.displayName === 'string' && req.body.displayName.trim()
          ? req.body.displayName.trim()
          : existing.display_name;
      const nextRole: UserRole =
        req.body?.role === 'admin' || req.body?.role === 'employee'
          ? req.body.role
          : existing.role;
      const nextActive =
        typeof req.body?.active === 'boolean' ? (req.body.active ? 1 : 0) : existing.active;

      if (targetId === req.authUser?.id && (!nextActive || nextRole !== 'admin')) {
        return res
          .status(400)
          .json({ ok: false, error: 'لا يمكنك تعطيل حسابك أو خفض صلاحيتك كمدير نظام' });
      }

      const normalized = normalizeIncomingFolderPermissions(nextRole, req.body?.permissions, existing);
      const newPassword = typeof req.body?.password === 'string' ? req.body.password : '';
      const nextPassHash = newPassword.length >= 4 ? hashPassword(newPassword) : existing.password_hash;

      db.prepare(`
        UPDATE users
        SET display_name = ?, role = ?, password_hash = ?,
            can_access_transfers = ?, can_access_travelers = ?, allowed_folder_ids = ?,
            can_archive_books = ?, can_archive_documents = ?, can_scan = ?, can_search_shared_archive = ?, active = ?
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
        nextActive,
        targetId
      );

      if (!nextActive) {
        db.prepare('DELETE FROM sessions WHERE user_id = ?').run(targetId);
      }

      const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(targetId) as Record<string, any>;
      return res.json({ ok: true, user: rowToUser(updated) });
    } catch (err: any) {
      return res.status(500).json({ ok: false, error: err?.message || 'تعذر تحديث بيانات المستخدم' });
    }
  });

  app.delete('/api/users/:id', requireAdmin, (req: AuthedRequest, res: Response) => {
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
        if (!user.permissions.canArchiveDocuments) {
          return res.status(403).json({ ok: false, error: 'صلاحية أرشفة المستمسكات غير مفعلة لهذا الحساب' });
        }
        if (!user.permissions.canScan) {
          return res.status(403).json({ ok: false, error: 'ليس لديك صلاحية تنفيذ السكنر والحفظ' });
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
    if (user.role !== 'admin' && !user.permissions.canArchiveDocuments) {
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
    if (user.role !== 'admin' && !user.permissions.canArchiveDocuments) {
      return res.status(403).json({ ok: false, error: 'صلاحية أرشفة المستمسكات غير مفعلة لهذا الحساب' });
    }

    const centralFolders = getCentralFoldersSync();
    const allowedFolders = getEffectiveAllowedFolderIds(user, centralFolders);
    const canSearchAll = user.role === 'admin' || Boolean(user.permissions.canSearchSharedArchive);

    if (user.role !== 'admin' && allowedFolders.length === 0) {
      return res.json({ ok: true, documents: [] });
    }

    const q = String(req.query?.q || '').trim();
    const dateFolder = String(req.query?.dateFolder || '').trim();
    const folderParam = String(req.query?.folderId || req.query?.fileType || '').trim();

    if (user.role !== 'admin' && !q && !dateFolder) {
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
        whereClauses.push(`file_type IN (${permittedInSubtree.map(() => '?').join(', ')})`);
        params.push(...permittedInSubtree);
      } else {
        whereClauses.push(`file_type IN (${allowedFolders.map(() => '?').join(', ')})`);
        params.push(...allowedFolders);
      }
    } else if (folderParam) {
      const subtree = expandFolderSubtree(folderParam);
      whereClauses.push(`file_type IN (${subtree.map(() => '?').join(', ')})`);
      params.push(...subtree);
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
    const filtered = !normQ
      ? mapped.slice(0, 250)
      : mapped
          .filter((doc) => {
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
              ].join(' ')
            );
            const tokens = normQ.split(' ').filter(Boolean);
            return tokens.every((tok) => haystack.includes(tok));
          })
          .slice(0, 250);

    return res.json({ ok: true, documents: filtered });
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

    if (user.role !== 'admin') {
      if (!user.permissions.canArchiveDocuments) {
        return res.status(403).json({ ok: false, error: 'ليس لديك صلاحية فتح المستمسكات' });
      }
      if (!allowedFolders.includes(doc.fileType)) {
        return res.status(403).json({ ok: false, error: 'ليس لديك صلاحية فتح وثائق هذا المجلد' });
      }
      const isOwner = doc.scannedByUserId === user.id;
      const canShared = Boolean(user.permissions.canSearchSharedArchive);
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

  // --- Admin Overview of Shared Dated Folders (Archive/YYYY-MM-DD/) ---
  app.get('/api/id-archive/admin/overview', requireAdmin, (_req: AuthedRequest, res: Response) => {
    const db = getDb();
    const centralFolders = getCentralFoldersSync();

    const folderRows = db
      .prepare(
        `SELECT date_folder AS dateFolder,
                COUNT(*) AS totalCount,
                SUM(CASE WHEN file_type = 'transfers' THEN 1 ELSE 0 END) AS transfersCount,
                SUM(CASE WHEN file_type = 'travelers' THEN 1 ELSE 0 END) AS travelersCount
         FROM id_documents
         GROUP BY date_folder
         ORDER BY date_folder DESC`
      )
      .all() as Record<string, any>[];

    const breakdownRows = db
      .prepare(
        `SELECT date_folder AS dateFolder, file_type AS fileType, COUNT(*) AS cnt
         FROM id_documents
         GROUP BY date_folder, file_type`
      )
      .all() as Array<{ dateFolder: string; fileType: string; cnt: number }>;

    const countsMap = new Map<string, Record<string, number>>();
    for (const br of breakdownRows) {
      const df = String(br.dateFolder);
      const existing = countsMap.get(df) || {};
      existing[String(br.fileType)] = Number(br.cnt || 0);
      countsMap.set(df, existing);
    }

    const docRows = db
      .prepare('SELECT * FROM id_documents ORDER BY scanned_at DESC LIMIT 300')
      .all() as Record<string, any>[];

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
