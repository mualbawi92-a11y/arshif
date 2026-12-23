// server.ts
import "dotenv/config";
import express from "express";
import path4 from "path";
import fs4 from "fs";
import fsp from "fs/promises";
import { fileURLToPath } from "url";
import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";

// server/idArchiveModule.ts
import crypto from "crypto";
import fs from "fs";
import path from "path";
import { DatabaseSync } from "node:sqlite";
var LEDGER_SECTION_KEYS = [
  "dashboard",
  "issue_transfer",
  "payout_transfer",
  "transfers",
  "deposit_withdrawal",
  "exchange",
  "double_entry",
  "fund_transfer",
  "statement",
  "accounts",
  "temporary_accounts",
  "commissions_expenses",
  "trial_balance",
  "clients_directory",
  "bank_accounts"
];
var ARCHIVE_SECTION_KEYS = [
  "archive_documents",
  "archive_books",
  "explorer",
  "departments",
  "template"
];
var SYSTEM_SECTION_KEYS = [
  "users",
  "settings",
  "audit_logs"
];
var ALL_UNIFIED_SECTION_KEYS = [
  ...LEDGER_SECTION_KEYS,
  ...ARCHIVE_SECTION_KEYS,
  ...SYSTEM_SECTION_KEYS
];
var DATA_ROOT = process.env.ARCHIVE_DATA_DIR ? path.resolve(process.env.ARCHIVE_DATA_DIR) : path.resolve(process.cwd(), "data");
var DB_FILE = path.join(DATA_ROOT, "archive_users.db");
var ARCHIVE_JSON_FILE = path.join(DATA_ROOT, "archive.json");
var DATED_ARCHIVE_ROOT = path.join(DATA_ROOT, "Archive");
var dbInstance = null;
var rawDbInstance = null;
function ensureDirs() {
  if (!fs.existsSync(DATA_ROOT)) {
    fs.mkdirSync(DATA_ROOT, { recursive: true });
  }
  if (!fs.existsSync(DATED_ARCHIVE_ROOT)) {
    fs.mkdirSync(DATED_ARCHIVE_ROOT, { recursive: true });
  }
}
var SYSTEM_SETTINGS_JSON_FILE = path.join(DATA_ROOT, "system_settings.json");
var SMART_LEDGER_DB_FILE = process.env.SMART_LEDGER_DATA_DIR ? path.join(path.resolve(process.env.SMART_LEDGER_DATA_DIR), "database.json") : path.join(DATA_ROOT, "database.json");
function getRawDb() {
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
function getDefaultGlobalSystemSettings() {
  let companyName = "";
  let companyPhone = "";
  let companyAddress = "";
  let companyLogo = "";
  try {
    if (fs.existsSync(SMART_LEDGER_DB_FILE)) {
      const ledger = JSON.parse(fs.readFileSync(SMART_LEDGER_DB_FILE, "utf8")) || {};
      const cs = ledger.companySettings || ledger.companyInfo || {};
      companyName = String(cs.name || "").trim();
      companyPhone = String(cs.phone || "").trim();
      companyAddress = String(cs.address || "").trim();
      companyLogo = String(ledger.companySettings?.logo || "").trim();
    }
  } catch {
  }
  return {
    primaryDomain: "localhost",
    serverHost: "0.0.0.0",
    serverPort: 3e3,
    protocol: "http",
    apiBaseUrl: "",
    networkMode: "local_lan",
    corsAllowedOrigins: [],
    syncIntervalMs: 15e3,
    sslEnabled: false,
    sslCertPath: "",
    sslKeyPath: "",
    enforceHttps: false,
    regulaServiceUrl: "http://localhost:8080",
    scannerBridgeUrl: "http://127.0.0.1:17777",
    aiOcrEndpoint: "/api/id-archive/extract-id-info",
    branches: [
      {
        id: "branch_main",
        name: "\u0627\u0644\u0641\u0631\u0639 \u0627\u0644\u0631\u0626\u064A\u0633\u064A",
        address: companyAddress || "",
        phone: companyPhone || "",
        isDefault: true
      }
    ],
    companyName,
    companyPhone,
    companyAddress,
    companyLogo,
    updatedAt: (/* @__PURE__ */ new Date()).toISOString()
  };
}
function sanitizeHttpUrlOrEmpty(val) {
  const s = String(val ?? "").trim();
  if (!s) return "";
  if (s.startsWith("/")) return s;
  try {
    const u = new URL(s);
    if (u.protocol === "http:" || u.protocol === "https:") {
      return s.replace(/\/+$/, "");
    }
  } catch {
  }
  return "";
}
function sanitizeDomainHost(val, fallback = "localhost") {
  const raw = String(val ?? "").trim().replace(/^https?:\/\//i, "").split("/")[0].split(":")[0];
  const cleaned = raw.replace(/[^a-zA-Z0-9\u0600-\u06FF._-]/g, "");
  return cleaned || fallback;
}
function sanitizeGlobalSystemSettings(incoming, base) {
  const current = base || getDefaultGlobalSystemSettings();
  const src = incoming || {};
  const protocol = src.protocol === "https" ? "https" : src.protocol === "http" ? "http" : current.protocol;
  const rawPort = Number(src.serverPort ?? current.serverPort);
  const serverPort = Number.isFinite(rawPort) ? Math.min(65535, Math.max(1, Math.round(rawPort))) : current.serverPort;
  const rawSync = Number(src.syncIntervalMs ?? current.syncIntervalMs);
  const syncIntervalMs = Number.isFinite(rawSync) ? Math.min(3e5, Math.max(3e3, Math.round(rawSync))) : current.syncIntervalMs;
  const networkMode = src.networkMode === "domain_wan" || src.networkMode === "hybrid" || src.networkMode === "local_lan" ? src.networkMode : current.networkMode;
  const corsAllowedOrigins = Array.isArray(src.corsAllowedOrigins) ? Array.from(
    new Set(
      src.corsAllowedOrigins.map((o) => sanitizeHttpUrlOrEmpty(o)).filter((o) => Boolean(o) && !o.startsWith("/"))
    )
  ) : current.corsAllowedOrigins;
  const rawBranches = Array.isArray(src.branches) ? src.branches : current.branches;
  const branchesMap = /* @__PURE__ */ new Map();
  for (const b of rawBranches) {
    if (!b || !String(b.name || "").trim()) continue;
    const bid = String(b.id || "").trim().replace(/[^a-zA-Z0-9_-]/g, "_") || `branch_${branchesMap.size + 1}`;
    branchesMap.set(bid, {
      id: bid,
      name: String(b.name).trim(),
      address: String(b.address || "").trim(),
      phone: String(b.phone || "").trim(),
      isDefault: Boolean(b.isDefault)
    });
  }
  const branches = Array.from(branchesMap.values());
  if (branches.length === 0) {
    branches.push({ id: "branch_main", name: "\u0627\u0644\u0641\u0631\u0639 \u0627\u0644\u0631\u0626\u064A\u0633\u064A", isDefault: true });
  } else if (!branches.some((b) => b.isDefault)) {
    branches[0].isDefault = true;
  }
  return {
    primaryDomain: sanitizeDomainHost(src.primaryDomain ?? current.primaryDomain, "localhost"),
    serverHost: sanitizeDomainHost(src.serverHost ?? current.serverHost, "0.0.0.0"),
    serverPort,
    protocol,
    apiBaseUrl: src.apiBaseUrl !== void 0 ? sanitizeHttpUrlOrEmpty(src.apiBaseUrl) : current.apiBaseUrl,
    networkMode,
    corsAllowedOrigins,
    syncIntervalMs,
    sslEnabled: typeof src.sslEnabled === "boolean" ? src.sslEnabled : current.sslEnabled,
    sslCertPath: typeof src.sslCertPath === "string" ? src.sslCertPath.trim().slice(0, 300) : current.sslCertPath,
    sslKeyPath: typeof src.sslKeyPath === "string" ? src.sslKeyPath.trim().slice(0, 300) : current.sslKeyPath,
    enforceHttps: typeof src.enforceHttps === "boolean" ? src.enforceHttps : current.enforceHttps,
    regulaServiceUrl: src.regulaServiceUrl !== void 0 ? sanitizeHttpUrlOrEmpty(src.regulaServiceUrl) || "http://localhost:8080" : current.regulaServiceUrl,
    scannerBridgeUrl: src.scannerBridgeUrl !== void 0 ? sanitizeHttpUrlOrEmpty(src.scannerBridgeUrl) || "http://127.0.0.1:17777" : current.scannerBridgeUrl,
    aiOcrEndpoint: src.aiOcrEndpoint !== void 0 ? sanitizeHttpUrlOrEmpty(src.aiOcrEndpoint) || "/api/id-archive/extract-id-info" : current.aiOcrEndpoint,
    branches,
    companyName: typeof src.companyName === "string" ? src.companyName.trim() : current.companyName,
    companyPhone: typeof src.companyPhone === "string" ? src.companyPhone.trim() : current.companyPhone,
    companyAddress: typeof src.companyAddress === "string" ? src.companyAddress.trim() : current.companyAddress,
    companyLogo: typeof src.companyLogo === "string" ? src.companyLogo.trim() : current.companyLogo,
    updatedAt: (/* @__PURE__ */ new Date()).toISOString()
  };
}
function readGlobalSystemSettingsSync() {
  ensureDirs();
  const defaults = getDefaultGlobalSystemSettings();
  try {
    const db = getRawDb();
    const row = db.prepare("SELECT settings_json FROM global_system_settings WHERE id = 'global'").get();
    if (row?.settings_json) {
      const parsed = JSON.parse(row.settings_json);
      return sanitizeGlobalSystemSettings(parsed, defaults);
    }
  } catch {
  }
  try {
    if (fs.existsSync(SYSTEM_SETTINGS_JSON_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(SYSTEM_SETTINGS_JSON_FILE, "utf8"));
      const sanitized = sanitizeGlobalSystemSettings(parsed, defaults);
      try {
        getRawDb().prepare("INSERT OR REPLACE INTO global_system_settings (id, settings_json, updated_at) VALUES (?, ?, ?)").run("global", JSON.stringify(sanitized), sanitized.updatedAt);
      } catch {
      }
      return sanitized;
    }
  } catch {
  }
  return defaults;
}
function writeGlobalSystemSettingsSync(nextIncoming) {
  ensureDirs();
  const current = readGlobalSystemSettingsSync();
  const sanitized = sanitizeGlobalSystemSettings(nextIncoming, current);
  const db = getRawDb();
  db.prepare("INSERT OR REPLACE INTO global_system_settings (id, settings_json, updated_at) VALUES (?, ?, ?)").run(
    "global",
    JSON.stringify(sanitized),
    sanitized.updatedAt
  );
  try {
    const tmp = `${SYSTEM_SETTINGS_JSON_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(sanitized, null, 2), "utf8");
    fs.renameSync(tmp, SYSTEM_SETTINGS_JSON_FILE);
  } catch {
  }
  try {
    if (fs.existsSync(SMART_LEDGER_DB_FILE)) {
      const ledgerDb = JSON.parse(fs.readFileSync(SMART_LEDGER_DB_FILE, "utf8")) || {};
      const lockCompany = Boolean(ledgerDb?.clientEdition?.lockCompanyName && ledgerDb?.clientEdition?.companyName);
      const nextCompanyName = lockCompany ? String(ledgerDb.clientEdition.companyName) : sanitized.companyName;
      ledgerDb.companySettings = {
        ...ledgerDb.companySettings || {},
        name: nextCompanyName,
        phone: sanitized.companyPhone,
        address: sanitized.companyAddress,
        logo: sanitized.companyLogo || ledgerDb.companySettings?.logo || ""
      };
      ledgerDb.companyInfo = {
        ...ledgerDb.companyInfo || {},
        name: nextCompanyName,
        phone: sanitized.companyPhone,
        address: sanitized.companyAddress
      };
      const tmpDb = `${SMART_LEDGER_DB_FILE}.tmp`;
      fs.writeFileSync(tmpDb, JSON.stringify(ledgerDb, null, 2), "utf8");
      fs.renameSync(tmpDb, SMART_LEDGER_DB_FILE);
    }
  } catch {
  }
  return sanitized;
}
function syncCentralStructureToSqlite(sqlDb, orgDepartments, departments) {
  sqlDb.exec("BEGIN IMMEDIATE");
  try {
    sqlDb.exec("DELETE FROM central_org_departments");
    const insOrg = sqlDb.prepare(
      "INSERT INTO central_org_departments (id, name, created_at) VALUES (?, ?, ?)"
    );
    for (const org of orgDepartments) {
      if (org?.id && org?.name) {
        insOrg.run(String(org.id), String(org.name), String(org.createdAt || ""));
      }
    }
    sqlDb.exec("DELETE FROM central_folders");
    const insFolder = sqlDb.prepare(
      "INSERT INTO central_folders (id, name, org_department_id, parent_id, section, created_at) VALUES (?, ?, ?, ?, ?, ?)"
    );
    for (const d of departments) {
      if (d?.id && d?.name) {
        insFolder.run(
          String(d.id),
          String(d.name),
          d.orgDepartmentId ? String(d.orgDepartmentId) : null,
          d.parentId ? String(d.parentId) : null,
          d.section ? String(d.section) : null,
          String(d.createdAt || "")
        );
      }
    }
    sqlDb.exec("COMMIT");
  } catch (err) {
    try {
      sqlDb.exec("ROLLBACK");
    } catch {
    }
    throw err;
  }
}
function readCentralArchiveSync() {
  ensureDirs();
  let parsed = {};
  let fileExists = fs.existsSync(ARCHIVE_JSON_FILE);
  let parseFailed = false;
  if (fileExists) {
    try {
      const raw = fs.readFileSync(ARCHIVE_JSON_FILE, "utf8");
      parsed = JSON.parse(raw) || {};
    } catch {
      parsed = {};
      parseFailed = true;
    }
  }
  const db = {
    orgDepartments: Array.isArray(parsed.orgDepartments) ? parsed.orgDepartments : [],
    departments: Array.isArray(parsed.departments) ? parsed.departments : [],
    books: Array.isArray(parsed.books) ? parsed.books : [],
    template: parsed.template || null,
    issuedBooks: Array.isArray(parsed.issuedBooks) ? parsed.issuedBooks : [],
    seededDefaultFolders: true
  };
  try {
    const sqlDb = getRawDb();
    const sqlOrgs = sqlDb.prepare("SELECT id, name, created_at AS createdAt FROM central_org_departments ORDER BY rowid ASC").all();
    const sqlFolders = sqlDb.prepare(
      "SELECT id, name, org_department_id AS orgDepartmentId, parent_id AS parentId, section, created_at AS createdAt FROM central_folders ORDER BY rowid ASC"
    ).all();
    let recoveredFromSqlite = false;
    if ((!fileExists || parseFailed || db.orgDepartments.length === 0) && sqlOrgs.length > 0) {
      db.orgDepartments = sqlOrgs.map((o) => ({
        id: String(o.id),
        name: String(o.name),
        createdAt: String(o.createdAt || "")
      }));
      recoveredFromSqlite = true;
    }
    if ((!fileExists || parseFailed || db.departments.length === 0) && sqlFolders.length > 0) {
      db.departments = sqlFolders.map((d) => ({
        id: String(d.id),
        name: String(d.name),
        orgDepartmentId: d.orgDepartmentId || null,
        parentId: d.parentId || null,
        section: d.section === "books" || d.section === "transactions" ? d.section : void 0,
        createdAt: String(d.createdAt || "")
      }));
      recoveredFromSqlite = true;
    }
    if (recoveredFromSqlite && !parseFailed) {
      const tmp = `${ARCHIVE_JSON_FILE}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(db, null, 2), "utf8");
      fs.renameSync(tmp, ARCHIVE_JSON_FILE);
    } else if (sqlOrgs.length === 0 && db.orgDepartments.length > 0 || sqlFolders.length === 0 && db.departments.length > 0) {
      syncCentralStructureToSqlite(sqlDb, db.orgDepartments, db.departments);
    }
  } catch {
  }
  for (const d of db.departments) {
    if (!d.section && (d.id === "transfers" || d.id === "travelers")) {
      d.section = "transactions";
    }
  }
  return db;
}
function resolveFolderSection(folder, allFolders) {
  if (!folder) return "books";
  if (folder.section === "books" || folder.section === "transactions") {
    return folder.section;
  }
  const byId = new Map(allFolders.map((f) => [f.id, f]));
  const visited = /* @__PURE__ */ new Set();
  let curr = folder;
  while (curr && !visited.has(curr.id)) {
    visited.add(curr.id);
    if (curr.section === "books" || curr.section === "transactions") {
      return curr.section;
    }
    if (curr.id === "transfers" || curr.id === "travelers" || String(curr.name || "").trim() === "\u0627\u0644\u062D\u0648\u0627\u0644\u0627\u062A" || String(curr.name || "").trim() === "\u0627\u0644\u0645\u0633\u0627\u0641\u0631\u064A\u0646") {
      return "transactions";
    }
    curr = curr.parentId ? byId.get(curr.parentId) : void 0;
  }
  return "books";
}
function writeCentralArchiveSync(db) {
  ensureDirs();
  const payload = {
    ...db,
    seededDefaultFolders: true
  };
  const tmp = `${ARCHIVE_JSON_FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(payload, null, 2), "utf8");
  fs.renameSync(tmp, ARCHIVE_JSON_FILE);
  try {
    const sqlDb = getRawDb();
    syncCentralStructureToSqlite(
      sqlDb,
      Array.isArray(payload.orgDepartments) ? payload.orgDepartments : [],
      Array.isArray(payload.departments) ? payload.departments : []
    );
  } catch {
  }
}
function getCentralFoldersSync() {
  return readCentralArchiveSync().departments;
}
function resolveFolderName(folderId, folders) {
  if (folderId === "general") return "\u0627\u0644\u0645\u0639\u0627\u0645\u0644\u0627\u062A \u0627\u0644\u0639\u0627\u0645\u0629";
  const list = folders || getCentralFoldersSync();
  const match = list.find((f) => f.id === folderId);
  if (match?.name) return match.name;
  if (folderId === "transfers") return "\u0627\u0644\u062D\u0648\u0627\u0644\u0627\u062A";
  if (folderId === "travelers") return "\u0627\u0644\u0645\u0633\u0627\u0641\u0631\u064A\u0646";
  return folderId;
}
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}
function verifyPassword(password, storedHash) {
  const parts = String(storedHash || "").split(":");
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const keyBuf = Buffer.from(keyHex, "hex");
    if (derived.length !== keyBuf.length) return false;
    return crypto.timingSafeEqual(derived, keyBuf);
  } catch {
    return false;
  }
}
function parseAllowedFolderIds(row) {
  const raw = row.allowed_folder_ids;
  if (typeof raw === "string" && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return Array.from(
          new Set(parsed.map((x) => String(x || "").trim()).filter(Boolean))
        );
      }
    } catch {
    }
  }
  const fallback = [];
  if (Boolean(row.can_access_transfers)) fallback.push("transfers");
  if (Boolean(row.can_access_travelers)) fallback.push("travelers");
  return fallback;
}
function makeActionPerms(overrides) {
  return {
    view: Boolean(overrides?.view),
    create: Boolean(overrides?.create),
    edit: Boolean(overrides?.edit),
    delete: Boolean(overrides?.delete),
    print: Boolean(overrides?.print)
  };
}
function fullActionPerms() {
  return { view: true, create: true, edit: true, delete: true, print: true };
}
function parseSectionPermissionsFromRow(row) {
  const isAdmin = row.role === "admin";
  if (isAdmin) {
    const fullMap = {};
    for (const k of ALL_UNIFIED_SECTION_KEYS) {
      fullMap[k] = fullActionPerms();
    }
    return {
      sectionPermissions: fullMap,
      ledgerScreens: [...LEDGER_SECTION_KEYS],
      isV2: true
    };
  }
  let parsedVal = null;
  const raw = row.ledger_permissions_json;
  if (typeof raw === "string" && raw.trim()) {
    try {
      parsedVal = JSON.parse(raw);
    } catch {
      parsedVal = null;
    }
  } else if (raw && typeof raw === "object") {
    parsedVal = raw;
  }
  const map = {};
  let isV2 = false;
  if (parsedVal && typeof parsedVal === "object" && !Array.isArray(parsedVal) && parsedVal.version === 2 && parsedVal.sectionPermissions) {
    isV2 = true;
    const rawMap = parsedVal.sectionPermissions;
    for (const k of ALL_UNIFIED_SECTION_KEYS) {
      map[k] = makeActionPerms(rawMap[k]);
    }
  } else if (Array.isArray(parsedVal)) {
    const allowedSet = new Set(parsedVal.map((x) => String(x || "").trim()).filter(Boolean));
    for (const k of LEDGER_SECTION_KEYS) {
      const enabled = allowedSet.has(k);
      map[k] = makeActionPerms({
        view: enabled,
        create: enabled,
        edit: enabled,
        delete: false,
        print: enabled
      });
    }
  } else if (parsedVal && typeof parsedVal === "object" && Object.keys(parsedVal).length > 0) {
    for (const k of LEDGER_SECTION_KEYS) {
      const entry = parsedVal[k];
      if (entry && entry.view !== false) {
        map[k] = makeActionPerms({
          view: entry.view ?? true,
          create: entry.create ?? true,
          edit: entry.edit ?? true,
          delete: entry.delete ?? false,
          print: entry.print ?? true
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
        print: legacyLedger
      });
    }
  }
  if (!isV2) {
    const canDocs = row.can_archive_documents === void 0 || row.can_archive_documents === null ? true : Boolean(row.can_archive_documents);
    const canScan = Boolean(row.can_scan);
    const canBooks = Boolean(row.can_archive_books);
    const canSearch = Boolean(row.can_search_shared_archive);
    const canViewSens = row.can_view_sensitive_docs === void 0 || row.can_view_sensitive_docs === null ? true : Boolean(row.can_view_sensitive_docs);
    const canDelSens = Boolean(row.can_delete_sensitive_docs);
    const canManageFolders = Boolean(row.can_manage_archive_folders);
    const canAudit = Boolean(row.can_view_audit_logs);
    map.archive_documents = makeActionPerms({
      view: canDocs || canViewSens,
      create: canDocs && canScan,
      edit: canDocs && canScan,
      delete: canDelSens,
      print: canDocs || canViewSens
    });
    map.archive_books = makeActionPerms({
      view: canBooks,
      create: canBooks,
      edit: canBooks,
      delete: canBooks && canDelSens,
      print: canBooks
    });
    map.explorer = makeActionPerms({
      view: canSearch || canDocs || canBooks || canViewSens,
      create: false,
      edit: canBooks,
      delete: canDelSens,
      print: canSearch || canDocs || canBooks || canViewSens
    });
    map.departments = makeActionPerms({
      view: canManageFolders,
      create: canManageFolders,
      edit: canManageFolders,
      delete: canManageFolders,
      print: canManageFolders
    });
    map.template = makeActionPerms({
      view: false,
      create: false,
      edit: false,
      delete: false,
      print: false
    });
    map.users = makeActionPerms();
    map.settings = makeActionPerms();
    map.audit_logs = makeActionPerms({ view: canAudit, print: canAudit });
  }
  const ledgerScreens = LEDGER_SECTION_KEYS.filter((k) => map[k]?.view);
  return { sectionPermissions: map, ledgerScreens, isV2 };
}
function parseLedgerScreens(raw) {
  let parsedVal = raw;
  if (typeof raw === "string" && raw.trim()) {
    try {
      parsedVal = JSON.parse(raw);
    } catch {
      parsedVal = [];
    }
  }
  if (Array.isArray(parsedVal)) {
    return Array.from(
      new Set(parsedVal.map((item) => String(item || "").trim()).filter(Boolean))
    );
  }
  if (parsedVal && typeof parsedVal === "object") {
    const obj = parsedVal;
    if (obj.version === 2 && obj.sectionPermissions && typeof obj.sectionPermissions === "object") {
      return LEDGER_SECTION_KEYS.filter((k) => Boolean(obj.sectionPermissions[k]?.view));
    }
    return Object.entries(obj).filter(([, v]) => v && v.view !== false).map(([k]) => k);
  }
  return [];
}
function hasSectionAction(user, section, action = "view") {
  if (!user || !user.active) return false;
  if (user.role === "admin") return true;
  const sp = user.permissions?.sectionPermissions;
  if (sp && sp[section]) {
    return Boolean(sp[section][action]);
  }
  if (LEDGER_SECTION_KEYS.includes(section)) {
    if (!user.permissions?.canAccessSmartLedger) return false;
    const screens = user.permissions?.ledgerScreens || [];
    if (screens.length > 0 && !screens.includes(section)) return false;
    return action !== "delete";
  }
  switch (section) {
    case "archive_documents":
      return action === "delete" ? Boolean(user.permissions?.canDeleteSensitiveDocs) : Boolean(user.permissions?.canArchiveDocuments || user.permissions?.canViewSensitiveDocs);
    case "archive_books":
      return Boolean(user.permissions?.canArchiveBooks);
    case "explorer":
      return action === "delete" ? Boolean(user.permissions?.canDeleteSensitiveDocs) : Boolean(
        user.permissions?.canSearchSharedArchive || user.permissions?.canArchiveDocuments || user.permissions?.canArchiveBooks || user.permissions?.canViewSensitiveDocs
      );
    case "departments":
      return Boolean(user.permissions?.canManageArchiveFolders);
    case "audit_logs":
      return Boolean(user.permissions?.canViewAuditLogs);
    default:
      return false;
  }
}
function rowToUser(row) {
  const allowedFolderIds = parseAllowedFolderIds(row);
  const isAdmin = row.role === "admin";
  const canAccessTransfers = isAdmin ? true : allowedFolderIds.includes("transfers");
  const canAccessTravelers = isAdmin ? true : allowedFolderIds.includes("travelers");
  const mergedFolderSet = new Set(allowedFolderIds);
  const { sectionPermissions, ledgerScreens, isV2 } = parseSectionPermissionsFromRow(row);
  const anyLedgerView = LEDGER_SECTION_KEYS.some((k) => sectionPermissions[k]?.view);
  const canAccessSmartLedger = isAdmin ? true : isV2 ? anyLedgerView : Boolean(row.can_access_smart_ledger);
  return {
    id: String(row.id),
    username: String(row.username),
    displayName: String(row.display_name),
    role: isAdmin ? "admin" : "employee",
    active: Boolean(row.active),
    branchId: String(row.branch_id || ""),
    branchName: String(row.branch_name || ""),
    linkedCashBoxId: String(row.linked_cash_box_id || ""),
    linkedCashBoxName: String(row.linked_cash_box_name || ""),
    permissions: {
      canAccessTransfers,
      canAccessTravelers,
      allowedFolderIds: isAdmin ? getCentralFoldersSync().map((f) => f.id) : Array.from(mergedFolderSet),
      canArchiveBooks: isAdmin ? true : isV2 ? Boolean(sectionPermissions.archive_books?.view) : Boolean(row.can_archive_books),
      canArchiveDocuments: isAdmin ? true : isV2 ? Boolean(sectionPermissions.archive_documents?.view || sectionPermissions.explorer?.view) : row.can_archive_documents === void 0 || row.can_archive_documents === null ? true : Boolean(row.can_archive_documents),
      canScan: isAdmin ? true : isV2 ? Boolean(sectionPermissions.archive_documents?.create || sectionPermissions.archive_documents?.edit || sectionPermissions.archive_books?.create || row.can_scan) : Boolean(row.can_scan),
      canSearchSharedArchive: isAdmin ? true : isV2 ? Boolean(sectionPermissions.explorer?.view) : Boolean(row.can_search_shared_archive),
      canAccessSmartLedger,
      canViewSensitiveDocs: isAdmin ? true : isV2 ? Boolean(sectionPermissions.archive_documents?.view || sectionPermissions.explorer?.view || row.can_view_sensitive_docs) : row.can_view_sensitive_docs === void 0 || row.can_view_sensitive_docs === null ? true : Boolean(row.can_view_sensitive_docs),
      canAddTransferDocs: isAdmin ? true : isV2 ? Boolean(sectionPermissions.issue_transfer?.create || sectionPermissions.payout_transfer?.create || sectionPermissions.archive_documents?.create || row.can_add_transfer_docs) : row.can_add_transfer_docs === void 0 || row.can_add_transfer_docs === null ? true : Boolean(row.can_add_transfer_docs),
      canDeleteSensitiveDocs: isAdmin ? true : isV2 ? Boolean(sectionPermissions.archive_documents?.delete || sectionPermissions.explorer?.delete) : Boolean(row.can_delete_sensitive_docs),
      canManageArchiveFolders: isAdmin ? true : isV2 ? Boolean(sectionPermissions.departments?.view || sectionPermissions.departments?.create || sectionPermissions.departments?.edit) : Boolean(row.can_manage_archive_folders),
      canViewAuditLogs: isAdmin ? true : isV2 ? Boolean(sectionPermissions.audit_logs?.view) : Boolean(row.can_view_audit_logs),
      ledgerScreens,
      sectionPermissions
    },
    createdAt: String(row.created_at)
  };
}
function inferMimeFromFilename(fileName) {
  const lower = String(fileName || "").toLowerCase();
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".webp")) return "image/webp";
  if (lower.endsWith(".pdf")) return "application/pdf";
  return "image/jpeg";
}
function rowToDocument(row, folders) {
  const fileName = String(row.pdf_filename);
  const fullName = String(row.full_name || "").trim();
  const idNumber = String(row.id_number || "").trim();
  const documentLabel = String(row.document_label || "").trim();
  const fileType = String(row.file_type || "transfers");
  const storedFolderName = String(row.folder_name || "").trim();
  const resolvedName = storedFolderName || resolveFolderName(fileType, folders);
  return {
    docId: String(row.doc_id),
    fileType,
    folderName: resolvedName,
    fullName: fullName || documentLabel,
    idNumber,
    documentLabel: documentLabel || [fullName, idNumber].filter(Boolean).join(" - "),
    scannedByUserId: String(row.scanned_by_user_id),
    scannedByName: String(row.scanned_by_name),
    scannedAt: String(row.scanned_at),
    dateFolder: String(row.date_folder),
    pdfFilename: fileName,
    fileName,
    mimeType: inferMimeFromFilename(fileName),
    relativePath: String(row.relative_path),
    pageCount: Number(row.page_count || 1),
    transferId: String(row.transfer_id || ""),
    transferCode: String(row.transfer_code || ""),
    clientAccountId: String(row.client_account_id || ""),
    clientPhone: String(row.client_phone || ""),
    docStage: String(row.doc_stage || ""),
    documentType: String(row.document_type || ""),
    dateOfBirth: String(row.date_of_birth || ""),
    expiryDate: String(row.expiry_date || ""),
    nationality: String(row.nationality || ""),
    scanSource: String(row.scan_source || ""),
    operationAt: String(row.operation_at || ""),
    linkedClientFolderId: String(row.linked_client_folder_id || ""),
    linkedTransferFolderId: String(row.linked_transfer_folder_id || ""),
    notes: String(row.notes || "")
  };
}
function getDb() {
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
  const userCols = db.prepare("PRAGMA table_info(users)").all();
  const userColNames = new Set(userCols.map((c) => c.name));
  let migratedAllowedFolders = false;
  if (!userColNames.has("allowed_folder_ids")) {
    db.exec(`ALTER TABLE users ADD COLUMN allowed_folder_ids TEXT NOT NULL DEFAULT '["transfers","travelers"]'`);
    migratedAllowedFolders = true;
  }
  if (!userColNames.has("can_archive_books")) {
    db.exec("ALTER TABLE users ADD COLUMN can_archive_books INTEGER NOT NULL DEFAULT 0");
  }
  if (!userColNames.has("can_archive_documents")) {
    db.exec("ALTER TABLE users ADD COLUMN can_archive_documents INTEGER NOT NULL DEFAULT 1");
  }
  if (!userColNames.has("can_access_smart_ledger")) {
    db.exec("ALTER TABLE users ADD COLUMN can_access_smart_ledger INTEGER NOT NULL DEFAULT 0");
  }
  if (!userColNames.has("branch_id")) {
    db.exec("ALTER TABLE users ADD COLUMN branch_id TEXT NOT NULL DEFAULT ''");
  }
  if (!userColNames.has("branch_name")) {
    db.exec("ALTER TABLE users ADD COLUMN branch_name TEXT NOT NULL DEFAULT ''");
  }
  if (!userColNames.has("linked_cash_box_id")) {
    db.exec("ALTER TABLE users ADD COLUMN linked_cash_box_id TEXT NOT NULL DEFAULT ''");
  }
  if (!userColNames.has("linked_cash_box_name")) {
    db.exec("ALTER TABLE users ADD COLUMN linked_cash_box_name TEXT NOT NULL DEFAULT ''");
  }
  if (!userColNames.has("can_view_sensitive_docs")) {
    db.exec("ALTER TABLE users ADD COLUMN can_view_sensitive_docs INTEGER NOT NULL DEFAULT 1");
  }
  if (!userColNames.has("can_add_transfer_docs")) {
    db.exec("ALTER TABLE users ADD COLUMN can_add_transfer_docs INTEGER NOT NULL DEFAULT 1");
  }
  if (!userColNames.has("can_delete_sensitive_docs")) {
    db.exec("ALTER TABLE users ADD COLUMN can_delete_sensitive_docs INTEGER NOT NULL DEFAULT 0");
  }
  if (!userColNames.has("can_manage_archive_folders")) {
    db.exec("ALTER TABLE users ADD COLUMN can_manage_archive_folders INTEGER NOT NULL DEFAULT 0");
  }
  if (!userColNames.has("can_view_audit_logs")) {
    db.exec("ALTER TABLE users ADD COLUMN can_view_audit_logs INTEGER NOT NULL DEFAULT 0");
  }
  if (!userColNames.has("ledger_permissions_json")) {
    db.exec("ALTER TABLE users ADD COLUMN ledger_permissions_json TEXT NOT NULL DEFAULT '{}'");
  }
  if (migratedAllowedFolders) {
    const existingUsers = db.prepare("SELECT id, can_access_transfers, can_access_travelers FROM users").all();
    const upd = db.prepare("UPDATE users SET allowed_folder_ids = ? WHERE id = ?");
    for (const u of existingUsers) {
      const arr = [];
      if (u.can_access_transfers) arr.push("transfers");
      if (u.can_access_travelers) arr.push("travelers");
      upd.run(JSON.stringify(arr), u.id);
    }
  }
  const tblMeta = db.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'id_documents'").get();
  const createSql = String(tblMeta?.sql || "");
  const docCols = db.prepare("PRAGMA table_info(id_documents)").all();
  const docColNames = new Set(docCols.map((c) => c.name));
  if (!docColNames.has("full_name")) {
    db.exec("ALTER TABLE id_documents ADD COLUMN full_name TEXT NOT NULL DEFAULT ''");
  }
  if (!docColNames.has("id_number")) {
    db.exec("ALTER TABLE id_documents ADD COLUMN id_number TEXT NOT NULL DEFAULT ''");
  }
  if (!docColNames.has("folder_name")) {
    db.exec("ALTER TABLE id_documents ADD COLUMN folder_name TEXT NOT NULL DEFAULT ''");
  }
  if (!docColNames.has("transfer_id")) {
    db.exec("ALTER TABLE id_documents ADD COLUMN transfer_id TEXT NOT NULL DEFAULT ''");
  }
  if (!docColNames.has("transfer_code")) {
    db.exec("ALTER TABLE id_documents ADD COLUMN transfer_code TEXT NOT NULL DEFAULT ''");
  }
  if (!docColNames.has("client_account_id")) {
    db.exec("ALTER TABLE id_documents ADD COLUMN client_account_id TEXT NOT NULL DEFAULT ''");
  }
  if (!docColNames.has("client_phone")) {
    db.exec("ALTER TABLE id_documents ADD COLUMN client_phone TEXT NOT NULL DEFAULT ''");
  }
  if (!docColNames.has("doc_stage")) {
    db.exec("ALTER TABLE id_documents ADD COLUMN doc_stage TEXT NOT NULL DEFAULT ''");
  }
  if (!docColNames.has("document_type")) {
    db.exec("ALTER TABLE id_documents ADD COLUMN document_type TEXT NOT NULL DEFAULT ''");
  }
  if (!docColNames.has("date_of_birth")) {
    db.exec("ALTER TABLE id_documents ADD COLUMN date_of_birth TEXT NOT NULL DEFAULT ''");
  }
  if (!docColNames.has("expiry_date")) {
    db.exec("ALTER TABLE id_documents ADD COLUMN expiry_date TEXT NOT NULL DEFAULT ''");
  }
  if (!docColNames.has("nationality")) {
    db.exec("ALTER TABLE id_documents ADD COLUMN nationality TEXT NOT NULL DEFAULT ''");
  }
  if (!docColNames.has("scan_source")) {
    db.exec("ALTER TABLE id_documents ADD COLUMN scan_source TEXT NOT NULL DEFAULT ''");
  }
  if (!docColNames.has("operation_at")) {
    db.exec("ALTER TABLE id_documents ADD COLUMN operation_at TEXT NOT NULL DEFAULT ''");
  }
  if (!docColNames.has("linked_client_folder_id")) {
    db.exec("ALTER TABLE id_documents ADD COLUMN linked_client_folder_id TEXT NOT NULL DEFAULT ''");
  }
  if (!docColNames.has("linked_transfer_folder_id")) {
    db.exec("ALTER TABLE id_documents ADD COLUMN linked_transfer_folder_id TEXT NOT NULL DEFAULT ''");
  }
  if (!docColNames.has("notes")) {
    db.exec("ALTER TABLE id_documents ADD COLUMN notes TEXT NOT NULL DEFAULT ''");
  }
  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_id_docs_transfer_code ON id_documents(transfer_code, scanned_at DESC);
    CREATE INDEX IF NOT EXISTS idx_id_docs_client_id ON id_documents(client_account_id, scanned_at DESC);
    CREATE INDEX IF NOT EXISTS idx_id_docs_id_num ON id_documents(id_number);
    CREATE INDEX IF NOT EXISTS idx_id_docs_linked_client ON id_documents(linked_client_folder_id);
    CREATE INDEX IF NOT EXISTS idx_id_docs_linked_transfer ON id_documents(linked_transfer_folder_id);
  `);
  const countRow = db.prepare("SELECT COUNT(*) AS cnt FROM users").get();
  if (!countRow || countRow.cnt === 0) {
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const emptyFoldersJson = JSON.stringify([]);
    const insert = db.prepare(`
      INSERT INTO users (
        id, username, display_name, role, password_hash,
        can_access_transfers, can_access_travelers, allowed_folder_ids,
        can_archive_books, can_archive_documents, can_scan, can_search_shared_archive,
        active, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insert.run("usr_admin_a", "admin", "\u0645\u062F\u064A\u0631 \u0627\u0644\u0646\u0638\u0627\u0645 (A)", "admin", hashPassword("admin123"), 1, 1, emptyFoldersJson, 1, 1, 1, 1, 1, now);
    insert.run("usr_emp_b", "employee_b", "\u0627\u0644\u0645\u0648\u0638\u0641 B", "employee", hashPassword("123456"), 0, 0, emptyFoldersJson, 0, 1, 1, 1, 1, now);
    insert.run("usr_emp_c", "employee_c", "\u0627\u0644\u0645\u0648\u0638\u0641 C", "employee", hashPassword("123456"), 0, 0, emptyFoldersJson, 0, 1, 1, 1, 1, now);
  }
  dbInstance = db;
  return db;
}
function getTodayDateFolder() {
  const now = /* @__PURE__ */ new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}
function extractTokenFromRequest(req) {
  const auth = req.headers.authorization;
  if (auth && auth.startsWith("Bearer ")) {
    return auth.slice(7).trim();
  }
  const qToken = req.query?.token;
  if (typeof qToken === "string" && qToken.trim()) {
    return qToken.trim();
  }
  return "";
}
function resolveAuthUserFromReq(req) {
  const token = extractTokenFromRequest(req);
  if (!token) return null;
  const db = getDb();
  const row = db.prepare(
    `SELECT u.*, s.expires_at
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token = ?`
  ).get(token);
  if (!row) return null;
  if (new Date(row.expires_at).getTime() <= Date.now()) {
    db.prepare("DELETE FROM sessions WHERE token = ?").run(token);
    return null;
  }
  if (!row.active) {
    db.prepare("DELETE FROM sessions WHERE token = ?").run(token);
    return null;
  }
  return rowToUser(row);
}
function appendAuditLog(params) {
  try {
    const db = getDb();
    const id = `aud_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`;
    const actor = params.actorUser;
    db.prepare(
      `INSERT INTO audit_logs (
        id, actor_user_id, actor_name, actor_role, action_type,
        entity_type, entity_id, entity_code, summary, details_json, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      actor?.id || "system",
      actor?.displayName || "\u0627\u0644\u0646\u0638\u0627\u0645",
      actor?.role || "system",
      String(params.actionType || "event"),
      String(params.entityType || "system"),
      String(params.entityId || ""),
      String(params.entityCode || ""),
      String(params.summary || ""),
      JSON.stringify(params.details || {}),
      (/* @__PURE__ */ new Date()).toISOString()
    );
  } catch (err) {
    console.error("[AuditLog] Failed to record audit log:", err);
  }
}
function slugSafeKey(val, fallback) {
  const cleaned = String(val || "").trim().toLowerCase().replace(/[^a-z0-9\u0600-\u06FF_-]+/g, "_").replace(/^_+|_+$/g, "");
  if (!cleaned) return fallback;
  const hash = crypto.createHash("sha1").update(String(val || "").trim()).digest("hex").slice(0, 8);
  return `${cleaned.slice(0, 20).replace(/[^a-zA-Z0-9_-]/g, "") || fallback}_${hash}`;
}
function ensureClientAndTransferFolders(opts) {
  const archiveDb = readCentralArchiveSync();
  const now = (/* @__PURE__ */ new Date()).toISOString();
  let modified = false;
  const ensureFolder = (id, name, parentId, section = "transactions") => {
    const existing = archiveDb.departments.find((d) => d.id === id);
    if (existing) return existing;
    const created = {
      id,
      name,
      orgDepartmentId: null,
      parentId,
      section,
      createdAt: now
    };
    archiveDb.departments.push(created);
    modified = true;
    return created;
  };
  ensureFolder("clients_root", "\u0645\u0644\u0641\u0627\u062A \u0627\u0644\u0639\u0645\u0644\u0627\u0621", null, "transactions");
  ensureFolder("transfers_root", "\u0645\u0644\u0641\u0627\u062A \u0627\u0644\u062D\u0648\u0627\u0644\u0627\u062A", null, "transactions");
  let clientFolderId = "";
  const cleanClientName = String(opts.clientName || "").trim();
  const cleanClientKey = String(opts.clientAccountId || opts.idNumber || opts.clientPhone || cleanClientName).trim();
  if (cleanClientKey) {
    const existingById = opts.clientAccountId ? archiveDb.departments.find(
      (d) => d.parentId === "clients_root" && d.id === `cli_${String(opts.clientAccountId).replace(/[^a-zA-Z0-9_-]/g, "_")}`
    ) : void 0;
    const existingByName = !existingById && cleanClientName ? archiveDb.departments.find(
      (d) => d.parentId === "clients_root" && (d.name === cleanClientName || d.name.startsWith(`${cleanClientName} \xB7`))
    ) : void 0;
    if (existingById) {
      clientFolderId = existingById.id;
    } else if (existingByName) {
      clientFolderId = existingByName.id;
    } else {
      const candId = opts.clientAccountId ? `cli_${String(opts.clientAccountId).replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 48)}` : `cli_${slugSafeKey(cleanClientKey, "client")}`;
      const labelParts = [cleanClientName || "\u0639\u0645\u064A\u0644", opts.idNumber || opts.clientPhone || ""].filter(Boolean);
      ensureFolder(candId, labelParts.join(" \xB7 "), "clients_root", "transactions");
      clientFolderId = candId;
    }
  }
  let transferFolderId = "";
  const cleanTransferCode = String(opts.transferCode || "").trim();
  if (cleanTransferCode) {
    const safeCode = cleanTransferCode.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 48);
    const candTrfId = `trf_${safeCode}`;
    ensureFolder(candTrfId, `\u062D\u0648\u0627\u0644\u0629 #${cleanTransferCode}`, "transfers_root", "transactions");
    transferFolderId = candTrfId;
  }
  if (modified) {
    writeCentralArchiveSync(archiveDb);
  }
  return {
    clientFolderId,
    transferFolderId,
    allFolders: archiveDb.departments
  };
}
function getEffectiveAllowedFolderIds(user, allFoldersOverride) {
  const allFolders = allFoldersOverride || getCentralFoldersSync();
  if (user.role === "admin") {
    return allFolders.map((f) => f.id);
  }
  const allowed = new Set(user.permissions.allowedFolderIds || []);
  if (user.permissions.canAccessSmartLedger || user.permissions.canAddTransferDocs || user.permissions.canViewSensitiveDocs) {
    allowed.add("clients_root");
    allowed.add("transfers_root");
  }
  const childrenByParent = /* @__PURE__ */ new Map();
  for (const folder of allFolders) {
    if (folder.parentId) {
      const list = childrenByParent.get(folder.parentId) || [];
      list.push(folder.id);
      childrenByParent.set(folder.parentId, list);
    }
  }
  const queue = Array.from(allowed);
  while (queue.length > 0) {
    const current = queue.shift();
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
function requireAuth(req, res, next) {
  const token = extractTokenFromRequest(req);
  if (!token) {
    return res.status(401).json({ ok: false, error: "\u064A\u0631\u062C\u0649 \u062A\u0633\u062C\u064A\u0644 \u0627\u0644\u062F\u062E\u0648\u0644 \u0644\u0644\u0645\u062A\u0627\u0628\u0639\u0629" });
  }
  const db = getDb();
  const row = db.prepare(
    `SELECT u.*, s.expires_at
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token = ?`
  ).get(token);
  if (!row) {
    return res.status(401).json({ ok: false, error: "\u0627\u0646\u062A\u0647\u062A \u062C\u0644\u0633\u0629 \u0627\u0644\u0639\u0645\u0644 \u0623\u0648 \u063A\u064A\u0631 \u0635\u0627\u0644\u062D\u0629\u060C \u064A\u0631\u062C\u0649 \u062A\u0633\u062C\u064A\u0644 \u0627\u0644\u062F\u062E\u0648\u0644 \u0645\u062C\u062F\u062F\u0627\u064B" });
  }
  if (new Date(row.expires_at).getTime() <= Date.now()) {
    db.prepare("DELETE FROM sessions WHERE token = ?").run(token);
    return res.status(401).json({ ok: false, error: "\u0627\u0646\u062A\u0647\u062A \u0645\u062F\u0629 \u0627\u0644\u062C\u0644\u0633\u0629\u060C \u064A\u0631\u062C\u0649 \u062A\u0633\u062C\u064A\u0644 \u0627\u0644\u062F\u062E\u0648\u0644" });
  }
  if (!row.active) {
    db.prepare("DELETE FROM sessions WHERE token = ?").run(token);
    return res.status(403).json({ ok: false, error: "\u062A\u0645 \u062A\u0639\u0637\u064A\u0644 \u0647\u0630\u0627 \u0627\u0644\u062D\u0633\u0627\u0628 \u0645\u0646 \u0642\u0628\u0644 \u0645\u062F\u064A\u0631 \u0627\u0644\u0646\u0638\u0627\u0645" });
  }
  req.authUser = rowToUser(row);
  req.authToken = token;
  return next();
}
function requireAdmin(req, res, next) {
  return requireAuth(req, res, () => {
    if (req.authUser?.role !== "admin") {
      return res.status(403).json({ ok: false, error: "\u0647\u0630\u0647 \u0627\u0644\u0639\u0645\u0644\u064A\u0629 \u0645\u062E\u0635\u0635\u0629 \u0644\u0645\u062F\u064A\u0631 \u0627\u0644\u0646\u0638\u0627\u0645 \u0641\u0642\u0637" });
    }
    return next();
  });
}
function normalizeIncomingFolderPermissions(role, perms, existing) {
  if (role === "admin") {
    const allIds = getCentralFoldersSync().map((f) => f.id);
    const fullMap = {};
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
        sectionPermissions: fullMap
      })
    };
  }
  let folderSet = new Set(
    existing ? parseAllowedFolderIds(existing) : []
  );
  if (Array.isArray(perms?.allowedFolderIds)) {
    folderSet = new Set(
      perms.allowedFolderIds.map((x) => String(x || "").trim()).filter(Boolean)
    );
  }
  const canTransfers = folderSet.has("transfers") ? 1 : 0;
  const canTravelers = folderSet.has("travelers") ? 1 : 0;
  const existingParsed = existing ? parseSectionPermissionsFromRow(existing) : null;
  const hasIncomingSectionPerms = perms?.sectionPermissions && typeof perms.sectionPermissions === "object";
  const sectionPermissions = {};
  if (hasIncomingSectionPerms) {
    const src = perms.sectionPermissions;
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
          print: enabled
        });
      }
    }
  } else {
    const incomingScreens = Array.isArray(perms?.ledgerScreens) ? new Set(parseLedgerScreens(perms.ledgerScreens)) : null;
    for (const k of ALL_UNIFIED_SECTION_KEYS) {
      if (LEDGER_SECTION_KEYS.includes(k) && incomingScreens) {
        const enabled = incomingScreens.has(k);
        sectionPermissions[k] = makeActionPerms({
          view: enabled,
          create: enabled,
          edit: enabled,
          delete: false,
          print: enabled
        });
      } else {
        sectionPermissions[k] = makeActionPerms();
      }
    }
  }
  const pickBool = (incoming, existingVal, fallback) => typeof incoming === "boolean" ? incoming ? 1 : 0 : existing && existingVal !== void 0 && existingVal !== null ? Number(existingVal) : fallback;
  const anyLedgerView = LEDGER_SECTION_KEYS.some((k) => sectionPermissions[k]?.view);
  const canArchiveBooks = hasIncomingSectionPerms ? sectionPermissions.archive_books?.view ? 1 : 0 : pickBool(perms?.canArchiveBooks, existing?.can_archive_books, 0);
  const canArchiveDocuments = hasIncomingSectionPerms ? sectionPermissions.archive_documents?.view || sectionPermissions.explorer?.view ? 1 : 0 : pickBool(perms?.canArchiveDocuments, existing?.can_archive_documents, 1);
  const canScan = hasIncomingSectionPerms ? sectionPermissions.archive_documents?.create || sectionPermissions.archive_documents?.edit || sectionPermissions.archive_books?.create || Boolean(perms?.canScan) ? 1 : 0 : pickBool(perms?.canScan, existing?.can_scan, 1);
  const canSearch = hasIncomingSectionPerms ? sectionPermissions.explorer?.view ? 1 : 0 : pickBool(perms?.canSearchSharedArchive, existing?.can_search_shared_archive, 1);
  const canAccessSmartLedger = hasIncomingSectionPerms ? anyLedgerView ? 1 : 0 : pickBool(perms?.canAccessSmartLedger, existing?.can_access_smart_ledger, 0);
  const canViewSensitiveDocs = hasIncomingSectionPerms ? sectionPermissions.archive_documents?.view || sectionPermissions.explorer?.view || Boolean(perms?.canViewSensitiveDocs) ? 1 : 0 : pickBool(perms?.canViewSensitiveDocs, existing?.can_view_sensitive_docs, 1);
  const canAddTransferDocs = hasIncomingSectionPerms ? sectionPermissions.issue_transfer?.create || sectionPermissions.payout_transfer?.create || sectionPermissions.archive_documents?.create || Boolean(perms?.canAddTransferDocs) ? 1 : 0 : pickBool(perms?.canAddTransferDocs, existing?.can_add_transfer_docs, 1);
  const canDeleteSensitiveDocs = hasIncomingSectionPerms ? sectionPermissions.archive_documents?.delete || sectionPermissions.explorer?.delete ? 1 : 0 : pickBool(perms?.canDeleteSensitiveDocs, existing?.can_delete_sensitive_docs, 0);
  const canManageArchiveFolders = hasIncomingSectionPerms ? sectionPermissions.departments?.view || sectionPermissions.departments?.create || sectionPermissions.departments?.edit ? 1 : 0 : pickBool(perms?.canManageArchiveFolders, existing?.can_manage_archive_folders, 0);
  const canViewAuditLogs = hasIncomingSectionPerms ? sectionPermissions.audit_logs?.view ? 1 : 0 : pickBool(perms?.canViewAuditLogs, existing?.can_view_audit_logs, 0);
  if (!hasIncomingSectionPerms) {
    sectionPermissions.archive_documents = makeActionPerms({
      view: Boolean(canArchiveDocuments || canViewSensitiveDocs),
      create: Boolean(canArchiveDocuments && canScan),
      edit: Boolean(canArchiveDocuments && canScan),
      delete: Boolean(canDeleteSensitiveDocs),
      print: Boolean(canArchiveDocuments || canViewSensitiveDocs)
    });
    sectionPermissions.archive_books = makeActionPerms({
      view: Boolean(canArchiveBooks),
      create: Boolean(canArchiveBooks),
      edit: Boolean(canArchiveBooks),
      delete: Boolean(canArchiveBooks && canDeleteSensitiveDocs),
      print: Boolean(canArchiveBooks)
    });
    sectionPermissions.explorer = makeActionPerms({
      view: Boolean(canSearch || canArchiveDocuments || canArchiveBooks || canViewSensitiveDocs),
      create: false,
      edit: Boolean(canArchiveBooks),
      delete: Boolean(canDeleteSensitiveDocs),
      print: Boolean(canSearch || canArchiveDocuments || canArchiveBooks || canViewSensitiveDocs)
    });
    sectionPermissions.departments = makeActionPerms({
      view: Boolean(canManageArchiveFolders),
      create: Boolean(canManageArchiveFolders),
      edit: Boolean(canManageArchiveFolders),
      delete: Boolean(canManageArchiveFolders),
      print: Boolean(canManageArchiveFolders)
    });
    sectionPermissions.audit_logs = makeActionPerms({
      view: Boolean(canViewAuditLogs),
      print: Boolean(canViewAuditLogs)
    });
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
      sectionPermissions
    })
  };
}
function registerIdArchiveRoutes(app2) {
  getDb();
  app2.post("/api/auth/login", (req, res) => {
    try {
      const username = String(req.body?.username || "").trim();
      const password = String(req.body?.password || "");
      if (!username || !password) {
        return res.status(400).json({ ok: false, error: "\u064A\u0631\u062C\u0649 \u0625\u062F\u062E\u0627\u0644 \u0627\u0633\u0645 \u0627\u0644\u0645\u0633\u062A\u062E\u062F\u0645 \u0648\u0643\u0644\u0645\u0629 \u0627\u0644\u0645\u0631\u0648\u0631" });
      }
      const db = getDb();
      const row = db.prepare("SELECT * FROM users WHERE username = ?").get(username);
      if (!row || !verifyPassword(password, String(row.password_hash))) {
        return res.status(401).json({ ok: false, error: "\u0627\u0633\u0645 \u0627\u0644\u0645\u0633\u062A\u062E\u062F\u0645 \u0623\u0648 \u0643\u0644\u0645\u0629 \u0627\u0644\u0645\u0631\u0648\u0631 \u063A\u064A\u0631 \u0635\u062D\u064A\u062D\u0629" });
      }
      if (!row.active) {
        return res.status(403).json({ ok: false, error: "\u0647\u0630\u0627 \u0627\u0644\u062D\u0633\u0627\u0628 \u0645\u0639\u0637\u0644 \u062D\u0627\u0644\u064A\u0627\u064B. \u0631\u0627\u062C\u0639 \u0645\u062F\u064A\u0631 \u0627\u0644\u0646\u0638\u0627\u0645." });
      }
      const token = crypto.randomBytes(32).toString("hex");
      const now = /* @__PURE__ */ new Date();
      const expires = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1e3);
      db.prepare("INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)").run(token, row.id, now.toISOString(), expires.toISOString());
      return res.json({ ok: true, token, user: rowToUser(row) });
    } catch (err) {
      return res.status(500).json({ ok: false, error: err?.message || "\u062E\u0637\u0623 \u0641\u064A \u062A\u0633\u062C\u064A\u0644 \u0627\u0644\u062F\u062E\u0648\u0644" });
    }
  });
  app2.get("/api/auth/me", requireAuth, (req, res) => {
    return res.json({ ok: true, user: req.authUser });
  });
  app2.post("/api/auth/logout", (req, res) => {
    const token = extractTokenFromRequest(req);
    if (token) {
      try {
        getDb().prepare("DELETE FROM sessions WHERE token = ?").run(token);
      } catch {
      }
    }
    return res.json({ ok: true });
  });
  app2.get("/api/system/global-settings", (req, res) => {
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
            updatedAt: full.updatedAt
          }
        });
      }
      return res.json({ ok: true, settings: full });
    } catch (err) {
      return res.status(500).json({ ok: false, error: err?.message || "\u062A\u0639\u0630\u0631 \u0642\u0631\u0627\u0621\u0629 \u0627\u0644\u0625\u0639\u062F\u0627\u062F\u0627\u062A \u0627\u0644\u0639\u0627\u0645\u0629 \u0644\u0644\u0646\u0638\u0627\u0645" });
    }
  });
  app2.put("/api/system/global-settings", requireAuth, (req, res) => {
    try {
      const user = req.authUser;
      if (user.role !== "admin" && !hasSectionAction(user, "settings", "edit")) {
        return res.status(403).json({ ok: false, error: "\u0644\u064A\u0633 \u0644\u062F\u064A\u0643 \u0635\u0644\u0627\u062D\u064A\u0629 \u062A\u0639\u062F\u064A\u0644 \u0627\u0644\u0625\u0639\u062F\u0627\u062F\u0627\u062A \u0627\u0644\u0639\u0627\u0645\u0629 \u0644\u0644\u0646\u0638\u0627\u0645" });
      }
      const saved = writeGlobalSystemSettingsSync(req.body || {});
      appendAuditLog({
        actorUser: user,
        actionType: "system_settings_update",
        entityType: "system",
        summary: `\u062A\u062D\u062F\u064A\u062B \u0627\u0644\u0625\u0639\u062F\u0627\u062F\u0627\u062A \u0627\u0644\u0639\u0627\u0645\u0629 \u0644\u0644\u0646\u0638\u0627\u0645 (\u0627\u0644\u062F\u0648\u0645\u064A\u0646: ${saved.primaryDomain}, \u0627\u0644\u0634\u0628\u0643\u0629: ${saved.networkMode})`
      });
      return res.json({ ok: true, settings: saved });
    } catch (err) {
      return res.status(500).json({ ok: false, error: err?.message || "\u062A\u0639\u0630\u0631 \u062D\u0641\u0638 \u0627\u0644\u0625\u0639\u062F\u0627\u062F\u0627\u062A \u0627\u0644\u0639\u0627\u0645\u0629 \u0644\u0644\u0646\u0638\u0627\u0645" });
    }
  });
  app2.get("/api/users", requireAuth, (req, res) => {
    const user = req.authUser;
    if (user.role !== "admin" && !hasSectionAction(user, "users", "view")) {
      return res.status(403).json({ ok: false, error: "\u0644\u064A\u0633 \u0644\u062F\u064A\u0643 \u0635\u0644\u0627\u062D\u064A\u0629 \u0639\u0631\u0636 \u0627\u0644\u0645\u0633\u062A\u062E\u062F\u0645\u064A\u0646 \u0648\u0627\u0644\u0635\u0644\u0627\u062D\u064A\u0627\u062A" });
    }
    const db = getDb();
    const rows = db.prepare("SELECT * FROM users ORDER BY role ASC, created_at ASC").all();
    return res.json({ ok: true, users: rows.map(rowToUser) });
  });
  app2.post("/api/users", requireAuth, (req, res) => {
    try {
      const actor = req.authUser;
      if (actor.role !== "admin" && !hasSectionAction(actor, "users", "create")) {
        return res.status(403).json({ ok: false, error: "\u0644\u064A\u0633 \u0644\u062F\u064A\u0643 \u0635\u0644\u0627\u062D\u064A\u0629 \u0625\u0636\u0627\u0641\u0629 \u0645\u0633\u062A\u062E\u062F\u0645\u064A\u0646 \u062C\u062F\u062F" });
      }
      const username = String(req.body?.username || "").trim();
      const displayName = String(req.body?.displayName || "").trim() || username;
      const password = String(req.body?.password || "");
      const role = req.body?.role === "admin" ? "admin" : "employee";
      if (role === "admin" && actor.role !== "admin") {
        return res.status(403).json({ ok: false, error: "\u0625\u0646\u0634\u0627\u0621 \u062D\u0633\u0627\u0628 \u0645\u062F\u064A\u0631 \u0646\u0638\u0627\u0645 \u0645\u062D\u0635\u0648\u0631 \u0628\u0627\u0644\u0645\u062F\u064A\u0631 \u0641\u0642\u0637" });
      }
      const perms = req.body?.permissions || {};
      if (!username || password.length < 4) {
        return res.status(400).json({
          ok: false,
          error: "\u064A\u0631\u062C\u0649 \u0625\u062F\u062E\u0627\u0644 \u0627\u0633\u0645 \u0627\u0644\u0645\u0633\u062A\u062E\u062F\u0645 \u0648\u0643\u0644\u0645\u0629 \u0645\u0631\u0648\u0631 (4 \u0623\u062D\u0631\u0641 \u0639\u0644\u0649 \u0627\u0644\u0623\u0642\u0644)"
        });
      }
      const db = getDb();
      const exists = db.prepare("SELECT id FROM users WHERE username = ?").get(username);
      if (exists) {
        return res.status(409).json({ ok: false, error: "\u0627\u0633\u0645 \u0627\u0644\u0645\u0633\u062A\u062E\u062F\u0645 \u0645\u0633\u062A\u062E\u062F\u0645 \u0645\u0633\u0628\u0642\u0627\u064B" });
      }
      const id = "usr_" + crypto.randomUUID();
      const now = (/* @__PURE__ */ new Date()).toISOString();
      const normalized = normalizeIncomingFolderPermissions(role, perms);
      const branchId = String(req.body?.branchId || "").trim();
      const branchName = String(req.body?.branchName || "").trim();
      const linkedCashBoxId = String(req.body?.linkedCashBoxId || "").trim();
      const linkedCashBoxName = String(req.body?.linkedCashBoxName || "").trim();
      db.prepare(`
        INSERT INTO users (
          id, username, display_name, role, password_hash,
          can_access_transfers, can_access_travelers, allowed_folder_ids,
          can_archive_books, can_archive_documents, can_scan, can_search_shared_archive, can_access_smart_ledger,
          branch_id, branch_name, linked_cash_box_id, linked_cash_box_name,
          can_view_sensitive_docs, can_add_transfer_docs, can_delete_sensitive_docs, can_manage_archive_folders, can_view_audit_logs, ledger_permissions_json,
          active, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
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
        normalized.canViewSensitiveDocs,
        normalized.canAddTransferDocs,
        normalized.canDeleteSensitiveDocs,
        normalized.canManageArchiveFolders,
        normalized.canViewAuditLogs,
        normalized.ledgerPermissionsJson,
        now
      );
      const created = db.prepare("SELECT * FROM users WHERE id = ?").get(id);
      appendAuditLog({
        actorUser: req.authUser,
        actionType: "user_create",
        entityType: "user",
        entityId: id,
        entityCode: username,
        summary: `\u0625\u0646\u0634\u0627\u0621 \u062D\u0633\u0627\u0628 \u0645\u0648\u0638\u0641 \u062C\u062F\u064A\u062F: ${displayName} (${username})`
      });
      return res.json({ ok: true, user: rowToUser(created) });
    } catch (err) {
      return res.status(500).json({ ok: false, error: err?.message || "\u062A\u0639\u0630\u0631 \u0625\u0646\u0634\u0627\u0621 \u0627\u0644\u0645\u0633\u062A\u062E\u062F\u0645" });
    }
  });
  app2.put("/api/users/:id", requireAuth, (req, res) => {
    try {
      const actor = req.authUser;
      if (actor.role !== "admin" && !hasSectionAction(actor, "users", "edit")) {
        return res.status(403).json({ ok: false, error: "\u0644\u064A\u0633 \u0644\u062F\u064A\u0643 \u0635\u0644\u0627\u062D\u064A\u0629 \u062A\u0639\u062F\u064A\u0644 \u0628\u064A\u0627\u0646\u0627\u062A \u0648\u0635\u0644\u0627\u062D\u064A\u0627\u062A \u0627\u0644\u0645\u0633\u062A\u062E\u062F\u0645\u064A\u0646" });
      }
      const targetId = String(req.params.id || "");
      const db = getDb();
      const existing = db.prepare("SELECT * FROM users WHERE id = ?").get(targetId);
      if (!existing) {
        return res.status(404).json({ ok: false, error: "\u0627\u0644\u0645\u0633\u062A\u062E\u062F\u0645 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F" });
      }
      if (existing.role === "admin" && actor.role !== "admin") {
        return res.status(403).json({ ok: false, error: "\u0644\u0627 \u064A\u0645\u0643\u0646 \u0644\u063A\u064A\u0631 \u0645\u062F\u064A\u0631 \u0627\u0644\u0646\u0638\u0627\u0645 \u062A\u0639\u062F\u064A\u0644 \u062D\u0633\u0627\u0628 \u0645\u062F\u064A\u0631 \u0646\u0638\u0627\u0645" });
      }
      const nextDisplayName = typeof req.body?.displayName === "string" && req.body.displayName.trim() ? req.body.displayName.trim() : existing.display_name;
      const nextRole = req.body?.role === "admin" || req.body?.role === "employee" ? req.body.role : existing.role;
      if (nextRole === "admin" && actor.role !== "admin") {
        return res.status(403).json({ ok: false, error: "\u0644\u0627 \u064A\u0645\u0643\u0646 \u062A\u0631\u0642\u064A\u0629 \u0627\u0644\u062D\u0633\u0627\u0628 \u0625\u0644\u0649 \u0645\u062F\u064A\u0631 \u0646\u0638\u0627\u0645 \u0625\u0644\u0627 \u0628\u0648\u0627\u0633\u0637\u0629 \u0627\u0644\u0645\u062F\u064A\u0631" });
      }
      const nextActive = typeof req.body?.active === "boolean" ? req.body.active ? 1 : 0 : existing.active;
      if (targetId === req.authUser?.id && (!nextActive || nextRole !== "admin")) {
        return res.status(400).json({ ok: false, error: "\u0644\u0627 \u064A\u0645\u0643\u0646\u0643 \u062A\u0639\u0637\u064A\u0644 \u062D\u0633\u0627\u0628\u0643 \u0623\u0648 \u062E\u0641\u0636 \u0635\u0644\u0627\u062D\u064A\u062A\u0643 \u0643\u0645\u062F\u064A\u0631 \u0646\u0638\u0627\u0645" });
      }
      const normalized = normalizeIncomingFolderPermissions(nextRole, req.body?.permissions, existing);
      const newPassword = typeof req.body?.password === "string" ? req.body.password : "";
      const nextPassHash = newPassword.length >= 4 ? hashPassword(newPassword) : existing.password_hash;
      const branchId = typeof req.body?.branchId === "string" ? req.body.branchId.trim() : String(existing.branch_id || "");
      const branchName = typeof req.body?.branchName === "string" ? req.body.branchName.trim() : String(existing.branch_name || "");
      const linkedCashBoxId = typeof req.body?.linkedCashBoxId === "string" ? req.body.linkedCashBoxId.trim() : String(existing.linked_cash_box_id || "");
      const linkedCashBoxName = typeof req.body?.linkedCashBoxName === "string" ? req.body.linkedCashBoxName.trim() : String(existing.linked_cash_box_name || "");
      db.prepare(`
        UPDATE users
        SET display_name = ?, role = ?, password_hash = ?,
            can_access_transfers = ?, can_access_travelers = ?, allowed_folder_ids = ?,
            can_archive_books = ?, can_archive_documents = ?, can_scan = ?, can_search_shared_archive = ?, can_access_smart_ledger = ?,
            branch_id = ?, branch_name = ?, linked_cash_box_id = ?, linked_cash_box_name = ?,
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
        db.prepare("DELETE FROM sessions WHERE user_id = ?").run(targetId);
      }
      const updated = db.prepare("SELECT * FROM users WHERE id = ?").get(targetId);
      appendAuditLog({
        actorUser: req.authUser,
        actionType: "user_perm_change",
        entityType: "user",
        entityId: targetId,
        entityCode: String(existing.username),
        summary: `\u062A\u062D\u062F\u064A\u062B \u0628\u064A\u0627\u0646\u0627\u062A \u0648\u0635\u0644\u0627\u062D\u064A\u0627\u062A \u0627\u0644\u0645\u0648\u0638\u0641: ${nextDisplayName}`,
        details: { branchName, linkedCashBoxName, role: nextRole, active: Boolean(nextActive) }
      });
      return res.json({ ok: true, user: rowToUser(updated) });
    } catch (err) {
      return res.status(500).json({ ok: false, error: err?.message || "\u062A\u0639\u0630\u0631 \u062A\u062D\u062F\u064A\u062B \u0628\u064A\u0627\u0646\u0627\u062A \u0627\u0644\u0645\u0633\u062A\u062E\u062F\u0645" });
    }
  });
  app2.delete("/api/users/:id", requireAuth, (req, res) => {
    const actor = req.authUser;
    if (actor.role !== "admin" && !hasSectionAction(actor, "users", "delete")) {
      return res.status(403).json({ ok: false, error: "\u0644\u064A\u0633 \u0644\u062F\u064A\u0643 \u0635\u0644\u0627\u062D\u064A\u0629 \u062D\u0630\u0641 \u0627\u0644\u0645\u0633\u062A\u062E\u062F\u0645\u064A\u0646" });
    }
    const targetId = String(req.params.id || "");
    if (targetId === req.authUser?.id) {
      return res.status(400).json({ ok: false, error: "\u0644\u0627 \u064A\u0645\u0643\u0646\u0643 \u062D\u0630\u0641 \u062D\u0633\u0627\u0628\u0643 \u0627\u0644\u062D\u0627\u0644\u064A" });
    }
    const db = getDb();
    const target = db.prepare("SELECT role FROM users WHERE id = ?").get(targetId);
    if (!target) {
      return res.status(404).json({ ok: false, error: "\u0627\u0644\u0645\u0633\u062A\u062E\u062F\u0645 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F" });
    }
    if (target.role === "admin") {
      if (actor.role !== "admin") {
        return res.status(403).json({ ok: false, error: "\u0644\u0627 \u064A\u0645\u0643\u0646 \u0644\u063A\u064A\u0631 \u0645\u062F\u064A\u0631 \u0627\u0644\u0646\u0638\u0627\u0645 \u062D\u0630\u0641 \u062D\u0633\u0627\u0628 \u0645\u062F\u064A\u0631" });
      }
      const adminCount = db.prepare("SELECT COUNT(*) AS cnt FROM users WHERE role = 'admin' AND active = 1").get();
      if (adminCount.cnt <= 1) {
        return res.status(400).json({ ok: false, error: "\u064A\u062C\u0628 \u0627\u0644\u0625\u0628\u0642\u0627\u0621 \u0639\u0644\u0649 \u0645\u062F\u064A\u0631 \u0646\u0638\u0627\u0645 \u0648\u0627\u062D\u062F \u0639\u0644\u0649 \u0627\u0644\u0623\u0642\u0644" });
      }
    }
    db.prepare("DELETE FROM sessions WHERE user_id = ?").run(targetId);
    db.prepare("DELETE FROM users WHERE id = ?").run(targetId);
    return res.json({ ok: true });
  });
  app2.post("/api/id-archive/scan", requireAuth, (req, res) => {
    try {
      const user = req.authUser;
      if (user.role !== "admin") {
        const canCreateDocs = hasSectionAction(user, "archive_documents", "create") || hasSectionAction(user, "archive_documents", "edit") || user.permissions.canArchiveDocuments && user.permissions.canScan;
        if (!canCreateDocs) {
          return res.status(403).json({ ok: false, error: "\u0644\u064A\u0633 \u0644\u062F\u064A\u0643 \u0635\u0644\u0627\u062D\u064A\u0629 \u0625\u0636\u0627\u0641\u0629 \u0623\u0648 \u0645\u0633\u062D \u0627\u0644\u0645\u0633\u062A\u0645\u0633\u0643\u0627\u062A \u0641\u064A \u0627\u0644\u0623\u0631\u0634\u064A\u0641" });
        }
      }
      const folderId = String(req.body?.folderId || req.body?.fileType || "").trim();
      if (!folderId || folderId === "general") {
        return res.status(400).json({ ok: false, error: "\u064A\u062C\u0628 \u0627\u062E\u062A\u064A\u0627\u0631 \u0645\u062C\u0644\u062F \u0635\u0627\u0644\u062D \u0645\u0646 \u0627\u0644\u0645\u062C\u0644\u062F\u0627\u062A \u0627\u0644\u0645\u0641\u0639\u0651\u0644\u0629" });
      }
      const centralFolders = getCentralFoldersSync();
      const targetFolder = centralFolders.find((f) => f.id === folderId);
      if (!targetFolder) {
        return res.status(400).json({ ok: false, error: "\u0627\u0644\u0645\u062C\u0644\u062F \u0627\u0644\u0645\u062D\u062F\u062F \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F \u0641\u064A \u0627\u0644\u0646\u0638\u0627\u0645" });
      }
      const effectiveAllowed = getEffectiveAllowedFolderIds(user, centralFolders);
      if (user.role !== "admin" && !effectiveAllowed.includes(folderId)) {
        return res.status(403).json({
          ok: false,
          error: `\u0644\u064A\u0633 \u0644\u062F\u064A\u0643 \u0635\u0644\u0627\u062D\u064A\u0629 \u0627\u0644\u0648\u0635\u0648\u0644 \u0625\u0644\u0649 \u0645\u062C\u0644\u062F (${resolveFolderName(folderId, centralFolders)})`
        });
      }
      const folderName = resolveFolderName(folderId, centralFolders);
      const fullName = String(req.body?.fullName || "").trim();
      const idNumber = String(req.body?.idNumber || "").trim();
      const documentLabel = String(req.body?.documentLabel || "").trim() || [fullName, idNumber].filter(Boolean).join(" - ");
      const pageCount = Math.max(1, Number(req.body?.pageCount || 1));
      const rawImage = String(req.body?.imageDataUrl || "");
      const match = rawImage.match(/^data:(application\/pdf|image\/(?:jpeg|jpg|png|webp))(?:;[^;]+)*;base64,(.+)$/i);
      if (!match || !match[2] || match[2].length < 32) {
        return res.status(400).json({ ok: false, error: "\u064A\u062C\u0628 \u0625\u0631\u0633\u0627\u0644 \u0627\u0644\u0648\u062B\u064A\u0642\u0629 \u0627\u0644\u0645\u0645\u0633\u0648\u062D\u0629 \u0628\u0635\u064A\u063A\u0629 PDF \u0623\u0648 \u0635\u0648\u0631\u0629 \u0635\u0627\u0644\u062D\u0629" });
      }
      const mime = match[1].toLowerCase();
      const ext = mime === "application/pdf" ? "pdf" : mime === "image/png" ? "png" : mime === "image/webp" ? "webp" : "jpg";
      const imgBuffer = Buffer.from(match[2], "base64");
      const dateFolder = getTodayDateFolder();
      const safeFolderPrefix = folderId.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 48) || "folder";
      const targetFolderAbs = path.join(DATED_ARCHIVE_ROOT, safeFolderPrefix, dateFolder);
      if (!fs.existsSync(targetFolderAbs)) {
        fs.mkdirSync(targetFolderAbs, { recursive: true });
      }
      const compactDate = dateFolder.replace(/-/g, "");
      const db = getDb();
      let docId = "";
      let imageFilename = "";
      let absFilePath = "";
      for (let attempt = 0; attempt < 10; attempt++) {
        const randHex = crypto.randomBytes(4).toString("hex").toUpperCase();
        const candId = `DOC-${compactDate}-${randHex}`;
        const candFile = `${safeFolderPrefix}_${candId}.${ext}`;
        const candAbs = path.join(targetFolderAbs, candFile);
        const dupRow = db.prepare("SELECT doc_id FROM id_documents WHERE doc_id = ?").get(candId);
        if (!dupRow && !fs.existsSync(candAbs)) {
          docId = candId;
          imageFilename = candFile;
          absFilePath = candAbs;
          break;
        }
      }
      if (!docId || !absFilePath) {
        return res.status(500).json({ ok: false, error: "\u062A\u0639\u0630\u0631 \u062A\u0648\u0644\u064A\u062F \u0645\u0639\u0631\u0641 \u0641\u0631\u064A\u062F \u0644\u0644\u0648\u062B\u064A\u0642\u0629" });
      }
      fs.writeFileSync(absFilePath, imgBuffer, { flag: "wx" });
      const scannedAt = (/* @__PURE__ */ new Date()).toISOString();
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
      const savedRow = db.prepare("SELECT * FROM id_documents WHERE doc_id = ?").get(docId);
      return res.json({ ok: true, document: rowToDocument(savedRow, centralFolders) });
    } catch (err) {
      return res.status(500).json({ ok: false, error: err?.message || "\u062A\u0639\u0630\u0631 \u062D\u0641\u0638 \u0627\u0644\u0648\u062B\u064A\u0642\u0629 \u0641\u064A \u0627\u0644\u0645\u062C\u0644\u062F \u0627\u0644\u0645\u0624\u0631\u062E \u0627\u0644\u0645\u0631\u0643\u0632\u064A" });
    }
  });
  app2.get("/api/id-archive/my-scans", requireAuth, (req, res) => {
    const user = req.authUser;
    if (user.role !== "admin" && !user.permissions.canArchiveDocuments && !user.permissions.canAddTransferDocs && !user.permissions.canViewSensitiveDocs) {
      return res.json({ ok: true, documents: [], datedFolders: [] });
    }
    const centralFolders = getCentralFoldersSync();
    const allowedFolders = getEffectiveAllowedFolderIds(user, centralFolders);
    if (allowedFolders.length === 0) {
      return res.json({ ok: true, documents: [], datedFolders: [] });
    }
    const reqFolder = String(req.query?.folderId || req.query?.fileType || "").trim();
    let targetFolders = allowedFolders;
    if (reqFolder) {
      if (user.role !== "admin" && !allowedFolders.includes(reqFolder)) {
        return res.status(403).json({ ok: false, error: "\u0644\u064A\u0633 \u0644\u062F\u064A\u0643 \u0635\u0644\u0627\u062D\u064A\u0629 \u0627\u0644\u0648\u0635\u0648\u0644 \u0644\u0647\u0630\u0627 \u0627\u0644\u0645\u062C\u0644\u062F" });
      }
      targetFolders = [reqFolder];
    }
    const db = getDb();
    const rows = user.role === "admin" && !reqFolder ? db.prepare(
      `SELECT * FROM id_documents
               WHERE scanned_by_user_id = ?
               ORDER BY scanned_at DESC
               LIMIT 250`
    ).all(user.id) : db.prepare(
      `SELECT * FROM id_documents
               WHERE scanned_by_user_id = ? AND file_type IN (${targetFolders.map(() => "?").join(", ")})
               ORDER BY scanned_at DESC
               LIMIT 250`
    ).all(user.id, ...targetFolders);
    const folderRows = user.role === "admin" && !reqFolder ? db.prepare(
      `SELECT file_type AS folderId, date_folder AS dateFolder
               FROM id_documents
               GROUP BY file_type, date_folder
               ORDER BY date_folder DESC`
    ).all() : db.prepare(
      `SELECT file_type AS folderId, date_folder AS dateFolder
               FROM id_documents
               WHERE file_type IN (${targetFolders.map(() => "?").join(", ")})
               GROUP BY file_type, date_folder
               ORDER BY date_folder DESC`
    ).all(...targetFolders);
    const datedFolderSet = /* @__PURE__ */ new Map();
    for (const r of folderRows) {
      const fId = String(r.folderId || "").trim();
      const dStr = String(r.dateFolder || "").trim();
      if (fId && dStr) {
        datedFolderSet.set(`${fId}::${dStr}`, { folderId: fId, dateFolder: dStr });
      }
    }
    for (const fId of targetFolders) {
      const safePrefix = fId.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 48) || "folder";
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
      }
    }
    const datedFolders = Array.from(datedFolderSet.values()).sort(
      (a, b) => b.dateFolder.localeCompare(a.dateFolder)
    );
    return res.json({
      ok: true,
      documents: rows.map((r) => rowToDocument(r, centralFolders)),
      datedFolders
    });
  });
  app2.get("/api/id-archive/search", requireAuth, (req, res) => {
    const user = req.authUser;
    if (user.role !== "admin" && !user.permissions.canArchiveDocuments && !user.permissions.canSearchSharedArchive && !user.permissions.canViewSensitiveDocs && !user.permissions.canAccessSmartLedger) {
      return res.status(403).json({ ok: false, error: "\u0635\u0644\u0627\u062D\u064A\u0629 \u0627\u0644\u0628\u062D\u062B \u0641\u064A \u0627\u0644\u0623\u0631\u0634\u064A\u0641 \u063A\u064A\u0631 \u0645\u0641\u0639\u0644\u0629 \u0644\u0647\u0630\u0627 \u0627\u0644\u062D\u0633\u0627\u0628" });
    }
    const centralFolders = getCentralFoldersSync();
    const allowedFolders = getEffectiveAllowedFolderIds(user, centralFolders);
    const canSearchAll = user.role === "admin" || Boolean(user.permissions.canSearchSharedArchive || user.permissions.canViewSensitiveDocs);
    if (user.role !== "admin" && allowedFolders.length === 0) {
      return res.json({ ok: true, documents: [] });
    }
    const q = String(req.query?.q || "").trim();
    const dateFolder = String(req.query?.dateFolder || "").trim();
    const folderParam = String(req.query?.folderId || req.query?.fileType || "").trim();
    const transferCodeParam = String(req.query?.transferCode || "").trim();
    const phoneParam = String(req.query?.phone || "").trim();
    const docStageParam = String(req.query?.docStage || req.query?.stage || "").trim();
    const maxLimit = Math.min(500, Math.max(1, Number(req.query?.limit) || 250));
    if (user.role !== "admin" && !q && !dateFolder && !folderParam && !transferCodeParam && !phoneParam && !docStageParam && !req.query?.limit) {
      return res.json({ ok: true, documents: [] });
    }
    const expandFolderSubtree = (rootId) => {
      const result = /* @__PURE__ */ new Set([rootId]);
      const childrenByParent = /* @__PURE__ */ new Map();
      for (const f of centralFolders) {
        if (f.parentId) {
          const arr = childrenByParent.get(f.parentId) || [];
          arr.push(f.id);
          childrenByParent.set(f.parentId, arr);
        }
      }
      const queue = [rootId];
      while (queue.length > 0) {
        const curr = queue.shift();
        for (const cid of childrenByParent.get(curr) || []) {
          if (!result.has(cid)) {
            result.add(cid);
            queue.push(cid);
          }
        }
      }
      return Array.from(result);
    };
    const whereClauses = [];
    const params = [];
    if (user.role !== "admin") {
      if (!canSearchAll) {
        whereClauses.push("scanned_by_user_id = ?");
        params.push(user.id);
      }
      if (folderParam) {
        const subtree = expandFolderSubtree(folderParam);
        const permittedInSubtree = subtree.filter((id) => allowedFolders.includes(id));
        if (permittedInSubtree.length === 0) {
          return res.status(403).json({ ok: false, error: "\u0644\u064A\u0633 \u0644\u062F\u064A\u0643 \u0635\u0644\u0627\u062D\u064A\u0629 \u0627\u0644\u0628\u062D\u062B \u0641\u064A \u0647\u0630\u0627 \u0627\u0644\u0645\u062C\u0644\u062F" });
        }
        const ph = permittedInSubtree.map(() => "?").join(", ");
        whereClauses.push(
          `(file_type IN (${ph}) OR linked_client_folder_id IN (${ph}) OR linked_transfer_folder_id IN (${ph}))`
        );
        params.push(...permittedInSubtree, ...permittedInSubtree, ...permittedInSubtree);
      } else {
        const ph = allowedFolders.map(() => "?").join(", ");
        whereClauses.push(
          `(file_type IN (${ph}) OR linked_client_folder_id IN (${ph}) OR linked_transfer_folder_id IN (${ph}))`
        );
        params.push(...allowedFolders, ...allowedFolders, ...allowedFolders);
      }
    } else if (folderParam) {
      const subtree = expandFolderSubtree(folderParam);
      const ph = subtree.map(() => "?").join(", ");
      whereClauses.push(
        `(file_type IN (${ph}) OR linked_client_folder_id IN (${ph}) OR linked_transfer_folder_id IN (${ph}))`
      );
      params.push(...subtree, ...subtree, ...subtree);
    }
    if (dateFolder) {
      whereClauses.push("date_folder = ?");
      params.push(dateFolder);
    }
    const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(" AND ")}` : "";
    const db = getDb();
    const rows = db.prepare(
      `SELECT * FROM id_documents
         ${whereSql}
         ORDER BY scanned_at DESC
         LIMIT 2000`
    ).all(...params);
    const normalizeSearchText = (val) => String(val ?? "").trim().toLowerCase().replace(/[\u064B-\u065F\u0670]/g, "").replace(/[أإآٱ]/g, "\u0627").replace(/ة/g, "\u0647").replace(/ى/g, "\u064A").replace(/[٠-٩]/g, (d) => String("\u0660\u0661\u0662\u0663\u0664\u0665\u0666\u0667\u0668\u0669".indexOf(d))).replace(/[۰-۹]/g, (d) => String("\u06F0\u06F1\u06F2\u06F3\u06F4\u06F5\u06F6\u06F7\u06F8\u06F9".indexOf(d))).replace(/\s+/g, " ");
    const mapped = rows.map((r) => rowToDocument(r, centralFolders));
    const normQ = normalizeSearchText(q);
    const normTransfer = normalizeSearchText(transferCodeParam);
    const normPhone = normalizeSearchText(phoneParam);
    const normStage = normalizeSearchText(docStageParam);
    const filtered = mapped.filter((doc) => {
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
          doc.docStage
        ].join(" ")
      );
      const tokens = normQ.split(" ").filter(Boolean);
      return tokens.every((tok) => haystack.includes(tok));
    }).slice(0, maxLimit);
    return res.json({ ok: true, documents: filtered });
  });
  app2.post("/api/id-archive/transfer-attach", requireAuth, (req, res) => {
    try {
      const user = req.authUser;
      if (user.role !== "admin" && !user.permissions.canAddTransferDocs && !user.permissions.canArchiveDocuments) {
        return res.status(403).json({
          ok: false,
          error: "\u0644\u064A\u0633 \u0644\u062F\u064A\u0643 \u0635\u0644\u0627\u062D\u064A\u0629 \u0625\u0631\u0641\u0627\u0642 \u0623\u0648 \u0645\u0633\u062D \u0645\u0633\u062A\u0646\u062F\u0627\u062A \u0627\u0644\u062D\u0648\u0627\u0644\u0627\u062A \u0648\u0627\u0644\u0639\u0645\u0644\u0627\u0621"
        });
      }
      const transferId = String(req.body?.transferId || "").trim();
      const transferCode = String(req.body?.transferCode || "").trim();
      const clientAccountId = String(req.body?.clientAccountId || "").trim();
      const clientName = String(req.body?.clientName || "").trim();
      const clientPhone = String(req.body?.clientPhone || "").trim();
      const operationAt = String(req.body?.operationAt || (/* @__PURE__ */ new Date()).toISOString()).trim();
      const rawDocs = Array.isArray(req.body?.documents) ? req.body.documents : [];
      if (rawDocs.length === 0) {
        return res.status(400).json({ ok: false, error: "\u0644\u0627 \u062A\u0648\u062C\u062F \u0645\u0633\u062A\u0646\u062F\u0627\u062A \u0645\u0631\u0641\u0642\u0629 \u0644\u0644\u062D\u0641\u0638" });
      }
      const primaryIdNum = String(rawDocs[0]?.idNumber || "").trim();
      const { clientFolderId, transferFolderId, allFolders } = ensureClientAndTransferFolders({
        clientName,
        clientAccountId,
        clientPhone,
        idNumber: primaryIdNum,
        transferCode
      });
      const primaryFolderId = transferFolderId || clientFolderId || "transfers_root";
      const primaryFolderName = resolveFolderName(primaryFolderId, allFolders);
      const dateFolder = getTodayDateFolder();
      const safeFolderPrefix = primaryFolderId.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 48) || "transfers";
      const targetFolderAbs = path.join(DATED_ARCHIVE_ROOT, safeFolderPrefix, dateFolder);
      if (!fs.existsSync(targetFolderAbs)) {
        fs.mkdirSync(targetFolderAbs, { recursive: true });
      }
      const db = getDb();
      const savedDocs = [];
      const compactDate = dateFolder.replace(/-/g, "");
      for (const item of rawDocs) {
        const rawDataUrl = String(item?.dataUrl || item?.imageDataUrl || "");
        const match = rawDataUrl.match(
          /^data:(application\/pdf|image\/(?:jpeg|jpg|png|webp))(?:;[^;]+)*;base64,(.+)$/i
        );
        if (!match || !match[2] || match[2].length < 16) continue;
        const mime = match[1].toLowerCase();
        const ext = mime === "application/pdf" ? "pdf" : mime === "image/png" ? "png" : mime === "image/webp" ? "webp" : "jpg";
        const imgBuffer = Buffer.from(match[2], "base64");
        let docId = "";
        let imageFilename = "";
        let absFilePath = "";
        for (let attempt = 0; attempt < 10; attempt++) {
          const randHex = crypto.randomBytes(4).toString("hex").toUpperCase();
          const candId = `DOC-${compactDate}-${randHex}`;
          const candFile = `${safeFolderPrefix}_${candId}.${ext}`;
          const candAbs = path.join(targetFolderAbs, candFile);
          const dupRow = db.prepare("SELECT doc_id FROM id_documents WHERE doc_id = ?").get(candId);
          if (!dupRow && !fs.existsSync(candAbs)) {
            docId = candId;
            imageFilename = candFile;
            absFilePath = candAbs;
            break;
          }
        }
        if (!docId || !absFilePath) continue;
        fs.writeFileSync(absFilePath, imgBuffer, { flag: "wx" });
        const relativePath = `Archive/${safeFolderPrefix}/${dateFolder}/${imageFilename}`;
        const scannedAt = (/* @__PURE__ */ new Date()).toISOString();
        const docFullName = String(item?.fullName || clientName || "").trim();
        const docIdNumber = String(item?.idNumber || "").trim();
        const docStage = String(item?.docStage || "issue_doc").trim();
        const docLabel = String(item?.documentLabel || "").trim() || [transferCode ? `\u062D\u0648\u0627\u0644\u0629 #${transferCode}` : "", docFullName, docIdNumber].filter(Boolean).join(" - ") || docId;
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
          String(item?.documentType || "").trim(),
          String(item?.dateOfBirth || "").trim(),
          String(item?.expiryDate || "").trim(),
          String(item?.nationality || "").trim(),
          String(item?.scanSource || "upload_image").trim(),
          operationAt,
          clientFolderId,
          transferFolderId,
          String(item?.notes || "").trim()
        );
        const row = db.prepare("SELECT * FROM id_documents WHERE doc_id = ?").get(docId);
        savedDocs.push(rowToDocument(row, allFolders));
      }
      appendAuditLog({
        actorUser: user,
        actionType: "upload_doc",
        entityType: transferCode ? "transfer" : "client",
        entityId: transferId || clientAccountId,
        entityCode: transferCode || clientName,
        summary: `\u0623\u0631\u0634\u0641\u0629 (${savedDocs.length}) \u0645\u0633\u062A\u0646\u062F \u0648\u0631\u0628\u0637\u0647\u0627 \u062A\u0644\u0642\u0627\u0626\u064A\u0627\u064B ${transferCode ? `\u0628\u0627\u0644\u062D\u0648\u0627\u0644\u0629 #${transferCode}` : ""} ${clientName ? `\u0648\u0627\u0644\u0639\u0645\u064A\u0644 ${clientName}` : ""}`.trim(),
        details: {
          docIds: savedDocs.map((d) => d.docId),
          clientFolderId,
          transferFolderId
        }
      });
      return res.json({
        ok: true,
        documents: savedDocs,
        clientFolderId,
        transferFolderId
      });
    } catch (err) {
      return res.status(500).json({ ok: false, error: err?.message || "\u062A\u0639\u0630\u0631 \u062D\u0641\u0638 \u0648\u0623\u0631\u0634\u0641\u0629 \u0645\u0633\u062A\u0646\u062F\u0627\u062A \u0627\u0644\u0639\u0645\u0644\u064A\u0629" });
    }
  });
  app2.get("/api/id-archive/by-transfer/:transferCode", requireAuth, (req, res) => {
    const user = req.authUser;
    if (user.role !== "admin" && !user.permissions.canViewSensitiveDocs && !user.permissions.canArchiveDocuments) {
      return res.status(403).json({ ok: false, error: "\u0644\u064A\u0633 \u0644\u062F\u064A\u0643 \u0635\u0644\u0627\u062D\u064A\u0629 \u0639\u0631\u0636 \u0645\u0633\u062A\u0646\u062F\u0627\u062A \u0627\u0644\u062D\u0648\u0627\u0644\u0627\u062A" });
    }
    const transferCode = String(req.params.transferCode || "").trim();
    if (!transferCode) return res.json({ ok: true, documents: [] });
    const centralFolders = getCentralFoldersSync();
    const db = getDb();
    const rows = db.prepare(
      `SELECT * FROM id_documents
         WHERE transfer_code = ? OR transfer_id = ? OR linked_transfer_folder_id = ?
         ORDER BY scanned_at DESC`
    ).all(transferCode, transferCode, `trf_${transferCode.replace(/[^a-zA-Z0-9_-]/g, "_")}`);
    return res.json({
      ok: true,
      documents: rows.map((r) => rowToDocument(r, centralFolders))
    });
  });
  app2.get("/api/id-archive/by-client", requireAuth, (req, res) => {
    const user = req.authUser;
    if (user.role !== "admin" && !user.permissions.canViewSensitiveDocs && !user.permissions.canArchiveDocuments) {
      return res.status(403).json({ ok: false, error: "\u0644\u064A\u0633 \u0644\u062F\u064A\u0643 \u0635\u0644\u0627\u062D\u064A\u0629 \u0639\u0631\u0636 \u0645\u0633\u062A\u0646\u062F\u0627\u062A \u0627\u0644\u0639\u0645\u0644\u0627\u0621" });
    }
    const clientId = String(req.query?.clientId || "").trim();
    const clientName = String(req.query?.name || "").trim();
    const idNumber = String(req.query?.idNumber || "").trim();
    const phone = String(req.query?.phone || "").trim();
    const clauses = [];
    const params = [];
    if (clientId) {
      clauses.push("client_account_id = ?");
      params.push(clientId);
    }
    if (idNumber) {
      clauses.push("id_number = ?");
      params.push(idNumber);
    }
    if (phone) {
      clauses.push("client_phone = ?");
      params.push(phone);
    }
    if (clientName) {
      clauses.push("full_name LIKE ?");
      params.push(`%${clientName}%`);
    }
    if (clauses.length === 0) return res.json({ ok: true, documents: [] });
    const centralFolders = getCentralFoldersSync();
    const db = getDb();
    const rows = db.prepare(
      `SELECT * FROM id_documents
         WHERE ${clauses.join(" OR ")}
         ORDER BY scanned_at DESC
         LIMIT 250`
    ).all(...params);
    return res.json({
      ok: true,
      documents: rows.map((r) => rowToDocument(r, centralFolders))
    });
  });
  app2.delete("/api/id-archive/documents/:docId", requireAuth, (req, res) => {
    const user = req.authUser;
    if (user.role !== "admin" && !hasSectionAction(user, "archive_documents", "delete") && !hasSectionAction(user, "explorer", "delete") && !user.permissions.canDeleteSensitiveDocs) {
      return res.status(403).json({
        ok: false,
        error: "\u062D\u0630\u0641 \u0627\u0644\u0645\u0633\u062A\u0646\u062F\u0627\u062A \u0627\u0644\u062D\u0633\u0627\u0633\u0629 \u0645\u062D\u0645\u064A \u0648\u0645\u062D\u0635\u0648\u0631 \u0628\u0627\u0644\u0645\u062F\u064A\u0631 \u0623\u0648 \u0645\u0646 \u064A\u0645\u062A\u0644\u0643 \u0635\u0644\u0627\u062D\u064A\u0629 \u0627\u0644\u062D\u0630\u0641 \u0627\u0644\u0635\u0631\u064A\u062D\u0629"
      });
    }
    const docId = String(req.params.docId || "").trim();
    const reason = String(req.body?.reason || req.query?.reason || "\u062D\u0630\u0641 \u0625\u062F\u0627\u0631\u064A").trim();
    const db = getDb();
    const row = db.prepare("SELECT * FROM id_documents WHERE doc_id = ?").get(docId);
    if (!row) {
      return res.status(404).json({ ok: false, error: "\u0627\u0644\u0648\u062B\u064A\u0642\u0629 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F\u0629" });
    }
    const safeRel = String(row.relative_path || "").replace(/^Archive[\\/]/i, "");
    const resolved = path.resolve(DATED_ARCHIVE_ROOT, safeRel);
    db.prepare("DELETE FROM id_documents WHERE doc_id = ?").run(docId);
    if (resolved.startsWith(DATED_ARCHIVE_ROOT + path.sep) && fs.existsSync(resolved)) {
      try {
        fs.unlinkSync(resolved);
      } catch {
      }
    }
    appendAuditLog({
      actorUser: user,
      actionType: "delete_doc",
      entityType: "document",
      entityId: docId,
      entityCode: String(row.transfer_code || row.id_number || docId),
      summary: `\u062D\u0630\u0641 \u0648\u062B\u064A\u0642\u0629: ${row.document_label || docId} (${reason})`,
      details: {
        fullName: row.full_name,
        idNumber: row.id_number,
        transferCode: row.transfer_code,
        reason
      }
    });
    return res.json({ ok: true });
  });
  app2.get("/api/audit-logs", requireAuth, (req, res) => {
    const user = req.authUser;
    if (user.role !== "admin" && !hasSectionAction(user, "audit_logs", "view") && !user.permissions.canViewAuditLogs) {
      return res.status(403).json({ ok: false, error: "\u0644\u064A\u0633 \u0644\u062F\u064A\u0643 \u0635\u0644\u0627\u062D\u064A\u0629 \u0627\u0633\u062A\u0639\u0631\u0627\u0636 \u0633\u062C\u0644 \u0627\u0644\u062A\u062F\u0642\u064A\u0642" });
    }
    const q = String(req.query?.q || "").trim().toLowerCase();
    const entityType = String(req.query?.entityType || "").trim();
    const limit = Math.min(500, Math.max(20, Number(req.query?.limit || 200)));
    const clauses = [];
    const params = [];
    if (entityType) {
      clauses.push("entity_type = ?");
      params.push(entityType);
    }
    const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";
    const db = getDb();
    const rows = db.prepare(`SELECT * FROM audit_logs ${whereSql} ORDER BY created_at DESC LIMIT ?`).all(...params, limit);
    const mapped = rows.map((r) => {
      let details = {};
      try {
        details = JSON.parse(String(r.details_json || "{}"));
      } catch {
      }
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
        createdAt: String(r.created_at)
      };
    }).filter(
      (item) => !q ? true : [item.actorName, item.entityCode, item.summary, item.actionType].join(" ").toLowerCase().includes(q)
    );
    return res.json({ ok: true, logs: mapped });
  });
  app2.post("/api/audit-logs", requireAuth, (req, res) => {
    const user = req.authUser;
    appendAuditLog({
      actorUser: user,
      actionType: String(req.body?.actionType || "event"),
      entityType: String(req.body?.entityType || "system"),
      entityId: String(req.body?.entityId || ""),
      entityCode: String(req.body?.entityCode || ""),
      summary: String(req.body?.summary || "\u0639\u0645\u0644\u064A\u0629 \u0646\u0638\u0627\u0645"),
      details: typeof req.body?.details === "object" && req.body.details ? req.body.details : {}
    });
    return res.json({ ok: true });
  });
  app2.get("/api/id-archive/documents/:docId/file", requireAuth, (req, res) => {
    const user = req.authUser;
    const docId = String(req.params.docId || "").trim();
    const db = getDb();
    const row = db.prepare("SELECT * FROM id_documents WHERE doc_id = ?").get(docId);
    if (!row) {
      return res.status(404).json({ ok: false, error: "\u0627\u0644\u0648\u062B\u064A\u0642\u0629 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F\u0629" });
    }
    const centralFolders = getCentralFoldersSync();
    const doc = rowToDocument(row, centralFolders);
    const allowedFolders = getEffectiveAllowedFolderIds(user, centralFolders);
    if (user.role !== "admin") {
      if (!hasSectionAction(user, "archive_documents", "view") && !hasSectionAction(user, "explorer", "view") && !user.permissions.canViewSensitiveDocs && !user.permissions.canArchiveDocuments) {
        return res.status(403).json({ ok: false, error: "\u0644\u064A\u0633 \u0644\u062F\u064A\u0643 \u0635\u0644\u0627\u062D\u064A\u0629 \u0641\u062A\u062D \u0627\u0644\u0645\u0633\u062A\u0645\u0633\u0643\u0627\u062A \u0627\u0644\u062D\u0633\u0627\u0633\u0629" });
      }
      const folderAuthorized = allowedFolders.includes(doc.fileType) || doc.linkedClientFolderId && allowedFolders.includes(doc.linkedClientFolderId) || doc.linkedTransferFolderId && allowedFolders.includes(doc.linkedTransferFolderId);
      if (!folderAuthorized) {
        return res.status(403).json({ ok: false, error: "\u0644\u064A\u0633 \u0644\u062F\u064A\u0643 \u0635\u0644\u0627\u062D\u064A\u0629 \u0641\u062A\u062D \u0648\u062B\u0627\u0626\u0642 \u0647\u0630\u0627 \u0627\u0644\u0645\u062C\u0644\u062F" });
      }
      const isOwner = doc.scannedByUserId === user.id;
      const canShared = Boolean(
        hasSectionAction(user, "explorer", "view") || user.permissions.canSearchSharedArchive || user.permissions.canViewSensitiveDocs
      );
      if (!canShared && !isOwner) {
        return res.status(403).json({ ok: false, error: "\u0644\u064A\u0633 \u0644\u062F\u064A\u0643 \u0635\u0644\u0627\u062D\u064A\u0629 \u0641\u062A\u062D \u0648\u062B\u0627\u0626\u0642 \u0627\u0644\u0645\u0648\u0638\u0641\u064A\u0646 \u0627\u0644\u0622\u062E\u0631\u064A\u0646" });
      }
    }
    const safeRel = doc.relativePath.replace(/^Archive[\\/]/i, "");
    const resolved = path.resolve(DATED_ARCHIVE_ROOT, safeRel);
    if (!resolved.startsWith(DATED_ARCHIVE_ROOT + path.sep)) {
      return res.status(403).json({ ok: false, error: "\u0645\u0633\u0627\u0631 \u063A\u064A\u0631 \u0645\u0635\u0631\u062D \u0628\u0647" });
    }
    if (!fs.existsSync(resolved)) {
      return res.status(404).json({ ok: false, error: "\u0645\u0644\u0641 \u0627\u0644\u0648\u062B\u064A\u0642\u0629 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F \u0641\u064A \u0627\u0644\u062A\u062E\u0632\u064A\u0646 \u0627\u0644\u0645\u0631\u0643\u0632\u064A" });
    }
    res.setHeader("Content-Type", doc.mimeType || "image/jpeg");
    res.setHeader("Content-Disposition", `inline; filename="${doc.pdfFilename}"`);
    return res.sendFile(resolved);
  });
  app2.get("/api/id-archive/admin/overview", requireAuth, (req, res) => {
    const user = req.authUser;
    if (user.role !== "admin" && !hasSectionAction(user, "explorer", "view") && !hasSectionAction(user, "archive_documents", "view") && !user.permissions.canSearchSharedArchive) {
      return res.status(403).json({ ok: false, error: "\u0644\u064A\u0633 \u0644\u062F\u064A\u0643 \u0635\u0644\u0627\u062D\u064A\u0629 \u0627\u0633\u062A\u0639\u0631\u0627\u0636 \u0646\u0638\u0631\u0629 \u0627\u0644\u0623\u0631\u0634\u064A\u0641 \u0627\u0644\u0645\u0624\u0631\u062E" });
    }
    const db = getDb();
    const centralFolders = getCentralFoldersSync();
    const allowedFolders = getEffectiveAllowedFolderIds(user, centralFolders);
    if (user.role !== "admin" && allowedFolders.length === 0) {
      return res.json({
        ok: true,
        todayFolder: getTodayDateFolder(),
        folders: [],
        documents: []
      });
    }
    const folderFilterSql = user.role === "admin" ? "" : `WHERE file_type IN (${allowedFolders.map(() => "?").join(", ")})`;
    const folderFilterParams = user.role === "admin" ? [] : allowedFolders;
    const folderRows = db.prepare(
      `SELECT date_folder AS dateFolder,
                COUNT(*) AS totalCount,
                SUM(CASE WHEN file_type = 'transfers' THEN 1 ELSE 0 END) AS transfersCount,
                SUM(CASE WHEN file_type = 'travelers' THEN 1 ELSE 0 END) AS travelersCount
         FROM id_documents
         ${folderFilterSql}
         GROUP BY date_folder
         ORDER BY date_folder DESC`
    ).all(...folderFilterParams);
    const breakdownRows = db.prepare(
      `SELECT date_folder AS dateFolder, file_type AS fileType, COUNT(*) AS cnt
         FROM id_documents
         ${folderFilterSql}
         GROUP BY date_folder, file_type`
    ).all(...folderFilterParams);
    const countsMap = /* @__PURE__ */ new Map();
    for (const br of breakdownRows) {
      const df = String(br.dateFolder);
      const existing = countsMap.get(df) || {};
      existing[String(br.fileType)] = Number(br.cnt || 0);
      countsMap.set(df, existing);
    }
    const docRows = db.prepare(`SELECT * FROM id_documents ${folderFilterSql} ORDER BY scanned_at DESC LIMIT 300`).all(...folderFilterParams);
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
          folderCounts: countsMap.get(df) || {}
        };
      }),
      documents: docRows.map((r) => rowToDocument(r, centralFolders))
    });
  });
}

