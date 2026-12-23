import 'dotenv/config';
import express, { Request, Response } from 'express';
import path from 'path';
import fs from 'fs';
import fsp from 'fs/promises';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  AuthedRequest,
  CentralArchiveSchema,
  getEffectiveAllowedFolderIds,
  hasSectionAction,
  readCentralArchiveSync,
  readGlobalSystemSettingsSync,
  registerIdArchiveRoutes,
  requireAdmin,
  requireAuth,
  resolveAuthUserFromReq,
  resolveFolderSection,
  writeCentralArchiveSync,
} from './server/idArchiveModule';
import { registerHardwareRoutes } from './server/hardwareModule';
import { registerSmartLedgerRoutes } from './server/smartLedgerModule';
import { getRateDisplayHealthMeta, registerRateDisplayRoutes } from './server/rateDisplayModule';
import { registerReportDesignerRoutes } from './server/reportDesignerModule';
import { isMobilePublicApiPath, registerMobileLinkRoutes } from './server/mobileLinkModule';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = process.env.ARCHIVE_DATA_DIR
  ? path.resolve(process.env.ARCHIVE_DATA_DIR)
  : path.resolve(__dirname, 'data');
const ATTACHMENTS_DIR = path.join(DATA_DIR, 'attachments');

async function ensureArchiveDirs() {
  await fsp.mkdir(ATTACHMENTS_DIR, { recursive: true });
}

let archiveWriteQueue: Promise<unknown> = Promise.resolve();

function withArchiveWriteLock<T>(fn: () => Promise<T>): Promise<T> {
  const next = archiveWriteQueue.then(fn, fn);
  archiveWriteQueue = next.catch(() => undefined);
  return next;
}

async function readCentralArchive(): Promise<CentralArchiveSchema> {
  await ensureArchiveDirs();
  return readCentralArchiveSync();
}

async function writeCentralArchive(db: CentralArchiveSchema): Promise<void> {
  await ensureArchiveDirs();
  writeCentralArchiveSync(db);
}

async function persistDataUrlAttachment(
  entityId: string,
  dataUrl?: string
): Promise<string | undefined> {
  if (!dataUrl || typeof dataUrl !== 'string') return dataUrl;
  if (!dataUrl.startsWith('data:')) return dataUrl;

  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) return dataUrl;

  const mime = match[1].toLowerCase();
  const b64 = match[2];
  let ext = 'bin';
  if (mime.includes('pdf')) ext = 'pdf';
  else if (mime.includes('png')) ext = 'png';
  else if (mime.includes('jpeg') || mime.includes('jpg')) ext = 'jpg';
  else if (mime.includes('webp')) ext = 'webp';

  const safeId = entityId.replace(/[^a-zA-Z0-9_-]/g, '_');
  const fileName = `${safeId}.${ext}`;
  await ensureArchiveDirs();
  await fsp.writeFile(path.join(ATTACHMENTS_DIR, fileName), Buffer.from(b64, 'base64'));
  return `/api/archive/attachments/${fileName}`;
}

async function removeAttachmentIfLocal(url?: string) {
  if (!url || typeof url !== 'string' || !url.startsWith('/api/archive/attachments/')) return;
  const safeName = path.basename(url);
  const fullPath = path.join(ATTACHMENTS_DIR, safeName);
  try {
    if (fs.existsSync(fullPath)) await fsp.unlink(fullPath);
  } catch {}
}

function resolveServerPort(): number {
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg.startsWith('--port=')) {
      const val = Number(arg.slice('--port='.length));
      if (Number.isFinite(val) && val > 0) return val;
    } else if (arg === '--port' && i + 1 < args.length) {
      const val = Number(args[i + 1]);
      if (Number.isFinite(val) && val > 0) return val;
    }
  }
  const envPort = Number(process.env.PORT);
  if (Number.isFinite(envPort) && envPort > 0) return envPort;
  return 3000;
}

const app = express();
const port = resolveServerPort();

// High body limit for high-resolution scanned document pages and multi-page PDF archives
app.use(express.json({ limit: '60mb' }));
app.use(express.urlencoded({ limit: '60mb', extended: true }));

// Dynamic Origin-validated CORS policy backed by Global System Settings (never wildcard '*')
app.use((req: Request, res: Response, next) => {
  const origin = req.headers.origin;
  if (origin && typeof origin === 'string') {
    try {
      const globalSettings = readGlobalSystemSettingsSync();
      const normalizedOrigin = origin.replace(/\/+$/, '').toLowerCase();
      const allowList = new Set(
        (globalSettings.corsAllowedOrigins || []).map((o) => o.replace(/\/+$/, '').toLowerCase())
      );
      if (globalSettings.primaryDomain) {
        const dom = globalSettings.primaryDomain.toLowerCase();
        const portSuffix =
          globalSettings.serverPort && globalSettings.serverPort !== 80 && globalSettings.serverPort !== 443
            ? `:${globalSettings.serverPort}`
            : '';
        allowList.add(`http://${dom}${portSuffix}`);
        allowList.add(`https://${dom}${portSuffix}`);
        allowList.add(`http://${dom}`);
        allowList.add(`https://${dom}`);
      }
      const hostHeader = String(req.headers.host || '').toLowerCase();
      const isSameHost =
        Boolean(hostHeader) &&
        (normalizedOrigin === `http://${hostHeader}` || normalizedOrigin === `https://${hostHeader}`);
      if (isSameHost || allowList.has(normalizedOrigin) || isMobilePublicApiPath(req.path)) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Vary', 'Origin');
        res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization');
        res.setHeader('Access-Control-Allow-Credentials', 'true');
      }
    } catch {}
  }
  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }
  return next();
});

