import {
  AccountKind,
  AuditLogRecord,
  EmployeeFileType,
  IdArchiveDocument,
  StagedTransferDocument,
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
  private static cachedCurrentUser: SystemUser | null = null;

  public static getCurrentUser(): SystemUser | null {
    return this.cachedCurrentUser;
  }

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

  public static getAuthHeaders(extra?: Record<string, string>): Record<string, string> {
    const token = this.getToken();
    return {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(extra || {}),
    };
  }

  private static authHeaders(extra?: Record<string, string>): Record<string, string> {
    return this.getAuthHeaders(extra);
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
    this.cachedCurrentUser = data.user as SystemUser;
    return data.user as SystemUser;
  }

  public static async getMe(): Promise<SystemUser | null> {
    const token = this.getToken();
    if (!token) {
      this.cachedCurrentUser = null;
      return null;
    }
    try {
      const res = await fetch('/api/auth/me', {
        headers: this.authHeaders(),
      });
      if (!res.ok) {
        this.setToken('');
        this.cachedCurrentUser = null;
        return null;
      }
      const data = await res.json();
      if (!data?.ok || !data?.user) {
        this.setToken('');
        this.cachedCurrentUser = null;
        return null;
      }
      this.cachedCurrentUser = data.user as SystemUser;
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
    this.cachedCurrentUser = null;
    this.setToken('');
  }

  // --- Admin User Management ---
  public static async getUsers(scope?: 'all' | 'agents'): Promise<SystemUser[]> {
    const qs = scope === 'agents' ? '?scope=agents' : '';
    const res = await fetch(`/api/users${qs}`, { headers: this.authHeaders() });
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
    accountKind?: AccountKind;
    branchId?: string;
    branchName?: string;
    linkedCashBoxId?: string;
    linkedCashBoxName?: string;
    linkedAgentId?: string;
    linkedAgentName?: string;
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
      accountKind: AccountKind;
      active: boolean;
      password: string;
      branchId: string;
      branchName: string;
      linkedCashBoxId: string;
      linkedCashBoxName: string;
      linkedAgentId: string;
      linkedAgentName: string;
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
    const updated = data.user as SystemUser;
    if (this.cachedCurrentUser && this.cachedCurrentUser.id === updated.id) {
      this.cachedCurrentUser = updated;
    }
    return updated;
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

  public static async extractIdInfo(images: string[], endpoint?: string): Promise<{
    fullName: string;
    idNumber: string;
    documentType?: string;
    dateOfBirth?: string;
    expiryDate?: string;
    nationality?: string;
    faceRotationsNeeded?: number[];
  }> {
    const targetUrl = endpoint && endpoint.trim() ? endpoint.trim() : '/api/id-archive/extract-id-info';
    const res = await fetch(targetUrl, {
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
      dateOfBirth: String(data.data.dateOfBirth || '').trim(),
      expiryDate: String(data.data.expiryDate || '').trim(),
      nationality: String(data.data.nationality || '').trim(),
      faceRotationsNeeded,
    };
  }

  public static async attachTransferDocuments(payload: {
    transferId?: string;
    transferCode?: string;
    clientAccountId?: string;
    clientName?: string;
    clientPhone?: string;
    operationAt?: string;
    documents: Array<{
      dataUrl: string;
      docStage?: string;
      documentLabel?: string;
      documentType?: string;
      fullName?: string;
      idNumber?: string;
      dateOfBirth?: string;
      expiryDate?: string;
      nationality?: string;
      scanSource?: string;
      pageCount?: number;
      notes?: string;
    } | StagedTransferDocument>;
  }): Promise<{
    documents: IdArchiveDocument[];
    clientFolderId: string;
    transferFolderId: string;
  }> {
    const res = await fetch('/api/id-archive/transfer-attach', {
      method: 'POST',
      headers: this.authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.ok) {
      throw new Error(data?.error || 'تعذر أرشفة وربط مستندات العملية');
    }
    return {
      documents: (data.documents || []) as IdArchiveDocument[],
      clientFolderId: String(data.clientFolderId || ''),
      transferFolderId: String(data.transferFolderId || ''),
    };
  }

  public static async getDocumentsByTransfer(transferCode: string): Promise<IdArchiveDocument[]> {
    if (!transferCode?.trim()) return [];
    const res = await fetch(`/api/id-archive/by-transfer/${encodeURIComponent(transferCode.trim())}`, {
      headers: this.authHeaders(),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.ok) {
      return [];
    }
    return (data.documents || []) as IdArchiveDocument[];
  }

  public static async getDocumentsByClient(query: {
    clientId?: string;
    name?: string;
    idNumber?: string;
    phone?: string;
  }): Promise<IdArchiveDocument[]> {
    const sp = new URLSearchParams();
    if (query.clientId?.trim()) sp.set('clientId', query.clientId.trim());
    if (query.name?.trim()) sp.set('name', query.name.trim());
    if (query.idNumber?.trim()) sp.set('idNumber', query.idNumber.trim());
    if (query.phone?.trim()) sp.set('phone', query.phone.trim());
    if (!sp.toString()) return [];
    const res = await fetch(`/api/id-archive/by-client?${sp.toString()}`, {
      headers: this.authHeaders(),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.ok) {
      return [];
    }
    return (data.documents || []) as IdArchiveDocument[];
  }

  public static async deleteDocument(docId: string, reason?: string): Promise<void> {
    const res = await fetch(`/api/id-archive/documents/${encodeURIComponent(docId)}`, {
      method: 'DELETE',
      headers: this.authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ reason: reason || 'حذف من واجهة النظام' }),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.ok) {
      throw new Error(data?.error || 'تعذر حذف المستند');
    }
  }

  public static async getAuditLogs(params?: {
    q?: string;
    entityType?: string;
    limit?: number;
  }): Promise<AuditLogRecord[]> {
    const sp = new URLSearchParams();
    if (params?.q?.trim()) sp.set('q', params.q.trim());
    if (params?.entityType?.trim()) sp.set('entityType', params.entityType.trim());
    if (params?.limit) sp.set('limit', String(params.limit));
    const qs = sp.toString();
    const res = await fetch(`/api/audit-logs${qs ? `?${qs}` : ''}`, {
      headers: this.authHeaders(),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.ok) {
      throw new Error(data?.error || 'تعذر جلب سجل التدقيق');
    }
    return (data.logs || []) as AuditLogRecord[];
  }

  public static async logAuditEvent(payload: {
    actionType: string;
    entityType: string;
    entityId?: string;
    entityCode?: string;
    summary: string;
    details?: Record<string, any>;
  }): Promise<void> {
    try {
      await fetch('/api/audit-logs', {
        method: 'POST',
        headers: this.authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(payload),
      });
    } catch {}
  }

  public static async downloadUnifiedBackupZip(): Promise<void> {
    const res = await fetch('/api/backup/unified-zip', {
      headers: this.authHeaders(),
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => null);
      throw new Error(errData?.error || 'تعذر إنشاء النسخة الاحتياطية الشاملة');
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    try {
      const a = document.createElement('a');
      a.href = url;
      a.download = `Unified_Archive_Ledger_Backup_${new Date().toISOString().slice(0, 10)}.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
    } finally {
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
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
    transferCode?: string;
    phone?: string;
    docStage?: string;
    limit?: number;
  }): Promise<IdArchiveDocument[]> {
    const sp = new URLSearchParams();
    if (params.q?.trim()) sp.set('q', params.q.trim());
    const targetFolder = params.folderId || params.fileType;
    if (targetFolder) sp.set('folderId', targetFolder);
    if (params.dateFolder?.trim()) sp.set('dateFolder', params.dateFolder.trim());
    if (params.transferCode?.trim()) sp.set('transferCode', params.transferCode.trim());
    if (params.phone?.trim()) sp.set('phone', params.phone.trim());
    if (params.docStage?.trim()) sp.set('docStage', params.docStage.trim());
    if (params.limit) sp.set('limit', String(params.limit));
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

  // --- Agent Portal API ---
  public static async getAgentPortalData(): Promise<{
    serverRevision: number;
    company: { name: string; phone: string; address: string; logo: string };
    agent: {
      id: string;
      code: string;
      name: string;
      phone: string;
      address: string;
      city: string;
      currencies: string[];
      balanceIQD: number;
      balanceUSD: number;
      isLocked: boolean;
    };
    currencies: any[];
    transactions: any[];
    permissions: {
      canIssue: boolean;
      canPayout: boolean;
      canViewTransfers: boolean;
      canViewStatement: boolean;
      canPrint: boolean;
    };
  }> {
    const res = await fetch('/api/agent/portal', {
      headers: this.authHeaders(),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.ok) {
      throw new Error(data?.error || 'تعذر تحميل بيانات بوابة الوكيل');
    }
    return {
      serverRevision: Number(data.serverRevision || 0),
      company: data.company || { name: '', phone: '', address: '', logo: '' },
      agent: data.agent,
      currencies: Array.isArray(data.currencies) ? data.currencies : [],
      transactions: Array.isArray(data.transactions) ? data.transactions : [],
      permissions: data.permissions || {
        canIssue: true,
        canPayout: true,
        canViewTransfers: true,
        canViewStatement: true,
        canPrint: true,
      },
    };
  }

  public static async agentIssueTransfer(payload: {
    senderName: string;
    senderPhone?: string;
    receiverName: string;
    receiverPhone?: string;
    destinationCity: string;
    amount: number;
    currency: string;
    fee?: number;
    commissionType?: 'collected' | 'on_us' | 'none';
    notes?: string;
  }): Promise<{ transaction: any; agent: any; serverRevision: number }> {
    const res = await fetch('/api/agent/transfers/issue', {
      method: 'POST',
      headers: this.authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.ok || !data?.transaction) {
      throw new Error(data?.error || 'تعذر إصدار الحوالة من حساب الوكيل');
    }
    return {
      transaction: data.transaction,
      agent: data.agent,
      serverRevision: Number(data.serverRevision || 0),
    };
  }

  public static async agentPayoutTransfer(
    id: string,
    payload: {
      otpCode?: string;
      receiverIdNumber?: string;
      notes?: string;
    }
  ): Promise<{ transaction: any; agent: any; serverRevision: number }> {
    const res = await fetch(`/api/agent/transfers/${encodeURIComponent(id)}/payout`, {
      method: 'POST',
      headers: this.authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.ok || !data?.transaction) {
      throw new Error(data?.error || 'تعذر تسليم الحوالة من حساب الوكيل');
    }
    return {
      transaction: data.transaction,
      agent: data.agent,
      serverRevision: Number(data.serverRevision || 0),
    };
  }
}
