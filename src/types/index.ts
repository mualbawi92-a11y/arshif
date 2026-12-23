export type FolderSection = 'books' | 'transactions';

export interface OrgDepartment {
  id: string;
  name: string;
  createdAt: string;
}

export interface Department {
  id: string;
  name: string;
  orgDepartmentId?: string | null; // معرف القسم التابع له هذا المجلد
  parentId?: string | null;        // معرف المجلد الأب (لمجلد فرعي داخل مجلد)
  section?: FolderSection;         // تصنيف المجلد: 'books' لسجل الكتب أو 'transactions' لسجل المعاملات
  createdAt: string;
}

export type AppThemeId = 'midnight-gold' | 'royal-blue' | 'emerald-slate' | 'classic-light';

export type ScanSourceMode = 'browser_usb' | 'network_escl' | 'doc_camera' | 'local_pc';

export type ScanSizeMode = 'auto' | 'id_card' | 'passport' | 'a4';

export interface DeviceSettings {
  defaultScanMode: ScanSourceMode;
  defaultScannerId: string;
  defaultScannerName?: string;
  networkScannerUrl?: string;
  regulaServiceUrl?: string;
  regulaEnabled?: boolean;
  defaultPrinterName: string;
  defaultCameraId: string;
  defaultCameraLabel?: string;
  defaultDpi: 150 | 300 | 600;
  defaultColorMode: 'color' | 'grayscale' | 'bw';
  defaultDuplex?: boolean;
  defaultScanSize?: ScanSizeMode;
  scannerCleared?: boolean;
  printerCleared?: boolean;
  cameraCleared?: boolean;
}

export interface ArchivedBook {
  id: string;
  bookNumber: string;         // رقم الكتاب
  bookDate: string;           // تاريخ الكتاب
  issuingAuthority: string;   // الجهة الصادرة منه الكتاب
  issuingDepartment: string;  // من أي دائرة
  bookSubject: string;        // موضوع الكتاب
  departmentId: string;       // المجلد الذي سيتم أرشفة الكتاب فيه
  departmentName: string;     // اسم المجلد
  attachmentType: 'scanner' | 'image' | 'pdf' | 'none'; // نوع المرفق (سكنر، صورة، بي دي اف)
  attachmentDataUrl?: string; // رابط أو بيانات المرفق (صورة أو PDF)
  attachmentPages?: string[]; // صور صفحات السكنر عند سحب أكثر من صفحة
  attachmentFileName?: string;
  pageCount: number;
  archivedAt: string;
}

export interface BookTemplateForm {
  id: string;
  name: string;
  pdfDataUrl: string;         // فورمة الكتاب PDF الأصلية المرفوعة
  templateImageUrl?: string;  // صورة الصفحة الأولى من الفورمة للتركيب البصري والطباعة
  fileSize: number;
  uploadedAt: string;
}

export interface IssuedBook {
  id: string;
  bookNumber: string;
  bookDate: string;
  recipient: string;            // الجهة الرئيسية (مثال: الى/البنك المركزي العراقي)
  recipientDept?: string;       // المديرية (مثال: مديرية الرقابة على المؤسسات المالية غير المصرفية)
  recipientSection?: string;    // القسم (مثال: قسم مراقبة شركات الصرافة)
  subject: string;              // الموضوع (مثال: م/ استفسار)
  greetingText?: string;        // التحية (مثال: تحية طيبة ...)
  body: string;                 // نص ومضمون الكتاب
  closingText?: string;         // الخاتمة (مثال: مع جزيل الشكر والتقدير)
  signatoryTitle?: string;      // صفة الموقع (مثال: معاون المدير المفوض)
  signatoryName?: string;       // اسم الموقع (مثال: نهاد جلال فليح)
  showStamp?: boolean;          // إظهار الختم والتوقيع
  fontFamily?: 'amiri' | 'noto_naskh' | 'arial' | 'cairo' | 'almarai'; // نوع الخط
  subjectFontFamily?: 'arial' | 'amiri' | 'noto_naskh' | 'cairo' | 'almarai'; // نوع خط الموضوع (Arial)
  fontSize?: number;            // حجم الخط الأساسي (14.5pt)
  lineHeight?: number;          // تباعد الأسطر (2.2)
  topMargin?: number;           // الهامش العلوي
  sideMargin?: number;          // الهامش الجانبي
  issuedAt: string;
}