// Multi-user auth, permission-enforced shared archive, and Archive/YYYY-MM-DD dated storage
registerIdArchiveRoutes(app);
registerHardwareRoutes(app);
registerSmartLedgerRoutes(app);
registerRateDisplayRoutes(app, Number(port));
registerReportDesignerRoutes(app);
registerMobileLinkRoutes(app);

// Initialize GoogleGenAI SDK lazily on server-side only
let cachedAiClient: GoogleGenAI | null = null;
function getAiClient(): GoogleGenAI {
  if (!cachedAiClient) {
    cachedAiClient = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedAiClient;
}

// Health check endpoint
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    ok: true,
    status: 'ok',
    aiConfigured: Boolean(process.env.GEMINI_API_KEY),
    timestamp: new Date().toISOString(),
    ...getRateDisplayHealthMeta(),
  });
});

// Serve centrally archived PDF & image attachments
app.get('/api/archive/attachments/:fileName', (req: Request, res: Response) => {
  const safeName = path.basename(String(req.params.fileName || ''));
  const filePath = path.join(ATTACHMENTS_DIR, safeName);
  if (!safeName || !fs.existsSync(filePath)) {
    return res.status(404).json({ error: 'الملف غير موجود' });
  }
  if (safeName.endsWith('.pdf')) {
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${safeName}"`);
  }
  return res.sendFile(filePath);
});

// Get central archive state (filtered strictly by user permissions on server-side)
app.get('/api/archive/state', async (req: Request, res: Response) => {
  try {
    const db = await readCentralArchive();
    const authUser = resolveAuthUserFromReq(req);

    if (authUser && authUser.role !== 'admin') {
      const allowedFolderIds = new Set(
        getEffectiveAllowedFolderIds(authUser, db.departments)
      );
      const visibleFolders = db.departments.filter((d) => allowedFolderIds.has(d.id));
      const visibleOrgDeptIds = new Set(
        visibleFolders
          .map((d) => d.orgDepartmentId)
          .filter((id): id is string => Boolean(id))
      );
      const visibleOrgDepts = db.orgDepartments.filter((o) => visibleOrgDeptIds.has(o.id));
      const visibleBooks = authUser.permissions.canArchiveBooks
        ? db.books.filter((b) => allowedFolderIds.has(b.departmentId))
        : [];
      return res.json({
        ok: true,
        orgDepartments: visibleOrgDepts,
        departments: visibleFolders,
        books: visibleBooks,
        template: db.template,
        issuedBooks: authUser.permissions.canArchiveBooks ? db.issuedBooks : [],
      });
    }

    return res.json({
      ok: true,
      orgDepartments: db.orgDepartments,
      departments: db.departments,
      books: db.books,
      template: db.template,
      issuedBooks: db.issuedBooks,
    });
  } catch (err: any) {
    return res.status(500).json({ ok: false, error: err?.message || 'تعذر قراءة الأرشيف المركزي' });
  }
});

