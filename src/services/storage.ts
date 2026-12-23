import {
  Department,
  OrgDepartment,
  FolderSection,
  ArchivedBook,
  BookTemplateForm,
  IssuedBook,
  AppThemeId,
  DeviceSettings,
  ScanSizeMode,
} from '../types';
import { getDescendantDeptIds, getDepartmentFullPathName } from '../utils/departmentTree';

const DB_NAME = 'ArchiveSystemDB';
const DB_VERSION = 4;
const STORE_ORG_DEPTS = 'org_departments';
const STORE_DEPTS = 'departments';
const STORE_BOOKS = 'archived_books';
const STORE_TEMPLATE = 'book_template';
const STORE_ISSUED = 'issued_books';

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      return reject(new Error('IndexedDB غير مدعوم في هذا المتصفح'));
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (e: any) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains(STORE_ORG_DEPTS)) {
        db.createObjectStore(STORE_ORG_DEPTS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_DEPTS)) {
        db.createObjectStore(STORE_DEPTS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_BOOKS)) {
        db.createObjectStore(STORE_BOOKS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_TEMPLATE)) {
        db.createObjectStore(STORE_TEMPLATE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_ISSUED)) {
        db.createObjectStore(STORE_ISSUED, { keyPath: 'id' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function readIdbAll<T>(storeName: string): Promise<T[]> {
  try {
    const db = await openDatabase();
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).getAll();
    return await new Promise<T[]>((resolve) => {
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => resolve([]);
    });
  } catch {
    return [];
  }
}

async function replaceIdbStore<T>(storeName: string, items: T[]): Promise<void> {
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(storeName, 'readwrite');
      const store = tx.objectStore(storeName);
      store.clear();
      for (const item of items) {
        store.put(item);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    });
  } catch {}
}

