import {
  EmployeeFileType,
  IdArchiveDocument,
  SystemUser,
  UserPermissions,
  UserRole,
} from '../types';

const TOKEN_STORAGE_KEY = 'archive_auth_token';

export interface DatedArchiveFolderSummary {
  dateFolder: string;
  folderPath: string;
  totalCount: number;
  transfersCount: number;
  travelersCount: number;
  folderCounts?: Record<string, number>;
}

export class AuthArchiveService {
  public static getToken(): string {
    try {
      return sessionStorage.getItem(TOKEN_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  }

  public static setToken(token: string): void {
    try {
      if (token) {
        sessionStorage.setItem(TOKEN_STORAGE_KEY, token);
      } else {
        sessionStorage.removeItem(TOKEN_STORAGE_KEY);
      }
    } catch {}
  }

  private static authHeaders(extra?: Record<string, string>): Record<string, string> {
    const token = this.getToken();
    return {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(extra || {}),
    };
  }

  public static async login(username: string, password: string): Promise<SystemUser> {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.ok || !data?.token || !data?.user) {
      throw new Error(data?.error || 'تعذر تسجيل الدخول');
    }
    this.setToken(data.token);
    return data.user as SystemUser;
  }

  public static async getMe(): Promise<SystemUser | null> {
    const token = this.getToken();
    if (!token) return null;
    try {
      const res = await fetch('/api/auth/me', {
        headers: this.authHeaders(),
      });
      if (!res.ok) {
        this.setToken('');
        return null;
      }
      const data = await res.json();
      if (!data?.ok || !data?.user) {
        this.setToken('');
        return null;
      }
      return data.user as SystemUser;
    } catch {
      return null;
    }
  }

  public static async logout(): Promise<void> {
    const token = this.getToken();
    if (token) {
      try {
        await fetch('/api/auth/logout', {
          method: 'POST',
          headers: this.authHeaders(),
        });
      } catch {}
    }
    this.setToken('');
  }

  // --- Admin User Management ---
  public static async getUsers(): Promise<SystemUser[]> {
    const res = await fetch('/api/users', { headers: this.authHeaders() });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.ok) {
      throw new Error(data?.error || 'تعذر جلب المستخدمين');
    }
    return data.users as SystemUser[];
  }

  public static async createUser(payload: {
    username: string;
    displayName: string;
    password: string;
    role: UserRole;
    permissions: Partial<UserPermissions>;
  }): Promise<SystemUser> {
    const res = await fetch('/api/users', {
      method: 'POST',
      headers: this.authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.ok || !data?.user) {
      throw new Error(data?.error || 'تعذر إنشاء الحساب');
    }
    return data.user as SystemUser;
  }

  public static async updateUser(
    id: string,
    payload: Partial<{
      displayName: string;
      role: UserRole;
      active: boolean;
      password: string;
      permissions: Partial<UserPermissions>;
    }>
  ): Promise<SystemUser> {
    const res = await fetch(`/api/users/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: this.authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.ok || !data?.user) {
      throw new Error(data?.error || 'تعذر تحديث المستخدم');
    }
    return data.user as SystemUser;
  }

  public static async deleteUser(id: string): Promise<void> {
    const res = await fetch(`/api/users/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: this.authHeaders(),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.ok) {
      throw new Error(data?.error || 'تعذر حذف المستخدم');
    }
  }

  // --- Scanned Document Archive (Employee Isolated View + Shared Dated Archive Search) ---
  public static async saveIdScan(payload: {
    folderId?: string;
    fileType?: EmployeeFileType;
    fullName?: string;
    idNumber?: string;
    documentLabel?: string;
    imageDataUrl: string;
    pageCount: number;
  }): Promise<IdArchiveDocument> {
    const folderId = payload.folderId || payload.fileType || '';
    const res = await fetch('/api/id-archive/scan', {
      method: 'POST',
      headers: this.authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        ...payload,
        folderId,
        fileType: folderId,
      }),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.ok || !data?.document) {
      throw new Error(data?.error || 'تعذر حفظ الصورة في المجلد المؤرخ');
    }
    return data.document as IdArchiveDocument;
  }