// Organizational Departments CRUD - الأقسام الرئيسية (ليست مجلدات)
app.post('/api/archive/org-departments', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const user = req.authUser!;
    if (user.role !== 'admin' && !hasSectionAction(user, 'departments', 'create')) {
      return res.status(403).json({ ok: false, error: 'ليس لديك صلاحية إنشاء الأقسام الرئيسية' });
    }
    const name = String(req.body?.name || '').trim();
    const id = String(req.body?.id || '').trim() || `org-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    if (!name) {
      return res.status(400).json({ ok: false, error: 'يرجى إدخال اسم القسم' });
    }
    const result = await withArchiveWriteLock(async () => {
      const db = await readCentralArchive();
      const duplicate = db.orgDepartments.some(
        (o) => o.id !== id && o.name.trim().toLowerCase() === name.toLowerCase()
      );
      if (duplicate) {
        return { conflict: true as const };
      }
      const nextOrgDept = {
        id,
        name,
        createdAt: String(req.body?.createdAt || new Date().toISOString()),
      };
      db.orgDepartments = [...db.orgDepartments.filter((o) => o.id !== id), nextOrgDept];
      await writeCentralArchive(db);
      return { conflict: false as const, orgDepartment: nextOrgDept };
    });
    if (result.conflict) {
      return res.status(409).json({ ok: false, error: 'يوجد قسم بهذا الاسم مسبقاً' });
    }
    return res.json({ ok: true, orgDepartment: result.orgDepartment });
  } catch (err: any) {
    return res.status(500).json({ ok: false, error: err?.message || 'تعذر إنشاء القسم' });
  }
});

app.put('/api/archive/org-departments/:id', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const user = req.authUser!;
    if (user.role !== 'admin' && !hasSectionAction(user, 'departments', 'edit')) {
      return res.status(403).json({ ok: false, error: 'ليس لديك صلاحية تعديل الأقسام الرئيسية' });
    }
    const { id } = req.params;
    const name = String(req.body?.name || '').trim();
    if (!name) {
      return res.status(400).json({ ok: false, error: 'يرجى إدخال اسم القسم' });
    }
    const result = await withArchiveWriteLock(async () => {
      const db = await readCentralArchive();
      const target = db.orgDepartments.find((o) => o.id === id);
      if (!target) {
        return { status: 404 as const };
      }
      const duplicate = db.orgDepartments.some(
        (o) => o.id !== id && o.name.trim().toLowerCase() === name.toLowerCase()
      );
      if (duplicate) {
        return { status: 409 as const };
      }
      target.name = name;
      await writeCentralArchive(db);
      return { status: 200 as const, orgDepartment: target };
    });
    if (result.status === 404) {
      return res.status(404).json({ ok: false, error: 'القسم غير موجود' });
    }
    if (result.status === 409) {
      return res.status(409).json({ ok: false, error: 'يوجد قسم بهذا الاسم مسبقاً' });
    }
    return res.json({ ok: true, orgDepartment: result.orgDepartment });
  } catch (err: any) {
    return res.status(500).json({ ok: false, error: err?.message || 'تعذر تعديل اسم القسم' });
  }
});

app.delete('/api/archive/org-departments/:id', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const user = req.authUser!;
    if (user.role !== 'admin' && !hasSectionAction(user, 'departments', 'delete')) {
      return res.status(403).json({ ok: false, error: 'ليس لديك صلاحية حذف الأقسام الرئيسية' });
    }
    const { id } = req.params;
    const result = await withArchiveWriteLock(async () => {
      const db = await readCentralArchive();
      const exists = db.orgDepartments.some((o) => o.id === id);
      if (!exists) {
        return { notFound: true as const };
      }
      const directIds = new Set(
        db.departments.filter((d) => d.orgDepartmentId === id).map((d) => d.id)
      );
      const deleteFolderIds = new Set<string>(directIds);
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
      return { notFound: false as const, deletedFolderIds: Array.from(deleteFolderIds) };
    });
    if (result.notFound) {
      return res.status(404).json({ ok: false, error: 'القسم غير موجود' });
    }
    return res.json({ ok: true, deletedFolderIds: result.deletedFolderIds });
  } catch (err: any) {
    return res.status(500).json({ ok: false, error: err?.message || 'تعذر حذف القسم' });
  }
});

// Folders CRUD - المجلدات التابعة للأقسام
app.post('/api/archive/departments', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const user = req.authUser!;
    if (user.role !== 'admin' && !hasSectionAction(user, 'departments', 'create')) {
      return res.status(403).json({ ok: false, error: 'ليس لديك صلاحية إنشاء المجلدات' });
    }
    const dept = req.body;
    if (!dept?.id || !dept?.name) {
      return res.status(400).json({ ok: false, error: 'بيانات المجلد غير مكتملة' });
    }
    const nextDept = await withArchiveWriteLock(async () => {
      const db = await readCentralArchive();
      const parentDept = dept.parentId
        ? db.departments.find((d) => d.id === dept.parentId)
        : undefined;
      const normalizedSection = parentDept
        ? resolveFolderSection(parentDept, db.departments)
        : dept.section === 'transactions'
        ? 'transactions'
        : 'books';
      const resolvedOrgDeptId =
        parentDept?.orgDepartmentId ||
        (typeof dept.orgDepartmentId === 'string' && dept.orgDepartmentId.trim()
          ? dept.orgDepartmentId.trim()
          : null);
      const built = {
        ...dept,
        orgDepartmentId: resolvedOrgDeptId,
        section: normalizedSection,
      };
      db.departments = [...db.departments.filter((d) => d.id !== built.id), built];
      await writeCentralArchive(db);
      return built;
    });
    return res.json({ ok: true, department: nextDept });
  } catch (err: any) {
    return res.status(500).json({ ok: false, error: err?.message });
  }
});

app.put('/api/archive/departments/:id', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const user = req.authUser!;
    if (user.role !== 'admin' && !hasSectionAction(user, 'departments', 'edit')) {
      return res.status(403).json({ ok: false, error: 'ليس لديك صلاحية تعديل المجلدات' });
    }
    const { id } = req.params;
    const { name, orgDepartmentId, updatedBookPaths } = req.body as {
      name?: string;
      orgDepartmentId?: string | null;
      updatedBookPaths?: Array<{ id: string; departmentName: string }>;
    };
    const result = await withArchiveWriteLock(async () => {
      const db = await readCentralArchive();
      const target = db.departments.find((d) => d.id === id);
      if (!target) {
        return null;
      }
      if (typeof name === 'string' && name.trim()) {
        target.name = name.trim();
      }
      if (orgDepartmentId !== undefined) {
        const nextOrgId = orgDepartmentId ? String(orgDepartmentId).trim() : null;
        target.orgDepartmentId = nextOrgId;
        const childSet = new Set<string>([id]);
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
        db.books = db.books.map((b) =>
          map.has(b.id) ? { ...b, departmentName: map.get(b.id) } : b
        );
      }
      await writeCentralArchive(db);
      return target;
    });
    if (!result) {
      return res.status(404).json({ ok: false, error: 'المجلد غير موجود' });
    }
    return res.json({ ok: true, department: result });
  } catch (err: any) {
    return res.status(500).json({ ok: false, error: err?.message });
  }
});

app.delete('/api/archive/departments/:id', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const user = req.authUser!;
    if (user.role !== 'admin' && !hasSectionAction(user, 'departments', 'delete')) {
      return res.status(403).json({ ok: false, error: 'ليس لديك صلاحية حذف المجلدات' });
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
  } catch (err: any) {
    return res.status(500).json({ ok: false, error: err?.message });
  }
});

// Archived books CRUD (requires admin OR employee with canArchiveBooks & target folder allowed)
app.post('/api/archive/books', requireAuth, async (req: Request, res: Response) => {
  try {
    const authUser = resolveAuthUserFromReq(req);
    if (!authUser) {
      return res.status(401).json({ ok: false, error: 'يرجى تسجيل الدخول للمتابعة' });
    }

    const book = { ...req.body };
    if (!book?.id) {
      return res.status(400).json({ ok: false, error: 'بيانات الكتاب غير صالحة' });
    }

    const db = await readCentralArchive();

    if (authUser.role !== 'admin') {
      const canCreateOrEditBook =
        hasSectionAction(authUser, 'archive_books', 'create') ||
        hasSectionAction(authUser, 'archive_books', 'edit') ||
        authUser.permissions.canArchiveBooks;
      if (!canCreateOrEditBook) {
        return res.status(403).json({ ok: false, error: 'ليس لديك صلاحية أرشفة الكتب' });
      }
      const allowedFolderIds = new Set(
        getEffectiveAllowedFolderIds(authUser, db.departments)
      );
      if (!book.departmentId || !allowedFolderIds.has(String(book.departmentId))) {
        return res.status(403).json({ ok: false, error: 'ليس لديك صلاحية الأرشفة في هذا المجلد' });
      }
    }

    if (book.attachmentDataUrl) {
      book.attachmentDataUrl = await persistDataUrlAttachment(book.id, book.attachmentDataUrl);
    }
    if (Array.isArray(book.attachmentPages) && book.attachmentPages.length > 0) {
      const savedPages: string[] = [];
      for (let i = 0; i < book.attachmentPages.length; i++) {
        const p = book.attachmentPages[i];
        if (typeof p === 'string' && p.length > 0) {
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
  } catch (err: any) {
    return res.status(500).json({ ok: false, error: err?.message || 'تعذر حفظ الكتاب في الأرشيف المركزي' });
  }
});

app.delete('/api/archive/books/:id', requireAuth, async (req: Request, res: Response) => {
  try {
    const authUser = resolveAuthUserFromReq(req);
    if (!authUser) {
      return res.status(401).json({ ok: false, error: 'يرجى تسجيل الدخول للمتابعة' });
    }

    const { id } = req.params;
    const db = await readCentralArchive();
    const target = db.books.find((b) => b.id === id);

    if (authUser.role !== 'admin') {
      const canDeleteBook =
        hasSectionAction(authUser, 'archive_books', 'delete') ||
        hasSectionAction(authUser, 'explorer', 'delete') ||
        authUser.permissions.canDeleteSensitiveDocs;
      if (!canDeleteBook) {
        return res.status(403).json({ ok: false, error: 'ليس لديك صلاحية حذف الكتب المؤرشفة' });
      }
      const allowedFolderIds = new Set(
        getEffectiveAllowedFolderIds(authUser, db.departments)
      );
      if (target && !allowedFolderIds.has(String(target.departmentId))) {
        return res.status(403).json({ ok: false, error: 'ليس لديك صلاحية حذف كتاب من هذا المجلد' });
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
  } catch (err: any) {
    return res.status(500).json({ ok: false, error: err?.message });
  }
});

// Letterhead template CRUD
app.post('/api/archive/template', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const user = req.authUser!;
    if (user.role !== 'admin' && !hasSectionAction(user, 'template', 'create') && !hasSectionAction(user, 'template', 'edit')) {
      return res.status(403).json({ ok: false, error: 'ليس لديك صلاحية تعديل أو رفع فورمة الكتاب الرسمي' });
    }
    const tpl = { ...req.body, id: 'current_template' };
    if (tpl.pdfDataUrl) {
      tpl.pdfDataUrl = await persistDataUrlAttachment('template_pdf', tpl.pdfDataUrl);
    }
    if (tpl.templateImageUrl && tpl.templateImageUrl.startsWith('data:')) {
      tpl.templateImageUrl = await persistDataUrlAttachment('template_img', tpl.templateImageUrl);
    }
    const db = await readCentralArchive();
    db.template = tpl;
    await writeCentralArchive(db);
    return res.json({ ok: true, template: tpl });
  } catch (err: any) {
    return res.status(500).json({ ok: false, error: err?.message });
  }
});

app.delete('/api/archive/template', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const user = req.authUser!;
    if (user.role !== 'admin' && !hasSectionAction(user, 'template', 'delete')) {
      return res.status(403).json({ ok: false, error: 'ليس لديك صلاحية حذف فورمة الكتاب الرسمي' });
    }
    const db = await readCentralArchive();
    db.template = null;
    await writeCentralArchive(db);
    return res.json({ ok: true });
  } catch (err: any) {
    return res.status(500).json({ ok: false, error: err?.message });
  }
});

// Issued books CRUD
app.post('/api/archive/issued', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const user = req.authUser!;
    if (
      user.role !== 'admin' &&
      !hasSectionAction(user, 'template', 'create') &&
      !hasSectionAction(user, 'archive_books', 'create')
    ) {
      return res.status(403).json({ ok: false, error: 'ليس لديك صلاحية إنشاء وحفظ الكتب الصادرة' });
    }
    const issued = { ...req.body };
    if (!issued?.id) return res.status(400).json({ ok: false, error: 'بيانات غير صالحة' });
    const db = await readCentralArchive();
    db.issuedBooks = [issued, ...db.issuedBooks.filter((b) => b.id !== issued.id)];
    await writeCentralArchive(db);
    return res.json({ ok: true, issued });
  } catch (err: any) {
    return res.status(500).json({ ok: false, error: err?.message });
  }
});

app.delete('/api/archive/issued/:id', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const user = req.authUser!;
    if (
      user.role !== 'admin' &&
      !hasSectionAction(user, 'template', 'delete') &&
      !hasSectionAction(user, 'archive_books', 'delete')
    ) {
      return res.status(403).json({ ok: false, error: 'ليس لديك صلاحية حذف الكتب الصادرة' });
    }
    const { id } = req.params;
    const db = await readCentralArchive();
    db.issuedBooks = db.issuedBooks.filter((b) => b.id !== id);
    await writeCentralArchive(db);
    return res.json({ ok: true });
  } catch (err: any) {
    return res.status(500).json({ ok: false, error: err?.message });
  }
});

// Sync any pre-existing client records into the central archive without duplicates (Admin only)
app.post('/api/archive/sync', requireAdmin, async (req: Request, res: Response) => {
  try {
    const {
      orgDepartments = [],
      departments = [],
      books = [],
      issuedBooks = [],
    } = req.body as Partial<CentralArchiveSchema>;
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
  } catch (err: any) {
    return res.status(500).json({ ok: false, error: err?.message });
  }
});

// Ultra-fast streaming AI Book Metadata Extraction endpoint
app.post('/api/extract-book-info', async (req: Request, res: Response) => {
  try {
    const { imageDataUrl, textContent } = req.body as {
      imageDataUrl?: string;
      textContent?: string;
    };

    if (!imageDataUrl && !textContent) {
      return res.status(400).json({ ok: false, error: 'يرجى إرفاق صورة أو ملف الكتاب أولاً لقراءة بياناته.' });
    }

    if (!process.env.GEMINI_API_KEY) {
      return res.status(503).json({
        ok: false,
        error: 'مفتاح Gemini API غير مضبوط في الخادم.',
      });
    }

    const prompt = `اقرأ الكتاب الرسمي (عربي/إنجليزي) وأخرج القيم الظاهرة فعلاً في الوثيقة فقط في 7 أسطر بهذه الصيغة بدون شرح أو markdown (اترك القيمة فارغة بعد = إذا لم تكن ظاهرة أو واضحة، ولا تخمن أبداً):
N=<العدد أو رقم الكتاب أو No/Ref بأرقام 0-9>
D=<التاريخ بصيغة YYYY-MM-DD>
RA=<الجهة بعد إلى/ أو To:>
RD=<الدائرة بعد إلى/ أو To:>
S=<الموضوع بعد م/ أو Subject/Re بدون كلمة م/>
SA=<الجهة في الترويسة أعلى الكتاب>
SD=<الدائرة في الترويسة>`;

    const parts: any[] = [];
    if (textContent && textContent.trim().length > 20) {
      parts.push({ text: `${prompt}\n\nنص الكتاب:\n${textContent.slice(0, 4000)}` });
    } else if (imageDataUrl) {
      let mimeType = 'image/jpeg';
      let base64Data = imageDataUrl;
      if (imageDataUrl.includes(';base64,')) {
        const [meta, data] = imageDataUrl.split(';base64,');
        base64Data = data;
        const mimeMatch = meta.match(/data:([^;]+)/);
        if (mimeMatch) mimeType = mimeMatch[1];
      }
      parts.push({ inlineData: { mimeType, data: base64Data } });
      parts.push({ text: prompt });
    }

    res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('X-Accel-Buffering', 'no');

    const mapPrefix = (prefix: string): string | null => {
      switch (prefix) {
        case 'N':
          return 'bookNumber';
        case 'D':
          return 'bookDate';
        case 'RA':
          return 'recipientAuthority';
        case 'RD':
          return 'recipientDepartment';
        case 'S':
          return 'bookSubject';
        case 'SA':
          return 'senderAuthority';
        case 'SD':
          return 'senderDepartment';
        default:
          return null;
      }
    };

    const resultObj: Record<string, string> = {
      bookNumber: '',
      bookDate: '',
      bookSubject: '',
      recipientAuthority: '',
      recipientDepartment: '',
      senderAuthority: '',
      senderDepartment: '',
    };

    const emitLine = (rawLine: string) => {
      const line = rawLine.trim();
      const eqIdx = line.indexOf('=');
      if (eqIdx <= 0) return;
      const prefix = line.slice(0, eqIdx).trim().toUpperCase();
      const val = line.slice(eqIdx + 1).trim();
      const field = mapPrefix(prefix);
      if (!field) return;
      resultObj[field] = val;
      res.write(JSON.stringify({ type: 'field', field, value: val }) + '\n');
    };

    const attempts: Array<{ model: string; thinkingLevel?: ThinkingLevel; delayMs: number }> = [
      { model: 'gemini-3.1-flash-lite', thinkingLevel: ThinkingLevel.MINIMAL, delayMs: 0 },
      { model: 'gemini-4-hydrogen', thinkingLevel: ThinkingLevel.LOW, delayMs: 0 },
      { model: 'gemini-3.1-flash-lite', delayMs: 600 },
    ];

    let lastErr: any = null;
    const attemptErrors: string[] = [];
    let succeeded = false;

    for (const attempt of attempts) {
      if (attempt.delayMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, attempt.delayMs));
      }

      let emittedCount = 0;
      const trackEmitLine = (rawLine: string) => {
        const before = Object.values(resultObj).filter(Boolean).length;
        emitLine(rawLine);
        const after = Object.values(resultObj).filter(Boolean).length;
        if (after > before) emittedCount++;
      };

      const controller = new AbortController();
      const timeoutHandle = setTimeout(() => controller.abort(), 15000);

      try {
        const config: Record<string, any> = {
          abortSignal: controller.signal,
        };
        if (attempt.thinkingLevel) {
          config.thinkingConfig = { thinkingLevel: attempt.thinkingLevel };
        }

        const stream = await getAiClient().models.generateContentStream({
          model: attempt.model,
          contents: { parts },
          config,
        });

        let buffer = '';
        for await (const chunk of stream) {
          const text = chunk.text || '';
          if (!text) continue;
          buffer += text;
          const lines = buffer.split('\n');
          buffer = lines.pop() ?? '';
          for (const l of lines) {
            trackEmitLine(l);
          }
        }
        if (buffer.trim()) {
          trackEmitLine(buffer);
        }

        succeeded = true;
        break;
      } catch (attemptErr: any) {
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
      (lastErr as any).attemptErrors = attemptErrors;
      throw lastErr;
    }

    res.write(JSON.stringify({ type: 'done', ok: true, data: resultObj }) + '\n');
    return res.end();
  } catch (err: any) {
    console.error('Error extracting book info with Gemini:', err);
    const msg = String(err?.message || err || '');
    const allMsgs = Array.isArray(err?.attemptErrors) ? err.attemptErrors.join(' | ') : msg;
    const userError =
      allMsgs.includes('403') || allMsgs.includes('PERMISSION_DENIED') || allMsgs.includes('API_KEY_INVALID')
        ? 'مفتاح Gemini API غير صالح أو يفتقر للصلاحية. يرجى التحقق من Settings > Secrets.'
        : allMsgs.includes('429') || allMsgs.includes('RESOURCE_EXHAUSTED')
        ? 'تم تجاوز حد الطلبات المؤقت لخدمة الذكاء الاصطناعي على الخطة المجانية، يرجى المحاولة بعد قليل أو استخدام مفتاح مدفوع في Settings > Secrets.'
        : allMsgs.includes('503') || allMsgs.includes('UNAVAILABLE') || allMsgs.includes('high demand')
        ? 'خدمة الذكاء الاصطناعي تشهد ضغطاً مؤقتاً الآن، يرجى الضغط على زر «قراءة البيانات بالذكاء الاصطناعي» مرة أخرى بعد ثوانٍ.'
        : err?.name === 'AbortError' || msg.toLowerCase().includes('abort')
        ? 'استغرقت قراءة الصورة وقتاً أطول من المعتاد، يرجى المحاولة مرة أخرى.'
        : 'تعذر قراءة بيانات الكتاب بالذكاء الاصطناعي، يرجى المحاولة مرة أخرى.';

    if (res.headersSent) {
      res.write(JSON.stringify({ type: 'error', ok: false, error: userError }) + '\n');
      return res.end();
    }
    return res.status(500).json({ ok: false, error: userError });
  }
});

// OCR & Document Intelligence endpoint
app.post('/api/ocr', async (req: Request, res: Response) => {
  try {
    const { pages, pageNumber } = req.body;
    // pages can be an array of base64 data URLs or a single image string
    const imageList: string[] = Array.isArray(pages) ? pages : req.body.image ? [req.body.image] : [];

    if (imageList.length === 0) {
      return res.status(400).json({ error: 'لم يتم إرسال أي صورة للمسح الضوئي' });
    }

    if (!process.env.GEMINI_API_KEY) {
      return res.status(503).json({
        error: 'مفتاح Gemini API غير مهيأ في الخادم. يرجى ضبط GEMINI_API_KEY.',
        code: 'API_KEY_MISSING',
      });
    }

    // Prepare parts for Gemini
    const parts: any[] = [];

    imageList.forEach((imgDataUrl, index) => {
      let mimeType = 'image/jpeg';
      let base64Data = imgDataUrl;

      if (imgDataUrl.includes(';base64,')) {
        const [meta, data] = imgDataUrl.split(';base64,');
        base64Data = data;
        const mimeMatch = meta.match(/data:([^;]+)/);
        if (mimeMatch) {
          mimeType = mimeMatch[1];
        }
      }

      parts.push({
        inlineData: {
          mimeType,
          data: base64Data,
        },
      });

      parts.push({
        text: `هذه هي الصفحة رقم ${index + 1} من الوثيقة الممسوحة ضوئياً.`,
      });
    });

    parts.push({
      text: `أنت خبير أرشيف إلكتروني رسمي ومحلل وثائق باللغة العربية.
قم بفحص صور الوثيقة واستخرج النص الكامل لكل صفحة بدقة تامة (OCR عربي فائق الدقة).
كذلك استخرج البيانات الوصفية للكتاب:
1. رقم الكتاب الرسمي (رقم الإشارة أو القيد أو العدد مثل "1526" أو "أ/402" أو "128")
2. تاريخ الكتاب بصيغة YYYY-MM-DD وتاريخه الهجري إن وجد
3. عنوان الكتاب والموضوع بدقة واختصار (مثل: طلب نقل موظف، تعميم وزاري، أمر إداري بتشكيل لجنة)
4. القسم المقترح (اختر بدقة من: الكتب الواردة، الكتب الصادرة، المخاطبات الرسمية، الأوامر الإدارية، القرارات، العقود، التقارير، الأضابير والملفات)
5. الجهة المرسلة (الوزارة، الدائرة، أو الشخص)
6. الجهة المستلمة
7. ملخص دقيق لمضمون الكتاب في 2-3 أسطر
8. كلمات مفتاحية ودلالية دقيقة (5-8 كلمات) لتسهيل الفهرسة
9. نصوص الصفحات: مصفوفة تحتوي على رقم كل صفحة (pageNumber) والنص العربي الكامل الموجود بداخلها (text).

يجب أن تكون الإجابة بصيغة JSON حصراً مطابقة للنموذج التالي:
{
  "documentNumber": "رقم الكتاب أو ترك فارغ إن لم يوجد",
  "documentDate": "تاريخ الكتاب أو تاريخ اليوم إن لم يذكر",
  "title": "عنوان الكتاب",
  "department": "القسم المقترح",
  "sender": "الجهة المرسلة",
  "recipient": "الجهة المستلمة",
  "summary": "ملخص المضمون",
  "keywords": ["كلمة 1", "كلمة 2", "كلمة 3"],
  "fullText": "النص الكامل المجمع لجميع الصفحات",
  "pages": [
    {
      "pageNumber": 1,
      "text": "النص الكامل للصفحة الأولى كلمة بكلمة..."
    }
  ]
}`,
    });

    const response = await getAiClient().models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: { parts },
      config: {
        responseMimeType: 'application/json',
      },
    });

    const responseText = response.text || '{}';
    let parsedData;
    try {
      parsedData = JSON.parse(responseText);
    } catch {
      // Clean up markdown block if present
      const cleanJson = responseText.replace(/```json/g, '').replace(/```/g, '').trim();
      parsedData = JSON.parse(cleanJson);
    }

    return res.json({
      success: true,
      data: parsedData,
    });
  } catch (error: any) {
    console.error('Error during OCR processing:', error);
    return res.status(500).json({
      error: 'فشلت معالجة الوثيقة ضوئياً: ' + (error?.message || 'خطأ غير معروف'),
      details: error?.message,
    });
  }
});

// Extract ID holder Triple Name & ID Number from scanned ID / Passport images (Server-side Gemini Vision)
function normalizeArabicIndicDigits(value: string): string {
  return String(value || '')
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .trim();
}

app.post('/api/id-archive/extract-id-info', requireAuth, async (req: Request, res: Response) => {
  try {
    const authUser = resolveAuthUserFromReq(req);
    if (!authUser) {
      return res.status(401).json({ ok: false, error: 'يرجى تسجيل الدخول للمتابعة' });
    }

    if (!process.env.GEMINI_API_KEY) {
      return res.status(503).json({
        ok: false,
        error: 'مفتاح الذكاء الاصطناعي غير مهيأ في الخادم لقراءة الهوية تلقائياً.',
      });
    }

    const rawImages: unknown[] = Array.isArray(req.body?.images)
      ? req.body.images
      : req.body?.imageDataUrl
      ? [req.body.imageDataUrl]
      : [];

    const imageList = rawImages
      .filter((x): x is string => typeof x === 'string' && x.trim().length > 30)
      .slice(0, 4);

    if (imageList.length === 0) {
      return res.status(400).json({ ok: false, error: 'يرجى إرسال صورة واحدة على الأقل للقراءة' });
    }

    const parts: any[] = [];
    imageList.forEach((imgDataUrl, idx) => {
      let mimeType = 'image/jpeg';
      let base64Data = imgDataUrl;
      if (imgDataUrl.includes(';base64,')) {
        const [meta, b64] = imgDataUrl.split(';base64,');
        base64Data = b64;
        const m = meta.match(/data:([^;]+)/i);
        if (m?.[1]) mimeType = m[1];
      }
      parts.push({ inlineData: { mimeType, data: base64Data } });
      parts.push({ text: `الوجه / الصورة رقم ${idx + 1} من الوثيقة:` });
    });

    parts.push({
      text: `أنت نظام قراءة مستمسكات وهويات وجوازات سفر فائق الدقة (يدعم قراءة الصور حتى لو كانت مدوّرة 90 أو 180 أو 270 درجة).
افحص الصور المرفقة (قد تكون وجهاً واحداً أو وجهين أمامي وخلفي لنفس الهوية أو الجواز) واستخرج بدقة ما يلي:

1. "fullName": الاسم الثلاثي الكامل لصاحب الهوية أو الجواز بالعربية (مكون من: الاسم + اسم الأب + اسم الجد مثل "حذيفة صالح مهدي") دون تضمين كلمات الحقول مثل "الاسم" أو "الأب" أو "الجد" أو "ناو" أو "باوك". إذا كان جواز سفر بالإنجليزية فقط فاكتب الاسم الكامل كما يظهر فيه.
2. "idNumber": رقم الهوية الرسمي أو الرقم الوطني أو رقم الجواز بأرقام إنجليزية قياسية (0-9):
   - في البطاقة الوطنية العراقية الموحدة: الأولوية للرقم الوطني المؤلف من 12 رقماً المطبوع قرب "البطاقة الوطنية" (مثل 200105858540)، وإن لم يظهر في الوجه المرفق فاستخرج رقم البطاقة أو القيد (مثل E25700642).
   - في جواز السفر: استخرج رقم الجواز بوضوح (مثل A12345678).
   - في هوية الأحوال أو الإجازة أو بطاقة السكن: استخرج رقم الهوية / الوثيقة الرئيسي.
3. "documentType": نوع الوثيقة باختصار (مثل: البطاقة الوطنية، جواز سفر، هوية أحوال، بطاقة سكن).
4. "dateOfBirth": تاريخ الميلاد بصيغة YYYY-MM-DD بأرقام إنجليزية قياسية (أو "" إن لم يظهر).
5. "expiryDate": تاريخ النفاذ/الانتهاء بصيغة YYYY-MM-DD بأرقام إنجليزية قياسية (أو "" إن لم يظهر).
6. "nationality": الجنسية أو بلد الإصدار بالعربية (مثل: عراقي، تركي، ... أو "" إن لم يظهر).
7. "faceRotationsNeeded": مصفوفة أعداد صحيحة بنفس ترتيب الصور المرفقة (عدد عناصرها يساوي عدد الصور)، تمثل زاوية التدوير مع عقارب الساعة بالدرجات لتصبح الوثيقة والنص معتدلين تماماً للأعلى:
   - 0 إذا كانت الصورة معتدلة أصلاً والنص وصورة الشخص للأعلى.
   - 90 إذا كانت الصورة مائلة 90 درجة عكس عقارب الساعة وتحتاج تدوير 90 درجة مع عقارب الساعة لتعتدل.
   - 180 إذا كانت الصورة مقلوبة رأساً على عقب.
   - 270 إذا كانت الصورة مائلة 90 درجة مع عقارب الساعة وتحتاج تدوير 270 درجة مع عقارب الساعة لتعتدل.

إذا لم يظهر أحد الحقول في الصور، أعده فارغاً "" بدون تخمين.`,
    });

    const attempts: Array<{ model: string; thinkingLevel: ThinkingLevel }> = [
      { model: 'gemini-4-hydrogen', thinkingLevel: ThinkingLevel.LOW },
      { model: 'gemini-3.1-flash-lite', thinkingLevel: ThinkingLevel.MINIMAL },
    ];

    let parsed: {
      fullName?: string;
      idNumber?: string;
      documentType?: string;
      dateOfBirth?: string;
      expiryDate?: string;
      nationality?: string;
      faceRotationsNeeded?: number[];
    } | null = null;
    let lastErr: any = null;

    for (const attempt of attempts) {
      const controller = new AbortController();
      const timeoutHandle = setTimeout(() => controller.abort(), 18000);
      try {
        const response = await getAiClient().models.generateContent({
          model: attempt.model,
          contents: { parts },
          config: {
            abortSignal: controller.signal,
            thinkingConfig: { thinkingLevel: attempt.thinkingLevel },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                fullName: { type: Type.STRING, description: 'الاسم الثلاثي لصاحب الوثيقة' },
                idNumber: { type: Type.STRING, description: 'رقم الهوية أو الرقم الوطني أو رقم الجواز' },
                documentType: { type: Type.STRING, description: 'نوع الوثيقة' },
                dateOfBirth: { type: Type.STRING, description: 'تاريخ الميلاد YYYY-MM-DD' },
                expiryDate: { type: Type.STRING, description: 'تاريخ الانتهاء YYYY-MM-DD' },
                nationality: { type: Type.STRING, description: 'الجنسية أو بلد الإصدار' },
                faceRotationsNeeded: {
                  type: Type.ARRAY,
                  items: { type: Type.INTEGER },
                  description: 'زاوية التدوير مع عقارب الساعة (0 أو 90 أو 180 أو 270) لتصحيح اتجاه كل صورة',
                },
              },
            },
          },
        });

        const rawText = (response.text || '{}')
          .replace(/```json/gi, '')
          .replace(/```/g, '')
          .trim();
        parsed = JSON.parse(rawText);
        break;
      } catch (err) {
        lastErr = err;
      } finally {
        clearTimeout(timeoutHandle);
      }
    }

    if (!parsed) {
      throw lastErr || new Error('تعذر قراءة بيانات الهوية');
    }

    const rawRotations = Array.isArray(parsed.faceRotationsNeeded)
      ? parsed.faceRotationsNeeded
      : [];
    const faceRotationsNeeded = imageList.map((_, idx) => {
      const val = Number(rawRotations[idx] ?? 0);
      if (!Number.isFinite(val)) return 0;
      const snapped = (((Math.round(val / 90) * 90) % 360) + 360) % 360;
      return snapped === 90 || snapped === 180 || snapped === 270 ? snapped : 0;
    });

    return res.json({
      ok: true,
      data: {
        fullName: String(parsed.fullName || '').trim(),
        idNumber: normalizeArabicIndicDigits(String(parsed.idNumber || '')),
        documentType: String(parsed.documentType || '').trim(),
        dateOfBirth: normalizeArabicIndicDigits(String(parsed.dateOfBirth || '')),
        expiryDate: normalizeArabicIndicDigits(String(parsed.expiryDate || '')),
        nationality: String(parsed.nationality || '').trim(),
        faceRotationsNeeded,
      },
    });
  } catch (err: any) {
    console.error('Error extracting ID info:', err);
    const msg = String(err?.message || err || '');
    const userError =
      msg.includes('403') || msg.includes('PERMISSION_DENIED') || msg.includes('API_KEY_INVALID')
        ? 'مفتاح Gemini API غير صالح أو يفتقر للصلاحية. يرجى التحقق من Settings > Secrets.'
        : msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')
        ? 'تم تجاوز حد الطلبات المؤقت لخدمة الذكاء الاصطناعي، يرجى المحاولة بعد قليل.'
        : 'تعذر قراءة بيانات الهوية تلقائياً، يمكنك إدخال الاسم ورقم الهوية يدوياً أو إعادة المحاولة.';
    return res.status(500).json({ ok: false, error: userError });
  }
});

// Setup Vite middleware in dev or static files in production
async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const disableHmr = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ...(disableHmr ? { hmr: false, ws: false as const } : {}),
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = process.env.DIST_DIR
      ? path.resolve(process.env.DIST_DIR)
      : path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const server = app.listen(Number(port), '0.0.0.0', () => {
    console.log(`Server running at http://0.0.0.0:${port}`);
  });
  server.on('error', (err) => {
    console.error('HTTP server listen error:', err);
    process.exit(1);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