function readLocalStorageArray<T>(key: string): T[] {
  try {
    const raw = localStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function normalizeBook(b: Partial<ArchivedBook>): ArchivedBook {
  return {
    id: b.id || '',
    bookNumber: String(b.bookNumber ?? ''),
    bookDate: String(b.bookDate ?? ''),
    issuingAuthority: String(b.issuingAuthority ?? ''),
    issuingDepartment: String(b.issuingDepartment ?? ''),
    bookSubject: String(b.bookSubject ?? ''),
    departmentId: b.departmentId || '',
    departmentName: String(b.departmentName ?? ''),
    attachmentType: b.attachmentType || 'none',
    attachmentDataUrl: b.attachmentDataUrl,
    attachmentFileName: b.attachmentFileName,
    pageCount: typeof b.pageCount === 'number' ? b.pageCount : 0,
    archivedAt: b.archivedAt || new Date().toISOString(),
  };
}

interface CentralArchiveStateResponse {
  ok: boolean;
  orgDepartments?: OrgDepartment[];
  departments: Department[];
  books: ArchivedBook[];
  template: BookTemplateForm | null;
  issuedBooks: IssuedBook[];
}

function getStoredAuthToken(): string {
  try {
    return sessionStorage.getItem('archive_auth_token') || '';
  } catch {
    return '';
  }
}

function buildAuthHeaders(extra?: Record<string, string>): Record<string, string> {
  const token = getStoredAuthToken();
  return {
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(extra || {}),
  };
}

export class ArchiveStorage {
  private static syncPromise: Promise<CentralArchiveStateResponse | null> | null = null;
  private static inFlightFetch: Promise<CentralArchiveStateResponse | null> | null = null;
  private static hasMergedLocal = false;

  public static resetSessionCache(): void {
    this.syncPromise = null;
    this.inFlightFetch = null;
    this.hasMergedLocal = false;
  }

  private static async fetchCentralState(forceRefresh: boolean = false): Promise<CentralArchiveStateResponse | null> {
    if (this.inFlightFetch) {
      return this.inFlightFetch;
    }
    if (this.syncPromise && !forceRefresh) {
      return this.syncPromise;
    }

    let runner: Promise<CentralArchiveStateResponse | null>;
    runner = (async (): Promise<CentralArchiveStateResponse | null> => {
      try {
        const res = await fetch('/api/archive/state', {
          headers: buildAuthHeaders(),
        });
        if (!res.ok) return null;
        let state = (await res.json()) as CentralArchiveStateResponse;
        if (!state?.ok) return null;

        // دمج أي سجلات قديمة موجودة محلياً في المتصفح (بما فيها الأقسام والمجلدات) مع الأرشيف المركزي مرة واحدة للمسؤول
        if (!this.hasMergedLocal) {
          this.hasMergedLocal = true;
          const [idbOrgDepts, idbDepts, localBooks, localIssued] = await Promise.all([
            readIdbAll<OrgDepartment>(STORE_ORG_DEPTS),
            readIdbAll<Department>(STORE_DEPTS),
            readIdbAll<ArchivedBook>(STORE_BOOKS),
            readIdbAll<IssuedBook>(STORE_ISSUED),
          ]);

          const lsOrgDepts = readLocalStorageArray<OrgDepartment>('archive_org_depts');
          const lsDepts = readLocalStorageArray<Department>('archive_depts');

          const localOrgMap = new Map<string, OrgDepartment>();
          for (const o of [...lsOrgDepts, ...idbOrgDepts]) {
            if (o?.id && o?.name) localOrgMap.set(o.id, o);
          }
          const localDeptMap = new Map<string, Department>();
          for (const d of [...lsDepts, ...idbDepts]) {
            if (d?.id && d?.name) localDeptMap.set(d.id, d);
          }

          const serverOrgIds = new Set((state.orgDepartments || []).map((o) => o.id));
          const serverDeptIds = new Set(state.departments.map((d) => d.id));
          const serverBookIds = new Set(state.books.map((b) => b.id));
          const serverIssuedIds = new Set(state.issuedBooks.map((i) => i.id));

          const missingOrgDepts = Array.from(localOrgMap.values()).filter(
            (o) => !serverOrgIds.has(o.id)
          );
          const missingDepts = Array.from(localDeptMap.values()).filter(
            (d) => !serverDeptIds.has(d.id)
          );
          const missingBooks = localBooks.filter((b) => b?.id && !serverBookIds.has(b.id));
          const missingIssued = localIssued.filter((i) => i?.id && !serverIssuedIds.has(i.id));

          if (
            missingOrgDepts.length > 0 ||
            missingDepts.length > 0 ||
            missingBooks.length > 0 ||
            missingIssued.length > 0
          ) {
            const syncRes = await fetch('/api/archive/sync', {
              method: 'POST',
              headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
              body: JSON.stringify({
                orgDepartments: missingOrgDepts,
                departments: missingDepts,
                books: missingBooks,
                issuedBooks: missingIssued,
              }),
            });
            if (syncRes.ok) {
              const synced = (await syncRes.json()) as CentralArchiveStateResponse;
              if (synced?.ok) {
                state = synced;
              }
            }
          }
        }

        // تحديث الكاش المحلي بالنسخة المركزية المصرح بها للمستخدم الحالي
        const orgList = Array.isArray(state.orgDepartments) ? state.orgDepartments : [];
        await Promise.all([
          replaceIdbStore(STORE_ORG_DEPTS, orgList),
          replaceIdbStore(STORE_DEPTS, state.departments),
          replaceIdbStore(STORE_BOOKS, state.books),
          replaceIdbStore(STORE_ISSUED, state.issuedBooks),
        ]);
        if (state.template) {
          await replaceIdbStore(STORE_TEMPLATE, [{ ...state.template, id: 'current_template' }]);
        }
        try {
          localStorage.setItem('archive_org_depts', JSON.stringify(orgList));
          localStorage.setItem('archive_depts', JSON.stringify(state.departments));
          localStorage.setItem(
            'archive_books',
            JSON.stringify(state.books.map((b) => ({ ...b, attachmentDataUrl: '' })))
          );
          localStorage.setItem('issued_books', JSON.stringify(state.issuedBooks));
        } catch {}

        return state;
      } catch {
        return null;
      } finally {
        this.inFlightFetch = null;
      }
    })();

    this.inFlightFetch = runner;
    if (!forceRefresh) {
      this.syncPromise = runner;
    }
    const result = await runner;
    if (!result && !forceRefresh) {
      this.syncPromise = null;
    }
    return result;
  }

  // --- إدارة الأقسام (مركزية مشتركة، كل قسم يحتوي بداخله على مجلدات) ---
  public static async getOrgDepartments(): Promise<OrgDepartment[]> {
    const central = await this.fetchCentralState(true);
    if (central) {
      return Array.isArray(central.orgDepartments) ? central.orgDepartments : [];
    }
    const idb = await readIdbAll<OrgDepartment>(STORE_ORG_DEPTS);
    if (idb.length > 0) return idb;
    try {
      const raw = localStorage.getItem('archive_org_depts');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }

  public static async addOrgDepartment(name: string): Promise<OrgDepartment> {
    const newOrgDept: OrgDepartment = {
      id: 'org-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
      name: name.trim(),
      createdAt: new Date().toISOString(),
    };

    const res = await fetch('/api/archive/org-departments', {
      method: 'POST',
      headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(newOrgDept),
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => null);
      throw new Error(errData?.error || 'تعذر إنشاء القسم');
    }
    const payload = await res.json().catch(() => null);
    const savedOrgDept: OrgDepartment = payload?.orgDepartment ? payload.orgDepartment : newOrgDept;

    try {
      const db = await openDatabase();
      await new Promise<void>((resolve) => {
        const tx = db.transaction(STORE_ORG_DEPTS, 'readwrite');
        tx.objectStore(STORE_ORG_DEPTS).put(savedOrgDept);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
        tx.onabort = () => resolve();
      });
    } catch {}

    const current = await readIdbAll<OrgDepartment>(STORE_ORG_DEPTS);
    const updated = [...current.filter((o) => o.id !== savedOrgDept.id), savedOrgDept];
    try {
      localStorage.setItem('archive_org_depts', JSON.stringify(updated));
    } catch {}

    return savedOrgDept;
  }

  public static async updateOrgDepartment(id: string, newName: string): Promise<boolean> {
    const res = await fetch(`/api/archive/org-departments/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ name: newName.trim() }),
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => null);
      throw new Error(errData?.error || 'تعذر تعديل اسم القسم');
    }
    const orgs = await this.getOrgDepartments();
    await replaceIdbStore(STORE_ORG_DEPTS, orgs);
    try {
      localStorage.setItem('archive_org_depts', JSON.stringify(orgs));
    } catch {}
    return true;
  }

  public static async deleteOrgDepartment(id: string): Promise<boolean> {
    const res = await fetch(`/api/archive/org-departments/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: buildAuthHeaders(),
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => null);
      throw new Error(errData?.error || 'تعذر حذف القسم');
    }
    const payload = await res.json().catch(() => null);
    const deletedFolderIds: string[] = Array.isArray(payload?.deletedFolderIds)
      ? payload.deletedFolderIds
      : [];

    try {
      const db = await openDatabase();
      await new Promise<void>((resolve) => {
        const tx = db.transaction([STORE_ORG_DEPTS, STORE_DEPTS], 'readwrite');
        tx.objectStore(STORE_ORG_DEPTS).delete(id);
        const deptStore = tx.objectStore(STORE_DEPTS);
        for (const fid of deletedFolderIds) {
          deptStore.delete(fid);
        }
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
        tx.onabort = () => resolve();
      });
    } catch {}

    try {
      const deletedSet = new Set(deletedFolderIds);
      const nextLsOrgs = readLocalStorageArray<OrgDepartment>('archive_org_depts').filter(
        (o) => o.id !== id
      );
      const nextLsDepts = readLocalStorageArray<Department>('archive_depts').filter(
        (d) => !deletedSet.has(d.id)
      );
      localStorage.setItem('archive_org_depts', JSON.stringify(nextLsOrgs));
      localStorage.setItem('archive_depts', JSON.stringify(nextLsDepts));
    } catch {}

    await this.fetchCentralState(true);
    return true;
  }

  // --- إدارة المجلدات التابعة للأقسام (مركزية مشتركة لجميع الحاسبات، تديرها الإدارة) ---
  public static async getDepartments(): Promise<Department[]> {
    const central = await this.fetchCentralState(true);
    if (central) {
      return central.departments;
    }
    const idb = await readIdbAll<Department>(STORE_DEPTS);
    if (idb.length > 0) return idb;
    try {
      const raw = localStorage.getItem('archive_depts');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }

  public static async addDepartment(
    name: string,
    parentId?: string | null,
    section: FolderSection = 'books',
    orgDepartmentId?: string | null
  ): Promise<Department> {
    const newDept: Department = {
      id: 'dep-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
      name: name.trim(),
      orgDepartmentId: orgDepartmentId || null,
      parentId: parentId || null,
      section,
      createdAt: new Date().toISOString(),
    };

    const res = await fetch('/api/archive/departments', {
      method: 'POST',
      headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(newDept),
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => null);
      throw new Error(errData?.error || 'تعذر إضافة المجلد');
    }
    const payload = await res.json().catch(() => null);
    const savedDept: Department = payload?.department ? payload.department : newDept;

    try {
      const db = await openDatabase();
      await new Promise<void>((resolve) => {
        const tx = db.transaction(STORE_DEPTS, 'readwrite');
        tx.objectStore(STORE_DEPTS).put(savedDept);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
        tx.onabort = () => resolve();
      });
    } catch {}

    const current = await readIdbAll<Department>(STORE_DEPTS);
    const updated = [...current.filter((d) => d.id !== savedDept.id), savedDept];
    try {
      localStorage.setItem('archive_depts', JSON.stringify(updated));
    } catch {}

    return savedDept;
  }

  public static async updateDepartment(
    id: string,
    newName: string,
    orgDepartmentId?: string | null
  ): Promise<boolean> {
    const depts = await this.getDepartments();
    const target = depts.find((d) => d.id === id);
    if (!target) return false;

    const trimmed = newName.trim();
    target.name = trimmed;
    if (orgDepartmentId !== undefined) {
      target.orgDepartmentId = orgDepartmentId;
    }

    const affectedIds = new Set(getDescendantDeptIds(id, depts));
    const books = await this.getArchivedBooks();
    const updatedBookPaths: Array<{ id: string; departmentName: string }> = [];

    for (const b of books) {
      if (affectedIds.has(b.departmentId)) {
        const nextPath = getDepartmentFullPathName(b.departmentId, depts) || trimmed;
        b.departmentName = nextPath;
        updatedBookPaths.push({ id: b.id, departmentName: nextPath });
      }
    }

    const res = await fetch(`/api/archive/departments/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        name: trimmed,
        ...(orgDepartmentId !== undefined ? { orgDepartmentId } : {}),
        updatedBookPaths,
      }),
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => null);
      throw new Error(errData?.error || 'تعذر تعديل المجلد');
    }

    await replaceIdbStore(STORE_DEPTS, depts);
    await replaceIdbStore(STORE_BOOKS, books);
    try {
      localStorage.setItem('archive_depts', JSON.stringify(depts));
    } catch {}

    return true;
  }

  public static async deleteDepartment(id: string): Promise<boolean> {
    const current = await this.getDepartments();
    const idsToDelete = getDescendantDeptIds(id, current);
    const deleteSet = new Set(idsToDelete);

    const res = await fetch(`/api/archive/departments/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ ids: idsToDelete }),
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => null);
      throw new Error(errData?.error || 'تعذر حذف المجلد');
    }

    try {
      const db = await openDatabase();
      await new Promise<void>((resolve) => {
        const tx = db.transaction(STORE_DEPTS, 'readwrite');
        const store = tx.objectStore(STORE_DEPTS);
        for (const delId of idsToDelete) {
          store.delete(delId);
        }
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
        tx.onabort = () => resolve();
      });
    } catch {}

    const updated = current.filter((d) => !deleteSet.has(d.id));
    try {
      localStorage.setItem('archive_depts', JSON.stringify(updated));
    } catch {}

    return true;
  }

  // --- أرشفة الكتب والملفات المركزية ---
  public static async getArchivedBooks(): Promise<ArchivedBook[]> {
    const central = await this.fetchCentralState(true);
    if (central) {
      return central.books
        .map(normalizeBook)
        .sort((a, b) => new Date(b.archivedAt).getTime() - new Date(a.archivedAt).getTime());
    }

    const idb = await readIdbAll<ArchivedBook>(STORE_BOOKS);
    if (idb.length > 0) {
      return idb
        .map(normalizeBook)
        .sort((a, b) => new Date(b.archivedAt).getTime() - new Date(a.archivedAt).getTime());
    }

    try {
      const raw = localStorage.getItem('archive_books');
      const parsed: Partial<ArchivedBook>[] = raw ? JSON.parse(raw) : [];
      return parsed.map(normalizeBook);
    } catch {
      return [];
    }
  }

  public static async addArchivedBook(book: ArchivedBook): Promise<ArchivedBook> {
    let persistedBook = { ...book };

    // حفظ الكتاب وملف PDF الناتج من السكنر في نظام الأرشفة المركزي وربطه بالكتاب
    const res = await fetch('/api/archive/books', {
      method: 'POST',
      headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(book),
    });

    if (res.ok) {
      const payload = await res.json();
      if (payload?.ok && payload?.book) {
        persistedBook = normalizeBook(payload.book);
      }
    } else {
      const errData = await res.json().catch(() => null);
      throw new Error(errData?.error || 'تعذر حفظ الكتاب وملف PDF في نظام الأرشفة المركزي');
    }

    try {
      const db = await openDatabase();
      const tx = db.transaction(STORE_BOOKS, 'readwrite');
      tx.objectStore(STORE_BOOKS).put(persistedBook);
    } catch {}

    const current = await readIdbAll<ArchivedBook>(STORE_BOOKS);
    const filtered = current.filter((b) => b.id !== persistedBook.id);
    const updated = [persistedBook, ...filtered];
    try {
      const light = updated.map((b) => ({ ...b, attachmentDataUrl: '' }));
      localStorage.setItem('archive_books', JSON.stringify(light));
    } catch {}

    return persistedBook;
  }

  public static async deleteArchivedBook(id: string): Promise<boolean> {
    const res = await fetch(`/api/archive/books/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: buildAuthHeaders(),
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => null);
      throw new Error(errData?.error || 'تعذر حذف الكتاب');
    }

    try {
      const db = await openDatabase();
      const tx = db.transaction(STORE_BOOKS, 'readwrite');
      tx.objectStore(STORE_BOOKS).delete(id);
    } catch {}

    const current = await readIdbAll<ArchivedBook>(STORE_BOOKS);
    const updated = current.filter((b) => b.id !== id);
    try {
      const light = updated.map((b) => ({ ...b, attachmentDataUrl: '' }));
      localStorage.setItem('archive_books', JSON.stringify(light));
    } catch {}

    return true;
  }

  // --- فورمة الكتاب PDF المعتمدة ---
  public static readonly DEFAULT_OFFICIAL_TEMPLATE: BookTemplateForm = {
    id: 'current_template',
    name: 'فورمة شركة عطاء الغري للصرافة مساهمة خاصة (المعتمدة في كتب المطار والبنك المركزي)',
    pdfDataUrl: '/assets/letterhead_template.png',
    templateImageUrl: '/assets/letterhead_template.png',
    fileSize: 794000,
    uploadedAt: new Date().toISOString(),
  };

  public static async getTemplateForm(): Promise<BookTemplateForm | null> {
    const central = await this.fetchCentralState(true);
    if (central?.template) {
      return central.template;
    }

    try {
      const db = await openDatabase();
      const tx = db.transaction(STORE_TEMPLATE, 'readonly');
      const req = tx.objectStore(STORE_TEMPLATE).get('current_template');
      const stored = await new Promise<BookTemplateForm | null>((resolve) => {
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => resolve(null);
      });
      return stored || this.DEFAULT_OFFICIAL_TEMPLATE;
    } catch {
      return this.DEFAULT_OFFICIAL_TEMPLATE;
    }
  }

  public static async saveTemplateForm(template: BookTemplateForm): Promise<void> {
    let saved = { ...template, id: 'current_template' };
    try {
      const res = await fetch('/api/archive/template', {
        method: 'POST',
        headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(saved),
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.template) saved = data.template;
      }
    } catch {}

    try {
      const db = await openDatabase();
      const tx = db.transaction(STORE_TEMPLATE, 'readwrite');
      tx.objectStore(STORE_TEMPLATE).put(saved);
    } catch (e) {
      console.error('Error saving template:', e);
    }
  }

  public static async deleteTemplateForm(): Promise<void> {
    try {
      await fetch('/api/archive/template', {
        method: 'DELETE',
        headers: buildAuthHeaders(),
      });
    } catch {}

    try {
      const db = await openDatabase();
      const tx = db.transaction(STORE_TEMPLATE, 'readwrite');
      tx.objectStore(STORE_TEMPLATE).delete('current_template');
    } catch {}
  }

  // --- إصدار الكتب اعتماداً على الفورمة ---
  public static async getIssuedBooks(): Promise<IssuedBook[]> {
    const central = await this.fetchCentralState(true);
    if (central) {
      return [...central.issuedBooks].sort(
        (a, b) => new Date(b.issuedAt).getTime() - new Date(a.issuedAt).getTime()
      );
    }

    const idb = await readIdbAll<IssuedBook>(STORE_ISSUED);
    if (idb.length > 0) {
      return idb.sort((a, b) => new Date(b.issuedAt).getTime() - new Date(a.issuedAt).getTime());
    }

    try {
      const raw = localStorage.getItem('issued_books');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }

  public static async addIssuedBook(book: IssuedBook): Promise<void> {
    try {
      await fetch('/api/archive/issued', {
        method: 'POST',
        headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(book),
      });
    } catch {}

    try {
      const db = await openDatabase();
      const tx = db.transaction(STORE_ISSUED, 'readwrite');
      tx.objectStore(STORE_ISSUED).put(book);
    } catch {}

    const current = await readIdbAll<IssuedBook>(STORE_ISSUED);
    const updated = [book, ...current.filter((b) => b.id !== book.id)];
    try {
      localStorage.setItem('issued_books', JSON.stringify(updated));
    } catch {}
  }

  public static async deleteIssuedBook(id: string): Promise<boolean> {
    try {
      await fetch(`/api/archive/issued/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: buildAuthHeaders(),
      });
    } catch {}

    try {
      const db = await openDatabase();
      const tx = db.transaction(STORE_ISSUED, 'readwrite');
      tx.objectStore(STORE_ISSUED).delete(id);
    } catch {}

    const current = await readIdbAll<IssuedBook>(STORE_ISSUED);
    const updated = current.filter((b) => b.id !== id);
    try {
      localStorage.setItem('issued_books', JSON.stringify(updated));
    } catch {}

    return true;
  }

  // --- إعدادات الثيم والأجهزة (خاصة بكل حاسوب مستخدم على حدة) ---
  public static getTheme(): AppThemeId {
    try {
      const saved = localStorage.getItem('archive_app_theme') as AppThemeId | null;
      if (
        saved === 'midnight-gold' ||
        saved === 'royal-blue' ||
        saved === 'emerald-slate' ||
        saved === 'classic-light'
      ) {
        return saved;
      }
    } catch {}
    return 'midnight-gold';
  }

  public static saveTheme(theme: AppThemeId): void {
    try {
      localStorage.setItem('archive_app_theme', theme);
    } catch {}
  }

  public static readonly DEFAULT_DEVICE_SETTINGS: DeviceSettings = {
    defaultScanMode: 'local_pc',
    defaultScannerId: '',
    defaultScannerName: '',
    networkScannerUrl: '',
    regulaServiceUrl: 'http://localhost:8080',
    regulaEnabled: true,
    defaultPrinterName: '',
    defaultCameraId: '',
    defaultCameraLabel: '',
    defaultDpi: 300,
    defaultColorMode: 'color',
    defaultDuplex: false,
    defaultScanSize: 'auto',
    scannerCleared: false,
    printerCleared: false,
    cameraCleared: false,
  };

  public static getDeviceSettings(): DeviceSettings {
    try {
      const raw = localStorage.getItem('archive_device_settings');
      if (raw) {
        const parsed = JSON.parse(raw);
        const validModes = ['browser_usb', 'network_escl', 'doc_camera', 'local_pc'];
        const mode = validModes.includes(parsed.defaultScanMode)
          ? parsed.defaultScanMode
          : 'local_pc';
        const validSizes: ScanSizeMode[] = ['auto', 'id_card', 'passport', 'a4'];
        const scanSize: ScanSizeMode = validSizes.includes(parsed.defaultScanSize)
          ? parsed.defaultScanSize
          : 'auto';
        return {
          ...this.DEFAULT_DEVICE_SETTINGS,
          ...parsed,
          defaultScanMode: mode,
          defaultScanSize: scanSize,
        };
      }
      return { ...this.DEFAULT_DEVICE_SETTINGS };
    } catch {
      return { ...this.DEFAULT_DEVICE_SETTINGS };
    }
  }

  public static saveDeviceSettings(settings: DeviceSettings): void {
    try {
      localStorage.setItem('archive_device_settings', JSON.stringify(settings));
    } catch {}
  }
}