  public static async extractIdInfo(images: string[]): Promise<{
    fullName: string;
    idNumber: string;
    documentType?: string;
    faceRotationsNeeded?: number[];
  }> {
    const res = await fetch('/api/id-archive/extract-id-info', {
      method: 'POST',
      headers: this.authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ images }),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.ok || !data?.data) {
      throw new Error(data?.error || 'تعذر قراءة الاسم ورقم الهوية من الصورة');
    }
    const faceRotationsNeeded = Array.isArray(data.data.faceRotationsNeeded)
      ? data.data.faceRotationsNeeded.map((v: unknown) => Number(v) || 0)
      : undefined;
    return {
      fullName: String(data.data.fullName || '').trim(),
      idNumber: String(data.data.idNumber || '').trim(),
      documentType: String(data.data.documentType || '').trim(),
      faceRotationsNeeded,
    };
  }

  public static async getMyArchiveState(folderId?: EmployeeFileType): Promise<{
    documents: IdArchiveDocument[];
    datedFolders: Array<{ folderId: string; dateFolder: string }>;
  }> {
    const params = new URLSearchParams();
    if (folderId) params.set('folderId', folderId);
    const qs = params.toString();
    const res = await fetch(`/api/id-archive/my-scans${qs ? `?${qs}` : ''}`, {
      headers: this.authHeaders(),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.ok) {
      throw new Error(data?.error || 'تعذر جلب سجلاتك');
    }
    return {
      documents: (data.documents || []) as IdArchiveDocument[],
      datedFolders: (data.datedFolders || []) as Array<{ folderId: string; dateFolder: string }>,
    };
  }

  public static async getMyScans(folderId?: EmployeeFileType): Promise<IdArchiveDocument[]> {
    const state = await this.getMyArchiveState(folderId);
    return state.documents;
  }

  public static async searchSharedArchive(params: {
    q?: string;
    folderId?: string;
    fileType?: EmployeeFileType | '';
    dateFolder?: string;
  }): Promise<IdArchiveDocument[]> {
    const sp = new URLSearchParams();
    if (params.q?.trim()) sp.set('q', params.q.trim());
    const targetFolder = params.folderId || params.fileType;
    if (targetFolder) sp.set('folderId', targetFolder);
    if (params.dateFolder?.trim()) sp.set('dateFolder', params.dateFolder.trim());
    const res = await fetch(`/api/id-archive/search?${sp.toString()}`, {
      headers: this.authHeaders(),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.ok) {
      throw new Error(data?.error || 'تعذر البحث في الأرشيف المشترك');
    }
    return (data.documents || []) as IdArchiveDocument[];
  }

  public static async fetchDocumentBlobUrl(docId: string): Promise<string> {
    const res = await fetch(`/api/id-archive/documents/${encodeURIComponent(docId)}/file`, {
      headers: this.authHeaders(),
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => null);
      throw new Error(errData?.error || 'ليس لديك صلاحية فتح هذه الوثيقة');
    }
    const blob = await res.blob();
    return URL.createObjectURL(blob);
  }

  public static async downloadDocument(docId: string, filename: string): Promise<void> {
    const url = await this.fetchDocumentBlobUrl(docId);
    try {
      const a = document.createElement('a');
      a.href = url;
      a.download = filename || `${docId}.jpg`;
      document.body.appendChild(a);
      a.click();
      a.remove();
    } finally {
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  }

  public static async getAdminOverview(): Promise<{
    todayFolder: string;
    folders: DatedArchiveFolderSummary[];
    documents: IdArchiveDocument[];
  }> {
    const res = await fetch('/api/id-archive/admin/overview', {
      headers: this.authHeaders(),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.ok) {
      throw new Error(data?.error || 'تعذر جلب نظرة عامة على الأرشيف المؤرخ');
    }
    return {
      todayFolder: data.todayFolder,
      folders: data.folders || [],
      documents: data.documents || [],
    };
  }
}
