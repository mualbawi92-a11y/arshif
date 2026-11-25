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

export interface UserPermissions {
  canAccessTransfers: boolean;
  canAccessTravelers: boolean;
  allowedFolderIds: string[];
  canArchiveBooks: boolean;
  canArchiveDocuments: boolean;
  canScan: boolean;
  canSearchSharedArchive: boolean;
}

export interface SystemUser {
  id: string;
  username: string;
  displayName: string;
  role: UserRole;
  active: boolean;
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
}