export interface ScannedPage {
  id: string;
  pageNumber: number;
  dataUrl: string;
  originalDataUrl?: string;
}

export type UserRole = 'admin' | 'employee';

export type EmployeeFileType = string;

export type TransferDocStage =
  | 'sender_id'
  | 'recipient_id'
  | 'issue_doc'
  | 'payout_doc'
  | 'receipt'
  | 'client_personal'
  | '';

export type DocumentScanSource =
  | 'regula'
  | 'scanner'
  | 'camera'
  | 'upload_pdf'
  | 'upload_image'
  | 'receipt'
  | '';

export type SectionActionKey = 'view' | 'create' | 'edit' | 'delete' | 'print';

export interface SectionActionPerms {
  view: boolean;
  create: boolean;
  edit: boolean;
  delete: boolean;
  print: boolean;
}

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

export interface LedgerScreenActionPerms {
  view: boolean;
  create: boolean;
  edit: boolean;
  delete: boolean;
  cancel: boolean;
  print: boolean;
  viewLog: boolean;
}

export interface UserPermissions {
  canAccessTransfers: boolean;
  canAccessTravelers: boolean;
  allowedFolderIds: string[];
  canArchiveBooks: boolean;
  canArchiveDocuments: boolean;
  canScan: boolean;
  canSearchSharedArchive: boolean;
  canAccessSmartLedger?: boolean;
  canViewSensitiveDocs?: boolean;
  canAddTransferDocs?: boolean;
  canDeleteSensitiveDocs?: boolean;
  canManageArchiveFolders?: boolean;
  canViewAuditLogs?: boolean;
  ledgerScreens?: string[];
  sectionPermissions?: Record<string, SectionActionPerms>;
}

export type AccountKind = 'staff' | 'agent';

export interface SystemUser {
  id: string;
  username: string;
  displayName: string;
  role: UserRole;
  accountKind?: AccountKind;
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

export interface IdArchiveDocument {
  docId: string;
  fileType: EmployeeFileType;
  folderName?: string;
  fullName?: string;
  idNumber?: string;
  documentLabel: string;
  scannedByUserId: string;
  scannedByName: string;
  scannedAt: string;
  dateFolder: string;
  pdfFilename: string;
  fileName?: string;
  mimeType?: string;
  relativePath: string;
  pageCount: number;
  transferId?: string;
  transferCode?: string;
  clientAccountId?: string;
  clientName?: string;
  clientPhone?: string;
  phone?: string;
  docStage?: TransferDocStage;
  transferStage?: string;
  documentType?: string;
  dateOfBirth?: string;
  expiryDate?: string;
  nationality?: string;
  scanSource?: DocumentScanSource;
  operationAt?: string;
  linkedClientFolderId?: string;
  linkedTransferFolderId?: string;
  notes?: string;
}

export interface StagedTransferDocument {
  localId: string;
  dataUrl: string;
  originalDataUrl?: string;
  fileName: string;
  mimeType: string;
  docStage: TransferDocStage;
  documentLabel: string;
  documentType?: string;
  fullName?: string;
  idNumber?: string;
  dateOfBirth?: string;
  expiryDate?: string;
  nationality?: string;
  scanSource: DocumentScanSource;
  pageCount: number;
}

export interface ExtractedIdentityData {
  fullName: string;
  idNumber: string;
  documentType?: string;
  dateOfBirth?: string;
  expiryDate?: string;
  nationality?: string;
  portraitDataUrl?: string;
  authenticityStatus?: 'valid' | 'warning' | 'unknown';
  source: 'regula' | 'offline_ai' | 'ai';
  faceRotationsNeeded?: number[];
}

export interface AuditLogRecord {
  id: string;
  actorUserId: string;
  actorName: string;
  actorRole: string;
  actionType: string;
  entityType: string;
  entityId: string;
  entityCode: string;
  summary: string;
  details: Record<string, any>;
  createdAt: string;
}