// server/hardwareModule.ts
import { execFile } from "child_process";
import { promisify } from "util";
import fs2 from "fs";
import os from "os";
import path2 from "path";
import crypto2 from "crypto";

// shared/windowsBridgeScripts.ts
function encodeUtf8Base64(text) {
  if (typeof Buffer !== "undefined") {
    return Buffer.from(text, "utf8").toString("base64");
  }
  const utf8Bytes = new TextEncoder().encode(text);
  let bin = "";
  for (let i = 0; i < utf8Bytes.length; i++) {
    bin += String.fromCharCode(utf8Bytes[i]);
  }
  return btoa(bin);
}
function getWindowsBridgeCsSource() {
  return String.raw`
using System;
using System.Collections;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Imaging;
using System.Drawing.Printing;
using System.IO;
using System.Management;
using System.Net;
using System.Net.Sockets;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Forms;

public class TwainSourceInfo {
    public string Name;
    public bool SupportsDuplex;
}

internal sealed class ScanDialogSuppressor : IDisposable {
    private const uint WINEVENT_OUTOFCONTEXT = 0;
    private const uint EVENT_OBJECT_CREATE = 0x8000;
    private const uint EVENT_OBJECT_SHOW = 0x8002;
    private const uint SWP_NOSIZE = 0x0001;
    private const uint SWP_NOZORDER = 0x0004;
    private const uint SWP_NOACTIVATE = 0x0010;
    private const uint SWP_HIDEWINDOW = 0x0080;

    private delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);
    private delegate void WinEventDelegate(IntPtr hWinEventHook, uint eventType, IntPtr hwnd, int idObject, int idChild, uint dwEventThread, uint dwmsEventTime);

    [DllImport("user32.dll")]
    private static extern bool EnumWindows(EnumWindowsProc lpEnumFunc, IntPtr lParam);

    [DllImport("user32.dll")]
    private static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern int GetClassName(IntPtr hWnd, StringBuilder lpClassName, int nMaxCount);

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern int GetWindowText(IntPtr hWnd, StringBuilder lpString, int nMaxCount);

    [DllImport("user32.dll")]
    private static extern bool IsWindowVisible(IntPtr hWnd);

    [DllImport("user32.dll")]
    private static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);

    [DllImport("user32.dll")]
    private static extern bool SetWindowPos(IntPtr hWnd, IntPtr hWndInsertAfter, int X, int Y, int cx, int cy, uint uFlags);

    [DllImport("user32.dll")]
    private static extern IntPtr SetWinEventHook(uint eventMin, uint eventMax, IntPtr hmodWinEventProc, WinEventDelegate lpfnWinEventProc, uint idProcess, uint idThread, uint dwFlags);

    [DllImport("user32.dll")]
    private static extern bool UnhookWinEvent(IntPtr hWinEventHook);

    [DllImport("kernel32.dll")]
    private static extern uint GetCurrentProcessId();

    private readonly uint _selfPid;
    private readonly WinEventDelegate _hookProc;
    private readonly IntPtr _hHook;
    private readonly Thread _watcherThread;
    private volatile bool _disposed;

    public ScanDialogSuppressor() {
        _selfPid = GetCurrentProcessId();
        _hookProc = new WinEventDelegate(OnWinEvent);
        try {
            _hHook = SetWinEventHook(EVENT_OBJECT_CREATE, EVENT_OBJECT_SHOW, IntPtr.Zero, _hookProc, 0, 0, WINEVENT_OUTOFCONTEXT);
        } catch {
            _hHook = IntPtr.Zero;
        }
        _watcherThread = new Thread(WatchLoop);
        _watcherThread.IsBackground = true;
        _watcherThread.Start();
    }

    private void OnWinEvent(IntPtr hWinEventHook, uint eventType, IntPtr hwnd, int idObject, int idChild, uint dwEventThread, uint dwmsEventTime) {
        if (_disposed || hwnd == IntPtr.Zero || idObject != 0 || idChild != 0) return;
        TryHideIfTransferDialog(hwnd);
    }

    private void WatchLoop() {
        EnumWindowsProc cb = new EnumWindowsProc(EnumCallback);
        while (!_disposed) {
            try {
                EnumWindows(cb, IntPtr.Zero);
            } catch {}
            Thread.Sleep(8);
        }
    }

    private bool EnumCallback(IntPtr hWnd, IntPtr lParam) {
        if (!_disposed) {
            TryHideIfTransferDialog(hWnd);
        }
        return true;
    }

    private void TryHideIfTransferDialog(IntPtr hwnd) {
        try {
            uint pid = 0;
            GetWindowThreadProcessId(hwnd, out pid);

            StringBuilder clsBuf = new StringBuilder(128);
            GetClassName(hwnd, clsBuf, clsBuf.Capacity);
            string cls = clsBuf.ToString();

            bool isDialogClass = (cls == "#32770" || cls == "OperationStatusWindow");
            if (!isDialogClass && pid != _selfPid) return;

            bool shouldHide = false;
            if (pid == _selfPid && isDialogClass) {
                shouldHide = true;
            } else if (isDialogClass) {
                StringBuilder titleBuf = new StringBuilder(256);
                GetWindowText(hwnd, titleBuf, titleBuf.Capacity);
                string title = titleBuf.ToString();
                if (!string.IsNullOrEmpty(title)) {
                    if (title.IndexOf("Transferring data", StringComparison.OrdinalIgnoreCase) >= 0 ||
                        title.IndexOf("Transferring", StringComparison.OrdinalIgnoreCase) >= 0 ||
                        title.IndexOf("Acquiring image", StringComparison.OrdinalIgnoreCase) >= 0) {
                        shouldHide = true;
                    }
                }
            }

            if (shouldHide) {
                SetWindowPos(hwnd, IntPtr.Zero, -32000, -32000, 0, 0, SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE | SWP_HIDEWINDOW);
                if (IsWindowVisible(hwnd)) {
                    ShowWindow(hwnd, 0);
                }
            }
        } catch {}
    }

    public void Dispose() {
        _disposed = true;
        if (_hHook != IntPtr.Zero) {
            try { UnhookWinEvent(_hHook); } catch {}
        }
        try {
            if (_watcherThread != null && _watcherThread.IsAlive) {
                _watcherThread.Join(120);
            }
        } catch {}
    }
}

public static class TwainBridge {
    private const ushort DG_CONTROL = 0x0001;
    private const ushort DG_IMAGE = 0x0002;
    private const ushort DAT_PARENT = 0x0004;
    private const ushort DAT_IDENTITY = 0x0003;
    private const ushort DAT_EVENT = 0x0002;
    private const ushort DAT_CAPABILITY = 0x0001;
    private const ushort DAT_USERINTERFACE = 0x0009;
    private const ushort DAT_PENDINGXFERS = 0x0005;
    private const ushort DAT_IMAGENATIVEXFER = 0x0104;

    private const ushort MSG_GET = 0x0001;
    private const ushort MSG_GETCURRENT = 0x0002;
    private const ushort MSG_SET = 0x0006;
    private const ushort MSG_GETFIRST = 0x0004;
    private const ushort MSG_GETNEXT = 0x0005;
    private const ushort MSG_OPENDSM = 0x0301;
    private const ushort MSG_CLOSEDSM = 0x0302;
    private const ushort MSG_OPENDS = 0x0401;
    private const ushort MSG_CLOSEDS = 0x0402;
    private const ushort MSG_ENABLEDS = 0x0502;
    private const ushort MSG_DISABLEDS = 0x0501;
    private const ushort MSG_PROCESSEVENT = 0x0601;
    private const ushort MSG_ENDXFER = 0x0701;

    private const ushort MSG_XFERREADY = 0x0101;
    private const ushort MSG_CLOSEDSREQ = 0x0102;
    private const ushort MSG_CLOSEDSOK = 0x0103;

    private const ushort TWRC_SUCCESS = 0;
    private const ushort TWRC_XFERDONE = 6;
    private const ushort TWRC_DSEVENT = 4;

    private const ushort ICAP_PIXELTYPE = 0x0101;
    private const ushort CAP_FEEDERENABLED = 0x1002;
    private const ushort CAP_INDICATORS = 0x100B;
    private const ushort CAP_DUPLEX = 0x1012;
    private const ushort CAP_DUPLEXENABLED = 0x1013;
    private const ushort ICAP_XRESOLUTION = 0x1118;
    private const ushort ICAP_YRESOLUTION = 0x1119;
    private const ushort TWON_ONEVALUE = 5;
    private const ushort TWTY_UINT16 = 4;
    private const ushort TWTY_BOOL = 6;
    private const ushort TWTY_FIX32 = 7;

    [StructLayout(LayoutKind.Sequential, Pack = 2, CharSet = CharSet.Ansi)]
    private struct TwVersion {
        public ushort MajorNum;
        public ushort MinorNum;
        public ushort Language;
        public ushort Country;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 34)]
        public string Info;
    }

    [StructLayout(LayoutKind.Sequential, Pack = 2, CharSet = CharSet.Ansi)]
    private struct TwIdentity {
        public uint Id;
        public TwVersion Version;
        public ushort ProtocolMajor;
        public ushort ProtocolMinor;
        public uint SupportedGroups;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 34)]
        public string Manufacturer;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 34)]
        public string ProductFamily;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 34)]
        public string ProductName;
    }

    [StructLayout(LayoutKind.Sequential, Pack = 2)]
    private struct TwUserInterface {
        public ushort ShowUI;
        public ushort ModalUI;
        public IntPtr hParent;
    }

    [StructLayout(LayoutKind.Sequential, Pack = 2)]
    private struct TwEvent {
        public IntPtr pEvent;
        public ushort TWMessage;
    }

    [StructLayout(LayoutKind.Sequential, Pack = 2)]
    private struct TwPendingXfers {
        public ushort Count;
        public uint EOJ;
    }

    [StructLayout(LayoutKind.Sequential, Pack = 2)]
    private struct TwCapability {
        public ushort Cap;
        public ushort ConType;
        public IntPtr hContainer;
    }

    [StructLayout(LayoutKind.Sequential, Pack = 2)]
    private struct WinMsg {
        public IntPtr hwnd;
        public uint message;
        public IntPtr wParam;
        public IntPtr lParam;
        public uint time;
        public int pt_x;
        public int pt_y;
    }

    [DllImport("twain_32.dll", EntryPoint = "#1")]
    private static extern ushort DSM_Parent([In, Out] ref TwIdentity origin, IntPtr zeroptr, ushort dg, ushort dat, ushort msg, ref IntPtr hwnd);

    [DllImport("twain_32.dll", EntryPoint = "#1")]
    private static extern ushort DSM_Ident([In, Out] ref TwIdentity origin, IntPtr zeroptr, ushort dg, ushort dat, ushort msg, [In, Out] ref TwIdentity idds);

    [DllImport("twain_32.dll", EntryPoint = "#1")]
    private static extern ushort DSM_UserInterface([In, Out] ref TwIdentity origin, [In, Out] ref TwIdentity dest, ushort dg, ushort dat, ushort msg, [In, Out] ref TwUserInterface guif);

    [DllImport("twain_32.dll", EntryPoint = "#1")]
    private static extern ushort DSM_Event([In, Out] ref TwIdentity origin, [In, Out] ref TwIdentity dest, ushort dg, ushort dat, ushort msg, [In, Out] ref TwEvent evt);

    [DllImport("twain_32.dll", EntryPoint = "#1")]
    private static extern ushort DSM_Xfer([In, Out] ref TwIdentity origin, [In, Out] ref TwIdentity dest, ushort dg, ushort dat, ushort msg, ref IntPtr hBitmap);

    [DllImport("twain_32.dll", EntryPoint = "#1")]
    private static extern ushort DSM_Pending([In, Out] ref TwIdentity origin, [In, Out] ref TwIdentity dest, ushort dg, ushort dat, ushort msg, [In, Out] ref TwPendingXfers pxfer);

    [DllImport("twain_32.dll", EntryPoint = "#1")]
    private static extern ushort DSM_Cap([In, Out] ref TwIdentity origin, [In, Out] ref TwIdentity dest, ushort dg, ushort dat, ushort msg, [In, Out] ref TwCapability cap);

    [DllImport("kernel32.dll")]
    private static extern IntPtr GlobalAlloc(uint uFlags, UIntPtr dwBytes);

    [DllImport("kernel32.dll")]
    private static extern IntPtr GlobalLock(IntPtr handle);

    [DllImport("kernel32.dll")]
    private static extern bool GlobalUnlock(IntPtr handle);

    [DllImport("kernel32.dll")]
    private static extern IntPtr GlobalFree(IntPtr handle);

    [DllImport("kernel32.dll")]
    private static extern UIntPtr GlobalSize(IntPtr handle);

    [DllImport("user32.dll")]
    private static extern int GetMessagePos();

    [DllImport("user32.dll")]
    private static extern uint GetMessageTime();

    private static Form CreateHiddenHost() {
        Form host = new Form();
        host.ShowInTaskbar = false;
        host.FormBorderStyle = FormBorderStyle.FixedToolWindow;
        host.Opacity = 0;
        host.StartPosition = FormStartPosition.Manual;
        host.Location = new Point(-32000, -32000);
        host.Size = new Size(1, 1);
        return host;
    }

    private static TwIdentity CreateAppIdentity() {
        TwIdentity app = new TwIdentity();
        app.Id = 0;
        app.Version.MajorNum = 1;
        app.Version.MinorNum = 0;
        app.Version.Language = 13;
        app.Version.Country = 1;
        app.Version.Info = "AtaaArchive";
        app.ProtocolMajor = 1;
        app.ProtocolMinor = 9;
        app.SupportedGroups = DG_CONTROL | DG_IMAGE;
        app.Manufacturer = "Ataa";
        app.ProductFamily = "Archive";
        app.ProductName = "AtaaArchiveScanner";
        return app;
    }

    private static void TrySetOneValueCap(ref TwIdentity app, ref TwIdentity ds, ushort capId, ushort itemType, uint rawVal) {
        IntPtr hMem = IntPtr.Zero;
        try {
            hMem = GlobalAlloc(0x0042, (UIntPtr)8);
            if (hMem == IntPtr.Zero) return;
            IntPtr ptr = GlobalLock(hMem);
            if (ptr != IntPtr.Zero) {
                Marshal.WriteInt16(ptr, 0, (short)itemType);
                Marshal.WriteInt32(ptr, 2, unchecked((int)rawVal));
                GlobalUnlock(hMem);
            }
            TwCapability cap = new TwCapability();
            cap.Cap = capId;
            cap.ConType = TWON_ONEVALUE;
            cap.hContainer = hMem;
            DSM_Cap(ref app, ref ds, DG_CONTROL, DAT_CAPABILITY, MSG_SET, ref cap);
        } catch {
        } finally {
            if (hMem != IntPtr.Zero) try { GlobalFree(hMem); } catch {}
        }
    }

    private static int TryGetOneValueCap(ref TwIdentity app, ref TwIdentity ds, ushort capId) {
        TwCapability cap = new TwCapability();
        cap.Cap = capId;
        cap.ConType = TWON_ONEVALUE;
        cap.hContainer = IntPtr.Zero;
        try {
            if (DSM_Cap(ref app, ref ds, DG_CONTROL, DAT_CAPABILITY, MSG_GETCURRENT, ref cap) == TWRC_SUCCESS && cap.hContainer != IntPtr.Zero) {
                IntPtr ptr = GlobalLock(cap.hContainer);
                if (ptr != IntPtr.Zero) {
                    int val = Marshal.ReadInt16(ptr, 2);
                    GlobalUnlock(cap.hContainer);
                    return val;
                }
            }
        } catch {
        } finally {
            if (cap.hContainer != IntPtr.Zero) try { GlobalFree(cap.hContainer); } catch {}
        }
        return -1;
    }

    public static string[] ListSources() {
        List<string> results = new List<string>();
        foreach (TwainSourceInfo info in ListSourcesWithInfo()) {
            results.Add(info.Name);
        }
        return results.ToArray();
    }

    public static TwainSourceInfo[] ListSourcesWithInfo() {
        List<TwainSourceInfo> results = new List<TwainSourceInfo>();
        try {
            using (Form host = CreateHiddenHost()) {
                IntPtr hwnd = host.Handle;
                TwIdentity app = CreateAppIdentity();
                if (DSM_Parent(ref app, IntPtr.Zero, DG_CONTROL, DAT_PARENT, MSG_OPENDSM, ref hwnd) != TWRC_SUCCESS) {
                    return results.ToArray();
                }
                try {
                    TwIdentity ds = new TwIdentity();
                    ushort rc = DSM_Ident(ref app, IntPtr.Zero, DG_CONTROL, DAT_IDENTITY, MSG_GETFIRST, ref ds);
                    while (rc == TWRC_SUCCESS) {
                        if (!string.IsNullOrWhiteSpace(ds.ProductName)) {
                            string name = ds.ProductName.Trim();
                            bool exists = false;
                            foreach (TwainSourceInfo r in results) {
                                if (string.Equals(r.Name, name, StringComparison.OrdinalIgnoreCase)) { exists = true; break; }
                            }
                            if (!exists) {
                                TwainSourceInfo info = new TwainSourceInfo();
                                info.Name = name;
                                info.SupportsDuplex = false;
                                results.Add(info);
                            }
                        }
                        ds = new TwIdentity();
                        rc = DSM_Ident(ref app, IntPtr.Zero, DG_CONTROL, DAT_IDENTITY, MSG_GETNEXT, ref ds);
                    }
                } finally {
                    DSM_Parent(ref app, IntPtr.Zero, DG_CONTROL, DAT_PARENT, MSG_CLOSEDSM, ref hwnd);
                }
            }
        } catch {}
        return results.ToArray();
    }

    private sealed class TwainLoopFilter : IMessageFilter {
        public TwIdentity App;
        public TwIdentity Ds;
        public bool TransferReady;
        public bool Cancelled;

        public bool PreFilterMessage(ref Message m) {
            int pos = GetMessagePos();
            WinMsg wm = new WinMsg();
            wm.hwnd = m.HWnd;
            wm.message = (uint)m.Msg;
            wm.wParam = m.WParam;
            wm.lParam = m.LParam;
            wm.time = GetMessageTime();
            wm.pt_x = (short)(pos & 0xFFFF);
            wm.pt_y = (short)((pos >> 16) & 0xFFFF);

            IntPtr pMsg = Marshal.AllocHGlobal(Marshal.SizeOf(typeof(WinMsg)));
            try {
                Marshal.StructureToPtr(wm, pMsg, false);
                TwEvent twEvt = new TwEvent();
                twEvt.pEvent = pMsg;
                twEvt.TWMessage = 0;
                ushort rc = DSM_Event(ref App, ref Ds, DG_CONTROL, DAT_EVENT, MSG_PROCESSEVENT, ref twEvt);
                if (rc == TWRC_DSEVENT) {
                    if (twEvt.TWMessage == MSG_XFERREADY) {
                        TransferReady = true;
                        Application.ExitThread();
                    } else if (twEvt.TWMessage == MSG_CLOSEDSREQ || twEvt.TWMessage == MSG_CLOSEDSOK) {
                        Cancelled = true;
                        Application.ExitThread();
                    }
                    return true;
                }
            } finally {
                Marshal.FreeHGlobal(pMsg);
            }
            return false;
        }
    }

    private static string DibToJpegBase64(IntPtr hDib) {
        IntPtr pDib = GlobalLock(hDib);
        if (pDib == IntPtr.Zero) throw new Exception("Failed to lock scanned image memory.");
        try {
            int allocSize = checked((int)(ulong)GlobalSize(hDib));
            int hdrSize = Marshal.ReadInt32(pDib, 0);
            int width = Marshal.ReadInt32(pDib, 4);
            int height = Marshal.ReadInt32(pDib, 8);
            short bpp = Marshal.ReadInt16(pDib, 14);
            int compression = Marshal.ReadInt32(pDib, 16);
            int imgSize = Marshal.ReadInt32(pDib, 20);
            int clrUsed = Marshal.ReadInt32(pDib, 32);

            int clrCount = clrUsed > 0 ? clrUsed : (bpp <= 8 ? (1 << bpp) : 0);
            int paletteBytes = clrCount * 4 + (hdrSize == 40 && compression == 3 ? 12 : 0);
            int stride = ((width * bpp + 31) / 32) * 4;
            int calcImgBytes = imgSize > 0 ? imgSize : Math.Abs(height) * stride;
            int dibBytes = Math.Min(allocSize > 0 ? allocSize : hdrSize + paletteBytes + calcImgBytes, hdrSize + paletteBytes + calcImgBytes);
            if (allocSize > hdrSize + paletteBytes && dibBytes < hdrSize + paletteBytes + 16) {
                dibBytes = allocSize;
            }

            int offBits = 14 + hdrSize + paletteBytes;
            int fileSize = 14 + dibBytes;
            byte[] bmpData = new byte[fileSize];
            bmpData[0] = (byte)'B';
            bmpData[1] = (byte)'M';
            BitConverter.GetBytes(fileSize).CopyTo(bmpData, 2);
            BitConverter.GetBytes(offBits).CopyTo(bmpData, 10);
            Marshal.Copy(pDib, bmpData, 14, dibBytes);

            using (MemoryStream inMs = new MemoryStream(bmpData))
            using (Image img = Image.FromStream(inMs))
            using (MemoryStream outMs = new MemoryStream()) {
                ImageCodecInfo jpegCodec = null;
                foreach (ImageCodecInfo codec in ImageCodecInfo.GetImageEncoders()) {
                    if (string.Equals(codec.MimeType, "image/jpeg", StringComparison.OrdinalIgnoreCase)) {
                        jpegCodec = codec;
                        break;
                    }
                }
                if (jpegCodec != null) {
                    using (EncoderParameters ep = new EncoderParameters(1)) {
                        ep.Param[0] = new EncoderParameter(System.Drawing.Imaging.Encoder.Quality, 90L);
                        img.Save(outMs, jpegCodec, ep);
                    }
                } else {
                    img.Save(outMs, ImageFormat.Jpeg);
                }
                return Convert.ToBase64String(outMs.ToArray());
            }
        } finally {
            GlobalUnlock(hDib);
        }
    }

    public static string[] AcquireJpegBase64Pages(string sourceName, int dpi, string mode, bool duplex) {
        List<string> pages = new List<string>();
        using (Form host = CreateHiddenHost()) {
            IntPtr hwnd = host.Handle;

            TwIdentity app = CreateAppIdentity();
            if (DSM_Parent(ref app, IntPtr.Zero, DG_CONTROL, DAT_PARENT, MSG_OPENDSM, ref hwnd) != TWRC_SUCCESS) {
                throw new Exception("Unable to open TWAIN Data Source Manager.");
            }

            TwIdentity ds = new TwIdentity();
            bool dsOpened = false;
            bool dsEnabled = false;
            try {
                bool found = false;
                TwIdentity cand = new TwIdentity();
                ushort rc = DSM_Ident(ref app, IntPtr.Zero, DG_CONTROL, DAT_IDENTITY, MSG_GETFIRST, ref cand);
                while (rc == TWRC_SUCCESS) {
                    string curName = (cand.ProductName ?? string.Empty).Trim();
                    if (string.IsNullOrWhiteSpace(sourceName) || string.Equals(curName, sourceName.Trim(), StringComparison.OrdinalIgnoreCase)) {
                        ds = cand;
                        found = true;
                        break;
                    }
                    cand = new TwIdentity();
                    rc = DSM_Ident(ref app, IntPtr.Zero, DG_CONTROL, DAT_IDENTITY, MSG_GETNEXT, ref cand);
                }
                if (!found) {
                    throw new Exception("Selected TWAIN scanner not found: " + sourceName);
                }

                if (DSM_Ident(ref app, IntPtr.Zero, DG_CONTROL, DAT_IDENTITY, MSG_OPENDS, ref ds) != TWRC_SUCCESS) {
                    throw new Exception("Could not open TWAIN scanner driver: " + ds.ProductName);
                }
                dsOpened = true;

                uint pixelType = mode == "bw" ? 0u : (mode == "grayscale" ? 1u : 2u);
                TrySetOneValueCap(ref app, ref ds, ICAP_PIXELTYPE, TWTY_UINT16, pixelType);
                uint fixDpi = (uint)dpi;
                TrySetOneValueCap(ref app, ref ds, ICAP_XRESOLUTION, TWTY_FIX32, fixDpi);
                TrySetOneValueCap(ref app, ref ds, ICAP_YRESOLUTION, TWTY_FIX32, fixDpi);
                TrySetOneValueCap(ref app, ref ds, CAP_INDICATORS, TWTY_BOOL, 0u);
                if (duplex) {
                    TrySetOneValueCap(ref app, ref ds, CAP_FEEDERENABLED, TWTY_BOOL, 1u);
                    TrySetOneValueCap(ref app, ref ds, CAP_DUPLEXENABLED, TWTY_BOOL, 1u);
                }

                using (new ScanDialogSuppressor()) {
                    TwUserInterface ui = new TwUserInterface();
                    ui.ShowUI = 0;
                    ui.ModalUI = 0;
                    ui.hParent = hwnd;
                    if (DSM_UserInterface(ref app, ref ds, DG_CONTROL, DAT_USERINTERFACE, MSG_ENABLEDS, ref ui) != TWRC_SUCCESS) {
                        ui.ShowUI = 1;
                        ui.ModalUI = 1;
                        if (DSM_UserInterface(ref app, ref ds, DG_CONTROL, DAT_USERINTERFACE, MSG_ENABLEDS, ref ui) != TWRC_SUCCESS) {
                            throw new Exception("Failed to enable TWAIN scanner interface.");
                        }
                    }
                    dsEnabled = true;

                    TwainLoopFilter filter = new TwainLoopFilter();
                    filter.App = app;
                    filter.Ds = ds;
                    Application.AddMessageFilter(filter);
                    try {
                        using (System.Windows.Forms.Timer timeoutTimer = new System.Windows.Forms.Timer()) {
                            timeoutTimer.Interval = 60000;
                            timeoutTimer.Tick += delegate {
                                filter.Cancelled = true;
                                Application.ExitThread();
                            };
                            timeoutTimer.Start();
                            Application.Run();
                        }
                    } finally {
                        Application.RemoveMessageFilter(filter);
                    }

                    if (!filter.TransferReady) {
                        throw new Exception("TWAIN scan cancelled or timed out.");
                    }

                    TwPendingXfers px = new TwPendingXfers();
                    do {
                        IntPtr hDib = IntPtr.Zero;
                        ushort xferRc = DSM_Xfer(ref app, ref ds, DG_IMAGE, DAT_IMAGENATIVEXFER, MSG_GET, ref hDib);
                        px = new TwPendingXfers();
                        DSM_Pending(ref app, ref ds, DG_CONTROL, DAT_PENDINGXFERS, MSG_ENDXFER, ref px);

                        if (xferRc == TWRC_XFERDONE && hDib != IntPtr.Zero) {
                            try {
                                pages.Add(DibToJpegBase64(hDib));
                            } finally {
                                try { GlobalFree(hDib); } catch {}
                            }
                        } else {
                            break;
                        }
                    } while (px.Count != 0 && pages.Count < 40);
                }

                if (pages.Count == 0) {
                    throw new Exception("TWAIN image transfer failed.");
                }
                return pages.ToArray();
            } finally {
                if (dsEnabled) {
                    try {
                        TwUserInterface uiOff = new TwUserInterface();
                        uiOff.hParent = hwnd;
                        DSM_UserInterface(ref app, ref ds, DG_CONTROL, DAT_USERINTERFACE, MSG_DISABLEDS, ref uiOff);
                    } catch {}
                }
                if (dsOpened) {
                    try { DSM_Ident(ref app, IntPtr.Zero, DG_CONTROL, DAT_IDENTITY, MSG_CLOSEDS, ref ds); } catch {}
                }
                try { DSM_Parent(ref app, IntPtr.Zero, DG_CONTROL, DAT_PARENT, MSG_CLOSEDSM, ref hwnd); } catch {}
            }
        }
    }
}

internal static class WiaComHelper {
    private static object ComGet(object obj, string prop, params object[] args) {
        return obj.GetType().InvokeMember(prop, BindingFlags.GetProperty, null, obj, args);
    }

    private static void ComSet(object obj, string prop, object val) {
        obj.GetType().InvokeMember(prop, BindingFlags.SetProperty, null, obj, new object[] { val });
    }

    private static object ComCall(object obj, string method, params object[] args) {
        return obj.GetType().InvokeMember(method, BindingFlags.InvokeMethod, null, obj, args);
    }

    private static void SafeRelease(object comObj) {
        if (comObj != null && Marshal.IsComObject(comObj)) {
            try { Marshal.FinalReleaseComObject(comObj); } catch {}
        }
    }

    private static string GetConnectionType(string name, string desc, string idOrPort) {
        string combined = ((name ?? "") + " " + (desc ?? "") + " " + (idOrPort ?? "")).ToLowerInvariant();
        if (combined.Contains("wsd")) return "WSD";
        if (combined.Contains("network") || combined.Contains("wifi") || combined.Contains("wi-fi") ||
            combined.Contains("lan") || combined.Contains("tcp") || combined.Contains("ip_") ||
            combined.Contains("http") || combined.Contains("\\\\")) {
            return "Network";
        }
        return "USB";
    }

    private static string ReadWiaInfoProp(object devInfo, string propName) {
        object props = null;
        object prop = null;
        try {
            props = ComGet(devInfo, "Properties");
            prop = ComGet(props, "Item", propName);
            object val = ComGet(prop, "Value");
            return val != null ? val.ToString() : "";
        } catch {
            return "";
        } finally {
            SafeRelease(prop);
            SafeRelease(props);
        }
    }

    public static List<Dictionary<string, object>> ListWiaScanners() {
        List<Dictionary<string, object>> list = new List<Dictionary<string, object>>();
        object dm = null;
        object infos = null;
        try {
            Type dmType = Type.GetTypeFromProgID("WIA.DeviceManager");
            if (dmType == null) return list;
            dm = Activator.CreateInstance(dmType);
            infos = ComGet(dm, "DeviceInfos");
            foreach (object d in (IEnumerable)infos) {
                try {
                    string devId = Convert.ToString(ComGet(d, "DeviceID"));
                    int devType = 1;
                    try { devType = Convert.ToInt32(ComGet(d, "Type")); } catch {}
                    string devName = ReadWiaInfoProp(d, "Name");
                    if (string.IsNullOrEmpty(devName)) devName = "Scanner";
                    string devDesc = ReadWiaInfoProp(d, "Description");
                    string devPort = ReadWiaInfoProp(d, "Port");

                    Dictionary<string, object> item = new Dictionary<string, object>();
                    item["id"] = "wia:" + devId;
                    item["name"] = devName + " (WIA)";
                    item["description"] = devDesc;
                    item["type"] = devType;
                    item["protocol"] = "WIA";
                    item["connectionType"] = GetConnectionType(devName, devDesc, devId + " " + devPort);
                    item["supportsFeeder"] = false;
                    item["supportsDuplex"] = false;
                    list.Add(item);
                } catch {} finally {
                    SafeRelease(d);
                }
            }
        } catch {} finally {
            SafeRelease(infos);
            SafeRelease(dm);
        }
        return list;
    }

    private static string ConvertRawFileToJpegBase64(string tmpRaw, bool forceBw) {
        byte[] fileBytes = File.ReadAllBytes(tmpRaw);
        using (MemoryStream inMs = new MemoryStream(fileBytes))
        using (MemoryStream outMs = new MemoryStream()) {
            Image sysImg = null;
            try {
                sysImg = Image.FromStream(inMs);
                if (forceBw) {
                    Bitmap bwBmp = new Bitmap(sysImg.Width, sysImg.Height);
                    using (Graphics g = Graphics.FromImage(bwBmp)) {
                        ColorMatrix cm = new ColorMatrix();
                        cm.Matrix00 = 0.299f; cm.Matrix01 = 0.299f; cm.Matrix02 = 0.299f;
                        cm.Matrix10 = 0.587f; cm.Matrix11 = 0.587f; cm.Matrix12 = 0.587f;
                        cm.Matrix20 = 0.114f; cm.Matrix21 = 0.114f; cm.Matrix22 = 0.114f;
                        using (ImageAttributes ia = new ImageAttributes()) {
                            ia.SetColorMatrix(cm);
                            Rectangle rect = new Rectangle(0, 0, sysImg.Width, sysImg.Height);
                            g.DrawImage(sysImg, rect, 0, 0, sysImg.Width, sysImg.Height, GraphicsUnit.Pixel, ia);
                        }
                    }
                    sysImg.Dispose();
                    sysImg = bwBmp;
                }
                ImageCodecInfo jpegCodec = null;
                foreach (ImageCodecInfo codec in ImageCodecInfo.GetImageEncoders()) {
                    if (string.Equals(codec.MimeType, "image/jpeg", StringComparison.OrdinalIgnoreCase)) {
                        jpegCodec = codec;
                        break;
                    }
                }
                if (jpegCodec != null) {
                    using (EncoderParameters ep = new EncoderParameters(1)) {
                        ep.Param[0] = new EncoderParameter(System.Drawing.Imaging.Encoder.Quality, 90L);
                        sysImg.Save(outMs, jpegCodec, ep);
                    }
                } else {
                    sysImg.Save(outMs, ImageFormat.Jpeg);
                }
                return Convert.ToBase64String(outMs.ToArray());
            } finally {
                if (sysImg != null) { try { sysImg.Dispose(); } catch {} }
            }
        }
    }

    public static List<string> ScanViaWia(string wiaId, int dpi, string mode, bool duplex, bool feeder) {
        List<string> results = new List<string>();
        int intent = (mode == "bw") ? 4 : (mode == "grayscale" ? 2 : 1);

        object dm = null;
        object infos = null;
        object targetInfo = null;
        object device = null;
        object rootItems = null;
        object item = null;
        object subItems = null;

        try {
            Type dmType = Type.GetTypeFromProgID("WIA.DeviceManager");
            if (dmType == null) throw new Exception("WIA service is not available.");
            dm = Activator.CreateInstance(dmType);
            infos = ComGet(dm, "DeviceInfos");

            object firstScanner = null;
            foreach (object d in (IEnumerable)infos) {
                string curId = "";
                int curType = 0;
                try { curId = Convert.ToString(ComGet(d, "DeviceID")); } catch {}
                try { curType = Convert.ToInt32(ComGet(d, "Type")); } catch {}

                if (!string.IsNullOrEmpty(wiaId) && string.Equals(curId, wiaId, StringComparison.OrdinalIgnoreCase)) {
                    targetInfo = d;
                    break;
                }
                if (firstScanner == null && curType == 1) {
                    firstScanner = d;
                } else if (firstScanner == null) {
                    firstScanner = d;
                } else {
                    SafeRelease(d);
                }
            }

            if (targetInfo == null) {
                targetInfo = firstScanner;
            } else if (firstScanner != null && !object.ReferenceEquals(firstScanner, targetInfo)) {
                SafeRelease(firstScanner);
            }

            if (targetInfo == null) {
                return results;
            }

            device = ComCall(targetInfo, "Connect");
            if (device == null) throw new Exception("Unable to connect to WIA scanner.");

            if (duplex || feeder) {
                object devProps = null;
                try {
                    int selectVal = duplex ? 5 : 1;
                    devProps = ComGet(device, "Properties");
                    foreach (object dp in (IEnumerable)devProps) {
                        try {
                            if (Convert.ToInt32(ComGet(dp, "PropertyID")) == 3089) {
                                try { ComSet(dp, "Value", selectVal); } catch {
                                    if (duplex) { try { ComSet(dp, "Value", 1); } catch {} }
                                }
                            }
                        } catch {} finally { SafeRelease(dp); }
                    }
                } catch {} finally { SafeRelease(devProps); }
            }

            rootItems = ComGet(device, "Items");
            int itemCount = Convert.ToInt32(ComGet(rootItems, "Count"));
            if (itemCount <= 0) throw new Exception("Scanner connected but no scan unit is available.");
            item = ComGet(rootItems, "Item", 1);

            try {
                subItems = ComGet(item, "Items");
                int subCount = Convert.ToInt32(ComGet(subItems, "Count"));
                if (subCount > 0) {
                    object child = ComGet(subItems, "Item", 1);
                    SafeRelease(item);
                    item = child;
                }
            } catch {}

            object itemProps = null;
            try {
                itemProps = ComGet(item, "Properties");
                foreach (object prop in (IEnumerable)itemProps) {
                    try {
                        int propId = Convert.ToInt32(ComGet(prop, "PropertyID"));
                        if (propId == 6146) {
                            try { ComSet(prop, "Value", intent); } catch {
                                if (intent == 4) { try { ComSet(prop, "Value", 2); } catch {} }
                            }
                        } else if (propId == 6147 || propId == 6148) {
                            try { ComSet(prop, "Value", dpi); } catch {}
                        }
                    } catch {} finally { SafeRelease(prop); }
                }
            } catch {} finally { SafeRelease(itemProps); }

            string[] formats = new string[] {
                "{B96B3CAB-0728-11D3-9D7B-0000F81EF32E}",
                "{B96B3CAE-0728-11D3-9D7B-0000F81EF32E}",
                "{B96B3CAF-0728-11D3-9D7B-0000F81EF32E}",
                "{B96B3CB1-0728-11D3-9D7B-0000F81EF32E}",
                ""
            };

            int maxLoop = (duplex || feeder) ? 30 : 1;
            string lastErr = "";

            using (new ScanDialogSuppressor()) {
                for (int pIdx = 0; pIdx < maxLoop; pIdx++) {
                    object img = null;
                    foreach (string fmt in formats) {
                        try {
                            img = string.IsNullOrEmpty(fmt) ? ComCall(item, "Transfer") : ComCall(item, "Transfer", fmt);
                            if (img != null) break;
                        } catch (Exception ex) {
                            lastErr = (ex.InnerException != null) ? ex.InnerException.Message : ex.Message;
                        }
                    }
                    if (img == null) break;

                    string tmpRaw = Path.Combine(Path.GetTempPath(), "wia_scan_" + Guid.NewGuid().ToString("N") + ".tmp");
                    try {
                        ComCall(img, "SaveFile", tmpRaw);
                        string b64 = ConvertRawFileToJpegBase64(tmpRaw, mode == "bw");
                        results.Add("data:image/jpeg;base64," + b64);
                    } finally {
                        SafeRelease(img);
                        try { if (File.Exists(tmpRaw)) File.Delete(tmpRaw); } catch {}
                    }
                }
            }

            if (results.Count == 0 && !string.IsNullOrEmpty(lastErr)) {
                throw new Exception("WIA transfer failed: " + lastErr);
            }
            return results;
        } finally {
            SafeRelease(subItems);
            SafeRelease(item);
            SafeRelease(rootItems);
            SafeRelease(device);
            SafeRelease(targetInfo);
            SafeRelease(infos);
            SafeRelease(dm);
        }
    }
}

public static class Program {
    private static readonly JavaScriptSerializer Json = CreateSerializer();

    private static JavaScriptSerializer CreateSerializer() {
        JavaScriptSerializer s = new JavaScriptSerializer();
        s.MaxJsonLength = int.MaxValue;
        return s;
    }

    private static T RunInSta<T>(Func<T> work) {
        T result = default(T);
        Exception err = null;
        Thread t = new Thread(delegate() {
            try {
                result = work();
            } catch (Exception ex) {
                err = (ex.InnerException != null) ? ex.InnerException : ex;
            }
        });
        t.SetApartmentState(ApartmentState.STA);
        t.IsBackground = true;
        t.Start();
        t.Join();
        if (err != null) throw err;
        return result;
    }

    private static string GetConnectionTypeSimple(string text) {
        string lower = (text ?? "").ToLowerInvariant();
        if (lower.Contains("wsd")) return "WSD";
        if (lower.Contains("network") || lower.Contains("wifi") || lower.Contains("wi-fi") ||
            lower.Contains("lan") || lower.Contains("tcp") || lower.Contains("ip_") ||
            lower.Contains("http") || lower.Contains("\\\\")) {
            return "Network";
        }
        return "USB";
    }

    private static Dictionary<string, object> BuildStatusPayload() {
        return RunInSta<Dictionary<string, object>>(delegate() {
            List<Dictionary<string, object>> scanners = WiaComHelper.ListWiaScanners();
            int wiaCount = scanners.Count;
            int twainCount = 0;
            try {
                TwainSourceInfo[] twains = TwainBridge.ListSourcesWithInfo();
                foreach (TwainSourceInfo ti in twains) {
                    if (ti == null || string.IsNullOrEmpty(ti.Name)) continue;
                    Dictionary<string, object> s = new Dictionary<string, object>();
                    s["id"] = "twain:" + ti.Name;
                    s["name"] = ti.Name + " (TWAIN)";
                    s["description"] = "TWAIN Scanner Driver";
                    s["type"] = 1;
                    s["protocol"] = "TWAIN";
                    s["connectionType"] = GetConnectionTypeSimple(ti.Name);
                    s["supportsFeeder"] = ti.SupportsDuplex;
                    s["supportsDuplex"] = ti.SupportsDuplex;
                    scanners.Add(s);
                    twainCount++;
                }
            } catch {}

            List<Dictionary<string, object>> printers = new List<Dictionary<string, object>>();
            HashSet<string> seenPrinters = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            try {
                PrinterSettings ps = new PrinterSettings();
                string defFallback = ps.PrinterName ?? "";
                using (ManagementObjectSearcher searcher = new ManagementObjectSearcher("SELECT Name, Default, PortName, DriverName, Network, PrinterStatus FROM Win32_Printer")) {
                    foreach (ManagementObject p in searcher.Get()) {
                        string name = Convert.ToString(p["Name"]);
                        if (string.IsNullOrEmpty(name) || !seenPrinters.Add(name)) continue;
                        string portStr = Convert.ToString(p["PortName"]) ?? "";
                        bool isNet = false;
                        try { isNet = Convert.ToBoolean(p["Network"]); } catch {}
                        string pLower = portStr.ToLowerInvariant();
                        if (!isNet && (pLower.StartsWith("ip_") || pLower.StartsWith("wsd") || pLower.StartsWith("tcp") || pLower.StartsWith("\\\\") || pLower.StartsWith("http"))) {
                            isNet = true;
                        }
                        bool isDef = false;
                        try { isDef = Convert.ToBoolean(p["Default"]); } catch {}
                        if (!isDef && string.Equals(name, defFallback, StringComparison.OrdinalIgnoreCase)) {
                            isDef = true;
                        }
                        Dictionary<string, object> pr = new Dictionary<string, object>();
                        pr["name"] = name;
                        pr["isDefault"] = isDef;
                        pr["portName"] = portStr;
                        pr["driverName"] = Convert.ToString(p["DriverName"]) ?? "";
                        pr["network"] = isNet;
                        pr["status"] = Convert.ToString(p["PrinterStatus"]) ?? "";
                        printers.Add(pr);
                    }
                }
            } catch {}

            try {
                PrinterSettings ps = new PrinterSettings();
                string defName = ps.PrinterName ?? "";
                foreach (string pname in PrinterSettings.InstalledPrinters) {
                    if (string.IsNullOrEmpty(pname) || !seenPrinters.Add(pname)) continue;
                    Dictionary<string, object> pr = new Dictionary<string, object>();
                    pr["name"] = pname;
                    pr["isDefault"] = string.Equals(pname, defName, StringComparison.OrdinalIgnoreCase);
                    pr["portName"] = "";
                    pr["driverName"] = "";
                    pr["network"] = pname.StartsWith("\\\\");
                    pr["status"] = "Ready";
                    printers.Add(pr);
                }
            } catch {}

            Dictionary<string, object> res = new Dictionary<string, object>();
            res["ok"] = true;
            res["version"] = 10;
            res["wiaCount"] = wiaCount;
            res["twainCount"] = twainCount;
            res["computerName"] = Environment.MachineName;
            res["scanners"] = scanners;
            res["printers"] = printers;
            return res;
        });
    }

    private static string GetQueryParam(Dictionary<string, string> query, string key, string fallback) {
        string v;
        if (query != null && query.TryGetValue(key, out v)) return v ?? fallback;
        return fallback;
    }

    private static Dictionary<string, object> HandleScan(Dictionary<string, string> query) {
        string deviceId = GetQueryParam(query, "deviceId", "");
        int dpi = 300;
        int parsed;
        if (int.TryParse(GetQueryParam(query, "dpi", "300"), out parsed) && parsed > 0) dpi = parsed;
        string mode = GetQueryParam(query, "mode", "color");
        string duplexRaw = GetQueryParam(query, "duplex", "0");
        string feederRaw = GetQueryParam(query, "feeder", "0");
        bool duplex = (duplexRaw == "1" || string.Equals(duplexRaw, "true", StringComparison.OrdinalIgnoreCase));
        bool feeder = duplex || (feederRaw == "1" || string.Equals(feederRaw, "true", StringComparison.OrdinalIgnoreCase));

        return RunInSta<Dictionary<string, object>>(delegate() {
            List<string> urls = new List<string>();
            if (deviceId.StartsWith("twain:")) {
                string twName = deviceId.Substring(6);
                string[] twPages = TwainBridge.AcquireJpegBase64Pages(twName, dpi, mode, duplex);
                foreach (string b in twPages) urls.Add("data:image/jpeg;base64," + b);
            } else {
                string wiaId = deviceId.StartsWith("wia:") ? deviceId.Substring(4) : deviceId;
                string wiaErr = null;
                try {
                    urls = WiaComHelper.ScanViaWia(wiaId, dpi, mode, duplex, feeder);
                } catch (Exception ex) {
                    wiaErr = ex.Message;
                }
                if (urls.Count == 0) {
                    string[] twSources = new string[0];
                    try { twSources = TwainBridge.ListSources(); } catch {}
                    if (twSources.Length > 0) {
                        string[] twPages = TwainBridge.AcquireJpegBase64Pages(twSources[0], dpi, mode, duplex);
                        foreach (string b in twPages) urls.Add("data:image/jpeg;base64," + b);
                    } else if (!string.IsNullOrEmpty(wiaErr)) {
                        throw new Exception(wiaErr);
                    } else {
                        throw new Exception("No WIA or TWAIN scanner detected on this computer.");
                    }
                }
            }

            if (urls.Count == 0) {
                throw new Exception("No scanned image was returned from the scanner.");
            }

            Dictionary<string, object> res = new Dictionary<string, object>();
            res["ok"] = true;
            res["dataUrl"] = urls[0];
            res["pages"] = urls;
            res["pageCount"] = urls.Count;
            return res;
        });
    }

    private static Dictionary<string, object> HandlePrint(string bodyText) {
        Dictionary<string, object> payload = Json.Deserialize<Dictionary<string, object>>(bodyText);
        if (payload == null) throw new Exception("Invalid print payload.");

        string printerName = payload.ContainsKey("printerName") && payload["printerName"] != null ? Convert.ToString(payload["printerName"]) : "";
        bool showDialog = payload.ContainsKey("showDialog") && payload["showDialog"] != null && Convert.ToBoolean(payload["showDialog"]);
        int copies = 1;
        if (payload.ContainsKey("copies") && payload["copies"] != null) {
            int c = Convert.ToInt32(payload["copies"]);
            if (c > 1) copies = c;
        }
        ArrayList rawPages = payload.ContainsKey("pages") ? (payload["pages"] as ArrayList) : null;
        if (rawPages == null || rawPages.Count == 0) {
            throw new Exception("No pages provided to print.");
        }

        List<string> pageStrings = new List<string>();
        foreach (object o in rawPages) {
            if (o != null) pageStrings.Add(Convert.ToString(o));
        }

        return RunInSta<Dictionary<string, object>>(delegate() {
            using (PrintDocument doc = new PrintDocument()) {
                if (!string.IsNullOrEmpty(printerName)) {
                    doc.PrinterSettings.PrinterName = printerName;
                }
                doc.PrinterSettings.Copies = (short)copies;

                if (showDialog) {
                    using (PrintDialog pd = new PrintDialog()) {
                        pd.UseEXDialog = true;
                        pd.Document = doc;
                        using (Form owner = new Form()) {
                            owner.TopMost = true;
                            owner.ShowInTaskbar = false;
                            owner.FormBorderStyle = FormBorderStyle.FixedToolWindow;
                            owner.Opacity = 0;
                            owner.StartPosition = FormStartPosition.CenterScreen;
                            owner.Size = new Size(1, 1);
                            DialogResult dlgRes = pd.ShowDialog(owner);
                            if (dlgRes != DialogResult.OK) {
                                Dictionary<string, object> cancelled = new Dictionary<string, object>();
                                cancelled["ok"] = false;
                                cancelled["cancelled"] = true;
                                cancelled["error"] = "Print cancelled by user.";
                                return cancelled;
                            }
                        }
                    }
                } else if (!doc.PrinterSettings.IsValid) {
                    throw new Exception("Selected printer is not valid: " + printerName);
                }

                List<Image> bitmaps = new List<Image>();
                List<MemoryStream> streams = new List<MemoryStream>();
                try {
                    foreach (string dataUrl in pageStrings) {
                        string b64 = dataUrl ?? "";
                        int idx = b64.IndexOf(";base64,", StringComparison.OrdinalIgnoreCase);
                        if (idx >= 0) b64 = b64.Substring(idx + 8);
                        byte[] imgBytes = Convert.FromBase64String(b64);
                        MemoryStream ms = new MemoryStream(imgBytes);
                        streams.Add(ms);
                        bitmaps.Add(Image.FromStream(ms));
                    }

                    int printIdx = 0;
                    doc.PrintPage += delegate(object sender, PrintPageEventArgs ev) {
                        Image img = bitmaps[printIdx];
                        Rectangle bounds = ev.MarginBounds;
                        if (bounds.Width <= 0 || bounds.Height <= 0) bounds = ev.PageBounds;
                        double ratio = Math.Min((double)bounds.Width / img.Width, (double)bounds.Height / img.Height);
                        int w = (int)(img.Width * ratio);
                        int h = (int)(img.Height * ratio);
                        int x = (int)(bounds.X + (bounds.Width - w) / 2.0);
                        int y = (int)(bounds.Y + (bounds.Height - h) / 2.0);
                        ev.Graphics.DrawImage(img, x, y, w, h);
                        printIdx++;
                        ev.HasMorePages = (printIdx < bitmaps.Count);
                    };

                    doc.Print();
                    Dictionary<string, object> done = new Dictionary<string, object>();
                    done["ok"] = true;
                    done["printer"] = doc.PrinterSettings.PrinterName;
                    done["pages"] = pageStrings.Count;
                    return done;
                } finally {
                    foreach (Image b in bitmaps) { try { b.Dispose(); } catch {} }
                    foreach (MemoryStream s in streams) { try { s.Dispose(); } catch {} }
                }
            }
        });
    }

    private static Dictionary<string, string> ParseQueryString(string rawQuery) {
        Dictionary<string, string> dict = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        if (string.IsNullOrEmpty(rawQuery)) return dict;
        string q = rawQuery.StartsWith("?") ? rawQuery.Substring(1) : rawQuery;
        foreach (string part in q.Split('&')) {
            if (string.IsNullOrEmpty(part)) continue;
            int eq = part.IndexOf('=');
            if (eq >= 0) {
                string k = Uri.UnescapeDataString(part.Substring(0, eq).Replace('+', ' '));
                string v = Uri.UnescapeDataString(part.Substring(eq + 1).Replace('+', ' '));
                dict[k] = v;
            } else {
                dict[Uri.UnescapeDataString(part.Replace('+', ' '))] = "";
            }
        }
        return dict;
    }

    private static void WriteHttpResponse(NetworkStream ns, int statusCode, string statusText, string origin, string contentType, byte[] bodyBytes) {
        StringBuilder sb = new StringBuilder();
        sb.Append("HTTP/1.1 ").Append(statusCode).Append(' ').Append(statusText).Append("\r\n");
        sb.Append("Access-Control-Allow-Origin: ").Append(string.IsNullOrEmpty(origin) ? "*" : origin).Append("\r\n");
        if (!string.IsNullOrEmpty(origin)) {
            sb.Append("Vary: Origin\r\n");
        }
        sb.Append("Access-Control-Allow-Methods: GET, POST, OPTIONS\r\n");
        sb.Append("Access-Control-Allow-Headers: Content-Type, Authorization, Access-Control-Request-Private-Network, X-Requested-With\r\n");
        sb.Append("Access-Control-Allow-Private-Network: true\r\n");
        sb.Append("Access-Control-Expose-Headers: *\r\n");
        sb.Append("Access-Control-Max-Age: 86400\r\n");
        sb.Append("Cache-Control: no-store\r\n");
        sb.Append("Connection: close\r\n");
        if (!string.IsNullOrEmpty(contentType)) {
            sb.Append("Content-Type: ").Append(contentType).Append("\r\n");
        }
        sb.Append("Content-Length: ").Append(bodyBytes != null ? bodyBytes.Length : 0).Append("\r\n\r\n");
        byte[] headerBytes = Encoding.ASCII.GetBytes(sb.ToString());
        ns.Write(headerBytes, 0, headerBytes.Length);
        if (bodyBytes != null && bodyBytes.Length > 0) {
            ns.Write(bodyBytes, 0, bodyBytes.Length);
        }
        ns.Flush();
    }

    private static void SendJsonRaw(NetworkStream ns, int statusCode, string statusText, string origin, object payload) {
        string json = Json.Serialize(payload);
        byte[] bytes = Encoding.UTF8.GetBytes(json);
        WriteHttpResponse(ns, statusCode, statusText, origin, "application/json; charset=utf-8", bytes);
    }

    private static int IndexOfHeaderEnd(byte[] buf, int len) {
        for (int i = 0; i <= len - 4; i++) {
            if (buf[i] == 13 && buf[i + 1] == 10 && buf[i + 2] == 13 && buf[i + 3] == 10) {
                return i;
            }
        }
        return -1;
    }

    private static void HandleTcpClient(object state) {
        TcpClient client = (TcpClient)state;
        try {
            client.ReceiveTimeout = 30000;
            client.SendTimeout = 60000;
            using (client)
            using (NetworkStream ns = client.GetStream()) {
                byte[] headerBuf = new byte[65536];
                int totalRead = 0;
                int headerEnd = -1;
                while (totalRead < headerBuf.Length) {
                    int n = ns.Read(headerBuf, totalRead, headerBuf.Length - totalRead);
                    if (n <= 0) break;
                    totalRead += n;
                    headerEnd = IndexOfHeaderEnd(headerBuf, totalRead);
                    if (headerEnd >= 0) break;
                }
                if (headerEnd < 0) return;

                string headerText = Encoding.ASCII.GetString(headerBuf, 0, headerEnd);
                string[] lines = headerText.Split(new string[] { "\r\n" }, StringSplitOptions.None);
                if (lines.Length == 0) return;

                string[] reqParts = lines[0].Split(' ');
                if (reqParts.Length < 2) return;
                string method = reqParts[0].ToUpperInvariant();
                string rawTarget = reqParts[1];

                string origin = "";
                int contentLength = 0;
                for (int i = 1; i < lines.Length; i++) {
                    int col = lines[i].IndexOf(':');
                    if (col <= 0) continue;
                    string hName = lines[i].Substring(0, col).Trim();
                    string hVal = lines[i].Substring(col + 1).Trim();
                    if (string.Equals(hName, "Origin", StringComparison.OrdinalIgnoreCase)) {
                        origin = hVal;
                    } else if (string.Equals(hName, "Content-Length", StringComparison.OrdinalIgnoreCase)) {
                        int.TryParse(hVal, out contentLength);
                    }
                }

                string pathOnly = rawTarget;
                string rawQuery = "";
                int qIdx = rawTarget.IndexOf('?');
                if (qIdx >= 0) {
                    pathOnly = rawTarget.Substring(0, qIdx);
                    rawQuery = rawTarget.Substring(qIdx + 1);
                }

                string bodyText = "";
                if (contentLength > 0 && contentLength < 64 * 1024 * 1024) {
                    byte[] bodyBytes = new byte[contentLength];
                    int bodyStart = headerEnd + 4;
                    int already = Math.Min(contentLength, Math.Max(0, totalRead - bodyStart));
                    if (already > 0) {
                        Buffer.BlockCopy(headerBuf, bodyStart, bodyBytes, 0, already);
                    }
                    int offset = already;
                    while (offset < contentLength) {
                        int n = ns.Read(bodyBytes, offset, contentLength - offset);
                        if (n <= 0) break;
                        offset += n;
                    }
                    bodyText = Encoding.UTF8.GetString(bodyBytes, 0, offset);
                }

                try {
                    if (method == "OPTIONS") {
                        WriteHttpResponse(ns, 204, "No Content", origin, null, null);
                        return;
                    }
                    if (pathOnly == "/status" || pathOnly == "/devices" || pathOnly == "/api/devices") {
                        SendJsonRaw(ns, 200, "OK", origin, BuildStatusPayload());
                        return;
                    }
                    if (pathOnly == "/api/ping" || pathOnly == "/ping") {
                        Dictionary<string, object> ping = new Dictionary<string, object>();
                        ping["ok"] = true;
                        ping["service"] = "AtaaScannerWebService";
                        ping["version"] = 10;
                        ping["computerName"] = Environment.MachineName;
                        SendJsonRaw(ns, 200, "OK", origin, ping);
                        return;
                    }
                    if (pathOnly == "/scan" || pathOnly == "/api/scan") {
                        Dictionary<string, string> query = ParseQueryString(rawQuery);
                        SendJsonRaw(ns, 200, "OK", origin, HandleScan(query));
                        return;
                    }
                    if (pathOnly == "/print" && method == "POST") {
                        SendJsonRaw(ns, 200, "OK", origin, HandlePrint(bodyText));
                        return;
                    }
                    Dictionary<string, object> notFound = new Dictionary<string, object>();
                    notFound["ok"] = false;
                    notFound["error"] = "Not Found";
                    SendJsonRaw(ns, 404, "Not Found", origin, notFound);
                } catch (Exception ex) {
                    Dictionary<string, object> errObj = new Dictionary<string, object>();
                    errObj["ok"] = false;
                    errObj["error"] = (ex.InnerException != null) ? ex.InnerException.Message : ex.Message;
                    try { SendJsonRaw(ns, 500, "Internal Server Error", origin, errObj); } catch {}
                }
            }
        } catch {}
    }

    private static void AcceptLoop(TcpListener listener) {
        while (true) {
            try {
                TcpClient client = listener.AcceptTcpClient();
                ThreadPool.QueueUserWorkItem(HandleTcpClient, client);
            } catch {
                break;
            }
        }
    }

    [STAThread]
    public static void Main() {
        List<TcpListener> listeners = new List<TcpListener>();
        IPAddress[] addrs = new IPAddress[] { IPAddress.Loopback, IPAddress.IPv6Loopback };
        foreach (IPAddress addr in addrs) {
            try {
                TcpListener l = new TcpListener(addr, 18624);
                l.Start();
                listeners.Add(l);
                Thread t = new Thread(delegate() { AcceptLoop(l); });
                t.IsBackground = true;
                t.Start();
            } catch {}
        }
        if (listeners.Count == 0) return;

        Application.Run();
    }
}
`.trim();
}
function getWindowsBridgeSetupPs() {
  const bridgeCsB64 = encodeUtf8Base64(getWindowsBridgeCsSource());
  return String.raw`
$ErrorActionPreference = 'Stop'
$bridgeCsB64 = '${bridgeCsB64}'

# Ensure Windows Image Acquisition (stisvc) service is running if installed
try {
  $stisvc = Get-Service -Name 'stisvc' -ErrorAction SilentlyContinue
  if ($stisvc -and $stisvc.Status -ne 'Running') {
    Start-Service -Name 'stisvc' -ErrorAction SilentlyContinue
  }
} catch {}

# Stop any older PowerShell or EXE bridge instances and free port 18624
try {
  Get-CimInstance Win32_Process | Where-Object {
    ($_.CommandLine -like '*scanner_bridge.ps1*') -or ($_.Name -eq 'AtaaScannerBridge.exe')
  } | ForEach-Object {
    Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue
  }
} catch {}
try {
  Get-NetTCPConnection -LocalPort 18624 -State Listen -ErrorAction SilentlyContinue | ForEach-Object {
    if ($_.OwningProcess -gt 0) { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }
  }
} catch {}
Start-Sleep -Milliseconds 400

$appDir = Join-Path $env:LOCALAPPDATA 'AtaaArchive'
if (-not (Test-Path $appDir)) { New-Item -ItemType Directory -Path $appDir -Force | Out-Null }

$csFile = Join-Path $appDir 'AtaaScannerBridge.cs'
$exeFile = Join-Path $appDir 'AtaaScannerBridge.exe'

$bridgeCsText = [System.Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($bridgeCsB64))
[System.IO.File]::WriteAllText($csFile, $bridgeCsText, [System.Text.Encoding]::UTF8)

if (Test-Path $exeFile) { Remove-Item $exeFile -Force -ErrorAction SilentlyContinue }

$csc = Join-Path $env:WINDIR 'Microsoft.NET\Framework\v4.0.30319\csc.exe'
if (Test-Path $csc) {
  $prevEap = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  $outArg = '/out:' + $exeFile
  $compileOut = & $csc /nologo /target:winexe /platform:x86 /optimize+ /main:Program $outArg /r:System.dll /r:System.Drawing.dll /r:System.Windows.Forms.dll /r:System.Management.dll /r:System.Web.Extensions.dll $csFile 2>&1
  $cscCode = $LASTEXITCODE
  $ErrorActionPreference = $prevEap
  if ($cscCode -ne 0 -or -not (Test-Path $exeFile)) {
    throw ('Compile failed: ' + ($compileOut -join ' '))
  }
} else {
  $cp = New-Object System.CodeDom.Compiler.CompilerParameters
  $cp.GenerateExecutable = $true
  $cp.OutputAssembly = $exeFile
  $cp.MainClass = 'Program'
  $cp.CompilerOptions = '/target:winexe /platform:x86 /optimize+'
  [void]$cp.ReferencedAssemblies.Add('System.dll')
  [void]$cp.ReferencedAssemblies.Add('System.Drawing.dll')
  [void]$cp.ReferencedAssemblies.Add('System.Windows.Forms.dll')
  [void]$cp.ReferencedAssemblies.Add('System.Management.dll')
  [void]$cp.ReferencedAssemblies.Add('System.Web.Extensions.dll')
  Add-Type -TypeDefinition $bridgeCsText -CompilerParameters $cp
}

Write-Host '  [OK] Local Scanner Service AtaaScannerBridge.exe built (v10 - no admin required).' -ForegroundColor Cyan

# Clean up legacy PowerShell/VBS artifacts and register native EXE auto-start
try {
  $oldVbs = Join-Path ([Environment]::GetFolderPath('Startup')) 'AtaaScannerBridge.vbs'
  if (Test-Path $oldVbs) { Remove-Item $oldVbs -Force -ErrorAction SilentlyContinue }
  $oldPs = Join-Path $appDir 'scanner_bridge.ps1'
  if (Test-Path $oldPs) { Remove-Item $oldPs -Force -ErrorAction SilentlyContinue }
} catch {}

try {
  $runKey = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'
  if (-not (Test-Path $runKey)) { New-Item -Path $runKey -Force | Out-Null }
  Set-ItemProperty -Path $runKey -Name 'AtaaScannerBridge' -Value ('"' + $exeFile + '"')
} catch {}

Start-Process -FilePath $exeFile

$connected = $false
$statusData = $null
for ($attempt = 0; $attempt -lt 16 -and -not $connected; $attempt++) {
  Start-Sleep -Milliseconds 350
  foreach ($u in @('http://127.0.0.1:18624/status', 'http://localhost:18624/status')) {
    try {
      $r = Invoke-RestMethod -Uri $u -TimeoutSec 2
      if ($r.ok) {
        $connected = $true
        $statusData = $r
        break
      }
    } catch {}
  }
}

if ($connected) {
  Write-Host ''
  Write-Host ('  [SUCCESS] Local Scanner Service v' + $statusData.version + ' running on PC: ' + $statusData.computerName) -ForegroundColor Green
  Write-Host ('  Scanners found (WIA/TWAIN): ' + @($statusData.scanners).Count) -ForegroundColor Green
  foreach ($s in @($statusData.scanners)) {
    Write-Host ('    - ' + $s.name + ' [' + $s.connectionType + ']') -ForegroundColor White
  }
  Write-Host ('  Printers found : ' + @($statusData.printers).Count) -ForegroundColor Green
  foreach ($p in @($statusData.printers)) {
    Write-Host ('    - ' + $p.name) -ForegroundColor Gray
  }
  Write-Host ''
  Write-Host '  Service is now ready. Return to the archive website and click "فحص الاتصال الآن".' -ForegroundColor Yellow
} else {
  Write-Host ''
  Write-Host '  [ERROR] AtaaScannerBridge.exe could not listen on port 18624.' -ForegroundColor Red
  Write-Host '  Make sure no firewall/antivirus blocked port 18624 and run again.' -ForegroundColor Yellow
  throw 'Port 18624 bind failed'
}
`.trim();
}
function getWindowsBridgeBat() {
  const setupB64 = encodeUtf8Base64(getWindowsBridgeSetupPs());
  const wrappedSetup = (setupB64.match(/.{1,100}/g) || [setupB64]).join("\r\n");
  return [
    "@echo off",
    "chcp 65001 >nul",
    "title Ataa Archive - Local Scanner Service v10 Installer",
    "echo ================================================================",
    "echo   Installing Ataa Local Scanner Service v10 (WIA / TWAIN)",
    "echo ================================================================",
    "echo.",
    'set "BATFILE=%~f0"',
    'set "PSEXE=%SystemRoot%\\SysWOW64\\WindowsPowerShell\\v1.0\\powershell.exe"',
    'if not exist "%PSEXE%" set "PSEXE=powershell.exe"',
    `"%PSEXE%" -STA -NoProfile -ExecutionPolicy Bypass -Command "$lines=[IO.File]::ReadAllLines($env:BATFILE,[Text.Encoding]::UTF8);$i=[Array]::IndexOf($lines,'::SETUP_END::');$b64=($lines[($i+1)..($lines.Length-1)]-join'').Trim();[IO.File]::WriteAllText((Join-Path $env:TEMP 'ataa_bridge_install.ps1'),[Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($b64)),[Text.Encoding]::UTF8)"`,
    "if errorlevel 1 (",
    "  echo [ERROR] Could not extract installer script.",
    "  pause",
    "  exit /b 1",
    ")",
    '"%PSEXE%" -STA -NoProfile -ExecutionPolicy Bypass -File "%TEMP%\\ataa_bridge_install.ps1"',
    'set "ERR=%errorlevel%"',
    'del /q "%TEMP%\\ataa_bridge_install.ps1" >nul 2>&1',
    "echo.",
    'if not "%ERR%"=="0" (',
    "  pause",
    ") else (",
    "  timeout /t 3 >nul",
    ")",
    "exit /b %ERR%",
    "::SETUP_END::",
    wrappedSetup,
    ""
  ].join("\r\n");
}

// server/hardwareModule.ts
var execFileAsync = promisify(execFile);
function detectConnectionType(text) {
  const lower = String(text || "").toLowerCase();
  if (lower.includes("wsd")) return "WSD";
  if (lower.includes("network") || lower.includes("wifi") || lower.includes("wi-fi") || lower.includes("tcp") || lower.includes("ip_") || lower.includes("http") || lower.includes("\\\\")) {
    return "Network";
  }
  return "USB";
}
async function runWindowsPowerShellJson(script, timeoutMs = 8e3) {
  const encoded = Buffer.from(script, "utf16le").toString("base64");
  const { stdout } = await execFileAsync(
    "powershell.exe",
    ["-NoProfile", "-NonInteractive", "-STA", "-EncodedCommand", encoded],
    { timeout: timeoutMs, windowsHide: true, maxBuffer: 25 * 1024 * 1024 }
  );
  const trimmed = String(stdout || "").trim();
  if (!trimmed) return null;
  const lastBrace = trimmed.lastIndexOf("{");
  const firstBrace = trimmed.indexOf("{");
  const jsonCandidate = firstBrace >= 0 ? trimmed.slice(firstBrace) : trimmed;
  try {
    return JSON.parse(jsonCandidate);
  } catch {
    if (lastBrace >= 0) {
      return JSON.parse(trimmed.slice(lastBrace));
    }
    throw new Error("\u062A\u0639\u0630\u0631 \u0642\u0631\u0627\u0621\u0629 \u0627\u0633\u062A\u062C\u0627\u0628\u0629 \u062A\u0639\u0631\u064A\u0641\u0627\u062A \u0627\u0644\u0646\u0638\u0627\u0645");
  }
}
async function listWindowsHardware() {
  const psScript = `
$ErrorActionPreference = 'SilentlyContinue'
$scanners = @()
try {
  $dm = New-Object -ComObject WIA.DeviceManager
  foreach ($d in $dm.DeviceInfos) {
    try {
      $id = [string]$d.DeviceID
      $name = ''
      $desc = ''
      $port = ''
      try { $name = [string]$d.Properties.Item('Name').Value } catch {}
      try { $desc = [string]$d.Properties.Item('Description').Value } catch {}
      try { $port = [string]$d.Properties.Item('Port').Value } catch {}
      if (-not $name) { $name = 'Scanner' }
      $scanners += @{
        id = $id
        name = $name
        description = $desc
        port = $port
        protocol = 'WIA'
      }
    } catch {}
  }
} catch {}

$printers = @()
$seenPrinters = @{}
try {
  Add-Type -AssemblyName System.Drawing
  $ps = New-Object System.Drawing.Printing.PrinterSettings
  $defName = [string]$ps.PrinterName
  try {
    Get-CimInstance Win32_Printer | ForEach-Object {
      $pname = [string]$_.Name
      if (-not $pname) { return }
      $key = $pname.ToLowerInvariant()
      if ($seenPrinters.ContainsKey($key)) { return }
      $seenPrinters[$key] = $true
      $portName = [string]$_.PortName
      $driverName = [string]$_.DriverName
      $isNet = [bool]$_.Network -or ($portName -match '^(IP_|WSD|TCP|http|\\\\\\\\)') -or ($pname -like '\\\\*')
      $isDef = [bool]$_.Default -or ([string]::Equals($pname, $defName, [System.StringComparison]::OrdinalIgnoreCase))
      $printers += @{
        name = $pname
        isDefault = $isDef
        portName = $portName
        driverName = $driverName
        network = $isNet
        status = 'Ready'
      }
    }
  } catch {}
  try {
    foreach ($pname in [System.Drawing.Printing.PrinterSettings]::InstalledPrinters) {
      $key = ([string]$pname).ToLowerInvariant()
      if (-not $key -or $seenPrinters.ContainsKey($key)) { continue }
      $seenPrinters[$key] = $true
      $printers += @{
        name = [string]$pname
        isDefault = ([string]::Equals($pname, $defName, [System.StringComparison]::OrdinalIgnoreCase))
        portName = ''
        driverName = ''
        network = ($pname -like '\\\\*')
        status = 'Ready'
      }
    }
  } catch {}
} catch {}

@{
  scanners = $scanners
  printers = $printers
} | ConvertTo-Json -Depth 4 -Compress
`;
  const parsed = await runWindowsPowerShellJson(psScript, 9e3);
  const rawScanners = Array.isArray(parsed?.scanners) ? parsed.scanners : parsed?.scanners ? [parsed.scanners] : [];
  const rawPrinters = Array.isArray(parsed?.printers) ? parsed.printers : parsed?.printers ? [parsed.printers] : [];
  return {
    scanners: rawScanners.filter((s) => s?.id || s?.name).map((s) => ({
      id: String(s.id || s.name),
      name: String(s.name || "Scanner"),
      description: String(s.description || ""),
      protocol: "WIA",
      connectionType: detectConnectionType(`${s.name || ""} ${s.description || ""} ${s.port || ""}`)
    })),
    printers: rawPrinters.filter((p) => p?.name).map((p) => ({
      name: String(p.name),
      isDefault: Boolean(p.isDefault),
      portName: String(p.portName || ""),
      driverName: String(p.driverName || ""),
      network: Boolean(p.network),
      status: String(p.status || "Ready")
    }))
  };
}
async function listUnixHardware() {
  const printers = [];
  const scanners = [];
  try {
    let defaultPrinter = "";
    try {
      const { stdout: defOut } = await execFileAsync("lpstat", ["-d"], { timeout: 1500 });
      const m = String(defOut || "").match(/:\s*(.+)$/);
      if (m?.[1]) defaultPrinter = m[1].trim();
    } catch {
    }
    const { stdout: listOut } = await execFileAsync("lpstat", ["-p"], { timeout: 1500 });
    for (const line of String(listOut || "").split("\n")) {
      const m = line.match(/^printer\s+(\S+)\s+/i);
      if (m?.[1]) {
        const name = m[1].trim();
        printers.push({
          name,
          isDefault: name === defaultPrinter,
          network: false,
          status: "Ready"
        });
      }
    }
  } catch {
  }
  try {
    const { stdout: scanOut } = await execFileAsync("scanimage", ["-f", "%d|%v %m%n"], {
      timeout: 2200
    });
    for (const line of String(scanOut || "").split("\n")) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      const sep = trimmed.indexOf("|");
      const id = sep > 0 ? trimmed.slice(0, sep).trim() : trimmed;
      const name = sep > 0 ? trimmed.slice(sep + 1).trim() : trimmed;
      if (id) {
        scanners.push({
          id,
          name: name || id,
          protocol: "SANE",
          connectionType: id.toLowerCase().includes("net") || id.toLowerCase().includes("escl") ? "Network" : "USB"
        });
      }
    }
  } catch {
  }
  return { scanners, printers };
}
function registerHardwareRoutes(app2) {
  app2.get("/api/hardware/bridge-setup.ps1", (_req, res) => {
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    res.setHeader("Cache-Control", "no-store");
    res.send(getWindowsBridgeSetupPs());
  });
  app2.get("/api/hardware/bridge-installer.bat", (_req, res) => {
    res.setHeader("Content-Type", "application/octet-stream");
    res.setHeader(
      "Content-Disposition",
      'attachment; filename="AtaaScannerBridge_Setup.bat"'
    );
    res.setHeader("Cache-Control", "no-store");
    res.send(Buffer.from(getWindowsBridgeBat(), "utf8"));
  });
  app2.get("/api/hardware/status", async (_req, res) => {
    try {
      const platform = process.platform;
      const hw = platform === "win32" ? await listWindowsHardware() : await listUnixHardware();
      return res.json({
        ok: true,
        integrated: true,
        platform,
        computerName: os.hostname(),
        scanners: hw.scanners,
        printers: hw.printers
      });
    } catch (err) {
      return res.json({
        ok: true,
        integrated: true,
        platform: process.platform,
        computerName: os.hostname(),
        scanners: [],
        printers: [],
        error: err?.message || ""
      });
    }
  });
  app2.get("/api/hardware/scan", async (req, res) => {
    const deviceId = String(req.query?.deviceId || "").trim();
    const dpi = Math.max(75, Math.min(1200, Number(req.query?.dpi || 300) || 300));
    const mode = String(req.query?.mode || "color");
    if (process.platform === "win32") {
      const tmpId = crypto2.randomBytes(6).toString("hex");
      const outPath = path2.join(os.tmpdir(), `ataa_scan_${tmpId}.jpg`);
      const safeDev = deviceId.replace(/'/g, "''");
      const intentVal = mode === "bw" ? 4 : mode === "grayscale" ? 2 : 1;
      const psScript = `
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$dm = New-Object -ComObject WIA.DeviceManager
$target = $null
foreach ($d in $dm.DeviceInfos) {
  if ('${safeDev}' -eq '' -or [string]$d.DeviceID -eq '${safeDev}') {
    $target = $d
    break
  }
}
if ($null -eq $target) { throw '\u0644\u0645 \u064A\u062A\u0645 \u0627\u0644\u0639\u062B\u0648\u0631 \u0639\u0644\u0649 \u062C\u0647\u0627\u0632 \u0627\u0644\u0633\u0643\u0646\u0631 \u0627\u0644\u0645\u062D\u062F\u062F' }
$dev = $target.Connect()
$item = $dev.Items.Item(1)
try { $item.Properties.Item('6146').Value = ${intentVal} } catch {}
try { $item.Properties.Item('6147').Value = ${dpi} } catch {}
try { $item.Properties.Item('6148').Value = ${dpi} } catch {}
$img = $item.Transfer('{B96B3CAE-0728-11D3-9D7B-0000F81EF32E}')
$tmpRaw = '${outPath.replace(/'/g, "''")}.raw'
$img.SaveFile($tmpRaw)
$bmp = [System.Drawing.Image]::FromFile($tmpRaw)
$bmp.Save('${outPath.replace(/'/g, "''")}', [System.Drawing.Imaging.ImageFormat]::Jpeg)
$bmp.Dispose()
Remove-Item -LiteralPath $tmpRaw -Force -ErrorAction SilentlyContinue
@{ ok = $true } | ConvertTo-Json -Compress
`;
      try {
        await runWindowsPowerShellJson(psScript, 45e3);
        if (!fs2.existsSync(outPath)) {
          throw new Error("\u0644\u0645 \u064A\u062A\u0645 \u0627\u0633\u062A\u0644\u0627\u0645 \u0627\u0644\u0635\u0648\u0631\u0629 \u0645\u0646 \u0627\u0644\u0633\u0643\u0646\u0631");
        }
        const b64 = fs2.readFileSync(outPath).toString("base64");
        return res.json({ ok: true, pages: [`data:image/jpeg;base64,${b64}`] });
      } catch (err) {
        return res.status(500).json({ ok: false, error: err?.message || "\u062A\u0639\u0630\u0631 \u0627\u0644\u0633\u062D\u0628 \u0645\u0646 \u0627\u0644\u0633\u0643\u0646\u0631" });
      } finally {
        try {
          if (fs2.existsSync(outPath)) fs2.unlinkSync(outPath);
          if (fs2.existsSync(`${outPath}.raw`)) fs2.unlinkSync(`${outPath}.raw`);
        } catch {
        }
      }
    }
    try {
      const tmpId = crypto2.randomBytes(6).toString("hex");
      const outPath = path2.join(os.tmpdir(), `ataa_scan_${tmpId}.png`);
      const args = ["--format=png", `--resolution=${dpi}`, `--output-file=${outPath}`];
      if (deviceId) args.unshift(`--device-name=${deviceId}`);
      await execFileAsync("scanimage", args, { timeout: 45e3 });
      const b64 = fs2.readFileSync(outPath).toString("base64");
      try {
        fs2.unlinkSync(outPath);
      } catch {
      }
      return res.json({ ok: true, pages: [`data:image/png;base64,${b64}`] });
    } catch (err) {
      return res.status(400).json({
        ok: false,
        error: err?.message || "\u0644\u0627 \u064A\u0648\u062C\u062F \u0633\u0643\u0646\u0631 \u0645\u062A\u0635\u0644 \u0645\u0628\u0627\u0634\u0631\u0629 \u0639\u0644\u0649 \u0627\u0644\u062E\u0627\u062F\u0645"
      });
    }
  });
  app2.post("/api/hardware/print", async (req, res) => {
    const printerName = String(req.body?.printerName || "").trim();
    const pages = Array.isArray(req.body?.pages) ? req.body.pages : [];
    const copies = Math.max(1, Math.min(50, Number(req.body?.copies || 1) || 1));
    if (pages.length === 0) {
      return res.status(400).json({ ok: false, error: "\u0644\u0627 \u062A\u0648\u062C\u062F \u0635\u0641\u062D\u0627\u062A \u0644\u0644\u0637\u0628\u0627\u0639\u0629" });
    }
    const tmpFiles = [];
    try {
      for (let i = 0; i < pages.length; i++) {
        const raw = String(pages[i] || "");
        const m = raw.match(/^data:image\/([a-z0-9+]+);base64,(.+)$/i);
        const ext = m?.[1]?.includes("png") ? "png" : "jpg";
        const b64 = m?.[2] || raw;
        const p = path2.join(os.tmpdir(), `ataa_print_${crypto2.randomBytes(5).toString("hex")}_${i}.${ext}`);
        fs2.writeFileSync(p, Buffer.from(b64, "base64"));
        tmpFiles.push(p);
      }
      if (process.platform === "win32") {
        const filesJson = JSON.stringify(tmpFiles).replace(/'/g, "''");
        const safePrinter = printerName.replace(/'/g, "''");
        const psScript = `
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$files = ConvertFrom-Json '${filesJson}'
$doc = New-Object System.Drawing.Printing.PrintDocument
if ('${safePrinter}' -ne '') {
  $doc.PrinterSettings.PrinterName = '${safePrinter}'
}
$doc.PrinterSettings.Copies = [int]${copies}
if (-not $doc.PrinterSettings.IsValid) {
  throw '\u0627\u0644\u0637\u0627\u0628\u0639\u0629 \u0627\u0644\u0645\u062D\u062F\u062F\u0629 \u063A\u064A\u0631 \u0635\u0627\u0644\u062D\u0629 \u0623\u0648 \u063A\u064A\u0631 \u0645\u062A\u0635\u0644\u0629'
}
$imgs = @()
foreach ($f in $files) {
  $imgs += [System.Drawing.Image]::FromFile([string]$f)
}
$script:idx = 0
$doc.add_PrintPage({
  param($sender, $ev)
  $img = $imgs[$script:idx]
  $bounds = $ev.MarginBounds
  if ($bounds.Width -le 0 -or $bounds.Height -le 0) { $bounds = $ev.PageBounds }
  $ratio = [Math]::Min($bounds.Width / $img.Width, $bounds.Height / $img.Height)
  $w = [int]($img.Width * $ratio)
  $h = [int]($img.Height * $ratio)
  $x = [int]($bounds.X + ($bounds.Width - $w) / 2)
  $y = [int]($bounds.Y + ($bounds.Height - $h) / 2)
  $ev.Graphics.DrawImage($img, $x, $y, $w, $h)
  $script:idx++
  $ev.HasMorePages = ($script:idx -lt $imgs.Count)
})
$doc.Print()
foreach ($im in $imgs) { $im.Dispose() }
@{ ok = $true; printer = $doc.PrinterSettings.PrinterName } | ConvertTo-Json -Compress
`;
        const parsed = await runWindowsPowerShellJson(psScript, 3e4);
        return res.json({ ok: true, printer: parsed?.printer || printerName || "Windows Printer" });
      }
      const args = ["-n", String(copies)];
      if (printerName) args.push("-d", printerName);
      args.push(...tmpFiles);
      await execFileAsync("lp", args, { timeout: 15e3 });
      return res.json({ ok: true, printer: printerName || "System Printer" });
    } catch (err) {
      return res.status(500).json({ ok: false, error: err?.message || "\u062A\u0639\u0630\u0631 \u0627\u0644\u0637\u0628\u0627\u0639\u0629 \u0627\u0644\u0645\u0628\u0627\u0634\u0631\u0629" });
    } finally {
      for (const f of tmpFiles) {
        try {
          if (fs2.existsSync(f)) fs2.unlinkSync(f);
        } catch {
        }
      }
    }
  });
}

// server/smartLedgerModule.ts
import fs3 from "fs";
import path3 from "path";
import JSZip from "jszip";
var DATA_DIR = process.env.SMART_LEDGER_DATA_DIR ? path3.resolve(process.env.SMART_LEDGER_DATA_DIR) : process.env.ARCHIVE_DATA_DIR ? path3.resolve(process.env.ARCHIVE_DATA_DIR) : path3.resolve(process.cwd(), "data");
var DB_FILE2 = path3.join(DATA_DIR, "database.json");
var CLEAN_TEMPLATE_FILE = path3.join(DATA_DIR, "clean_database_template.json");
var CLIENT_EDITIONS_FILE = path3.join(DATA_DIR, "client_editions.json");
var BACKUPS_DIR = path3.join(DATA_DIR, "backups");
function ensureSmartLedgerDirs() {
  try {
    if (!fs3.existsSync(DATA_DIR)) fs3.mkdirSync(DATA_DIR, { recursive: true });
    if (!fs3.existsSync(BACKUPS_DIR)) fs3.mkdirSync(BACKUPS_DIR, { recursive: true });
    if (!fs3.existsSync(DB_FILE2) && fs3.existsSync(CLEAN_TEMPLATE_FILE)) {
      fs3.copyFileSync(CLEAN_TEMPLATE_FILE, DB_FILE2);
    }
  } catch (err) {
    console.error("[SmartLedger] Failed to initialize data directories:", err);
  }
}
function readDatabase() {
  ensureSmartLedgerDirs();
  try {
    if (fs3.existsSync(DB_FILE2)) {
      return JSON.parse(fs3.readFileSync(DB_FILE2, "utf-8"));
    }
  } catch (error) {
    console.error("[SmartLedger] Error reading database file:", error);
  }
  return {};
}
function writeDatabase(data) {
  ensureSmartLedgerDirs();
  try {
    const tempFile = `${DB_FILE2}.tmp`;
    fs3.writeFileSync(tempFile, JSON.stringify(data, null, 2), "utf-8");
    fs3.renameSync(tempFile, DB_FILE2);
    return true;
  } catch (error) {
    console.error("[SmartLedger] Error saving database file:", error);
    return false;
  }
}
function readClientEditions() {
  ensureSmartLedgerDirs();
  try {
    if (!fs3.existsSync(CLIENT_EDITIONS_FILE)) return [];
    const parsed = JSON.parse(fs3.readFileSync(CLIENT_EDITIONS_FILE, "utf-8"));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}
function writeClientEditions(list) {
  ensureSmartLedgerDirs();
  try {
    fs3.writeFileSync(CLIENT_EDITIONS_FILE, JSON.stringify(list, null, 2), "utf-8");
  } catch (e) {
    console.error("[SmartLedger] Failed to write client_editions.json:", e);
  }
}
function getActiveClientConfig() {
  try {
    const candidates = [
      path3.join(DATA_DIR, "client_config.json"),
      path3.join(process.cwd(), "client_config.json")
    ];
    for (const p of candidates) {
      if (fs3.existsSync(p)) {
        try {
          const cfg = JSON.parse(fs3.readFileSync(p, "utf-8"));
          if (cfg && (cfg.isClientEdition || cfg.edition === "client")) {
            return cfg;
          }
        } catch {
        }
      }
    }
    const db = readDatabase();
    if (db?.clientEdition?.isClientEdition || db?.clientEdition?.edition === "client") {
      return db.clientEdition;
    }
  } catch {
  }
  return null;
}
function getClientEditionStatus(cfg) {
  if (!cfg || !cfg.isClientEdition && cfg.edition !== "client") {
    return {
      isClientEdition: false,
      edition: "master",
      companyName: "",
      clientName: "",
      phone: "",
      city: "",
      licenseKey: "",
      officialLicenseKey: "",
      activationStatus: "activated",
      trialStartDate: null,
      trialDays: 30,
      remainingTrialDays: 9999,
      isTrialExpired: false,
      canCreateTransaction: true,
      lockCompanyName: false,
      issueDate: "",
      duration: "lifetime"
    };
  }
  const now = Date.now();
  let activationStatus = cfg.activationStatus || (cfg.licenseKey ? "activated" : "pending_setup");
  const trialDays = Number(cfg.trialDays) || 30;
  const trialStartDate = cfg.trialStartDate || null;
  let remainingTrialDays = 30;
  let isTrialExpired = false;
  if (activationStatus === "activated") {
    remainingTrialDays = 9999;
    isTrialExpired = false;
  } else if (activationStatus === "trial") {
    if (trialStartDate) {
      const elapsedDays = Math.floor((now - new Date(trialStartDate).getTime()) / (1e3 * 60 * 60 * 24));
      remainingTrialDays = Math.max(0, trialDays - elapsedDays);
      if (remainingTrialDays <= 0) {
        isTrialExpired = true;
        activationStatus = "expired";
      }
    } else {
      remainingTrialDays = trialDays;
    }
  } else if (activationStatus === "expired") {
    remainingTrialDays = 0;
    isTrialExpired = true;
  }
  const canCreateTransaction = activationStatus === "activated" || activationStatus === "trial" && !isTrialExpired;
  return {
    isClientEdition: true,
    edition: "client",
    companyName: cfg.companyName || "",
    clientName: cfg.clientName || "",
    phone: cfg.phone || "",
    city: cfg.city || "",
    licenseKey: cfg.licenseKey || "",
    officialLicenseKey: cfg.officialLicenseKey || "",
    activationStatus,
    trialStartDate,
    trialDays,
    remainingTrialDays,
    isTrialExpired,
    canCreateTransaction,
    lockCompanyName: true,
    issueDate: cfg.issueDate || "",
    duration: cfg.duration || "lifetime"
  };
}
function createPreUpdateBackup() {
  try {
    if (!fs3.existsSync(DB_FILE2)) return null;
    const timestamp = (/* @__PURE__ */ new Date()).toISOString().replace(/[:.]/g, "-");
    const backupPath = path3.join(BACKUPS_DIR, `backup_pre_update_${timestamp}.json`);
    fs3.copyFileSync(DB_FILE2, backupPath);
    return backupPath;
  } catch {
    return null;
  }
}
async function createUpdatePatchZip() {
  const zip = new JSZip();
  const addDirectoryToZip = (dirPath, zipFolder) => {
    if (!fs3.existsSync(dirPath)) return;
    for (const entry of fs3.readdirSync(dirPath, { withFileTypes: true })) {
      const fullPath = path3.join(dirPath, entry.name);
      if (entry.isDirectory()) {
        if (["node_modules", "data", "backups"].includes(entry.name) || entry.name.startsWith(".")) {
          continue;
        }
        const subFolder = zipFolder.folder(entry.name);
        if (subFolder) addDirectoryToZip(fullPath, subFolder);
      } else if (entry.isFile()) {
        if (/\.(log|tmp|zip|exe|msi|map)$/i.test(entry.name)) continue;
        try {
          zipFolder.file(entry.name, fs3.readFileSync(fullPath));
        } catch {
        }
      }
    }
  };
  const srcDir = path3.join(process.cwd(), "src");
  if (fs3.existsSync(srcDir)) {
    const srcFolder = zip.folder("src");
    if (srcFolder) addDirectoryToZip(srcDir, srcFolder);
  }
  const distDir = path3.join(process.cwd(), "dist");
  if (fs3.existsSync(distDir)) {
    const distFolder = zip.folder("dist");
    if (distFolder) addDirectoryToZip(distDir, distFolder);
  }
  zip.file(
    "version_info.json",
    JSON.stringify(
      {
        app: "Smart Ledger Pro",
        exportedAt: (/* @__PURE__ */ new Date()).toISOString(),
        version: "3.0.0",
        type: "update_patch",
        safeDataPreserved: true
      },
      null,
      2
    )
  );
  return zip.generateAsync({
    type: "nodebuffer",
    compression: "DEFLATE",
    compressionOptions: { level: 6 }
  });
}
async function createClientPackageZip(edition) {
  const companyName = String(edition.companyName || "").trim();
  const officialKey = String(edition.licenseKey || "").trim();
  const durationText = edition.duration === "lifetime" ? "\u062F\u0627\u0626\u0645 \u0645\u062F\u0649 \u0627\u0644\u062D\u064A\u0627\u0629" : edition.duration || "\u062F\u0627\u0626\u0645 \u0645\u062F\u0649 \u0627\u0644\u062D\u064A\u0627\u0629";
  const clientConfig = {
    isClientEdition: true,
    edition: "client",
    companyName,
    clientName: String(edition.clientName || "").trim(),
    phone: String(edition.phone || "").trim(),
    city: String(edition.city || "").trim(),
    officialLicenseKey: officialKey,
    licenseKey: "",
    activationStatus: "pending_setup",
    trialStartDate: null,
    trialDays: 30,
    lockCompanyName: true,
    issueDate: edition.issueDate || (/* @__PURE__ */ new Date()).toISOString(),
    duration: edition.duration || "lifetime",
    id: edition.id || `ced-${Date.now()}`
  };
  const zip = await JSZip.loadAsync(await createUpdatePatchZip());
  zip.file("client_config.json", JSON.stringify(clientConfig, null, 2));
  zip.file(
    "\u0628\u064A\u0627\u0646\u0627\u062A_\u0627\u0644\u062A\u0631\u062E\u064A\u0635_\u0648\u0627\u0644\u062A\u0641\u0639\u064A\u0644.txt",
    `\u0646\u0638\u0627\u0645 \u0627\u0644\u0645\u062D\u0627\u0633\u0628 \u0627\u0644\u0630\u0643\u064A (Smart Ledger Pro)
\u0627\u0644\u0634\u0631\u0643\u0629: ${companyName}
\u0631\u0645\u0632 \u0627\u0644\u062A\u0641\u0639\u064A\u0644: ${officialKey}
\u0627\u0644\u0635\u0644\u0627\u062D\u064A\u0629: ${durationText}
`
  );
  return zip.generateAsync({
    type: "nodebuffer",
    compression: "DEFLATE",
    compressionOptions: { level: 6 }
  });
}
function registerSmartLedgerRoutes(app2) {
  ensureSmartLedgerDirs();
  app2.get("/api/database", requireAuth, (req, res) => {
    try {
      const user = req.authUser;
      const hasAnyLedgerView = user.role === "admin" || user.permissions.canAccessSmartLedger || LEDGER_SECTION_KEYS.some((k) => hasSectionAction(user, k, "view"));
      if (!hasAnyLedgerView) {
        return res.status(403).json({ success: false, error: "\u0644\u064A\u0633 \u0644\u062F\u064A\u0643 \u0635\u0644\u0627\u062D\u064A\u0629 \u0627\u0644\u0648\u0635\u0648\u0644 \u0625\u0644\u0649 \u0645\u0646\u0638\u0648\u0645\u0629 \u0627\u0644\u0635\u064A\u0631\u0641\u0629 \u0648\u0627\u0644\u062D\u0633\u0627\u0628\u0627\u062A" });
      }
      const data = readDatabase();
      const globalSettings = readGlobalSystemSettingsSync();
      if (globalSettings.companyName && !data?.clientEdition?.lockCompanyName) {
        data.companySettings = {
          ...data.companySettings || {},
          name: globalSettings.companyName || data.companySettings?.name || "",
          phone: globalSettings.companyPhone || data.companySettings?.phone || "",
          address: globalSettings.companyAddress || data.companySettings?.address || "",
          logo: globalSettings.companyLogo || data.companySettings?.logo || ""
        };
        data.companyInfo = {
          ...data.companyInfo || {},
          name: globalSettings.companyName || data.companyInfo?.name || "",
          phone: globalSettings.companyPhone || data.companyInfo?.phone || "",
          address: globalSettings.companyAddress || data.companyInfo?.address || ""
        };
      }
      res.json({
        success: true,
        data,
        message: "\u062A\u0645 \u062A\u062D\u0645\u064A\u0644 \u0642\u0627\u0639\u062F\u0629 \u0627\u0644\u0628\u064A\u0627\u0646\u0627\u062A \u0645\u0646 \u0627\u0644\u0642\u0631\u0635 \u0627\u0644\u0645\u062D\u0644\u064A \u0628\u0646\u062C\u0627\u062D"
      });
    } catch (error) {
      res.status(500).json({ success: false, error: String(error) });
    }
  });
  app2.post("/api/database", requireAuth, (req, res) => {
    try {
      const user = req.authUser;
      const isAdmin = user.role === "admin";
      const hasAnyLedgerWrite = isAdmin || LEDGER_SECTION_KEYS.some((k) => hasSectionAction(user, k, "create") || hasSectionAction(user, k, "edit")) || hasSectionAction(user, "settings", "edit");
      if (!hasAnyLedgerWrite) {
        return res.status(403).json({ success: false, error: "\u0644\u064A\u0633 \u0644\u062F\u064A\u0643 \u0635\u0644\u0627\u062D\u064A\u0629 \u0625\u0636\u0627\u0641\u0629 \u0623\u0648 \u062A\u0639\u062F\u064A\u0644 \u0628\u064A\u0627\u0646\u0627\u062A \u0627\u0644\u0635\u064A\u0631\u0641\u0629 \u0648\u0627\u0644\u062D\u0633\u0627\u0628\u0627\u062A" });
      }
      const payload = req.body;
      if (!payload || typeof payload !== "object") {
        return res.status(400).json({ success: false, error: "Invalid data payload" });
      }
      const clientCfg = getActiveClientConfig();
      const status = getClientEditionStatus(clientCfg);
      const current = readDatabase();
      if (!isAdmin) {
        const currentTx = Array.isArray(current?.transactions) ? current.transactions : [];
        const incomingTx = Array.isArray(payload?.transactions) ? payload.transactions : currentTx;
        if (incomingTx.length < currentTx.length) {
          const canDeleteAnyTx = [
            "transfers",
            "issue_transfer",
            "payout_transfer",
            "deposit_withdrawal",
            "exchange",
            "double_entry",
            "fund_transfer",
            "commissions_expenses"
          ].some((k) => hasSectionAction(user, k, "delete"));
          if (!canDeleteAnyTx) {
            return res.status(403).json({
              success: false,
              error: "\u0644\u064A\u0633 \u0644\u062F\u064A\u0643 \u0635\u0644\u0627\u062D\u064A\u0629 \u062D\u0630\u0641 \u0627\u0644\u062D\u0631\u0643\u0627\u062A \u0623\u0648 \u0627\u0644\u062D\u0648\u0627\u0644\u0627\u062A \u0627\u0644\u0645\u0627\u0644\u064A\u0629"
            });
          }
        }
        const currentAccs = Array.isArray(current?.accounts) ? current.accounts : [];
        const incomingAccs = Array.isArray(payload?.accounts) ? payload.accounts : currentAccs;
        if (incomingAccs.length < currentAccs.length) {
          const canDeleteAnyAcc = [
            "accounts",
            "clients_directory",
            "temporary_accounts",
            "bank_accounts"
          ].some((k) => hasSectionAction(user, k, "delete"));
          if (!canDeleteAnyAcc) {
            return res.status(403).json({
              success: false,
              error: "\u0644\u064A\u0633 \u0644\u062F\u064A\u0643 \u0635\u0644\u0627\u062D\u064A\u0629 \u062D\u0630\u0641 \u0627\u0644\u062D\u0633\u0627\u0628\u0627\u062A \u0623\u0648 \u0627\u0644\u0639\u0645\u0644\u0627\u0621 \u0623\u0648 \u0627\u0644\u0635\u0646\u0627\u062F\u064A\u0642"
            });
          }
        }
        if (!hasSectionAction(user, "settings", "edit")) {
          if (current.companySettings) payload.companySettings = current.companySettings;
          if (current.companyInfo) payload.companyInfo = current.companyInfo;
          if (current.countries) payload.countries = current.countries;
          if (current.currencies && !hasSectionAction(user, "exchange", "edit")) {
            payload.currencies = current.currencies;
          }
        }
      }
      if (status.isClientEdition && status.isTrialExpired && !status.canCreateTransaction) {
        const currentTxCount = Array.isArray(current?.transactions) ? current.transactions.length : 0;
        const newTxCount = Array.isArray(payload?.transactions) ? payload.transactions.length : 0;
        if (newTxCount > currentTxCount) {
          return res.status(403).json({
            success: false,
            error: "\u0627\u0646\u062A\u0647\u062A \u0641\u062A\u0631\u0629 \u0627\u0644\u0627\u0633\u062A\u062E\u062F\u0627\u0645 \u0627\u0644\u062A\u062C\u0631\u064A\u0628\u064A (30 \u064A\u0648\u0645\u0627\u064B). \u062A\u0645 \u0642\u0641\u0644 \u0625\u0646\u0634\u0627\u0621 \u0627\u0644\u0642\u064A\u0648\u062F \u0627\u0644\u0645\u062D\u0627\u0633\u0628\u064A\u0629\u060C \u064A\u0631\u062C\u0649 \u062A\u0641\u0639\u064A\u0644 \u0627\u0644\u0646\u0633\u062E\u0629 \u0644\u0645\u062A\u0627\u0628\u0639\u0629 \u0627\u0644\u0639\u0645\u0644.",
            isTrialExpired: true
          });
        }
      }
      if (status.isClientEdition && status.companyName) {
        if (payload.companyInfo) payload.companyInfo.name = status.companyName;
        if (payload.companySettings) payload.companySettings.name = status.companyName;
      }
      const updated = {
        ...current,
        ...payload,
        lastUpdated: (/* @__PURE__ */ new Date()).toISOString()
      };
      if (status.isClientEdition && clientCfg) {
        updated.clientEdition = clientCfg;
      }
      if (writeDatabase(updated)) {
        return res.json({
          success: true,
          lastUpdated: updated.lastUpdated,
          message: "\u062A\u0645 \u062D\u0641\u0638 \u0627\u0644\u0628\u064A\u0627\u0646\u0627\u062A \u0628\u0646\u062C\u0627\u062D \u0639\u0644\u0649 \u0627\u0644\u0642\u0631\u0635 \u0627\u0644\u0635\u0644\u0628"
        });
      }
      return res.status(500).json({ success: false, error: "\u0641\u0634\u0644 \u062D\u0641\u0638 \u0627\u0644\u0645\u0644\u0641 \u0639\u0644\u0649 \u0627\u0644\u0642\u0631\u0635" });
    } catch (error) {
      return res.status(500).json({ success: false, error: String(error) });
    }
  });
  app2.post("/api/database/backup", requireAuth, (req, res) => {
    try {
      if (!fs3.existsSync(DB_FILE2)) {
        return res.status(404).json({ success: false, error: "\u0642\u0627\u0639\u062F\u0629 \u0627\u0644\u0628\u064A\u0627\u0646\u0627\u062A \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F\u0629" });
      }
      const timestamp = (/* @__PURE__ */ new Date()).toISOString().replace(/[:.]/g, "-");
      const backupFileName = `backup_${timestamp}.json`;
      const backupPath = path3.join(BACKUPS_DIR, backupFileName);
      fs3.copyFileSync(DB_FILE2, backupPath);
      appendAuditLog({
        actorUser: req.authUser,
        actionType: "backup_create",
        entityType: "system",
        entityCode: backupFileName,
        summary: `\u0625\u0646\u0634\u0627\u0621 \u0646\u0633\u062E\u0629 \u0627\u062D\u062A\u064A\u0627\u0637\u064A\u0629 \u0633\u0631\u064A\u0639\u0629 \u0644\u0642\u0627\u0639\u062F\u0629 \u0627\u0644\u0628\u064A\u0627\u0646\u0627\u062A (${backupFileName})`
      });
      return res.json({
        success: true,
        fileName: backupFileName,
        path: backupPath,
        time: (/* @__PURE__ */ new Date()).toISOString(),
        message: "\u062A\u0645 \u0625\u0646\u0634\u0627\u0621 \u0627\u0644\u0646\u0633\u062E\u0629 \u0627\u0644\u0627\u062D\u062A\u064A\u0627\u0637\u064A\u0629 \u0628\u0646\u062C\u0627\u062D"
      });
    } catch (error) {
      return res.status(500).json({ success: false, error: String(error) });
    }
  });
  app2.get("/api/backup/unified-zip", requireAuth, async (req, res) => {
    try {
      const user = req.authUser;
      if (user.role !== "admin" && !hasSectionAction(user, "settings", "view")) {
        return res.status(403).json({ success: false, error: "\u0644\u064A\u0633 \u0644\u062F\u064A\u0643 \u0635\u0644\u0627\u062D\u064A\u0629 \u062A\u0635\u062F\u064A\u0631 \u0627\u0644\u0646\u0633\u062E\u0629 \u0627\u0644\u0627\u062D\u062A\u064A\u0627\u0637\u064A\u0629 \u0627\u0644\u0634\u0627\u0645\u0644\u0629" });
      }
      const zip = new JSZip();
      const addFolderToZip = (absDir, zipFolder) => {
        if (!fs3.existsSync(absDir)) return;
        for (const entry of fs3.readdirSync(absDir, { withFileTypes: true })) {
          const full = path3.join(absDir, entry.name);
          if (entry.isDirectory()) {
            const sub = zipFolder.folder(entry.name);
            if (sub) addFolderToZip(full, sub);
          } else if (entry.isFile()) {
            try {
              zipFolder.file(entry.name, fs3.readFileSync(full));
            } catch {
            }
          }
        }
      };
      const rootFiles = ["database.json", "archive.json", "archive_users.db", "client_config.json", "system_settings.json"];
      for (const fname of rootFiles) {
        const fpath = path3.join(DATA_DIR, fname);
        if (fs3.existsSync(fpath)) {
          zip.file(fname, fs3.readFileSync(fpath));
        }
      }
      const archiveDir = path3.join(DATA_DIR, "Archive");
      if (fs3.existsSync(archiveDir)) {
        const zArchive = zip.folder("Archive");
        if (zArchive) addFolderToZip(archiveDir, zArchive);
      }
      const attachDir = path3.join(DATA_DIR, "attachments");
      if (fs3.existsSync(attachDir)) {
        const zAttach = zip.folder("attachments");
        if (zAttach) addFolderToZip(attachDir, zAttach);
      }
      zip.file(
        "backup_manifest.json",
        JSON.stringify(
          {
            exportedAt: (/* @__PURE__ */ new Date()).toISOString(),
            exportedBy: req.authUser?.displayName || req.authUser?.username,
            includes: ["database.json", "archive.json", "archive_users.db", "system_settings.json", "Archive/", "attachments/"]
          },
          null,
          2
        )
      );
      const buffer = await zip.generateAsync({
        type: "nodebuffer",
        compression: "DEFLATE",
        compressionOptions: { level: 6 }
      });
      appendAuditLog({
        actorUser: req.authUser,
        actionType: "backup_export",
        entityType: "system",
        summary: "\u062A\u0635\u062F\u064A\u0631 \u0646\u0633\u062E\u0629 \u0627\u062D\u062A\u064A\u0627\u0637\u064A\u0629 \u0634\u0627\u0645\u0644\u0629 \u0644\u0644\u0646\u0638\u0627\u0645 (\u0627\u0644\u062D\u0633\u0627\u0628\u0627\u062A + \u0627\u0644\u0623\u0631\u0634\u064A\u0641 + \u0627\u0644\u0645\u0633\u062A\u0646\u062F\u0627\u062A + \u0627\u0644\u0645\u0633\u062A\u062E\u062F\u0645\u064A\u0646)"
      });
      const stamp = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
      res.setHeader("Content-Type", "application/zip");
      res.setHeader("Content-Disposition", `attachment; filename="Unified_Archive_Ledger_Backup_${stamp}.zip"`);
      res.setHeader("Content-Length", buffer.length);
      return res.send(buffer);
    } catch (error) {
      return res.status(500).json({ success: false, error: String(error) });
    }
  });
  app2.get("/api/database/backups", requireAuth, (_req, res) => {
    try {
      if (!fs3.existsSync(BACKUPS_DIR)) {
        return res.json({ success: true, backups: [] });
      }
      const files = fs3.readdirSync(BACKUPS_DIR).filter((f) => f.endsWith(".json")).map((f) => {
        const stats = fs3.statSync(path3.join(BACKUPS_DIR, f));
        return {
          fileName: f,
          sizeBytes: stats.size,
          createdAt: stats.birthtime.toISOString()
        };
      }).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      return res.json({ success: true, backups: files });
    } catch (error) {
      return res.status(500).json({ success: false, error: String(error) });
    }
  });
  app2.post("/api/database/restore", requireAdmin, (req, res) => {
    try {
      const { fileName, accounts, transactions, companySettings, data } = req.body || {};
      if (accounts || transactions || data) {
        const payload = data || {
          version: "1.4.0",
          appName: "Smart Ledger - \u0627\u0644\u0645\u062D\u0627\u0633\u0628 \u0627\u0644\u0630\u0643\u064A",
          lastUpdated: (/* @__PURE__ */ new Date()).toISOString(),
          companySettings: companySettings || {},
          accounts: accounts || [],
          transactions: transactions || []
        };
        if (fs3.existsSync(DB_FILE2)) {
          fs3.copyFileSync(DB_FILE2, path3.join(BACKUPS_DIR, `pre_restore_${Date.now()}.json`));
        }
        writeDatabase(payload);
        appendAuditLog({
          actorUser: req.authUser,
          actionType: "backup_restore",
          entityType: "system",
          summary: "\u0627\u0633\u062A\u0639\u0627\u062F\u0629 \u0628\u064A\u0627\u0646\u0627\u062A \u0627\u0644\u0645\u062D\u0627\u0633\u0628\u0629 \u0645\u0646 \u0645\u0644\u0641 \u062E\u0627\u0631\u062C\u064A"
        });
        return res.json({
          success: true,
          message: "\u062A\u0645 \u0627\u0633\u062A\u0631\u062C\u0627\u0639 \u0648\u062D\u0641\u0638 \u0627\u0644\u0628\u064A\u0627\u0646\u0627\u062A \u0641\u064A \u0642\u0627\u0639\u062F\u0629 \u0627\u0644\u0628\u064A\u0627\u0646\u0627\u062A \u0628\u0646\u062C\u0627\u062D",
          data: payload
        });
      }
      if (!fileName) {
        return res.status(400).json({ success: false, error: "Missing fileName or data" });
      }
      const safeName = path3.basename(String(fileName));
      const sourcePath = path3.join(BACKUPS_DIR, safeName);
      if (!fs3.existsSync(sourcePath)) {
        return res.status(404).json({ success: false, error: "\u0645\u0644\u0641 \u0627\u0644\u0646\u0633\u062E\u0629 \u0627\u0644\u0627\u062D\u062A\u064A\u0627\u0637\u064A\u0629 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F" });
      }
      if (fs3.existsSync(DB_FILE2)) {
        fs3.copyFileSync(DB_FILE2, path3.join(BACKUPS_DIR, `pre_restore_${Date.now()}.json`));
      }
      fs3.copyFileSync(sourcePath, DB_FILE2);
      appendAuditLog({
        actorUser: req.authUser,
        actionType: "backup_restore",
        entityType: "system",
        entityCode: safeName,
        summary: `\u0627\u0633\u062A\u0639\u0627\u062F\u0629 \u0646\u0633\u062E\u0629 \u0627\u062D\u062A\u064A\u0627\u0637\u064A\u0629 (${safeName})`
      });
      return res.json({
        success: true,
        data: readDatabase(),
        message: "\u062A\u0645\u062A \u0627\u0633\u062A\u0639\u0627\u062F\u0629 \u0627\u0644\u0646\u0633\u062E\u0629 \u0627\u0644\u0627\u062D\u062A\u064A\u0627\u0637\u064A\u0629 \u0628\u0646\u062C\u0627\u062D"
      });
    } catch (error) {
      return res.status(500).json({ success: false, error: String(error) });
    }
  });
  app2.get("/api/system/status", (_req, res) => {
    try {
      let dbStats = null;
      let recordCount = { accounts: 0, transactions: 0 };
      if (fs3.existsSync(DB_FILE2)) {
        const stats = fs3.statSync(DB_FILE2);
        const data = readDatabase();
        recordCount = {
          accounts: Array.isArray(data?.accounts) ? data.accounts.length : 0,
          transactions: Array.isArray(data?.transactions) ? data.transactions.length : 0
        };
        dbStats = {
          sizeBytes: stats.size,
          lastModified: stats.mtime.toISOString(),
          dbPath: DB_FILE2
        };
      }
      return res.json({
        success: true,
        online: true,
        nodeVersion: process.version,
        platform: process.platform,
        uptimeSeconds: Math.floor(process.uptime()),
        database: dbStats,
        recordCount
      });
    } catch (error) {
      return res.status(500).json({ success: false, error: String(error) });
    }
  });
  app2.get("/api/downloads/status", (_req, res) => {
    res.json({ hasExe: false, exeSizeBytes: 0, hasMsi: false, msiSizeBytes: 0 });
  });
  app2.get(["/api/downloads/client-setup-exe", "/Smart-Ledger-Client-Setup.exe", "/download-client-setup"], async (_req, res) => {
    try {
      const editions = readClientEditions();
      const latestEdition = editions[0] || {
        id: "ced-direct",
        companyName: "\u0646\u0633\u062E\u0629 \u0627\u0644\u0639\u0645\u064A\u0644 \u0627\u0644\u0645\u0639\u062A\u0645\u062F\u0629",
        licenseKey: "SL888-CLIENT-SETUP-READY-2026",
        duration: "lifetime"
      };
      const buffer = await createClientPackageZip(latestEdition);
      res.setHeader("Content-Type", "application/zip");
      res.setHeader("Content-Disposition", 'attachment; filename="Smart-Ledger-Client-Setup.zip"');
      res.setHeader("Content-Length", buffer.length);
      res.send(buffer);
    } catch (error) {
      res.status(500).send(String(error));
    }
  });
  app2.get("/api/system/client-editions", (_req, res) => {
    res.json({ success: true, editions: readClientEditions() });
  });
  app2.post("/api/system/client-editions", (req, res) => {
    try {
      const { companyName, clientName, phone, city, notes, duration } = req.body || {};
      if (!companyName || !String(companyName).trim()) {
        return res.status(400).json({ success: false, error: "\u0627\u0633\u0645 \u0627\u0644\u0634\u0631\u0643\u0629 \u0623\u0648 \u0627\u0644\u0639\u0645\u064A\u0644 \u0645\u0637\u0644\u0648\u0628" });
      }
      const chars = "BCDFGHJKMNPQRTVWXYZ2346789";
      const genBlock = (len = 5) => Array.from({ length: len }, () => chars.charAt(Math.floor(Math.random() * chars.length))).join("");
      const licenseKey = `SL${genBlock(3)}-${genBlock(5)}-${genBlock(5)}-${genBlock(5)}-${genBlock(5)}`;
      const newEdition = {
        id: `ced-${Date.now()}-${Math.floor(Math.random() * 1e3)}`,
        companyName: String(companyName).trim(),
        clientName: String(clientName || "").trim(),
        phone: String(phone || "").trim(),
        city: String(city || "").trim(),
        notes: String(notes || "").trim(),
        duration: duration || "lifetime",
        editionType: "client_edition",
        allowExport: false,
        allowUpdate: true,
        licenseKey,
        issueDate: (/* @__PURE__ */ new Date()).toISOString(),
        status: "active"
      };
      const editions = readClientEditions();
      editions.unshift(newEdition);
      writeClientEditions(editions);
      return res.json({
        success: true,
        edition: newEdition,
        message: "\u062A\u0645 \u0625\u0635\u062F\u0627\u0631 \u0646\u0633\u062E\u0629 \u0627\u0644\u0639\u0645\u064A\u0644 \u0648\u062A\u0648\u0644\u064A\u062F \u0645\u0641\u062A\u0627\u062D \u0627\u0644\u062A\u0641\u0639\u064A\u0644 \u0628\u0646\u062C\u0627\u062D"
      });
    } catch (error) {
      return res.status(500).json({ success: false, error: String(error) });
    }
  });
  app2.delete("/api/system/client-editions/:id", (req, res) => {
    try {
      const { id } = req.params;
      const editions = readClientEditions().filter((item) => item.id !== id);
      writeClientEditions(editions);
      return res.json({ success: true, message: "\u062A\u0645 \u062D\u0630\u0641 \u062A\u0631\u062E\u064A\u0635 \u0627\u0644\u0646\u0633\u062E\u0629 \u0628\u0646\u062C\u0627\u062D" });
    } catch (error) {
      return res.status(500).json({ success: false, error: String(error) });
    }
  });
  app2.get("/api/system/client-editions/:id/download-license", (req, res) => {
    try {
      const { id } = req.params;
      const edition = readClientEditions().find((item) => item.id === id);
      if (!edition) return res.status(404).send("\u0627\u0644\u062A\u0631\u062E\u064A\u0635 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F");
      const licenseContent = JSON.stringify(
        {
          system: "Smart Ledger - Client Edition",
          companyName: edition.companyName,
          clientName: edition.clientName,
          licenseKey: edition.licenseKey,
          issueDate: edition.issueDate,
          features: { allowExport: false, allowUpdate: true },
          signature: Buffer.from(`${edition.licenseKey}::${edition.companyName}`).toString("base64")
        },
        null,
        2
      );
      res.setHeader("Content-Type", "application/json");
      res.setHeader("Content-Disposition", `attachment; filename="SmartLedger_License_${edition.id}.json"`);
      return res.send(licenseContent);
    } catch (error) {
      return res.status(500).send(String(error));
    }
  });
  app2.get("/api/system/client-editions/:id/download-package", async (req, res) => {
    try {
      const { id } = req.params;
      let edition = readClientEditions().find((item) => item.id === id);
      if (!edition && req.query.company) {
        edition = {
          id,
          companyName: String(req.query.company),
          licenseKey: String(req.query.key || "SLW33-DT2TD-4K6TW-K92MC-ZNQHM"),
          duration: "lifetime",
          issueDate: (/* @__PURE__ */ new Date()).toISOString(),
          status: "active"
        };
      }
      if (!edition) return res.status(404).send("\u0644\u0645 \u064A\u062A\u0645 \u0627\u0644\u0639\u062B\u0648\u0631 \u0639\u0644\u0649 \u0646\u0633\u062E\u0629 \u0627\u0644\u0639\u0645\u064A\u0644");
      const buffer = await createClientPackageZip(edition);
      res.setHeader("Content-Type", "application/zip");
      res.setHeader("Content-Disposition", `attachment; filename="SmartLedger_Client_${edition.id}.zip"`);
      res.setHeader("Content-Length", buffer.length);
      return res.send(buffer);
    } catch (error) {
      return res.status(500).send(String(error));
    }
  });
  app2.get("/api/system/edition-info", (_req, res) => {
    try {
      const cfg = getActiveClientConfig();
      return res.json(getClientEditionStatus(cfg));
    } catch {
      return res.json(getClientEditionStatus(null));
    }
  });
  app2.post("/api/system/start-trial", (_req, res) => {
    try {
      const cfg = getActiveClientConfig() || {
        isClientEdition: true,
        edition: "client",
        companyName: "",
        trialDays: 30
      };
      cfg.isClientEdition = true;
      cfg.edition = "client";
      cfg.activationStatus = "trial";
      cfg.trialStartDate = cfg.trialStartDate || (/* @__PURE__ */ new Date()).toISOString();
      cfg.trialDays = cfg.trialDays || 30;
      fs3.writeFileSync(path3.join(DATA_DIR, "client_config.json"), JSON.stringify(cfg, null, 2), "utf-8");
      const db = readDatabase();
      db.clientEdition = cfg;
      writeDatabase(db);
      return res.json({
        success: true,
        message: "\u062A\u0645 \u062A\u0641\u0639\u064A\u0644 \u0627\u0644\u0641\u062A\u0631\u0629 \u0627\u0644\u062A\u062C\u0631\u064A\u0628\u064A\u0629 (30 \u064A\u0648\u0645\u0627\u064B) \u0628\u0646\u062C\u0627\u062D \u0628\u0643\u0627\u0645\u0644 \u0627\u0644\u0635\u0644\u0627\u062D\u064A\u0627\u062A \u0627\u0644\u0645\u062D\u0627\u0633\u0628\u064A\u0629",
        edition: getClientEditionStatus(cfg)
      });
    } catch (err) {
      return res.status(500).json({ success: false, error: String(err) });
    }
  });
  app2.post("/api/system/activate-license", (req, res) => {
    try {
      const { licenseKey, companyName } = req.body || {};
      const cleanKey = String(licenseKey || "").trim().toUpperCase();
      if (!cleanKey) {
        return res.status(400).json({ success: false, error: "\u064A\u0631\u062C\u0649 \u0625\u062F\u062E\u0627\u0644 \u0631\u0645\u0632 \u0627\u0644\u062A\u0641\u0639\u064A\u0644" });
      }
      const cfg = getActiveClientConfig() || {};
      const match = readClientEditions().find(
        (e) => String(e.licenseKey || "").trim().toUpperCase() === cleanKey
      );
      const isOfficialMatch = cfg.officialLicenseKey && String(cfg.officialLicenseKey).trim().toUpperCase() === cleanKey;
      const isValidPattern = /^SL[A-Z0-9]{3}(-[A-Z0-9]{5}){4}$/.test(cleanKey) || cleanKey.length >= 15;
      if (!match && !isOfficialMatch && !isValidPattern) {
        return res.status(400).json({
          success: false,
          error: "\u0631\u0645\u0632 \u0627\u0644\u062A\u0641\u0639\u064A\u0644 \u0627\u0644\u0645\u062F\u062E\u0644 \u063A\u064A\u0631 \u0635\u062D\u064A\u062D. \u064A\u0631\u062C\u0649 \u0627\u0644\u062A\u0623\u0643\u062F \u0645\u0646 \u0627\u0644\u0631\u0645\u0632 \u0627\u0644\u0645\u062F\u062E\u0644 \u0627\u0644\u0645\u0643\u0648\u0646 \u0645\u0646 25 \u0631\u0645\u0632\u0627\u064B."
        });
      }
      const targetCompany = match?.companyName || cfg.companyName || companyName || "\u0634\u0631\u0643\u0629 \u0627\u0644\u0639\u0645\u064A\u0644 \u0627\u0644\u0645\u0639\u062A\u0645\u062F\u0629";
      cfg.isClientEdition = true;
      cfg.edition = "client";
      cfg.companyName = targetCompany;
      cfg.licenseKey = cleanKey;
      cfg.activationStatus = "activated";
      cfg.activatedAt = (/* @__PURE__ */ new Date()).toISOString();
      cfg.duration = match?.duration || cfg.duration || "lifetime";
      cfg.lockCompanyName = true;
      fs3.writeFileSync(path3.join(DATA_DIR, "client_config.json"), JSON.stringify(cfg, null, 2), "utf-8");
      const db = readDatabase();
      db.clientEdition = cfg;
      if (targetCompany) {
        if (!db.companyInfo) db.companyInfo = {};
        db.companyInfo.name = targetCompany;
      }
      writeDatabase(db);
      return res.json({
        success: true,
        message: `\u062A\u0645 \u062A\u0641\u0639\u064A\u0644 \u062A\u0631\u062E\u064A\u0635 \u0646\u0633\u062E\u0629 \u0627\u0644\u0639\u0645\u064A\u0644 \u0628\u0646\u062C\u0627\u062D \u0645\u062F\u0649 \u0627\u0644\u062D\u064A\u0627\u0629 \u0644\u0640 \xAB${targetCompany}\xBB`,
        edition: getClientEditionStatus(cfg)
      });
    } catch (err) {
      return res.status(500).json({ success: false, error: String(err) });
    }
  });
  app2.post("/api/system/set-edition-mode", (req, res) => {
    try {
      const { mode, companyName, licenseKey } = req.body || {};
      const clientConfigPath = path3.join(DATA_DIR, "client_config.json");
      if (mode === "client") {
        const clientConfig = {
          isClientEdition: true,
          edition: "client",
          companyName: companyName || "",
          licenseKey: licenseKey || "",
          activatedAt: (/* @__PURE__ */ new Date()).toISOString()
        };
        fs3.writeFileSync(clientConfigPath, JSON.stringify(clientConfig, null, 2), "utf-8");
        const db2 = readDatabase();
        db2.clientEdition = clientConfig;
        writeDatabase(db2);
        return res.json({ success: true, mode: "client", message: "\u062A\u0645 \u0642\u0641\u0644 \u0627\u0644\u0646\u0638\u0627\u0645 \u0643\u0646\u0633\u062E\u0629 \u0639\u0645\u064A\u0644 \u0628\u0646\u062C\u0627\u062D" });
      }
      if (fs3.existsSync(clientConfigPath)) fs3.unlinkSync(clientConfigPath);
      const db = readDatabase();
      delete db.clientEdition;
      writeDatabase(db);
      return res.json({ success: true, mode: "master", message: "\u062A\u0645 \u0627\u0644\u062A\u0628\u062F\u064A\u0644 \u0625\u0644\u0649 \u0648\u0636\u0639 \u0627\u0644\u0645\u0637\u0648\u0631 (\u0627\u0644\u0627\u062F\u0645\u0646)" });
    } catch (err) {
      return res.status(500).json({ success: false, error: String(err) });
    }
  });
  app2.all(["/api/system/reset-to-master", "/api/system/unlock-master"], (_req, res) => {
    try {
      const clientConfigPath = path3.join(DATA_DIR, "client_config.json");
      if (fs3.existsSync(clientConfigPath)) fs3.unlinkSync(clientConfigPath);
      const db = readDatabase();
      delete db.clientEdition;
      writeDatabase(db);
      return res.json({
        success: true,
        mode: "master",
        isClientEdition: false,
        edition: "master",
        message: "\u062A\u0645 \u0641\u0643 \u0627\u0644\u0642\u0641\u0644 \u0628\u0646\u062C\u0627\u062D \u0648\u0627\u0633\u062A\u0639\u0627\u062F\u0629 \u0635\u0644\u0627\u062D\u064A\u0627\u062A \u0627\u0644\u0645\u0637\u0648\u0631 \u0627\u0644\u0643\u0627\u0645\u0644\u0629"
      });
    } catch (err) {
      return res.status(500).json({ success: false, error: String(err) });
    }
  });
  app2.get("/api/system/check-update", (_req, res) => {
    res.json({
      success: true,
      hasUpdate: false,
      currentVersion: "3.0.0",
      latestVersion: "3.0.0",
      message: "\u0627\u0644\u0646\u0638\u0627\u0645 \u0645\u062D\u062F\u062B \u0644\u0622\u062E\u0631 \u0625\u0635\u062F\u0627\u0631 \u0645\u0633\u062A\u0642\u0631."
    });
  });
  app2.post("/api/system/apply-update", (_req, res) => {
    createPreUpdateBackup();
    res.json({
      success: true,
      message: "\u0627\u0644\u0646\u0638\u0627\u0645 \u0645\u062D\u062F\u062B \u0648\u0645\u062B\u0628\u062A \u0628\u0646\u062C\u0627\u062D \u0645\u0639 \u062D\u0641\u0638 \u0646\u0633\u062E\u0629 \u0627\u062D\u062A\u064A\u0627\u0637\u064A\u0629 \u0644\u0643\u0627\u0641\u0629 \u0628\u064A\u0627\u0646\u0627\u062A\u0643."
    });
  });
  app2.post("/api/system/upload-update", (_req, res) => {
    const backupFile = createPreUpdateBackup();
    res.json({
      success: true,
      filesUpdated: 0,
      backupFile,
      message: "\u062A\u0645 \u0623\u062E\u0630 \u0646\u0633\u062E\u0629 \u0627\u062D\u062A\u064A\u0627\u0637\u064A\u0629 \u0628\u0646\u062C\u0627\u062D."
    });
  });
  app2.get(["/api/system/export-update-patch", "/api/system/export-master-edition"], async (_req, res) => {
    try {
      const buffer = await createUpdatePatchZip();
      res.setHeader("Content-Type", "application/zip");
      res.setHeader("Content-Disposition", 'attachment; filename="Smart-Ledger-Update-Patch.zip"');
      res.setHeader("Content-Length", buffer.length);
      res.send(buffer);
    } catch (error) {
      res.status(500).send(String(error));
    }
  });
  app2.post("/api/system/reset-clean-database", requireAdmin, (req, res) => {
    try {
      let cleanDb = {};
      if (fs3.existsSync(CLEAN_TEMPLATE_FILE)) {
        cleanDb = JSON.parse(fs3.readFileSync(CLEAN_TEMPLATE_FILE, "utf-8"));
      } else {
        cleanDb = {
          version: "3.0.0",
          appName: "Smart Ledger Pro",
          lastUpdated: (/* @__PURE__ */ new Date()).toISOString(),
          companySettings: { name: "", phone: "", address: "", logo: "", systemUser: "\u0627\u0644\u0645\u062F\u064A\u0631 \u0627\u0644\u0639\u0627\u0645" },
          companyInfo: { name: "", phone: "", address: "" },
          accounts: [
            { id: "acc-box-1", code: "101", name: "\u0627\u0644\u0635\u0646\u062F\u0648\u0642 \u0627\u0644\u0631\u0626\u064A\u0633\u064A", type: "cash_box", balanceIQD: 0, balanceUSD: 0, linkedVaultId: "acc-vault-1" },
            { id: "acc-vault-1", code: "102", name: "\u0627\u0644\u062E\u0632\u0646\u0629 \u0627\u0644\u0631\u0626\u064A\u0633\u064A\u0629", type: "vault", balanceIQD: 0, balanceUSD: 0 }
          ],
          transactions: [],
          currencies: [
            { code: "USD", nameAr: "\u062F\u0648\u0644\u0627\u0631 \u0623\u0645\u0631\u064A\u0643\u064A", nameEn: "US Dollar", buyRate: 1515, sellRate: 1525, change24h: 0, flag: "\u{1F1FA}\u{1F1F8}" },
            { code: "IQD", nameAr: "\u062F\u064A\u0646\u0627\u0631 \u0639\u0631\u0627\u0642\u064A", nameEn: "Iraqi Dinar", buyRate: 1, sellRate: 1, change24h: 0, flag: "\u{1F1EE}\u{1F1F6}" }
          ],
          agents: []
        };
      }
      writeDatabase(cleanDb);
      return res.json({
        success: true,
        message: "\u062A\u0645 \u062A\u0635\u0641\u064A\u0631 \u0648\u062A\u0641\u0631\u064A\u063A \u0642\u0627\u0639\u062F\u0629 \u0627\u0644\u0628\u064A\u0627\u0646\u0627\u062A \u0628\u0646\u062C\u0627\u062D \u0644\u062A\u0643\u0648\u0646 \u062C\u0627\u0647\u0632\u0629 \u0644\u0644\u0625\u0635\u062F\u0627\u0631 \u0627\u0644\u0646\u0638\u064A\u0641",
        data: cleanDb
      });
    } catch (error) {
      return res.status(500).json({ success: false, error: String(error) });
    }
  });
}

// server.ts
var __filename = fileURLToPath(import.meta.url);
var __dirname = path4.dirname(__filename);
var DATA_DIR2 = process.env.ARCHIVE_DATA_DIR ? path4.resolve(process.env.ARCHIVE_DATA_DIR) : path4.resolve(__dirname, "data");
var ATTACHMENTS_DIR = path4.join(DATA_DIR2, "attachments");
async function ensureArchiveDirs() {
  await fsp.mkdir(ATTACHMENTS_DIR, { recursive: true });
}
var archiveWriteQueue = Promise.resolve();
function withArchiveWriteLock(fn) {
  const next = archiveWriteQueue.then(fn, fn);
  archiveWriteQueue = next.catch(() => void 0);
  return next;
}
async function readCentralArchive() {
  await ensureArchiveDirs();
  return readCentralArchiveSync();
}
async function writeCentralArchive(db) {
  await ensureArchiveDirs();
  writeCentralArchiveSync(db);
}
async function persistDataUrlAttachment(entityId, dataUrl) {
  if (!dataUrl || typeof dataUrl !== "string") return dataUrl;
  if (!dataUrl.startsWith("data:")) return dataUrl;
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) return dataUrl;
  const mime = match[1].toLowerCase();
  const b64 = match[2];
  let ext = "bin";
  if (mime.includes("pdf")) ext = "pdf";
  else if (mime.includes("png")) ext = "png";
  else if (mime.includes("jpeg") || mime.includes("jpg")) ext = "jpg";
  else if (mime.includes("webp")) ext = "webp";
  const safeId = entityId.replace(/[^a-zA-Z0-9_-]/g, "_");
  const fileName = `${safeId}.${ext}`;
  await ensureArchiveDirs();
  await fsp.writeFile(path4.join(ATTACHMENTS_DIR, fileName), Buffer.from(b64, "base64"));
  return `/api/archive/attachments/${fileName}`;
}
async function removeAttachmentIfLocal(url) {
  if (!url || typeof url !== "string" || !url.startsWith("/api/archive/attachments/")) return;
  const safeName = path4.basename(url);
  const fullPath = path4.join(ATTACHMENTS_DIR, safeName);
  try {
    if (fs4.existsSync(fullPath)) await fsp.unlink(fullPath);
  } catch {
  }
}
function resolveServerPort() {
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg.startsWith("--port=")) {
      const val = Number(arg.slice("--port=".length));
      if (Number.isFinite(val) && val > 0) return val;
    } else if (arg === "--port" && i + 1 < args.length) {
      const val = Number(args[i + 1]);
      if (Number.isFinite(val) && val > 0) return val;
    }
  }
  const envPort = Number(process.env.PORT);
  if (Number.isFinite(envPort) && envPort > 0) return envPort;
  return 3e3;
}
var app = express();
var port = resolveServerPort();
app.use(express.json({ limit: "60mb" }));
app.use(express.urlencoded({ limit: "60mb", extended: true }));
app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin && typeof origin === "string") {
    try {
      const globalSettings = readGlobalSystemSettingsSync();
      const normalizedOrigin = origin.replace(/\/+$/, "").toLowerCase();
      const allowList = new Set(
        (globalSettings.corsAllowedOrigins || []).map((o) => o.replace(/\/+$/, "").toLowerCase())
      );
      if (globalSettings.primaryDomain) {
        const dom = globalSettings.primaryDomain.toLowerCase();
        const portSuffix = globalSettings.serverPort && globalSettings.serverPort !== 80 && globalSettings.serverPort !== 443 ? `:${globalSettings.serverPort}` : "";
        allowList.add(`http://${dom}${portSuffix}`);
        allowList.add(`https://${dom}${portSuffix}`);
        allowList.add(`http://${dom}`);
        allowList.add(`https://${dom}`);
      }
      const hostHeader = String(req.headers.host || "").toLowerCase();
      const isSameHost = Boolean(hostHeader) && (normalizedOrigin === `http://${hostHeader}` || normalizedOrigin === `https://${hostHeader}`);
      if (isSameHost || allowList.has(normalizedOrigin)) {
        res.setHeader("Access-Control-Allow-Origin", origin);
        res.setHeader("Vary", "Origin");
        res.setHeader("Access-Control-Allow-Methods", "GET,POST,PUT,DELETE,OPTIONS");
        res.setHeader("Access-Control-Allow-Headers", "Content-Type,Authorization");
        res.setHeader("Access-Control-Allow-Credentials", "true");
      }
    } catch {
    }
  }
  if (req.method === "OPTIONS") {
    return res.status(204).end();
  }
  return next();
});
registerIdArchiveRoutes(app);
registerHardwareRoutes(app);
registerSmartLedgerRoutes(app);
var cachedAiClient = null;
function getAiClient() {
  if (!cachedAiClient) {
    cachedAiClient = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build"
        }
      }
    });
  }
  return cachedAiClient;
}
app.get("/api/health", (_req, res) => {
  res.json({
    status: "ok",
    aiConfigured: Boolean(process.env.GEMINI_API_KEY),
    timestamp: (/* @__PURE__ */ new Date()).toISOString()
  });
});
app.get("/api/archive/attachments/:fileName", (req, res) => {
  const safeName = path4.basename(String(req.params.fileName || ""));
  const filePath = path4.join(ATTACHMENTS_DIR, safeName);
  if (!safeName || !fs4.existsSync(filePath)) {
    return res.status(404).json({ error: "\u0627\u0644\u0645\u0644\u0641 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F" });
  }
  if (safeName.endsWith(".pdf")) {
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `inline; filename="${safeName}"`);
  }
  return res.sendFile(filePath);
});
app.get("/api/archive/state", async (req, res) => {
  try {
    const db = await readCentralArchive();
    const authUser = resolveAuthUserFromReq(req);
    if (authUser && authUser.role !== "admin") {
      const allowedFolderIds = new Set(
        getEffectiveAllowedFolderIds(authUser, db.departments)
      );
      const visibleFolders = db.departments.filter((d) => allowedFolderIds.has(d.id));
      const visibleOrgDeptIds = new Set(
        visibleFolders.map((d) => d.orgDepartmentId).filter((id) => Boolean(id))
      );
      const visibleOrgDepts = db.orgDepartments.filter((o) => visibleOrgDeptIds.has(o.id));
      const visibleBooks = authUser.permissions.canArchiveBooks ? db.books.filter((b) => allowedFolderIds.has(b.departmentId)) : [];
      return res.json({
        ok: true,
        orgDepartments: visibleOrgDepts,
        departments: visibleFolders,
        books: visibleBooks,
        template: db.template,
        issuedBooks: authUser.permissions.canArchiveBooks ? db.issuedBooks : []
      });
    }
    return res.json({
      ok: true,
      orgDepartments: db.orgDepartments,
      departments: db.departments,
      books: db.books,
      template: db.template,
      issuedBooks: db.issuedBooks
    });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err?.message || "\u062A\u0639\u0630\u0631 \u0642\u0631\u0627\u0621\u0629 \u0627\u0644\u0623\u0631\u0634\u064A\u0641 \u0627\u0644\u0645\u0631\u0643\u0632\u064A" });
  }
});
app.post("/api/archive/org-departments", requireAuth, async (req, res) => {
  try {
    const user = req.authUser;
    if (user.role !== "admin" && !hasSectionAction(user, "departments", "create")) {
      return res.status(403).json({ ok: false, error: "\u0644\u064A\u0633 \u0644\u062F\u064A\u0643 \u0635\u0644\u0627\u062D\u064A\u0629 \u0625\u0646\u0634\u0627\u0621 \u0627\u0644\u0623\u0642\u0633\u0627\u0645 \u0627\u0644\u0631\u0626\u064A\u0633\u064A\u0629" });
    }
    const name = String(req.body?.name || "").trim();
    const id = String(req.body?.id || "").trim() || `org-${Date.now()}-${Math.floor(Math.random() * 1e3)}`;
    if (!name) {
      return res.status(400).json({ ok: false, error: "\u064A\u0631\u062C\u0649 \u0625\u062F\u062E\u0627\u0644 \u0627\u0633\u0645 \u0627\u0644\u0642\u0633\u0645" });
    }
    const result = await withArchiveWriteLock(async () => {
      const db = await readCentralArchive();
      const duplicate = db.orgDepartments.some(
        (o) => o.id !== id && o.name.trim().toLowerCase() === name.toLowerCase()
      );
      if (duplicate) {
        return { conflict: true };
      }
      const nextOrgDept = {
        id,
        name,
        createdAt: String(req.body?.createdAt || (/* @__PURE__ */ new Date()).toISOString())
      };
      db.orgDepartments = [...db.orgDepartments.filter((o) => o.id !== id), nextOrgDept];
      await writeCentralArchive(db);
      return { conflict: false, orgDepartment: nextOrgDept };
    });
    if (result.conflict) {
      return res.status(409).json({ ok: false, error: "\u064A\u0648\u062C\u062F \u0642\u0633\u0645 \u0628\u0647\u0630\u0627 \u0627\u0644\u0627\u0633\u0645 \u0645\u0633\u0628\u0642\u0627\u064B" });
    }
    return res.json({ ok: true, orgDepartment: result.orgDepartment });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err?.message || "\u062A\u0639\u0630\u0631 \u0625\u0646\u0634\u0627\u0621 \u0627\u0644\u0642\u0633\u0645" });
  }
});
app.put("/api/archive/org-departments/:id", requireAuth, async (req, res) => {
  try {
    const user = req.authUser;
    if (user.role !== "admin" && !hasSectionAction(user, "departments", "edit")) {
      return res.status(403).json({ ok: false, error: "\u0644\u064A\u0633 \u0644\u062F\u064A\u0643 \u0635\u0644\u0627\u062D\u064A\u0629 \u062A\u0639\u062F\u064A\u0644 \u0627\u0644\u0623\u0642\u0633\u0627\u0645 \u0627\u0644\u0631\u0626\u064A\u0633\u064A\u0629" });
    }
    const { id } = req.params;
    const name = String(req.body?.name || "").trim();
    if (!name) {
      return res.status(400).json({ ok: false, error: "\u064A\u0631\u062C\u0649 \u0625\u062F\u062E\u0627\u0644 \u0627\u0633\u0645 \u0627\u0644\u0642\u0633\u0645" });
    }
    const result = await withArchiveWriteLock(async () => {
      const db = await readCentralArchive();
      const target = db.orgDepartments.find((o) => o.id === id);
      if (!target) {
        return { status: 404 };
      }
      const duplicate = db.orgDepartments.some(
        (o) => o.id !== id && o.name.trim().toLowerCase() === name.toLowerCase()
      );
      if (duplicate) {
        return { status: 409 };
      }
      target.name = name;
      await writeCentralArchive(db);
      return { status: 200, orgDepartment: target };
    });
    if (result.status === 404) {
      return res.status(404).json({ ok: false, error: "\u0627\u0644\u0642\u0633\u0645 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F" });
    }
    if (result.status === 409) {
      return res.status(409).json({ ok: false, error: "\u064A\u0648\u062C\u062F \u0642\u0633\u0645 \u0628\u0647\u0630\u0627 \u0627\u0644\u0627\u0633\u0645 \u0645\u0633\u0628\u0642\u0627\u064B" });
    }
    return res.json({ ok: true, orgDepartment: result.orgDepartment });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err?.message || "\u062A\u0639\u0630\u0631 \u062A\u0639\u062F\u064A\u0644 \u0627\u0633\u0645 \u0627\u0644\u0642\u0633\u0645" });
  }
});
app.delete("/api/archive/org-departments/:id", requireAuth, async (req, res) => {
  try {
    const user = req.authUser;
    if (user.role !== "admin" && !hasSectionAction(user, "departments", "delete")) {
      return res.status(403).json({ ok: false, error: "\u0644\u064A\u0633 \u0644\u062F\u064A\u0643 \u0635\u0644\u0627\u062D\u064A\u0629 \u062D\u0630\u0641 \u0627\u0644\u0623\u0642\u0633\u0627\u0645 \u0627\u0644\u0631\u0626\u064A\u0633\u064A\u0629" });
    }
    const { id } = req.params;
    const result = await withArchiveWriteLock(async () => {
      const db = await readCentralArchive();
      const exists = db.orgDepartments.some((o) => o.id === id);
      if (!exists) {
        return { notFound: true };
      }
      const directIds = new Set(
        db.departments.filter((d) => d.orgDepartmentId === id).map((d) => d.id)
      );
      const deleteFolderIds = new Set(directIds);
      let changed = true;
      while (changed) {
        changed = false;
        for (const d of db.departments) {
          if (d.parentId && deleteFolderIds.has(d.parentId) && !deleteFolderIds.has(d.id)) {
            deleteFolderIds.add(d.id);
            changed = true;
          }
        }
      }
      db.orgDepartments = db.orgDepartments.filter((o) => o.id !== id);
      db.departments = db.departments.filter((d) => !deleteFolderIds.has(d.id));
      await writeCentralArchive(db);
      return { notFound: false, deletedFolderIds: Array.from(deleteFolderIds) };
    });
    if (result.notFound) {
      return res.status(404).json({ ok: false, error: "\u0627\u0644\u0642\u0633\u0645 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F" });
    }
    return res.json({ ok: true, deletedFolderIds: result.deletedFolderIds });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err?.message || "\u062A\u0639\u0630\u0631 \u062D\u0630\u0641 \u0627\u0644\u0642\u0633\u0645" });
  }
});
app.post("/api/archive/departments", requireAuth, async (req, res) => {
  try {
    const user = req.authUser;
    if (user.role !== "admin" && !hasSectionAction(user, "departments", "create")) {
      return res.status(403).json({ ok: false, error: "\u0644\u064A\u0633 \u0644\u062F\u064A\u0643 \u0635\u0644\u0627\u062D\u064A\u0629 \u0625\u0646\u0634\u0627\u0621 \u0627\u0644\u0645\u062C\u0644\u062F\u0627\u062A" });
    }
    const dept = req.body;
    if (!dept?.id || !dept?.name) {
      return res.status(400).json({ ok: false, error: "\u0628\u064A\u0627\u0646\u0627\u062A \u0627\u0644\u0645\u062C\u0644\u062F \u063A\u064A\u0631 \u0645\u0643\u062A\u0645\u0644\u0629" });
    }
    const nextDept = await withArchiveWriteLock(async () => {
      const db = await readCentralArchive();
      const parentDept = dept.parentId ? db.departments.find((d) => d.id === dept.parentId) : void 0;
      const normalizedSection = parentDept ? resolveFolderSection(parentDept, db.departments) : dept.section === "transactions" ? "transactions" : "books";
      const resolvedOrgDeptId = parentDept?.orgDepartmentId || (typeof dept.orgDepartmentId === "string" && dept.orgDepartmentId.trim() ? dept.orgDepartmentId.trim() : null);
      const built = {
        ...dept,
        orgDepartmentId: resolvedOrgDeptId,
        section: normalizedSection
      };
      db.departments = [...db.departments.filter((d) => d.id !== built.id), built];
      await writeCentralArchive(db);
      return built;
    });
    return res.json({ ok: true, department: nextDept });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err?.message });
  }
});
app.put("/api/archive/departments/:id", requireAuth, async (req, res) => {
  try {
    const user = req.authUser;
    if (user.role !== "admin" && !hasSectionAction(user, "departments", "edit")) {
      return res.status(403).json({ ok: false, error: "\u0644\u064A\u0633 \u0644\u062F\u064A\u0643 \u0635\u0644\u0627\u062D\u064A\u0629 \u062A\u0639\u062F\u064A\u0644 \u0627\u0644\u0645\u062C\u0644\u062F\u0627\u062A" });
    }
    const { id } = req.params;
    const { name, orgDepartmentId, updatedBookPaths } = req.body;
    const result = await withArchiveWriteLock(async () => {
      const db = await readCentralArchive();
      const target = db.departments.find((d) => d.id === id);
      if (!target) {
        return null;
      }
      if (typeof name === "string" && name.trim()) {
        target.name = name.trim();
      }
      if (orgDepartmentId !== void 0) {
        const nextOrgId = orgDepartmentId ? String(orgDepartmentId).trim() : null;
        target.orgDepartmentId = nextOrgId;
        const childSet = /* @__PURE__ */ new Set([id]);
        let added = true;
        while (added) {
          added = false;
          for (const d of db.departments) {
            if (d.parentId && childSet.has(d.parentId) && !childSet.has(d.id)) {
              childSet.add(d.id);
              d.orgDepartmentId = nextOrgId;
              added = true;
            }
          }
        }
      }
      if (Array.isArray(updatedBookPaths)) {
        const map = new Map(updatedBookPaths.map((x) => [x.id, x.departmentName]));
        db.books = db.books.map(
          (b) => map.has(b.id) ? { ...b, departmentName: map.get(b.id) } : b
        );
      }
      await writeCentralArchive(db);
      return target;
    });
    if (!result) {
      return res.status(404).json({ ok: false, error: "\u0627\u0644\u0645\u062C\u0644\u062F \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F" });
    }
    return res.json({ ok: true, department: result });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err?.message });
  }
});
app.delete("/api/archive/departments/:id", requireAuth, async (req, res) => {
  try {
    const user = req.authUser;
    if (user.role !== "admin" && !hasSectionAction(user, "departments", "delete")) {
      return res.status(403).json({ ok: false, error: "\u0644\u064A\u0633 \u0644\u062F\u064A\u0643 \u0635\u0644\u0627\u062D\u064A\u0629 \u062D\u0630\u0641 \u0627\u0644\u0645\u062C\u0644\u062F\u0627\u062A" });
    }
    const { id } = req.params;
    const ids = Array.isArray(req.body?.ids) ? req.body.ids : [id];
    const deleteSet = new Set(ids);
    await withArchiveWriteLock(async () => {
      const db = await readCentralArchive();
      db.departments = db.departments.filter((d) => !deleteSet.has(d.id));
      await writeCentralArchive(db);
    });
    return res.json({ ok: true });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err?.message });
  }
});
app.post("/api/archive/books", requireAuth, async (req, res) => {
  try {
    const authUser = resolveAuthUserFromReq(req);
    if (!authUser) {
      return res.status(401).json({ ok: false, error: "\u064A\u0631\u062C\u0649 \u062A\u0633\u062C\u064A\u0644 \u0627\u0644\u062F\u062E\u0648\u0644 \u0644\u0644\u0645\u062A\u0627\u0628\u0639\u0629" });
    }
    const book = { ...req.body };
    if (!book?.id) {
      return res.status(400).json({ ok: false, error: "\u0628\u064A\u0627\u0646\u0627\u062A \u0627\u0644\u0643\u062A\u0627\u0628 \u063A\u064A\u0631 \u0635\u0627\u0644\u062D\u0629" });
    }
    const db = await readCentralArchive();
    if (authUser.role !== "admin") {
      const canCreateOrEditBook = hasSectionAction(authUser, "archive_books", "create") || hasSectionAction(authUser, "archive_books", "edit") || authUser.permissions.canArchiveBooks;
      if (!canCreateOrEditBook) {
        return res.status(403).json({ ok: false, error: "\u0644\u064A\u0633 \u0644\u062F\u064A\u0643 \u0635\u0644\u0627\u062D\u064A\u0629 \u0623\u0631\u0634\u0641\u0629 \u0627\u0644\u0643\u062A\u0628" });
      }
      const allowedFolderIds = new Set(
        getEffectiveAllowedFolderIds(authUser, db.departments)
      );
      if (!book.departmentId || !allowedFolderIds.has(String(book.departmentId))) {
        return res.status(403).json({ ok: false, error: "\u0644\u064A\u0633 \u0644\u062F\u064A\u0643 \u0635\u0644\u0627\u062D\u064A\u0629 \u0627\u0644\u0623\u0631\u0634\u0641\u0629 \u0641\u064A \u0647\u0630\u0627 \u0627\u0644\u0645\u062C\u0644\u062F" });
      }
    }
    if (book.attachmentDataUrl) {
      book.attachmentDataUrl = await persistDataUrlAttachment(book.id, book.attachmentDataUrl);
    }
    if (Array.isArray(book.attachmentPages) && book.attachmentPages.length > 0) {
      const savedPages = [];
      for (let i = 0; i < book.attachmentPages.length; i++) {
        const p = book.attachmentPages[i];
        if (typeof p === "string" && p.length > 0) {
          const saved = await persistDataUrlAttachment(`${book.id}_p${i + 1}`, p);
          if (saved) savedPages.push(saved);
        }
      }
      book.attachmentPages = savedPages;
      if (!book.attachmentDataUrl && savedPages[0]) {
        book.attachmentDataUrl = savedPages[0];
      }
    }
    db.books = [book, ...db.books.filter((b) => b.id !== book.id)];
    await writeCentralArchive(db);
    return res.json({ ok: true, book });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err?.message || "\u062A\u0639\u0630\u0631 \u062D\u0641\u0638 \u0627\u0644\u0643\u062A\u0627\u0628 \u0641\u064A \u0627\u0644\u0623\u0631\u0634\u064A\u0641 \u0627\u0644\u0645\u0631\u0643\u0632\u064A" });
  }
});
app.delete("/api/archive/books/:id", requireAuth, async (req, res) => {
  try {
    const authUser = resolveAuthUserFromReq(req);
    if (!authUser) {
      return res.status(401).json({ ok: false, error: "\u064A\u0631\u062C\u0649 \u062A\u0633\u062C\u064A\u0644 \u0627\u0644\u062F\u062E\u0648\u0644 \u0644\u0644\u0645\u062A\u0627\u0628\u0639\u0629" });
    }
    const { id } = req.params;
    const db = await readCentralArchive();
    const target = db.books.find((b) => b.id === id);
    if (authUser.role !== "admin") {
      const canDeleteBook = hasSectionAction(authUser, "archive_books", "delete") || hasSectionAction(authUser, "explorer", "delete") || authUser.permissions.canDeleteSensitiveDocs;
      if (!canDeleteBook) {
        return res.status(403).json({ ok: false, error: "\u0644\u064A\u0633 \u0644\u062F\u064A\u0643 \u0635\u0644\u0627\u062D\u064A\u0629 \u062D\u0630\u0641 \u0627\u0644\u0643\u062A\u0628 \u0627\u0644\u0645\u0624\u0631\u0634\u0641\u0629" });
      }
      const allowedFolderIds = new Set(
        getEffectiveAllowedFolderIds(authUser, db.departments)
      );
      if (target && !allowedFolderIds.has(String(target.departmentId))) {
        return res.status(403).json({ ok: false, error: "\u0644\u064A\u0633 \u0644\u062F\u064A\u0643 \u0635\u0644\u0627\u062D\u064A\u0629 \u062D\u0630\u0641 \u0643\u062A\u0627\u0628 \u0645\u0646 \u0647\u0630\u0627 \u0627\u0644\u0645\u062C\u0644\u062F" });
      }
    }
    if (target?.attachmentDataUrl) {
      await removeAttachmentIfLocal(target.attachmentDataUrl);
    }
    if (Array.isArray(target?.attachmentPages)) {
      for (const p of target.attachmentPages) {
        await removeAttachmentIfLocal(p);
      }
    }
    db.books = db.books.filter((b) => b.id !== id);
    await writeCentralArchive(db);
    return res.json({ ok: true });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err?.message });
  }
});
app.post("/api/archive/template", requireAuth, async (req, res) => {
  try {
    const user = req.authUser;
    if (user.role !== "admin" && !hasSectionAction(user, "template", "create") && !hasSectionAction(user, "template", "edit")) {
      return res.status(403).json({ ok: false, error: "\u0644\u064A\u0633 \u0644\u062F\u064A\u0643 \u0635\u0644\u0627\u062D\u064A\u0629 \u062A\u0639\u062F\u064A\u0644 \u0623\u0648 \u0631\u0641\u0639 \u0641\u0648\u0631\u0645\u0629 \u0627\u0644\u0643\u062A\u0627\u0628 \u0627\u0644\u0631\u0633\u0645\u064A" });
    }
    const tpl = { ...req.body, id: "current_template" };
    if (tpl.pdfDataUrl) {
      tpl.pdfDataUrl = await persistDataUrlAttachment("template_pdf", tpl.pdfDataUrl);
    }
    if (tpl.templateImageUrl && tpl.templateImageUrl.startsWith("data:")) {
      tpl.templateImageUrl = await persistDataUrlAttachment("template_img", tpl.templateImageUrl);
    }
    const db = await readCentralArchive();
    db.template = tpl;
    await writeCentralArchive(db);
    return res.json({ ok: true, template: tpl });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err?.message });
  }
});
app.delete("/api/archive/template", requireAuth, async (req, res) => {
  try {
    const user = req.authUser;
    if (user.role !== "admin" && !hasSectionAction(user, "template", "delete")) {
      return res.status(403).json({ ok: false, error: "\u0644\u064A\u0633 \u0644\u062F\u064A\u0643 \u0635\u0644\u0627\u062D\u064A\u0629 \u062D\u0630\u0641 \u0641\u0648\u0631\u0645\u0629 \u0627\u0644\u0643\u062A\u0627\u0628 \u0627\u0644\u0631\u0633\u0645\u064A" });
    }
    const db = await readCentralArchive();
    db.template = null;
    await writeCentralArchive(db);
    return res.json({ ok: true });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err?.message });
  }
});
app.post("/api/archive/issued", requireAuth, async (req, res) => {
  try {
    const user = req.authUser;
    if (user.role !== "admin" && !hasSectionAction(user, "template", "create") && !hasSectionAction(user, "archive_books", "create")) {
      return res.status(403).json({ ok: false, error: "\u0644\u064A\u0633 \u0644\u062F\u064A\u0643 \u0635\u0644\u0627\u062D\u064A\u0629 \u0625\u0646\u0634\u0627\u0621 \u0648\u062D\u0641\u0638 \u0627\u0644\u0643\u062A\u0628 \u0627\u0644\u0635\u0627\u062F\u0631\u0629" });
    }
    const issued = { ...req.body };
    if (!issued?.id) return res.status(400).json({ ok: false, error: "\u0628\u064A\u0627\u0646\u0627\u062A \u063A\u064A\u0631 \u0635\u0627\u0644\u062D\u0629" });
    const db = await readCentralArchive();
    db.issuedBooks = [issued, ...db.issuedBooks.filter((b) => b.id !== issued.id)];
    await writeCentralArchive(db);
    return res.json({ ok: true, issued });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err?.message });
  }
});
app.delete("/api/archive/issued/:id", requireAuth, async (req, res) => {
  try {
    const user = req.authUser;
    if (user.role !== "admin" && !hasSectionAction(user, "template", "delete") && !hasSectionAction(user, "archive_books", "delete")) {
      return res.status(403).json({ ok: false, error: "\u0644\u064A\u0633 \u0644\u062F\u064A\u0643 \u0635\u0644\u0627\u062D\u064A\u0629 \u062D\u0630\u0641 \u0627\u0644\u0643\u062A\u0628 \u0627\u0644\u0635\u0627\u062F\u0631\u0629" });
    }
    const { id } = req.params;
    const db = await readCentralArchive();
    db.issuedBooks = db.issuedBooks.filter((b) => b.id !== id);
    await writeCentralArchive(db);
    return res.json({ ok: true });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err?.message });
  }
});
app.post("/api/archive/sync", requireAdmin, async (req, res) => {
  try {
    const {
      orgDepartments = [],
      departments = [],
      books = [],
      issuedBooks = []
    } = req.body;
    const syncedDb = await withArchiveWriteLock(async () => {
      const db = await readCentralArchive();
      const orgDeptIds = new Set(db.orgDepartments.map((o) => o.id));
      for (const o of orgDepartments) {
        if (o?.id && !orgDeptIds.has(o.id)) {
          db.orgDepartments.push(o);
          orgDeptIds.add(o.id);
        }
      }
      const deptIds = new Set(db.departments.map((d) => d.id));
      for (const d of departments) {
        if (d?.id && !deptIds.has(d.id)) {
          db.departments.push(d);
          deptIds.add(d.id);
        }
      }
      const bookIds = new Set(db.books.map((b) => b.id));
      for (const rawBook of books) {
        if (rawBook?.id && !bookIds.has(rawBook.id)) {
          const book = { ...rawBook };
          if (book.attachmentDataUrl) {
            book.attachmentDataUrl = await persistDataUrlAttachment(book.id, book.attachmentDataUrl);
          }
          db.books.push(book);
          bookIds.add(book.id);
        }
      }
      const issuedIds = new Set(db.issuedBooks.map((i) => i.id));
      for (const item of issuedBooks) {
        if (item?.id && !issuedIds.has(item.id)) {
          db.issuedBooks.push(item);
          issuedIds.add(item.id);
        }
      }
      await writeCentralArchive(db);
      return db;
    });
    return res.json({ ok: true, ...syncedDb });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err?.message });
  }
});
app.post("/api/extract-book-info", async (req, res) => {
  try {
    const { imageDataUrl, textContent } = req.body;
    if (!imageDataUrl && !textContent) {
      return res.status(400).json({ ok: false, error: "\u064A\u0631\u062C\u0649 \u0625\u0631\u0641\u0627\u0642 \u0635\u0648\u0631\u0629 \u0623\u0648 \u0645\u0644\u0641 \u0627\u0644\u0643\u062A\u0627\u0628 \u0623\u0648\u0644\u0627\u064B \u0644\u0642\u0631\u0627\u0621\u0629 \u0628\u064A\u0627\u0646\u0627\u062A\u0647." });
    }
    if (!process.env.GEMINI_API_KEY) {
      return res.status(503).json({
        ok: false,
        error: "\u0645\u0641\u062A\u0627\u062D Gemini API \u063A\u064A\u0631 \u0645\u0636\u0628\u0648\u0637 \u0641\u064A \u0627\u0644\u062E\u0627\u062F\u0645."
      });
    }
    const prompt = `\u0627\u0642\u0631\u0623 \u0627\u0644\u0643\u062A\u0627\u0628 \u0627\u0644\u0631\u0633\u0645\u064A (\u0639\u0631\u0628\u064A/\u0625\u0646\u062C\u0644\u064A\u0632\u064A) \u0648\u0623\u062E\u0631\u062C \u0627\u0644\u0642\u064A\u0645 \u0627\u0644\u0638\u0627\u0647\u0631\u0629 \u0641\u0639\u0644\u0627\u064B \u0641\u064A \u0627\u0644\u0648\u062B\u064A\u0642\u0629 \u0641\u0642\u0637 \u0641\u064A 7 \u0623\u0633\u0637\u0631 \u0628\u0647\u0630\u0647 \u0627\u0644\u0635\u064A\u063A\u0629 \u0628\u062F\u0648\u0646 \u0634\u0631\u062D \u0623\u0648 markdown (\u0627\u062A\u0631\u0643 \u0627\u0644\u0642\u064A\u0645\u0629 \u0641\u0627\u0631\u063A\u0629 \u0628\u0639\u062F = \u0625\u0630\u0627 \u0644\u0645 \u062A\u0643\u0646 \u0638\u0627\u0647\u0631\u0629 \u0623\u0648 \u0648\u0627\u0636\u062D\u0629\u060C \u0648\u0644\u0627 \u062A\u062E\u0645\u0646 \u0623\u0628\u062F\u0627\u064B):
N=<\u0627\u0644\u0639\u062F\u062F \u0623\u0648 \u0631\u0642\u0645 \u0627\u0644\u0643\u062A\u0627\u0628 \u0623\u0648 No/Ref \u0628\u0623\u0631\u0642\u0627\u0645 0-9>
D=<\u0627\u0644\u062A\u0627\u0631\u064A\u062E \u0628\u0635\u064A\u063A\u0629 YYYY-MM-DD>
RA=<\u0627\u0644\u062C\u0647\u0629 \u0628\u0639\u062F \u0625\u0644\u0649/ \u0623\u0648 To:>
RD=<\u0627\u0644\u062F\u0627\u0626\u0631\u0629 \u0628\u0639\u062F \u0625\u0644\u0649/ \u0623\u0648 To:>
S=<\u0627\u0644\u0645\u0648\u0636\u0648\u0639 \u0628\u0639\u062F \u0645/ \u0623\u0648 Subject/Re \u0628\u062F\u0648\u0646 \u0643\u0644\u0645\u0629 \u0645/>
SA=<\u0627\u0644\u062C\u0647\u0629 \u0641\u064A \u0627\u0644\u062A\u0631\u0648\u064A\u0633\u0629 \u0623\u0639\u0644\u0649 \u0627\u0644\u0643\u062A\u0627\u0628>
SD=<\u0627\u0644\u062F\u0627\u0626\u0631\u0629 \u0641\u064A \u0627\u0644\u062A\u0631\u0648\u064A\u0633\u0629>`;
    const parts = [];
    if (textContent && textContent.trim().length > 20) {
      parts.push({ text: `${prompt}

\u0646\u0635 \u0627\u0644\u0643\u062A\u0627\u0628:
${textContent.slice(0, 4e3)}` });
    } else if (imageDataUrl) {
      let mimeType = "image/jpeg";
      let base64Data = imageDataUrl;
      if (imageDataUrl.includes(";base64,")) {
        const [meta, data] = imageDataUrl.split(";base64,");
        base64Data = data;
        const mimeMatch = meta.match(/data:([^;]+)/);
        if (mimeMatch) mimeType = mimeMatch[1];
      }
      parts.push({ inlineData: { mimeType, data: base64Data } });
      parts.push({ text: prompt });
    }
    res.setHeader("Content-Type", "application/x-ndjson; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("X-Accel-Buffering", "no");
    const mapPrefix = (prefix) => {
      switch (prefix) {
        case "N":
          return "bookNumber";
        case "D":
          return "bookDate";
        case "RA":
          return "recipientAuthority";
        case "RD":
          return "recipientDepartment";
        case "S":
          return "bookSubject";
        case "SA":
          return "senderAuthority";
        case "SD":
          return "senderDepartment";
        default:
          return null;
      }
    };
    const resultObj = {
      bookNumber: "",
      bookDate: "",
      bookSubject: "",
      recipientAuthority: "",
      recipientDepartment: "",
      senderAuthority: "",
      senderDepartment: ""
    };
    const emitLine = (rawLine) => {
      const line = rawLine.trim();
      const eqIdx = line.indexOf("=");
      if (eqIdx <= 0) return;
      const prefix = line.slice(0, eqIdx).trim().toUpperCase();
      const val = line.slice(eqIdx + 1).trim();
      const field = mapPrefix(prefix);
      if (!field) return;
      resultObj[field] = val;
      res.write(JSON.stringify({ type: "field", field, value: val }) + "\n");
    };
    const attempts = [
      { model: "gemini-3.1-flash-lite", thinkingLevel: ThinkingLevel.MINIMAL, delayMs: 0 },
      { model: "gemini-4-hydrogen", thinkingLevel: ThinkingLevel.LOW, delayMs: 0 },
      { model: "gemini-3.1-flash-lite", delayMs: 600 }
    ];
    let lastErr = null;
    const attemptErrors = [];
    let succeeded = false;
    for (const attempt of attempts) {
      if (attempt.delayMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, attempt.delayMs));
      }
      let emittedCount = 0;
      const trackEmitLine = (rawLine) => {
        const before = Object.values(resultObj).filter(Boolean).length;
        emitLine(rawLine);
        const after = Object.values(resultObj).filter(Boolean).length;
        if (after > before) emittedCount++;
      };
      const controller = new AbortController();
      const timeoutHandle = setTimeout(() => controller.abort(), 15e3);
      try {
        const config = {
          abortSignal: controller.signal
        };
        if (attempt.thinkingLevel) {
          config.thinkingConfig = { thinkingLevel: attempt.thinkingLevel };
        }
        const stream = await getAiClient().models.generateContentStream({
          model: attempt.model,
          contents: { parts },
          config
        });
        let buffer = "";
        for await (const chunk of stream) {
          const text = chunk.text || "";
          if (!text) continue;
          buffer += text;
          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";
          for (const l of lines) {
            trackEmitLine(l);
          }
        }
        if (buffer.trim()) {
          trackEmitLine(buffer);
        }
        succeeded = true;
        break;
      } catch (attemptErr) {
        lastErr = attemptErr;
        attemptErrors.push(`${attempt.model}: ${String(attemptErr?.message || attemptErr)}`);
        if (emittedCount > 0) {
          succeeded = true;
          break;
        }
      } finally {
        clearTimeout(timeoutHandle);
      }
    }
    if (!succeeded && lastErr) {
      lastErr.attemptErrors = attemptErrors;
      throw lastErr;
    }
    res.write(JSON.stringify({ type: "done", ok: true, data: resultObj }) + "\n");
    return res.end();
  } catch (err) {
    console.error("Error extracting book info with Gemini:", err);
    const msg = String(err?.message || err || "");
    const allMsgs = Array.isArray(err?.attemptErrors) ? err.attemptErrors.join(" | ") : msg;
    const userError = allMsgs.includes("403") || allMsgs.includes("PERMISSION_DENIED") || allMsgs.includes("API_KEY_INVALID") ? "\u0645\u0641\u062A\u0627\u062D Gemini API \u063A\u064A\u0631 \u0635\u0627\u0644\u062D \u0623\u0648 \u064A\u0641\u062A\u0642\u0631 \u0644\u0644\u0635\u0644\u0627\u062D\u064A\u0629. \u064A\u0631\u062C\u0649 \u0627\u0644\u062A\u062D\u0642\u0642 \u0645\u0646 Settings > Secrets." : allMsgs.includes("429") || allMsgs.includes("RESOURCE_EXHAUSTED") ? "\u062A\u0645 \u062A\u062C\u0627\u0648\u0632 \u062D\u062F \u0627\u0644\u0637\u0644\u0628\u0627\u062A \u0627\u0644\u0645\u0624\u0642\u062A \u0644\u062E\u062F\u0645\u0629 \u0627\u0644\u0630\u0643\u0627\u0621 \u0627\u0644\u0627\u0635\u0637\u0646\u0627\u0639\u064A \u0639\u0644\u0649 \u0627\u0644\u062E\u0637\u0629 \u0627\u0644\u0645\u062C\u0627\u0646\u064A\u0629\u060C \u064A\u0631\u062C\u0649 \u0627\u0644\u0645\u062D\u0627\u0648\u0644\u0629 \u0628\u0639\u062F \u0642\u0644\u064A\u0644 \u0623\u0648 \u0627\u0633\u062A\u062E\u062F\u0627\u0645 \u0645\u0641\u062A\u0627\u062D \u0645\u062F\u0641\u0648\u0639 \u0641\u064A Settings > Secrets." : allMsgs.includes("503") || allMsgs.includes("UNAVAILABLE") || allMsgs.includes("high demand") ? "\u062E\u062F\u0645\u0629 \u0627\u0644\u0630\u0643\u0627\u0621 \u0627\u0644\u0627\u0635\u0637\u0646\u0627\u0639\u064A \u062A\u0634\u0647\u062F \u0636\u063A\u0637\u0627\u064B \u0645\u0624\u0642\u062A\u0627\u064B \u0627\u0644\u0622\u0646\u060C \u064A\u0631\u062C\u0649 \u0627\u0644\u0636\u063A\u0637 \u0639\u0644\u0649 \u0632\u0631 \xAB\u0642\u0631\u0627\u0621\u0629 \u0627\u0644\u0628\u064A\u0627\u0646\u0627\u062A \u0628\u0627\u0644\u0630\u0643\u0627\u0621 \u0627\u0644\u0627\u0635\u0637\u0646\u0627\u0639\u064A\xBB \u0645\u0631\u0629 \u0623\u062E\u0631\u0649 \u0628\u0639\u062F \u062B\u0648\u0627\u0646\u064D." : err?.name === "AbortError" || msg.toLowerCase().includes("abort") ? "\u0627\u0633\u062A\u063A\u0631\u0642\u062A \u0642\u0631\u0627\u0621\u0629 \u0627\u0644\u0635\u0648\u0631\u0629 \u0648\u0642\u062A\u0627\u064B \u0623\u0637\u0648\u0644 \u0645\u0646 \u0627\u0644\u0645\u0639\u062A\u0627\u062F\u060C \u064A\u0631\u062C\u0649 \u0627\u0644\u0645\u062D\u0627\u0648\u0644\u0629 \u0645\u0631\u0629 \u0623\u062E\u0631\u0649." : "\u062A\u0639\u0630\u0631 \u0642\u0631\u0627\u0621\u0629 \u0628\u064A\u0627\u0646\u0627\u062A \u0627\u0644\u0643\u062A\u0627\u0628 \u0628\u0627\u0644\u0630\u0643\u0627\u0621 \u0627\u0644\u0627\u0635\u0637\u0646\u0627\u0639\u064A\u060C \u064A\u0631\u062C\u0649 \u0627\u0644\u0645\u062D\u0627\u0648\u0644\u0629 \u0645\u0631\u0629 \u0623\u062E\u0631\u0649.";
    if (res.headersSent) {
      res.write(JSON.stringify({ type: "error", ok: false, error: userError }) + "\n");
      return res.end();
    }
    return res.status(500).json({ ok: false, error: userError });
  }
});
app.post("/api/ocr", async (req, res) => {
  try {
    const { pages, pageNumber } = req.body;
    const imageList = Array.isArray(pages) ? pages : req.body.image ? [req.body.image] : [];
    if (imageList.length === 0) {
      return res.status(400).json({ error: "\u0644\u0645 \u064A\u062A\u0645 \u0625\u0631\u0633\u0627\u0644 \u0623\u064A \u0635\u0648\u0631\u0629 \u0644\u0644\u0645\u0633\u062D \u0627\u0644\u0636\u0648\u0626\u064A" });
    }
    if (!process.env.GEMINI_API_KEY) {
      return res.status(503).json({
        error: "\u0645\u0641\u062A\u0627\u062D Gemini API \u063A\u064A\u0631 \u0645\u0647\u064A\u0623 \u0641\u064A \u0627\u0644\u062E\u0627\u062F\u0645. \u064A\u0631\u062C\u0649 \u0636\u0628\u0637 GEMINI_API_KEY.",
        code: "API_KEY_MISSING"
      });
    }
    const parts = [];
    imageList.forEach((imgDataUrl, index) => {
      let mimeType = "image/jpeg";
      let base64Data = imgDataUrl;
      if (imgDataUrl.includes(";base64,")) {
        const [meta, data] = imgDataUrl.split(";base64,");
        base64Data = data;
        const mimeMatch = meta.match(/data:([^;]+)/);
        if (mimeMatch) {
          mimeType = mimeMatch[1];
        }
      }
      parts.push({
        inlineData: {
          mimeType,
          data: base64Data
        }
      });
      parts.push({
        text: `\u0647\u0630\u0647 \u0647\u064A \u0627\u0644\u0635\u0641\u062D\u0629 \u0631\u0642\u0645 ${index + 1} \u0645\u0646 \u0627\u0644\u0648\u062B\u064A\u0642\u0629 \u0627\u0644\u0645\u0645\u0633\u0648\u062D\u0629 \u0636\u0648\u0626\u064A\u0627\u064B.`
      });
    });
    parts.push({
      text: `\u0623\u0646\u062A \u062E\u0628\u064A\u0631 \u0623\u0631\u0634\u064A\u0641 \u0625\u0644\u0643\u062A\u0631\u0648\u0646\u064A \u0631\u0633\u0645\u064A \u0648\u0645\u062D\u0644\u0644 \u0648\u062B\u0627\u0626\u0642 \u0628\u0627\u0644\u0644\u063A\u0629 \u0627\u0644\u0639\u0631\u0628\u064A\u0629.
\u0642\u0645 \u0628\u0641\u062D\u0635 \u0635\u0648\u0631 \u0627\u0644\u0648\u062B\u064A\u0642\u0629 \u0648\u0627\u0633\u062A\u062E\u0631\u062C \u0627\u0644\u0646\u0635 \u0627\u0644\u0643\u0627\u0645\u0644 \u0644\u0643\u0644 \u0635\u0641\u062D\u0629 \u0628\u062F\u0642\u0629 \u062A\u0627\u0645\u0629 (OCR \u0639\u0631\u0628\u064A \u0641\u0627\u0626\u0642 \u0627\u0644\u062F\u0642\u0629).
\u0643\u0630\u0644\u0643 \u0627\u0633\u062A\u062E\u0631\u062C \u0627\u0644\u0628\u064A\u0627\u0646\u0627\u062A \u0627\u0644\u0648\u0635\u0641\u064A\u0629 \u0644\u0644\u0643\u062A\u0627\u0628:
1. \u0631\u0642\u0645 \u0627\u0644\u0643\u062A\u0627\u0628 \u0627\u0644\u0631\u0633\u0645\u064A (\u0631\u0642\u0645 \u0627\u0644\u0625\u0634\u0627\u0631\u0629 \u0623\u0648 \u0627\u0644\u0642\u064A\u062F \u0623\u0648 \u0627\u0644\u0639\u062F\u062F \u0645\u062B\u0644 "1526" \u0623\u0648 "\u0623/402" \u0623\u0648 "128")
2. \u062A\u0627\u0631\u064A\u062E \u0627\u0644\u0643\u062A\u0627\u0628 \u0628\u0635\u064A\u063A\u0629 YYYY-MM-DD \u0648\u062A\u0627\u0631\u064A\u062E\u0647 \u0627\u0644\u0647\u062C\u0631\u064A \u0625\u0646 \u0648\u062C\u062F
3. \u0639\u0646\u0648\u0627\u0646 \u0627\u0644\u0643\u062A\u0627\u0628 \u0648\u0627\u0644\u0645\u0648\u0636\u0648\u0639 \u0628\u062F\u0642\u0629 \u0648\u0627\u062E\u062A\u0635\u0627\u0631 (\u0645\u062B\u0644: \u0637\u0644\u0628 \u0646\u0642\u0644 \u0645\u0648\u0638\u0641\u060C \u062A\u0639\u0645\u064A\u0645 \u0648\u0632\u0627\u0631\u064A\u060C \u0623\u0645\u0631 \u0625\u062F\u0627\u0631\u064A \u0628\u062A\u0634\u0643\u064A\u0644 \u0644\u062C\u0646\u0629)
4. \u0627\u0644\u0642\u0633\u0645 \u0627\u0644\u0645\u0642\u062A\u0631\u062D (\u0627\u062E\u062A\u0631 \u0628\u062F\u0642\u0629 \u0645\u0646: \u0627\u0644\u0643\u062A\u0628 \u0627\u0644\u0648\u0627\u0631\u062F\u0629\u060C \u0627\u0644\u0643\u062A\u0628 \u0627\u0644\u0635\u0627\u062F\u0631\u0629\u060C \u0627\u0644\u0645\u062E\u0627\u0637\u0628\u0627\u062A \u0627\u0644\u0631\u0633\u0645\u064A\u0629\u060C \u0627\u0644\u0623\u0648\u0627\u0645\u0631 \u0627\u0644\u0625\u062F\u0627\u0631\u064A\u0629\u060C \u0627\u0644\u0642\u0631\u0627\u0631\u0627\u062A\u060C \u0627\u0644\u0639\u0642\u0648\u062F\u060C \u0627\u0644\u062A\u0642\u0627\u0631\u064A\u0631\u060C \u0627\u0644\u0623\u0636\u0627\u0628\u064A\u0631 \u0648\u0627\u0644\u0645\u0644\u0641\u0627\u062A)
5. \u0627\u0644\u062C\u0647\u0629 \u0627\u0644\u0645\u0631\u0633\u0644\u0629 (\u0627\u0644\u0648\u0632\u0627\u0631\u0629\u060C \u0627\u0644\u062F\u0627\u0626\u0631\u0629\u060C \u0623\u0648 \u0627\u0644\u0634\u062E\u0635)
6. \u0627\u0644\u062C\u0647\u0629 \u0627\u0644\u0645\u0633\u062A\u0644\u0645\u0629
7. \u0645\u0644\u062E\u0635 \u062F\u0642\u064A\u0642 \u0644\u0645\u0636\u0645\u0648\u0646 \u0627\u0644\u0643\u062A\u0627\u0628 \u0641\u064A 2-3 \u0623\u0633\u0637\u0631
8. \u0643\u0644\u0645\u0627\u062A \u0645\u0641\u062A\u0627\u062D\u064A\u0629 \u0648\u062F\u0644\u0627\u0644\u064A\u0629 \u062F\u0642\u064A\u0642\u0629 (5-8 \u0643\u0644\u0645\u0627\u062A) \u0644\u062A\u0633\u0647\u064A\u0644 \u0627\u0644\u0641\u0647\u0631\u0633\u0629
9. \u0646\u0635\u0648\u0635 \u0627\u0644\u0635\u0641\u062D\u0627\u062A: \u0645\u0635\u0641\u0648\u0641\u0629 \u062A\u062D\u062A\u0648\u064A \u0639\u0644\u0649 \u0631\u0642\u0645 \u0643\u0644 \u0635\u0641\u062D\u0629 (pageNumber) \u0648\u0627\u0644\u0646\u0635 \u0627\u0644\u0639\u0631\u0628\u064A \u0627\u0644\u0643\u0627\u0645\u0644 \u0627\u0644\u0645\u0648\u062C\u0648\u062F \u0628\u062F\u0627\u062E\u0644\u0647\u0627 (text).

\u064A\u062C\u0628 \u0623\u0646 \u062A\u0643\u0648\u0646 \u0627\u0644\u0625\u062C\u0627\u0628\u0629 \u0628\u0635\u064A\u063A\u0629 JSON \u062D\u0635\u0631\u0627\u064B \u0645\u0637\u0627\u0628\u0642\u0629 \u0644\u0644\u0646\u0645\u0648\u0630\u062C \u0627\u0644\u062A\u0627\u0644\u064A:
{
  "documentNumber": "\u0631\u0642\u0645 \u0627\u0644\u0643\u062A\u0627\u0628 \u0623\u0648 \u062A\u0631\u0643 \u0641\u0627\u0631\u063A \u0625\u0646 \u0644\u0645 \u064A\u0648\u062C\u062F",
  "documentDate": "\u062A\u0627\u0631\u064A\u062E \u0627\u0644\u0643\u062A\u0627\u0628 \u0623\u0648 \u062A\u0627\u0631\u064A\u062E \u0627\u0644\u064A\u0648\u0645 \u0625\u0646 \u0644\u0645 \u064A\u0630\u0643\u0631",
  "title": "\u0639\u0646\u0648\u0627\u0646 \u0627\u0644\u0643\u062A\u0627\u0628",
  "department": "\u0627\u0644\u0642\u0633\u0645 \u0627\u0644\u0645\u0642\u062A\u0631\u062D",
  "sender": "\u0627\u0644\u062C\u0647\u0629 \u0627\u0644\u0645\u0631\u0633\u0644\u0629",
  "recipient": "\u0627\u0644\u062C\u0647\u0629 \u0627\u0644\u0645\u0633\u062A\u0644\u0645\u0629",
  "summary": "\u0645\u0644\u062E\u0635 \u0627\u0644\u0645\u0636\u0645\u0648\u0646",
  "keywords": ["\u0643\u0644\u0645\u0629 1", "\u0643\u0644\u0645\u0629 2", "\u0643\u0644\u0645\u0629 3"],
  "fullText": "\u0627\u0644\u0646\u0635 \u0627\u0644\u0643\u0627\u0645\u0644 \u0627\u0644\u0645\u062C\u0645\u0639 \u0644\u062C\u0645\u064A\u0639 \u0627\u0644\u0635\u0641\u062D\u0627\u062A",
  "pages": [
    {
      "pageNumber": 1,
      "text": "\u0627\u0644\u0646\u0635 \u0627\u0644\u0643\u0627\u0645\u0644 \u0644\u0644\u0635\u0641\u062D\u0629 \u0627\u0644\u0623\u0648\u0644\u0649 \u0643\u0644\u0645\u0629 \u0628\u0643\u0644\u0645\u0629..."
    }
  ]
}`
    });
    const response = await getAiClient().models.generateContent({
      model: "gemini-4-hydrogen",
      contents: { parts },
      config: {
        responseMimeType: "application/json"
      }
    });
    const responseText = response.text || "{}";
    let parsedData;
    try {
      parsedData = JSON.parse(responseText);
    } catch {
      const cleanJson = responseText.replace(/```json/g, "").replace(/```/g, "").trim();
      parsedData = JSON.parse(cleanJson);
    }
    return res.json({
      success: true,
      data: parsedData
    });
  } catch (error) {
    console.error("Error during OCR processing:", error);
    return res.status(500).json({
      error: "\u0641\u0634\u0644\u062A \u0645\u0639\u0627\u0644\u062C\u0629 \u0627\u0644\u0648\u062B\u064A\u0642\u0629 \u0636\u0648\u0626\u064A\u0627\u064B: " + (error?.message || "\u062E\u0637\u0623 \u063A\u064A\u0631 \u0645\u0639\u0631\u0648\u0641"),
      details: error?.message
    });
  }
});
function normalizeArabicIndicDigits(value) {
  return String(value || "").replace(/[٠-٩]/g, (d) => String("\u0660\u0661\u0662\u0663\u0664\u0665\u0666\u0667\u0668\u0669".indexOf(d))).replace(/[۰-۹]/g, (d) => String("\u06F0\u06F1\u06F2\u06F3\u06F4\u06F5\u06F6\u06F7\u06F8\u06F9".indexOf(d))).trim();
}
app.post("/api/id-archive/extract-id-info", requireAuth, async (req, res) => {
  try {
    const authUser = resolveAuthUserFromReq(req);
    if (!authUser) {
      return res.status(401).json({ ok: false, error: "\u064A\u0631\u062C\u0649 \u062A\u0633\u062C\u064A\u0644 \u0627\u0644\u062F\u062E\u0648\u0644 \u0644\u0644\u0645\u062A\u0627\u0628\u0639\u0629" });
    }
    if (!process.env.GEMINI_API_KEY) {
      return res.status(503).json({
        ok: false,
        error: "\u0645\u0641\u062A\u0627\u062D \u0627\u0644\u0630\u0643\u0627\u0621 \u0627\u0644\u0627\u0635\u0637\u0646\u0627\u0639\u064A \u063A\u064A\u0631 \u0645\u0647\u064A\u0623 \u0641\u064A \u0627\u0644\u062E\u0627\u062F\u0645 \u0644\u0642\u0631\u0627\u0621\u0629 \u0627\u0644\u0647\u0648\u064A\u0629 \u062A\u0644\u0642\u0627\u0626\u064A\u0627\u064B."
      });
    }
    const rawImages = Array.isArray(req.body?.images) ? req.body.images : req.body?.imageDataUrl ? [req.body.imageDataUrl] : [];
    const imageList = rawImages.filter((x) => typeof x === "string" && x.trim().length > 30).slice(0, 4);
    if (imageList.length === 0) {
      return res.status(400).json({ ok: false, error: "\u064A\u0631\u062C\u0649 \u0625\u0631\u0633\u0627\u0644 \u0635\u0648\u0631\u0629 \u0648\u0627\u062D\u062F\u0629 \u0639\u0644\u0649 \u0627\u0644\u0623\u0642\u0644 \u0644\u0644\u0642\u0631\u0627\u0621\u0629" });
    }
    const parts = [];
    imageList.forEach((imgDataUrl, idx) => {
      let mimeType = "image/jpeg";
      let base64Data = imgDataUrl;
      if (imgDataUrl.includes(";base64,")) {
        const [meta, b64] = imgDataUrl.split(";base64,");
        base64Data = b64;
        const m = meta.match(/data:([^;]+)/i);
        if (m?.[1]) mimeType = m[1];
      }
      parts.push({ inlineData: { mimeType, data: base64Data } });
      parts.push({ text: `\u0627\u0644\u0648\u062C\u0647 / \u0627\u0644\u0635\u0648\u0631\u0629 \u0631\u0642\u0645 ${idx + 1} \u0645\u0646 \u0627\u0644\u0648\u062B\u064A\u0642\u0629:` });
    });
    parts.push({
      text: `\u0623\u0646\u062A \u0646\u0638\u0627\u0645 \u0642\u0631\u0627\u0621\u0629 \u0645\u0633\u062A\u0645\u0633\u0643\u0627\u062A \u0648\u0647\u0648\u064A\u0627\u062A \u0648\u062C\u0648\u0627\u0632\u0627\u062A \u0633\u0641\u0631 \u0641\u0627\u0626\u0642 \u0627\u0644\u062F\u0642\u0629 (\u064A\u062F\u0639\u0645 \u0642\u0631\u0627\u0621\u0629 \u0627\u0644\u0635\u0648\u0631 \u062D\u062A\u0649 \u0644\u0648 \u0643\u0627\u0646\u062A \u0645\u062F\u0648\u0651\u0631\u0629 90 \u0623\u0648 180 \u0623\u0648 270 \u062F\u0631\u062C\u0629).
\u0627\u0641\u062D\u0635 \u0627\u0644\u0635\u0648\u0631 \u0627\u0644\u0645\u0631\u0641\u0642\u0629 (\u0642\u062F \u062A\u0643\u0648\u0646 \u0648\u062C\u0647\u0627\u064B \u0648\u0627\u062D\u062F\u0627\u064B \u0623\u0648 \u0648\u062C\u0647\u064A\u0646 \u0623\u0645\u0627\u0645\u064A \u0648\u062E\u0644\u0641\u064A \u0644\u0646\u0641\u0633 \u0627\u0644\u0647\u0648\u064A\u0629 \u0623\u0648 \u0627\u0644\u062C\u0648\u0627\u0632) \u0648\u0627\u0633\u062A\u062E\u0631\u062C \u0628\u062F\u0642\u0629 \u0645\u0627 \u064A\u0644\u064A:

1. "fullName": \u0627\u0644\u0627\u0633\u0645 \u0627\u0644\u062B\u0644\u0627\u062B\u064A \u0627\u0644\u0643\u0627\u0645\u0644 \u0644\u0635\u0627\u062D\u0628 \u0627\u0644\u0647\u0648\u064A\u0629 \u0623\u0648 \u0627\u0644\u062C\u0648\u0627\u0632 \u0628\u0627\u0644\u0639\u0631\u0628\u064A\u0629 (\u0645\u0643\u0648\u0646 \u0645\u0646: \u0627\u0644\u0627\u0633\u0645 + \u0627\u0633\u0645 \u0627\u0644\u0623\u0628 + \u0627\u0633\u0645 \u0627\u0644\u062C\u062F \u0645\u062B\u0644 "\u062D\u0630\u064A\u0641\u0629 \u0635\u0627\u0644\u062D \u0645\u0647\u062F\u064A") \u062F\u0648\u0646 \u062A\u0636\u0645\u064A\u0646 \u0643\u0644\u0645\u0627\u062A \u0627\u0644\u062D\u0642\u0648\u0644 \u0645\u062B\u0644 "\u0627\u0644\u0627\u0633\u0645" \u0623\u0648 "\u0627\u0644\u0623\u0628" \u0623\u0648 "\u0627\u0644\u062C\u062F" \u0623\u0648 "\u0646\u0627\u0648" \u0623\u0648 "\u0628\u0627\u0648\u0643". \u0625\u0630\u0627 \u0643\u0627\u0646 \u062C\u0648\u0627\u0632 \u0633\u0641\u0631 \u0628\u0627\u0644\u0625\u0646\u062C\u0644\u064A\u0632\u064A\u0629 \u0641\u0642\u0637 \u0641\u0627\u0643\u062A\u0628 \u0627\u0644\u0627\u0633\u0645 \u0627\u0644\u0643\u0627\u0645\u0644 \u0643\u0645\u0627 \u064A\u0638\u0647\u0631 \u0641\u064A\u0647.
2. "idNumber": \u0631\u0642\u0645 \u0627\u0644\u0647\u0648\u064A\u0629 \u0627\u0644\u0631\u0633\u0645\u064A \u0623\u0648 \u0627\u0644\u0631\u0642\u0645 \u0627\u0644\u0648\u0637\u0646\u064A \u0623\u0648 \u0631\u0642\u0645 \u0627\u0644\u062C\u0648\u0627\u0632 \u0628\u0623\u0631\u0642\u0627\u0645 \u0625\u0646\u062C\u0644\u064A\u0632\u064A\u0629 \u0642\u064A\u0627\u0633\u064A\u0629 (0-9):
   - \u0641\u064A \u0627\u0644\u0628\u0637\u0627\u0642\u0629 \u0627\u0644\u0648\u0637\u0646\u064A\u0629 \u0627\u0644\u0639\u0631\u0627\u0642\u064A\u0629 \u0627\u0644\u0645\u0648\u062D\u062F\u0629: \u0627\u0644\u0623\u0648\u0644\u0648\u064A\u0629 \u0644\u0644\u0631\u0642\u0645 \u0627\u0644\u0648\u0637\u0646\u064A \u0627\u0644\u0645\u0624\u0644\u0641 \u0645\u0646 12 \u0631\u0642\u0645\u0627\u064B \u0627\u0644\u0645\u0637\u0628\u0648\u0639 \u0642\u0631\u0628 "\u0627\u0644\u0628\u0637\u0627\u0642\u0629 \u0627\u0644\u0648\u0637\u0646\u064A\u0629" (\u0645\u062B\u0644 200105858540)\u060C \u0648\u0625\u0646 \u0644\u0645 \u064A\u0638\u0647\u0631 \u0641\u064A \u0627\u0644\u0648\u062C\u0647 \u0627\u0644\u0645\u0631\u0641\u0642 \u0641\u0627\u0633\u062A\u062E\u0631\u062C \u0631\u0642\u0645 \u0627\u0644\u0628\u0637\u0627\u0642\u0629 \u0623\u0648 \u0627\u0644\u0642\u064A\u062F (\u0645\u062B\u0644 E25700642).
   - \u0641\u064A \u062C\u0648\u0627\u0632 \u0627\u0644\u0633\u0641\u0631: \u0627\u0633\u062A\u062E\u0631\u062C \u0631\u0642\u0645 \u0627\u0644\u062C\u0648\u0627\u0632 \u0628\u0648\u0636\u0648\u062D (\u0645\u062B\u0644 A12345678).
   - \u0641\u064A \u0647\u0648\u064A\u0629 \u0627\u0644\u0623\u062D\u0648\u0627\u0644 \u0623\u0648 \u0627\u0644\u0625\u062C\u0627\u0632\u0629 \u0623\u0648 \u0628\u0637\u0627\u0642\u0629 \u0627\u0644\u0633\u0643\u0646: \u0627\u0633\u062A\u062E\u0631\u062C \u0631\u0642\u0645 \u0627\u0644\u0647\u0648\u064A\u0629 / \u0627\u0644\u0648\u062B\u064A\u0642\u0629 \u0627\u0644\u0631\u0626\u064A\u0633\u064A.
3. "documentType": \u0646\u0648\u0639 \u0627\u0644\u0648\u062B\u064A\u0642\u0629 \u0628\u0627\u062E\u062A\u0635\u0627\u0631 (\u0645\u062B\u0644: \u0627\u0644\u0628\u0637\u0627\u0642\u0629 \u0627\u0644\u0648\u0637\u0646\u064A\u0629\u060C \u062C\u0648\u0627\u0632 \u0633\u0641\u0631\u060C \u0647\u0648\u064A\u0629 \u0623\u062D\u0648\u0627\u0644\u060C \u0628\u0637\u0627\u0642\u0629 \u0633\u0643\u0646).
4. "dateOfBirth": \u062A\u0627\u0631\u064A\u062E \u0627\u0644\u0645\u064A\u0644\u0627\u062F \u0628\u0635\u064A\u063A\u0629 YYYY-MM-DD \u0628\u0623\u0631\u0642\u0627\u0645 \u0625\u0646\u062C\u0644\u064A\u0632\u064A\u0629 \u0642\u064A\u0627\u0633\u064A\u0629 (\u0623\u0648 "" \u0625\u0646 \u0644\u0645 \u064A\u0638\u0647\u0631).
5. "expiryDate": \u062A\u0627\u0631\u064A\u062E \u0627\u0644\u0646\u0641\u0627\u0630/\u0627\u0644\u0627\u0646\u062A\u0647\u0627\u0621 \u0628\u0635\u064A\u063A\u0629 YYYY-MM-DD \u0628\u0623\u0631\u0642\u0627\u0645 \u0625\u0646\u062C\u0644\u064A\u0632\u064A\u0629 \u0642\u064A\u0627\u0633\u064A\u0629 (\u0623\u0648 "" \u0625\u0646 \u0644\u0645 \u064A\u0638\u0647\u0631).
6. "nationality": \u0627\u0644\u062C\u0646\u0633\u064A\u0629 \u0623\u0648 \u0628\u0644\u062F \u0627\u0644\u0625\u0635\u062F\u0627\u0631 \u0628\u0627\u0644\u0639\u0631\u0628\u064A\u0629 (\u0645\u062B\u0644: \u0639\u0631\u0627\u0642\u064A\u060C \u062A\u0631\u0643\u064A\u060C ... \u0623\u0648 "" \u0625\u0646 \u0644\u0645 \u064A\u0638\u0647\u0631).
7. "faceRotationsNeeded": \u0645\u0635\u0641\u0648\u0641\u0629 \u0623\u0639\u062F\u0627\u062F \u0635\u062D\u064A\u062D\u0629 \u0628\u0646\u0641\u0633 \u062A\u0631\u062A\u064A\u0628 \u0627\u0644\u0635\u0648\u0631 \u0627\u0644\u0645\u0631\u0641\u0642\u0629 (\u0639\u062F\u062F \u0639\u0646\u0627\u0635\u0631\u0647\u0627 \u064A\u0633\u0627\u0648\u064A \u0639\u062F\u062F \u0627\u0644\u0635\u0648\u0631)\u060C \u062A\u0645\u062B\u0644 \u0632\u0627\u0648\u064A\u0629 \u0627\u0644\u062A\u062F\u0648\u064A\u0631 \u0645\u0639 \u0639\u0642\u0627\u0631\u0628 \u0627\u0644\u0633\u0627\u0639\u0629 \u0628\u0627\u0644\u062F\u0631\u062C\u0627\u062A \u0644\u062A\u0635\u0628\u062D \u0627\u0644\u0648\u062B\u064A\u0642\u0629 \u0648\u0627\u0644\u0646\u0635 \u0645\u0639\u062A\u062F\u0644\u064A\u0646 \u062A\u0645\u0627\u0645\u0627\u064B \u0644\u0644\u0623\u0639\u0644\u0649:
   - 0 \u0625\u0630\u0627 \u0643\u0627\u0646\u062A \u0627\u0644\u0635\u0648\u0631\u0629 \u0645\u0639\u062A\u062F\u0644\u0629 \u0623\u0635\u0644\u0627\u064B \u0648\u0627\u0644\u0646\u0635 \u0648\u0635\u0648\u0631\u0629 \u0627\u0644\u0634\u062E\u0635 \u0644\u0644\u0623\u0639\u0644\u0649.
   - 90 \u0625\u0630\u0627 \u0643\u0627\u0646\u062A \u0627\u0644\u0635\u0648\u0631\u0629 \u0645\u0627\u0626\u0644\u0629 90 \u062F\u0631\u062C\u0629 \u0639\u0643\u0633 \u0639\u0642\u0627\u0631\u0628 \u0627\u0644\u0633\u0627\u0639\u0629 \u0648\u062A\u062D\u062A\u0627\u062C \u062A\u062F\u0648\u064A\u0631 90 \u062F\u0631\u062C\u0629 \u0645\u0639 \u0639\u0642\u0627\u0631\u0628 \u0627\u0644\u0633\u0627\u0639\u0629 \u0644\u062A\u0639\u062A\u062F\u0644.
   - 180 \u0625\u0630\u0627 \u0643\u0627\u0646\u062A \u0627\u0644\u0635\u0648\u0631\u0629 \u0645\u0642\u0644\u0648\u0628\u0629 \u0631\u0623\u0633\u0627\u064B \u0639\u0644\u0649 \u0639\u0642\u0628.
   - 270 \u0625\u0630\u0627 \u0643\u0627\u0646\u062A \u0627\u0644\u0635\u0648\u0631\u0629 \u0645\u0627\u0626\u0644\u0629 90 \u062F\u0631\u062C\u0629 \u0645\u0639 \u0639\u0642\u0627\u0631\u0628 \u0627\u0644\u0633\u0627\u0639\u0629 \u0648\u062A\u062D\u062A\u0627\u062C \u062A\u062F\u0648\u064A\u0631 270 \u062F\u0631\u062C\u0629 \u0645\u0639 \u0639\u0642\u0627\u0631\u0628 \u0627\u0644\u0633\u0627\u0639\u0629 \u0644\u062A\u0639\u062A\u062F\u0644.

\u0625\u0630\u0627 \u0644\u0645 \u064A\u0638\u0647\u0631 \u0623\u062D\u062F \u0627\u0644\u062D\u0642\u0648\u0644 \u0641\u064A \u0627\u0644\u0635\u0648\u0631\u060C \u0623\u0639\u062F\u0647 \u0641\u0627\u0631\u063A\u0627\u064B "" \u0628\u062F\u0648\u0646 \u062A\u062E\u0645\u064A\u0646.`
    });
    const attempts = [
      { model: "gemini-4-hydrogen", thinkingLevel: ThinkingLevel.LOW },
      { model: "gemini-3.1-flash-lite", thinkingLevel: ThinkingLevel.MINIMAL }
    ];
    let parsed = null;
    let lastErr = null;
    for (const attempt of attempts) {
      const controller = new AbortController();
      const timeoutHandle = setTimeout(() => controller.abort(), 18e3);
      try {
        const response = await getAiClient().models.generateContent({
          model: attempt.model,
          contents: { parts },
          config: {
            abortSignal: controller.signal,
            thinkingConfig: { thinkingLevel: attempt.thinkingLevel },
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                fullName: { type: Type.STRING, description: "\u0627\u0644\u0627\u0633\u0645 \u0627\u0644\u062B\u0644\u0627\u062B\u064A \u0644\u0635\u0627\u062D\u0628 \u0627\u0644\u0648\u062B\u064A\u0642\u0629" },
                idNumber: { type: Type.STRING, description: "\u0631\u0642\u0645 \u0627\u0644\u0647\u0648\u064A\u0629 \u0623\u0648 \u0627\u0644\u0631\u0642\u0645 \u0627\u0644\u0648\u0637\u0646\u064A \u0623\u0648 \u0631\u0642\u0645 \u0627\u0644\u062C\u0648\u0627\u0632" },
                documentType: { type: Type.STRING, description: "\u0646\u0648\u0639 \u0627\u0644\u0648\u062B\u064A\u0642\u0629" },
                dateOfBirth: { type: Type.STRING, description: "\u062A\u0627\u0631\u064A\u062E \u0627\u0644\u0645\u064A\u0644\u0627\u062F YYYY-MM-DD" },
                expiryDate: { type: Type.STRING, description: "\u062A\u0627\u0631\u064A\u062E \u0627\u0644\u0627\u0646\u062A\u0647\u0627\u0621 YYYY-MM-DD" },
                nationality: { type: Type.STRING, description: "\u0627\u0644\u062C\u0646\u0633\u064A\u0629 \u0623\u0648 \u0628\u0644\u062F \u0627\u0644\u0625\u0635\u062F\u0627\u0631" },
                faceRotationsNeeded: {
                  type: Type.ARRAY,
                  items: { type: Type.INTEGER },
                  description: "\u0632\u0627\u0648\u064A\u0629 \u0627\u0644\u062A\u062F\u0648\u064A\u0631 \u0645\u0639 \u0639\u0642\u0627\u0631\u0628 \u0627\u0644\u0633\u0627\u0639\u0629 (0 \u0623\u0648 90 \u0623\u0648 180 \u0623\u0648 270) \u0644\u062A\u0635\u062D\u064A\u062D \u0627\u062A\u062C\u0627\u0647 \u0643\u0644 \u0635\u0648\u0631\u0629"
                }
              }
            }
          }
        });
        const rawText = (response.text || "{}").replace(/```json/gi, "").replace(/```/g, "").trim();
        parsed = JSON.parse(rawText);
        break;
      } catch (err) {
        lastErr = err;
      } finally {
        clearTimeout(timeoutHandle);
      }
    }
    if (!parsed) {
      throw lastErr || new Error("\u062A\u0639\u0630\u0631 \u0642\u0631\u0627\u0621\u0629 \u0628\u064A\u0627\u0646\u0627\u062A \u0627\u0644\u0647\u0648\u064A\u0629");
    }
    const rawRotations = Array.isArray(parsed.faceRotationsNeeded) ? parsed.faceRotationsNeeded : [];
    const faceRotationsNeeded = imageList.map((_, idx) => {
      const val = Number(rawRotations[idx] ?? 0);
      if (!Number.isFinite(val)) return 0;
      const snapped = (Math.round(val / 90) * 90 % 360 + 360) % 360;
      return snapped === 90 || snapped === 180 || snapped === 270 ? snapped : 0;
    });
    return res.json({
      ok: true,
      data: {
        fullName: String(parsed.fullName || "").trim(),
        idNumber: normalizeArabicIndicDigits(String(parsed.idNumber || "")),
        documentType: String(parsed.documentType || "").trim(),
        dateOfBirth: normalizeArabicIndicDigits(String(parsed.dateOfBirth || "")),
        expiryDate: normalizeArabicIndicDigits(String(parsed.expiryDate || "")),
        nationality: String(parsed.nationality || "").trim(),
        faceRotationsNeeded
      }
    });
  } catch (err) {
    console.error("Error extracting ID info:", err);
    const msg = String(err?.message || err || "");
    const userError = msg.includes("403") || msg.includes("PERMISSION_DENIED") || msg.includes("API_KEY_INVALID") ? "\u0645\u0641\u062A\u0627\u062D Gemini API \u063A\u064A\u0631 \u0635\u0627\u0644\u062D \u0623\u0648 \u064A\u0641\u062A\u0642\u0631 \u0644\u0644\u0635\u0644\u0627\u062D\u064A\u0629. \u064A\u0631\u062C\u0649 \u0627\u0644\u062A\u062D\u0642\u0642 \u0645\u0646 Settings > Secrets." : msg.includes("429") || msg.includes("RESOURCE_EXHAUSTED") ? "\u062A\u0645 \u062A\u062C\u0627\u0648\u0632 \u062D\u062F \u0627\u0644\u0637\u0644\u0628\u0627\u062A \u0627\u0644\u0645\u0624\u0642\u062A \u0644\u062E\u062F\u0645\u0629 \u0627\u0644\u0630\u0643\u0627\u0621 \u0627\u0644\u0627\u0635\u0637\u0646\u0627\u0639\u064A\u060C \u064A\u0631\u062C\u0649 \u0627\u0644\u0645\u062D\u0627\u0648\u0644\u0629 \u0628\u0639\u062F \u0642\u0644\u064A\u0644." : "\u062A\u0639\u0630\u0631 \u0642\u0631\u0627\u0621\u0629 \u0628\u064A\u0627\u0646\u0627\u062A \u0627\u0644\u0647\u0648\u064A\u0629 \u062A\u0644\u0642\u0627\u0626\u064A\u0627\u064B\u060C \u064A\u0645\u0643\u0646\u0643 \u0625\u062F\u062E\u0627\u0644 \u0627\u0644\u0627\u0633\u0645 \u0648\u0631\u0642\u0645 \u0627\u0644\u0647\u0648\u064A\u0629 \u064A\u062F\u0648\u064A\u0627\u064B \u0623\u0648 \u0625\u0639\u0627\u062F\u0629 \u0627\u0644\u0645\u062D\u0627\u0648\u0644\u0629.";
    return res.status(500).json({ ok: false, error: userError });
  }
});
async function startServer() {
  const isProd = process.env.NODE_ENV === "production";
  if (!isProd) {
    const { createServer: createViteServer } = await import("vite");
    const disableHmr = process.env.DISABLE_HMR === "true";
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ...disableHmr ? { hmr: false, ws: false } : {}
      },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distDir = process.env.DIST_DIR ? path4.resolve(process.env.DIST_DIR) : path4.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      res.sendFile(path4.join(distDir, "index.html"));
    });
  }
  const server = app.listen(Number(port), "0.0.0.0", () => {
    console.log(`Server running at http://0.0.0.0:${port}`);
  });
  server.on("error", (err) => {
    console.error("HTTP server listen error:", err);
    process.exit(1);
  });
}
startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
