import React, { useState, useEffect, useRef } from 'react';
import {
  ArrowRight,
  Search,
  Eye,
  Download,
  Trash2,
  FileText,
  FolderPlus,
  Plus,
  Printer,
  Scan,
  Image as ImageIcon,
  RefreshCw,
  X,
  FolderArchive,
  LogOut,
  User,
} from 'lucide-react';
import { ArchivedBook, Department, EmployeeFileType, IdArchiveDocument, OrgDepartment } from '../types';
import { ArchiveStorage } from '../services/storage';
import { AuthArchiveService, DatedArchiveFolderSummary } from '../services/authArchive';
import { ScannerBridgeService } from '../services/scannerBridge';
import { triggerBrowserPrintWhenReady } from '../services/printHelper';
import { renderAllPdfPagesToImages } from '../services/pdfRenderer';
import { ScannerModal } from './ScannerModal';
import { PrintDialogModal } from './PrintDialogModal';
import { WindowsYellowFolderIcon } from './WindowsYellowFolderIcon';
import { SearchableFolderDropdown } from './SearchableFolderDropdown';
import {
  getChildDepartments,
  getDepartmentFullPathName,
  getDepartmentPath,
  getDescendantDeptIds,
  getOrgDepartmentIdForFolder,
} from '../utils/departmentTree';

interface ArchiveExplorerViewProps {
  userRole?: 'admin' | 'employee';
  currentUser?: {
    username: string;
    displayName: string;
    role: 'admin' | 'employee';
  };
  hasSettingsAccess?: boolean;
  orgDepartments?: OrgDepartment[];
  departments: Department[];
  archivedBooks: ArchivedBook[];
  canManageFolders?: boolean;
  canEditExplorer?: boolean;
  canPrintExplorer?: boolean;
  canDeleteBooks?: boolean;
  canDeleteSensitiveDocs?: boolean;
  startInSearchMode?: boolean;
  showDatedIdFolders?: boolean;
  onRefresh: () => void;
  onNavigateToArchive: (deptId?: string) => void;
  onNavigateToDepartments: () => void;
  onNavigateToSettings?: () => void;
  onNavigateBack?: () => void;
  onLogout?: () => void;
  onTopOrgViewChange?: (isTopOrg: boolean) => void;
  backHandlerRef?: React.MutableRefObject<(() => boolean) | null>;
}

const DOC_STAGE_LABELS: Record<string, string> = {
  sender_id: 'هوية المرسل',
  recipient_id: 'هوية المستلم',
  issue_doc: 'مستند إصدار',
  payout_doc: 'مستند تسليم',
  receipt: 'سند حوالة',
  client_personal: 'مستند عميل',
};

export const ArchiveExplorerView: React.FC<ArchiveExplorerViewProps> = ({
  userRole = 'admin',
  currentUser,
  hasSettingsAccess = true,
  orgDepartments = [],
  departments: rawDepartments,
  archivedBooks,
  canManageFolders = true,
  canEditExplorer = canManageFolders,
  canPrintExplorer = true,
  canDeleteSensitiveDocs = false,
  canDeleteBooks = userRole === 'admin' || canDeleteSensitiveDocs,
  startInSearchMode = false,
  showDatedIdFolders = false,
  onRefresh,
  onNavigateToArchive,
  onNavigateToDepartments,
  onNavigateToSettings,
  onNavigateBack,
  onLogout,
  onTopOrgViewChange,
  backHandlerRef,
}) => {
  const departments = rawDepartments;
  const [selectedOrgId, setSelectedOrgId] = useState<string | null>(() =>
    startInSearchMode ? '__search_all__' : null
  );
  const [openDeptId, setOpenDeptId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchNumber, setSearchNumber] = useState('');
  const [searchSubject, setSearchSubject] = useState('');
  const [searchDate, setSearchDate] = useState('');
  const [searchTransferCode, setSearchTransferCode] = useState('');
  const [searchPhone, setSearchPhone] = useState('');
  const [searchStage, setSearchStage] = useState('');
  const [deptFilter, setDeptFilter] = useState('');
  const [previewingBook, setPreviewingBook] = useState<ArchivedBook | null>(null);
  const [printPages, setPrintPages] = useState<string[]>([]);
  const [dialogPrintPages, setDialogPrintPages] = useState<string[]>([]);
  const [dialogPrintTitle, setDialogPrintTitle] = useState('');
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);
  const [printingBookId, setPrintingBookId] = useState<string | null>(null);
  const [printNotice, setPrintNotice] = useState('');
  const [actionError, setActionError] = useState('');
  const [confirmDeleteBookId, setConfirmDeleteBookId] = useState<string | null>(null);
  const [showQuickSubForm, setShowQuickSubForm] = useState(false);
  const [quickSubName, setQuickSubName] = useState('');
  const [quickOrgDeptId, setQuickOrgDeptId] = useState<string>(
    () => orgDepartments[0]?.id || ''
  );
  const [scanningTargetBook, setScanningTargetBook] = useState<ArchivedBook | null>(null);
  const pdfIframeRef = useRef<HTMLIFrameElement>(null);

  // Delete sensitive ID document with audit reason
  const [deleteDocTarget, setDeleteDocTarget] = useState<IdArchiveDocument | null>(null);
  const [deleteDocReason, setDeleteDocReason] = useState('');
  const [isDeletingDoc, setIsDeletingDoc] = useState(false);

  useEffect(() => {
    if (startInSearchMode) {
      setSelectedOrgId('__search_all__');
    }
  }, [startInSearchMode]);

  useEffect(() => {
    if (orgDepartments.length > 0 && (!quickOrgDeptId || !orgDepartments.some((o) => o.id === quickOrgDeptId))) {
      setQuickOrgDeptId(orgDepartments[0].id);
    }
  }, [orgDepartments, quickOrgDeptId]);

  // مجلدات الأرشيف المؤرخة الناتجة عن السكنر (Archive/YYYY-MM-DD/)
  const [datedFolders, setDatedFolders] = useState<DatedArchiveFolderSummary[]>([]);
  const [datedDocs, setDatedDocs] = useState<IdArchiveDocument[]>([]);
  const [sharedDatedFolders, setSharedDatedFolders] = useState<
    Array<{ folderId: string; dateFolder: string }>
  >([]);
  const [sharedSearchIdDocs, setSharedSearchIdDocs] = useState<IdArchiveDocument[]>([]);
  const [isSearchingIdDocs, setIsSearchingIdDocs] = useState(false);
  const [openArchiveDateFolder, setOpenArchiveDateFolder] = useState<string | null>(null);
  const [archiveFileFilter, setArchiveFileFilter] = useState<'' | EmployeeFileType>('');
  const [previewIdDoc, setPreviewIdDoc] = useState<IdArchiveDocument | null>(null);
  const [previewIdBlobUrl, setPreviewIdBlobUrl] = useState<string | null>(null);
  const [isLoadingIdPreview, setIsLoadingIdPreview] = useState(false);

  const loadDatedArchive = async () => {
    if (!showDatedIdFolders) {
      setDatedFolders([]);
      setDatedDocs([]);
      setSharedDatedFolders([]);
      return;
    }
    try {
      if (userRole === 'admin') {
        const overview = await AuthArchiveService.getAdminOverview();
        setDatedFolders(overview.folders);
        setDatedDocs(overview.documents);
        setSharedDatedFolders([]);
      } else {
        const myState = await AuthArchiveService.getMyArchiveState();
        setDatedFolders([]);
        setDatedDocs(myState.documents);
        setSharedDatedFolders(myState.datedFolders);
      }
    } catch {
      // ignore if user lacks access
    }
  };

  useEffect(() => {
    void loadDatedArchive();
  }, [archivedBooks.length, departments.length, showDatedIdFolders, userRole]);

  useEffect(() => {
    if (!showDatedIdFolders) return;
    const onFocus = () => {
      void loadDatedArchive();
    };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [showDatedIdFolders]);

  useEffect(() => {
    return () => {
      if (previewIdBlobUrl) URL.revokeObjectURL(previewIdBlobUrl);
    };
  }, [previewIdBlobUrl]);

  const handleOpenIdDoc = async (doc: IdArchiveDocument) => {
    setPreviewIdDoc(doc);
    setIsLoadingIdPreview(true);
    if (previewIdBlobUrl) {
      URL.revokeObjectURL(previewIdBlobUrl);
      setPreviewIdBlobUrl(null);
    }
    try {
      const url = await AuthArchiveService.fetchDocumentBlobUrl(doc.docId);
      setPreviewIdBlobUrl(url);
    } catch {
      setPreviewIdDoc(null);
    } finally {
      setIsLoadingIdPreview(false);
    }
  };

  const handlePrintIdDoc = async (doc: IdArchiveDocument) => {
    if (!canPrintExplorer) {
      setActionError('ليس لديك صلاحية طباعة المستندات من مستعرض الأرشيف.');
      return;
    }
    const isPdf =
      doc.mimeType === 'application/pdf' ||
      doc.pdfFilename.toLowerCase().endsWith('.pdf');
    if (isPdf) {
      if (pdfIframeRef.current?.contentWindow) {
        pdfIframeRef.current.contentWindow.focus();
        pdfIframeRef.current.contentWindow.print();
      }
      return;
    }
    try {
      const blobUrl = await AuthArchiveService.fetchDocumentBlobUrl(doc.docId);
      const res = await fetch(blobUrl);
      const blob = await res.blob();
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });
      URL.revokeObjectURL(blobUrl);
      if (!dataUrl) return;
      const bridgeStatus = await ScannerBridgeService.checkBridgeStatus();
      if (bridgeStatus.connected && bridgeStatus.printers.length > 0) {
        setDialogPrintPages([dataUrl]);
        setDialogPrintTitle(
          `${doc.fullName || doc.documentLabel || 'هوية'} (${doc.idNumber || doc.docId})`
        );
        setIsPrintModalOpen(true);
      } else {
        setPrintPages([dataUrl]);
      }
    } catch {
      // ignore print errors silently
    }
  };

  const hasExplicitIdSearch = Boolean(
    searchQuery.trim() ||
      searchNumber.trim() ||
      searchSubject.trim() ||
      searchDate.trim() ||
      searchTransferCode.trim() ||
      searchPhone.trim() ||
      searchStage.trim()
  );
  const hasBookFieldFilters = Boolean(
    searchNumber.trim() || searchSubject.trim() || searchDate.trim() || deptFilter
  );
  const hasAnySearch = Boolean(
    searchQuery.trim() ||
      hasBookFieldFilters ||
      searchTransferCode.trim() ||
      searchPhone.trim() ||
      searchStage.trim()
  );

  useEffect(() => {
    if (!showDatedIdFolders || userRole !== 'employee' || !hasExplicitIdSearch) {
      setSharedSearchIdDocs([]);
      setIsSearchingIdDocs(false);
      return;
    }

    let cancelled = false;
    setIsSearchingIdDocs(true);

    const timer = window.setTimeout(() => {
      const combinedQ = [searchQuery, searchNumber, searchSubject]
        .map((s) => s.trim())
        .filter(Boolean)
        .join(' ');
      const targetFolder =
        deptFilter ||
        (openDeptId && openDeptId !== '__orphan__' ? openDeptId : '') ||
        '';
      const targetDate = searchDate.trim() || openArchiveDateFolder || '';

      void AuthArchiveService.searchSharedArchive({
        q: combinedQ || undefined,
        folderId: targetFolder || undefined,
        dateFolder: targetDate || undefined,
        transferCode: searchTransferCode.trim() || undefined,
        phone: searchPhone.trim() || undefined,
        docStage: searchStage.trim() || undefined,
      })
        .then((docs) => {
          if (!cancelled) {
            setSharedSearchIdDocs(docs);
          }
        })
        .catch(() => {
          if (!cancelled) {
            setSharedSearchIdDocs([]);
          }
        })
        .finally(() => {
          if (!cancelled) {
            setIsSearchingIdDocs(false);
          }
        });
    }, 200);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    showDatedIdFolders,
    userRole,
    hasExplicitIdSearch,
    searchQuery,
    searchNumber,
    searchSubject,
    searchDate,
    searchTransferCode,
    searchPhone,
    searchStage,
    deptFilter,
    openDeptId,
    openArchiveDateFolder,
  ]);

  const clearAllFilters = () => {
    setSearchQuery('');
    setSearchNumber('');
    setSearchSubject('');
    setSearchDate('');
    setSearchTransferCode('');
    setSearchPhone('');
    setSearchStage('');
    setDeptFilter('');
  };

  const handleConfirmDeleteIdDoc = async () => {
    if (!deleteDocTarget) return;
    setIsDeletingDoc(true);
    setActionError('');
    try {
      await AuthArchiveService.deleteDocument(
        deleteDocTarget.docId,
        deleteDocReason.trim() || 'حذف من متصفح الأرشيف'
      );
      setDatedDocs((prev) => prev.filter((d) => d.docId !== deleteDocTarget.docId));
      setSharedSearchIdDocs((prev) => prev.filter((d) => d.docId !== deleteDocTarget.docId));
      if (previewIdDoc?.docId === deleteDocTarget.docId) {
        setPreviewIdDoc(null);
      }
      setDeleteDocTarget(null);
      setDeleteDocReason('');
      setPrintNotice('تم حذف المستند وتوثيق العملية في سجل التدقيق بنجاح.');
      setTimeout(() => setPrintNotice(''), 4000);
    } catch (err: any) {
      setActionError(err?.message || 'تعذر حذف المستند');
    } finally {
      setIsDeletingDoc(false);
    }
  };

  useEffect(() => {
    if (printPages.length === 0) return;

    const handleAfterPrint = () => {
      setPrintPages([]);
    };
    window.addEventListener('afterprint', handleAfterPrint);
    void triggerBrowserPrintWhenReady(printPages);

    return () => {
      window.removeEventListener('afterprint', handleAfterPrint);
    };
  }, [printPages]);

  const handlePrintBook = async (book: ArchivedBook) => {
    if (!canPrintExplorer) {
      setActionError('ليس لديك صلاحية طباعة الكتب المؤرشفة.');
      return;
    }
    if (!book.attachmentDataUrl) return;

    setPrintingBookId(book.id);
    setPrintNotice('');
    try {
      const isPdfAttachment =
        book.attachmentType === 'pdf' ||
        (book.attachmentDataUrl.startsWith('data:application/pdf') ||
          book.attachmentDataUrl.toLowerCase().endsWith('.pdf'));

      const images = isPdfAttachment
        ? await renderAllPdfPagesToImages(book.attachmentDataUrl)
        : book.attachmentPages && book.attachmentPages.length > 0
        ? book.attachmentPages
        : [book.attachmentDataUrl];

      if (images.length > 0) {
        const bridgeStatus = await ScannerBridgeService.checkBridgeStatus();
        if (bridgeStatus.connected && bridgeStatus.printers.length > 0) {
          setDialogPrintPages(images);
          setDialogPrintTitle(`كتاب رقم ${book.bookNumber}`);
          setIsPrintModalOpen(true);
          return;
        }

        setPrintPages(images);
      } else if (pdfIframeRef.current?.contentWindow) {
        pdfIframeRef.current.contentWindow.focus();
        pdfIframeRef.current.contentWindow.print();
      }
    } catch {
      if (pdfIframeRef.current?.contentWindow) {
        try {
          pdfIframeRef.current.contentWindow.focus();
          pdfIframeRef.current.contentWindow.print();
        } catch {
          window.print();
        }
      }
    } finally {
      setPrintingBookId(null);
    }
  };

  const currentDepartment =
    openDeptId && openDeptId !== '__orphan__'
      ? departments.find((d) => d.id === openDeptId) || null
      : null;

  // المسار الكامل للمجلد الحالي في الـ Breadcrumb
  const breadcrumbPath = currentDepartment
    ? getDepartmentPath(currentDepartment.id, departments)
    : [];

  // حساب الكتب غير المرتبطة بقسم موجود (إن وُجدت)
  const validDeptIds = new Set(departments.map((d) => d.id));
  const orphanBooks = archivedBooks.filter((b) => !validDeptIds.has(b.departmentId));

  const handleConfirmDeleteBook = async (id: string) => {
    if (!canDeleteBooks) {
      setActionError('ليس لديك صلاحية حذف الكتب المؤرشفة.');
      setConfirmDeleteBookId(null);
      return;
    }
    setActionError('');
    try {
      await ArchiveStorage.deleteArchivedBook(id);
      setConfirmDeleteBookId(null);
      onRefresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'تعذر حذف الكتاب.');
      setConfirmDeleteBookId(null);
    }
  };

  const handleAttachScanToBook = async (images: string[], pageCount: number) => {
    if (!canEditExplorer) {
      setActionError('ليس لديك صلاحية إرفاق صور أو تعديل الكتب.');
      return;
    }
    if (!scanningTargetBook || images.length === 0) return;
    setActionError('');
    try {
      const safeNum = (scanningTargetBook.bookNumber || scanningTargetBook.id).replace(
        /[\\/:*?"<>|]/g,
        '_'
      );
      const updatedBook: ArchivedBook = {
        ...scanningTargetBook,
        attachmentType: 'image',
        attachmentDataUrl: images[0],
        attachmentPages: images.length > 1 ? images : undefined,
        attachmentFileName: `كتاب_${safeNum}.jpg`,
        pageCount,
      };
      await ArchiveStorage.addArchivedBook(updatedBook);
      setPrintNotice(
        `تم حفظ (${pageCount}) صورة ممسوحة من السكنر في الأرشيف المركزي للكتاب رقم (${updatedBook.bookNumber}).`
      );
      setTimeout(() => setPrintNotice(''), 5000);
      setScanningTargetBook(null);
      onRefresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'تعذر ربط الصورة بالكتاب.');
    }
  };

  const handleCreateQuickSubFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageFolders || !quickSubName.trim()) return;
    setActionError('');
    const parentId = openDeptId && openDeptId !== '__orphan__' ? openDeptId : null;
    const targetOrgId = parentId
      ? departments.find((d) => d.id === parentId)?.orgDepartmentId || null
      : selectedOrgId && selectedOrgId !== '__other__'
      ? selectedOrgId
      : quickOrgDeptId || orgDepartments[0]?.id || null;
    try {
      await ArchiveStorage.addDepartment(quickSubName.trim(), parentId, 'books', targetOrgId);
      setQuickSubName('');
      setShowQuickSubForm(false);
      if (!parentId && targetOrgId) {
        setSelectedOrgId(targetOrgId);
      }
      onRefresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'تعذر إنشاء المجلد.');
    }
  };

  // دالة تطبيع النصوص للبحث الآمن (تمنع الانهيار عند وجود حقول فارغة وتوحد الهمزات والتاء المربوطة)
  const normalizeForSearch = (value: unknown): string =>
    String(value ?? '')
      .trim()
      .toLowerCase()
      .replace(/[أإآ]/g, 'ا')
      .replace(/ة/g, 'ه')
      .replace(/ى/g, 'ي');

  const selectedDeptScope = deptFilter
    ? new Set(getDescendantDeptIds(deptFilter, departments))
    : null;

  // دالة مطابقة الكتاب مع حقول البحث (رقم الكتاب، الموضوع/الجهة، تاريخ الكتاب، المجلد، والبحث العام)
  const matchesBookFilters = (book: ArchivedBook) => {
    const q = normalizeForSearch(searchQuery);
    const numQ = normalizeForSearch(searchNumber);
    const subjQ = normalizeForSearch(searchSubject);
    const dateQ = searchDate.trim();

    if (selectedDeptScope && !selectedDeptScope.has(book.departmentId)) {
      return false;
    }
    if (numQ && !normalizeForSearch(book.bookNumber).includes(numQ)) {
      return false;
    }
    if (
      subjQ &&
      !normalizeForSearch(book.bookSubject).includes(subjQ) &&
      !normalizeForSearch(book.issuingAuthority).includes(subjQ) &&
      !normalizeForSearch(book.issuingDepartment).includes(subjQ)
    ) {
      return false;
    }
    if (dateQ && String(book.bookDate ?? '') !== dateQ) {
      return false;
    }
    if (q) {
      const matchesGeneral =
        normalizeForSearch(book.bookNumber).includes(q) ||
        normalizeForSearch(book.bookSubject).includes(q) ||
        normalizeForSearch(book.issuingAuthority).includes(q) ||
        normalizeForSearch(book.issuingDepartment).includes(q) ||
        String(book.bookDate ?? '').includes(q) ||
        normalizeForSearch(book.departmentName).includes(q);
      if (!matchesGeneral) return false;
    }
    return true;
  };

  // المجلدات الفرعية في المستوى المفتوح حالياً (إما الجذر أو داخل قسم معين)
  const normalizedQuery = normalizeForSearch(searchQuery);
  const childFoldersAtCurrentLevel =
    openDeptId === '__orphan__'
      ? []
      : getChildDepartments(openDeptId, departments).filter((dept) => {
          if (deptFilter) {
            const deptDescendants = getDescendantDeptIds(dept.id, departments);
            if (
              dept.id !== deptFilter &&
              !deptDescendants.includes(deptFilter) &&
              !selectedDeptScope?.has(dept.id)
            ) {
              return false;
            }
          }
          if (normalizedQuery && !normalizeForSearch(dept.name).includes(normalizedQuery)) {
            return false;
          }
          return true;
        });

  // دالة مساعدة لحساب إجمالي المجلدات الفرعية والكتب وملفات الهويات المؤرخة داخل أي مجلد
  const getFolderStats = (deptId: string) => {
    const subCount = getChildDepartments(deptId, departments).length;
    const allIds = new Set(getDescendantDeptIds(deptId, departments));
    const totalBooks = archivedBooks.filter((b) => allIds.has(b.departmentId)).length;
    const idDocsInScope = showDatedIdFolders
      ? datedDocs.filter((d) => allIds.has(d.fileType))
      : [];
    const totalIdDocs = idDocsInScope.length;
    const idDateSet = new Set(idDocsInScope.map((d) => d.dateFolder));
    if (showDatedIdFolders && userRole === 'employee') {
      for (const df of sharedDatedFolders) {
        if (allIds.has(df.folderId) && df.dateFolder) {
          idDateSet.add(df.dateFolder);
        }
      }
    }
    const idDateFoldersCount = idDateSet.size;
    return { subCount, totalBooks, totalIdDocs, idDateFoldersCount };
  };

  const formatFolderSubtitle = (stats: {
    subCount: number;
    totalBooks: number;
    totalIdDocs: number;
    idDateFoldersCount: number;
  }) => {
    const parts: string[] = [];
    if (stats.subCount > 0) {
      parts.push(stats.subCount === 1 ? 'مجلد فرعي واحد' : `${stats.subCount} مجلد فرعي`);
    }
    if (stats.totalBooks > 0) {
      parts.push(
        stats.totalBooks === 1
          ? 'كتاب واحد'
          : stats.totalBooks === 2
          ? 'كتابان'
          : `${stats.totalBooks} كتب`
      );
    }
    if (stats.idDateFoldersCount > 0) {
      parts.push(
        `${stats.idDateFoldersCount} مؤرخ (${stats.totalIdDocs === 1 ? 'هوية' : `${stats.totalIdDocs} هويات`})`
      );
    }
    return parts.length > 0 ? parts.join(' · ') : 'مجلد فارغ';
  };

  // الكتب المحفوظة داخل المجلد المفتوح (وعند البحث داخل المجلد، يشمل الأقسام الفرعية التابعة له أيضاً)
  const booksInOpenFolder = openDeptId
    ? archivedBooks.filter((book) => {
        if (openDeptId === '__orphan__') {
          if (validDeptIds.has(book.departmentId)) return false;
        } else if (hasAnySearch) {
          const scopeIds = new Set(getDescendantDeptIds(openDeptId, departments));
          if (!scopeIds.has(book.departmentId)) return false;
        } else {
          if (book.departmentId !== openDeptId) return false;
        }
        return matchesBookFilters(book);
      })
    : [];

  // نتائج البحث الشامل في الكتب من شاشة المجلدات الرئيسية
  const globalMatchingBooks =
    !openDeptId && !openArchiveDateFolder && hasAnySearch
      ? archivedBooks.filter((book) => matchesBookFilters(book))
      : [];

  const getIdDocFolderLabel = (doc: IdArchiveDocument): string => {
    if (doc.folderName) return doc.folderName;
    const matched = departments.find((d) => d.id === doc.fileType);
    if (matched) return matched.name;
    if (doc.fileType === 'transfers') return 'الحوالات';
    if (doc.fileType === 'travelers') return 'المسافرين';
    return doc.fileType || 'مجلد';
  };

  const getIdDocBadgeClasses = (fileType: string): string => {
    if (fileType === 'transfers') return 'bg-amber-500/20 text-amber-300';
    if (fileType === 'travelers') return 'bg-[#1b3a4b] text-amber-200 border border-amber-400/30';
    return 'bg-emerald-500/20 text-emerald-300';
  };

  const matchesIdDocFilters = (doc: IdArchiveDocument): boolean => {
    if (selectedDeptScope && !selectedDeptScope.has(doc.fileType)) return false;
    if (searchDate.trim() && doc.dateFolder !== searchDate.trim()) return false;

    const txCodeQ = normalizeForSearch(searchTransferCode);
    if (txCodeQ && !normalizeForSearch(doc.transferCode).includes(txCodeQ)) {
      return false;
    }

    const phoneQ = normalizeForSearch(searchPhone);
    if (phoneQ && !normalizeForSearch(doc.phone).includes(phoneQ)) {
      return false;
    }

    if (searchStage.trim() && (doc.transferStage || '') !== searchStage.trim()) {
      return false;
    }

    const numQ = normalizeForSearch(searchNumber);
    if (
      numQ &&
      !normalizeForSearch(doc.idNumber).includes(numQ) &&
      !normalizeForSearch(doc.docId).includes(numQ) &&
      !normalizeForSearch(doc.transferCode).includes(numQ)
    ) {
      return false;
    }

    const subjQ = normalizeForSearch(searchSubject);
    if (
      subjQ &&
      !normalizeForSearch(doc.fullName).includes(subjQ) &&
      !normalizeForSearch(doc.clientName).includes(subjQ) &&
      !normalizeForSearch(doc.documentLabel).includes(subjQ) &&
      !normalizeForSearch(doc.scannedByName).includes(subjQ)
    ) {
      return false;
    }

    if (normalizedQuery) {
      const hit =
        normalizeForSearch(doc.idNumber).includes(normalizedQuery) ||
        normalizeForSearch(doc.fullName).includes(normalizedQuery) ||
        normalizeForSearch(doc.clientName).includes(normalizedQuery) ||
        normalizeForSearch(doc.transferCode).includes(normalizedQuery) ||
        normalizeForSearch(doc.phone).includes(normalizedQuery) ||
        normalizeForSearch(doc.nationality).includes(normalizedQuery) ||
        normalizeForSearch(doc.documentLabel).includes(normalizedQuery) ||
        normalizeForSearch(doc.docId).includes(normalizedQuery) ||
        normalizeForSearch(doc.scannedByName).includes(normalizedQuery) ||
        normalizeForSearch(getIdDocFolderLabel(doc)).includes(normalizedQuery) ||
        normalizeForSearch(doc.dateFolder).includes(normalizedQuery) ||
        normalizeForSearch(doc.fileName || doc.pdfFilename).includes(normalizedQuery);
      if (!hit) return false;
    }

    return true;
  };

  // مجلدات التاريخ الموجودة داخل المجلد المفتوح حالياً (مثل الحوالات -> 2026-11-17)
  const datedFoldersInOpenDept: Array<{ dateFolder: string; totalCount: number }> =
    showDatedIdFolders && openDeptId && openDeptId !== '__orphan__'
      ? (() => {
          const grouped = new Map<string, number>();
          if (userRole === 'employee' && !searchNumber.trim() && !searchSubject.trim()) {
            for (const df of sharedDatedFolders) {
              if (df.folderId !== openDeptId || !df.dateFolder) continue;
              if (searchDate.trim() && df.dateFolder !== searchDate.trim()) continue;
              if (normalizedQuery && !normalizeForSearch(df.dateFolder).includes(normalizedQuery)) {
                continue;
              }
              if (!grouped.has(df.dateFolder)) {
                grouped.set(df.dateFolder, 0);
              }
            }
          }
          for (const d of datedDocs) {
            if (d.fileType !== openDeptId) continue;
            if (selectedDeptScope && !selectedDeptScope.has(d.fileType)) continue;
            if (searchDate.trim() && d.dateFolder !== searchDate.trim()) continue;
            if (
              normalizedQuery &&
              !normalizeForSearch(d.dateFolder).includes(normalizedQuery) &&
              !matchesIdDocFilters(d)
            ) {
              continue;
            }
            if ((searchNumber.trim() || searchSubject.trim()) && !matchesIdDocFilters(d)) {
              continue;
            }
            grouped.set(d.dateFolder, (grouped.get(d.dateFolder) || 0) + 1);
          }
          return Array.from(grouped.entries())
            .sort((a, b) => b[0].localeCompare(a[0]))
            .map(([dateFolder, totalCount]) => ({ dateFolder, totalCount }));
        })()
      : [];

  // تصفية مجلدات سكنر الموظفين المؤرخة فقط للوثائق غير المصنفة بمجلد موجود (احتياطي فقط)
  const orphanDatedFolders =
    showDatedIdFolders && !openDeptId && !deptFilter
      ? (() => {
          const grouped = new Map<string, number>();
          if (userRole === 'employee') {
            for (const df of sharedDatedFolders) {
              if (validDeptIds.has(df.folderId) || !df.dateFolder) continue;
              if (searchDate.trim() && df.dateFolder !== searchDate.trim()) continue;
              if (!grouped.has(df.dateFolder)) grouped.set(df.dateFolder, 0);
            }
          }
          for (const d of datedDocs) {
            if (validDeptIds.has(d.fileType)) continue;
            if (searchDate.trim() && d.dateFolder !== searchDate.trim()) continue;
            grouped.set(d.dateFolder, (grouped.get(d.dateFolder) || 0) + 1);
          }
          return Array.from(grouped.entries())
            .sort((a, b) => b[0].localeCompare(a[0]))
            .map(([dateFolder, totalCount]) => ({ dateFolder, totalCount }));
        })()
      : [];

  const idSearchSource =
    userRole === 'employee' && hasExplicitIdSearch ? sharedSearchIdDocs : datedDocs;

  // وثائق الهويات داخل مجلد التاريخ المفتوح حالياً (في التصفح العادي: وثائق الموظف فقط، وعند البحث: تشمل بقية الموظفين ضمن المجلدات المفعّلة)
  const scopedDatedDocsForOpenDate = openArchiveDateFolder
    ? idSearchSource.filter((doc) => {
        if (doc.dateFolder !== openArchiveDateFolder) return false;
        if (openDeptId && openDeptId !== '__orphan__' && doc.fileType !== openDeptId) {
          return false;
        }
        return true;
      })
    : [];

  const openDateFolderFilterOptions: Array<{ id: string; name: string }> = openArchiveDateFolder
    ? Array.from(
        new Map<string, string>(
          scopedDatedDocsForOpenDate.map((d) => [d.fileType, getIdDocFolderLabel(d)])
        ).entries()
      ).map(([id, name]) => ({ id, name }))
    : [];

  const idDocsInOpenDateFolder = openArchiveDateFolder
    ? scopedDatedDocsForOpenDate.filter((doc) => {
        if (archiveFileFilter && doc.fileType !== archiveFileFilter) return false;
        return matchesIdDocFilters(doc);
      })
    : [];

  // مطابقة وثائق الهويات عند البحث داخل مجلد مفتوح
  const openFolderMatchingIdDocs =
    showDatedIdFolders && openDeptId && openDeptId !== '__orphan__' && hasAnySearch
      ? (() => {
          const scopeIds = new Set(getDescendantDeptIds(openDeptId, departments));
          return idSearchSource.filter(
            (doc) => scopeIds.has(doc.fileType) && matchesIdDocFilters(doc)
          );
        })()
      : [];

  // مطابقة وثائق الهويات عند البحث الشامل من شاشة الجذر أو شاشة القسم
  const globalMatchingIdDocs =
    showDatedIdFolders && !openDeptId && !openArchiveDateFolder && hasAnySearch
      ? idSearchSource.filter((doc) => matchesIdDocFilters(doc))
      : [];

  const validOrgIdsSet = new Set(orgDepartments.map((o) => o.id));
  const rootFoldersList = getChildDepartments(null, departments);
  const unassignedRootCount = rootFoldersList.filter((d) => {
    const oid = getOrgDepartmentIdForFolder(d, departments);
    return !oid || !validOrgIdsSet.has(oid);
  }).length;
  const hasOtherTab =
    unassignedRootCount > 0 ||
    orphanBooks.length > 0 ||
    orphanDatedFolders.length > 0;

  useEffect(() => {
    if (
      selectedOrgId &&
      selectedOrgId !== '__other__' &&
      selectedOrgId !== '__search_all__' &&
      !validOrgIdsSet.has(selectedOrgId)
    ) {
      setSelectedOrgId(null);
    }
    if (selectedOrgId === '__other__' && orgDepartments.length > 0 && !hasOtherTab) {
      setSelectedOrgId(null);
    }
  }, [orgDepartments, hasOtherTab, selectedOrgId]);

  const activeOrgObj =
    selectedOrgId && selectedOrgId !== '__other__' && selectedOrgId !== '__search_all__'
      ? orgDepartments.find((o) => o.id === selectedOrgId) || null
      : null;

  const showTopOrgOptions =
    orgDepartments.length > 0 &&
    !selectedOrgId &&
    !openDeptId &&
    !openArchiveDateFolder;

  const topOrgCbRef = useRef(onTopOrgViewChange);
  topOrgCbRef.current = onTopOrgViewChange;

  useEffect(() => {
    topOrgCbRef.current?.(showTopOrgOptions);
  }, [showTopOrgOptions]);

  useEffect(() => {
    return () => {
      topOrgCbRef.current?.(false);
    };
  }, []);

  const showBackButton = Boolean(openDeptId || openArchiveDateFolder || selectedOrgId);

  const stepBackInsideExplorer = (): boolean => {
    if (openArchiveDateFolder) {
      setOpenArchiveDateFolder(null);
      setArchiveFileFilter('');
      setSearchQuery('');
      return true;
    }
    if (openDeptId) {
      const parentUp =
        currentDepartment?.parentId && validDeptIds.has(currentDepartment.parentId)
          ? currentDepartment.parentId
          : null;
      setOpenDeptId(parentUp);
      setSearchQuery('');
      setShowQuickSubForm(false);
      return true;
    }
    if (selectedOrgId) {
      setSelectedOrgId(null);
      setSearchQuery('');
      setShowQuickSubForm(false);
      return true;
    }
    return false;
  };

  const stepBackRef = useRef(stepBackInsideExplorer);
  stepBackRef.current = stepBackInsideExplorer;

  useEffect(() => {
    if (!backHandlerRef) return;
    backHandlerRef.current = () => stepBackRef.current();
    return () => {
      if (backHandlerRef) {
        backHandlerRef.current = null;
      }
    };
  }, [backHandlerRef]);

  return (
    <div
      className={
        showTopOrgOptions
          ? 'flex-1 flex flex-col text-right print:block'
          : 'space-y-4 w-full flex-1 text-right print:max-w-none print:space-y-0'
      }
    >
      {/* نافذة مستعرض الملفات */}
      <div
        className={
          showTopOrgOptions
            ? 'no-print flex-1 flex flex-col'
            : 'fin-window explorer-home-theme no-print rounded-2xl border border-[#adb9c2] shadow-2xl overflow-visible text-[#071115]'
        }
      >
        {/* شريط العنوان والمسار والفلاتر: يظهر عند الدخول إلى قسم أو مجلد فقط */}
        {!showTopOrgOptions && (
        <div className="fin-window-header p-4 rounded-t-2xl space-y-3">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0 flex-wrap">
              {showBackButton || onNavigateBack ? (
                <button
                  type="button"
                  onClick={() => {
                    if (!stepBackInsideExplorer()) {
                      onNavigateBack?.();
                    }
                  }}
                  className="fin-btn-dark px-3 py-2 rounded-xl border border-white/20 text-white text-xs font-bold transition flex items-center gap-1.5 shrink-0 cursor-pointer"
                  title={showBackButton ? 'رجوع للمستوى السابق' : 'رجوع للصفحة السابقة'}
                >
                  <ArrowRight className="w-4 h-4 text-[#2ee6d5]" />
                  <span className="text-white">رجوع</span>
                </button>
              ) : null}

              {/* شريط المسار (Breadcrumb) */}
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-200 bg-[#0a121e] border border-slate-800 px-3.5 py-2 rounded-xl min-w-0 flex-1 md:flex-initial overflow-x-auto">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedOrgId(null);
                    setOpenDeptId(null);
                    setOpenArchiveDateFolder(null);
                    setArchiveFileFilter('');
                    clearAllFilters();
                    setShowQuickSubForm(false);
                  }}
                  className={`whitespace-nowrap transition ${
                    selectedOrgId || openDeptId || openArchiveDateFolder
                      ? 'text-slate-400 hover:text-amber-400'
                      : 'text-amber-400'
                  }`}
                >
                  السجل
                </button>

                {(activeOrgObj || selectedOrgId === '__other__') && !openArchiveDateFolder && (
                  <>
                    <span className="text-slate-600 select-none">/</span>
                    <button
                      type="button"
                      onClick={() => {
                        setOpenDeptId(null);
                        setOpenArchiveDateFolder(null);
                        setArchiveFileFilter('');
                        clearAllFilters();
                        setShowQuickSubForm(false);
                      }}
                      className={`whitespace-nowrap transition ${
                        openDeptId ? 'text-slate-400 hover:text-amber-300' : 'text-amber-300'
                      }`}
                    >
                      {activeOrgObj ? activeOrgObj.name : 'مجلدات غير مصنفة'}
                    </button>
                  </>
                )}

                {openArchiveDateFolder ? (
                  <>
                    {breadcrumbPath.map((node) => (
                      <React.Fragment key={node.id}>
                        <span className="text-slate-600 select-none">/</span>
                        <button
                          type="button"
                          onClick={() => {
                            setOpenDeptId(node.id);
                            setOpenArchiveDateFolder(null);
                            setArchiveFileFilter('');
                            setSearchQuery('');
                            setShowQuickSubForm(false);
                          }}
                          className="whitespace-nowrap transition text-slate-400 hover:text-amber-300"
                        >
                          {node.name}
                        </button>
                      </React.Fragment>
                    ))}
                    <span className="text-slate-600 select-none">/</span>
                    <span className="text-amber-400 font-mono whitespace-nowrap">
                      {openArchiveDateFolder}
                    </span>
                  </>
                ) : openDeptId === '__orphan__' ? (
                  <>
                    <span className="text-slate-600 select-none">/</span>
                    <span className="text-amber-400 whitespace-nowrap">مجلدات غير مصنفة</span>
                  </>
                ) : (
                  breadcrumbPath.map((node, idx) => {
                    const isLast = idx === breadcrumbPath.length - 1;
                    return (
                      <React.Fragment key={node.id}>
                        <span className="text-slate-600 select-none">/</span>
                        <button
                          type="button"
                          onClick={() => {
                            setOpenDeptId(node.id);
                            setSearchQuery('');
                            setShowQuickSubForm(false);
                          }}
                          className={`whitespace-nowrap transition ${
                            isLast ? 'text-amber-400' : 'text-slate-400 hover:text-amber-300'
                          }`}
                        >
                          {node.name}
                        </button>
                      </React.Fragment>
                    );
                  })
                )}
              </div>

              <div className="hidden sm:flex items-center gap-2 text-xs text-slate-400 tabular-nums whitespace-nowrap">
                {openArchiveDateFolder ? (
                  <span>{idDocsInOpenDateFolder.length} وثيقة</span>
                ) : openDeptId ? (
                  <>
                    {childFoldersAtCurrentLevel.length > 0 && (
                      <>
                        <span>{childFoldersAtCurrentLevel.length} مجلد فرعي</span>
                        <span aria-hidden="true">·</span>
                      </>
                    )}
                    {datedFoldersInOpenDept.length > 0 && (
                      <>
                        <span>{datedFoldersInOpenDept.length} مجلد مؤرخ</span>
                        <span aria-hidden="true">·</span>
                      </>
                    )}
                    <span>{booksInOpenFolder.length} كتاب</span>
                  </>
                ) : (
                  <>
                    {orgDepartments.length > 0 && !selectedOrgId && (
                      <>
                        <span>{orgDepartments.length} قسم</span>
                        <span aria-hidden="true">·</span>
                      </>
                    )}
                    <span>{departments.length} مجلد</span>
                    <span aria-hidden="true">·</span>
                    <span>{archivedBooks.length} كتاب</span>
                    {showDatedIdFolders && datedDocs.length > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{datedDocs.length} وثيقة</span>
                      </>
                    )}
                  </>
                )}
              </div>
            </div>

            {/* مربع البحث وأزرار الإجراءات */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 sm:w-56">
                <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={
                    openArchiveDateFolder
                      ? 'بحث بالاسم أو الموظف أو DOC-...'
                      : openDeptId
                      ? 'بحث عن مجلد فرعي أو كتاب...'
                      : 'بحث عن قسم أو مجلد أو كتاب...'
                  }
                  className="w-full pr-9 pl-3 py-2 rounded-xl bg-[#0a121e] border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-500"
                />
              </div>

              <button
                type="button"
                onClick={() => {
                  onRefresh();
                  void loadDatedArchive();
                }}
                className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-amber-300 font-bold text-xs transition flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>تحديث</span>
              </button>

              {canManageFolders &&
                !openArchiveDateFolder &&
                openDeptId !== '__orphan__' &&
                selectedOrgId !== '__other__' && (
                  <button
                    type="button"
                    onClick={() => {
                      if (!openDeptId && activeOrgObj) {
                        setQuickOrgDeptId(activeOrgObj.id);
                      }
                      setShowQuickSubForm((v) => !v);
                    }}
                    className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-amber-300 font-bold text-xs transition flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <FolderPlus className="w-3.5 h-3.5" />
                    <span>{openDeptId ? 'إضافة مجلد فرعي' : 'إضافة مجلد'}</span>
                  </button>
                )}

              {!openArchiveDateFolder && openDeptId && openDeptId !== '__orphan__' && (
                <button
                  type="button"
                  onClick={() => onNavigateToArchive(openDeptId)}
                  className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs transition flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>أرشفة كتاب هنا</span>
                </button>
              )}
            </div>
          </div>

          {/* شريط البحث المتخصص: فلاتر السجل الموحد (الرقم · الموضوع/الاسم · التاريخ · المجلد · مسح) */}
          <div className="p-3 rounded-xl bg-[#0a121e] border border-slate-800 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5 items-end">
            <div className="lg:col-span-3">
              <label className="block text-[11px] font-bold text-slate-300 mb-1">
                {openArchiveDateFolder ? 'بحث برقم الهوية:' : 'بحث برقم الكتاب أو الهوية:'}
              </label>
              <input
                type="text"
                value={searchNumber}
                onChange={(e) => setSearchNumber(e.target.value)}
                placeholder={
                  openArchiveDateFolder
                    ? 'مثال: 99412830 أو DOC-...'
                    : 'مثال: 1526 أو 99412830...'
                }
                className="w-full px-3 py-1.5 rounded-lg bg-[#142238] border border-slate-700 text-xs text-white placeholder-slate-500 font-mono focus:outline-none focus:border-amber-500"
              />
            </div>

            <div className="lg:col-span-4">
              <label className="block text-[11px] font-bold text-slate-300 mb-1">
                {openArchiveDateFolder
                  ? 'بحث بالاسم الثلاثي أو الموظف:'
                  : 'بحث في الموضوع أو الاسم الثلاثي:'}
              </label>
              <input
                type="text"
                value={searchSubject}
                onChange={(e) => setSearchSubject(e.target.value)}
                placeholder={
                  openArchiveDateFolder
                    ? 'اكتب الاسم الثلاثي أو اسم الموظف...'
                    : 'اكتب كلمة من الموضوع أو الاسم الثلاثي...'
                }
                className="w-full px-3 py-1.5 rounded-lg bg-[#142238] border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-500"
              />
            </div>

            <div className="lg:col-span-2">
              <label className="block text-[11px] font-bold text-slate-300 mb-1">
                بحث بالتاريخ:
              </label>
              <input
                type="date"
                value={searchDate}
                onChange={(e) => setSearchDate(e.target.value)}
                className="w-full px-3 py-1.5 rounded-lg bg-[#142238] border border-slate-700 text-xs text-white font-mono [color-scheme:dark] focus:outline-none focus:border-amber-500"
              />
            </div>

            <div className="lg:col-span-2">
              <label className="block text-[11px] font-bold text-slate-300 mb-1">
                المجلد:
              </label>
              <SearchableFolderDropdown
                includeAllOption
                allOptionLabel="الكل"
                variant="explorer"
                value={deptFilter}
                onChange={(val) => {
                  setDeptFilter(val);
                  if (val) {
                    const targetDeptObj = departments.find((d) => d.id === val);
                    const targetOrg = targetDeptObj
                      ? getOrgDepartmentIdForFolder(targetDeptObj, departments)
                      : null;
                    setSelectedOrgId(
                      targetOrg && orgDepartments.some((o) => o.id === targetOrg)
                        ? targetOrg
                        : orgDepartments.length > 0
                        ? '__other__'
                        : null
                    );
                  }
                  if (val && openDeptId && openDeptId !== '__orphan__') {
                    const insideCurrent = getDescendantDeptIds(openDeptId, departments).includes(val);
                    if (!insideCurrent) {
                      setOpenDeptId(null);
                      setOpenArchiveDateFolder(null);
                    }
                  }
                }}
                departments={departments}
                orgDepartments={orgDepartments}
              />
            </div>

            <div className="lg:col-span-1 flex items-end">
              {hasAnySearch ? (
                <button
                  type="button"
                  onClick={clearAllFilters}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-rose-600 text-slate-200 hover:text-white text-[11px] font-bold transition whitespace-nowrap"
                  title="مسح حقول البحث"
                >
                  مسح
                </button>
              ) : (
                <div className="hidden lg:flex w-full py-1.5 items-center justify-center text-[11px] text-slate-500">
                  <Search className="w-3.5 h-3.5" />
                </div>
              )}
            </div>

            {/* فلاتر البحث المتقدمة للحوالات والعملاء */}
            <div className="lg:col-span-4">
              <label className="block text-[11px] font-bold text-amber-300/90 mb-1">
                بحث برقم الحوالة (MTCN / Code):
              </label>
              <input
                type="text"
                value={searchTransferCode}
                onChange={(e) => setSearchTransferCode(e.target.value)}
                placeholder="مثال: SL-849-201"
                className="w-full px-3 py-1.5 rounded-lg bg-[#142238] border border-slate-700 text-xs text-white placeholder-slate-500 font-mono focus:outline-none focus:border-amber-500"
              />
            </div>

            <div className="lg:col-span-4">
              <label className="block text-[11px] font-bold text-amber-300/90 mb-1">
                بحث برقم الهاتف:
              </label>
              <input
                type="text"
                value={searchPhone}
                onChange={(e) => setSearchPhone(e.target.value)}
                placeholder="07xxxxxxxxx"
                className="w-full px-3 py-1.5 rounded-lg bg-[#142238] border border-slate-700 text-xs text-white placeholder-slate-500 font-mono focus:outline-none focus:border-amber-500"
              />
            </div>

            <div className="lg:col-span-4">
              <label className="block text-[11px] font-bold text-amber-300/90 mb-1">
                نوع المستند / المرحلة:
              </label>
              <select
                value={searchStage}
                onChange={(e) => setSearchStage(e.target.value)}
                className="w-full px-3 py-1.5 rounded-lg bg-[#142238] border border-slate-700 text-xs text-white focus:outline-none focus:border-amber-500"
              >
                <option value="">الكل (جميع الوثائق)</option>
                <option value="sender_id">هوية المرسل</option>
                <option value="recipient_id">هوية المستلم</option>
                <option value="issue_doc">مستند إصدار حوالة</option>
                <option value="payout_doc">مستند تسليم حوالة</option>
                <option value="receipt">سند / وصل حوالة</option>
                <option value="client_personal">مستند عميل</option>
              </select>
            </div>
          </div>

          {/* نموذج إضافة مجلد / مجلد فرعي سريع داخل المستعرض */}
          {canManageFolders && showQuickSubForm && (
            <form
              onSubmit={handleCreateQuickSubFolder}
              className="p-3 rounded-xl bg-[#0a121e] border border-amber-500/40 flex flex-col sm:flex-row items-stretch sm:items-center gap-2"
            >
              {!openDeptId && orgDepartments.length > 0 && (
                <select
                  value={quickOrgDeptId}
                  onChange={(e) => setQuickOrgDeptId(e.target.value)}
                  className="px-3 py-2 rounded-lg bg-[#142238] border border-slate-700 text-xs text-white focus:outline-none focus:border-amber-500 sm:w-48"
                >
                  {orgDepartments.map((o) => (
                    <option key={o.id} value={o.id}>
                      القسم: {o.name}
                    </option>
                  ))}
                </select>
              )}
              <input
                type="text"
                autoFocus
                value={quickSubName}
                onChange={(e) => setQuickSubName(e.target.value)}
                placeholder={
                  currentDepartment
                    ? `اسم المجلد الفرعي الجديد داخل "${currentDepartment.name}" (مثال: صادر، وارد، اعمامات)...`
                    : 'اسم المجلد الجديد...'
                }
                className="flex-1 px-3 py-2 rounded-lg bg-[#142238] border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-500"
              />
              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs transition"
                >
                  إنشاء المجلد
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowQuickSubForm(false);
                    setQuickSubName('');
                  }}
                  className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold transition"
                >
                  إلغاء
                </button>
              </div>
            </form>
          )}

          {actionError && (
            <div className="mt-3 p-2.5 rounded-xl bg-rose-950/50 border border-rose-500/40 text-rose-200 text-xs flex items-center justify-between gap-2">
              <span>{actionError}</span>
              <button
                type="button"
                onClick={() => setActionError('')}
                className="text-rose-300 hover:text-white font-bold"
              >
                إغلاق
              </button>
            </div>
          )}

          {printNotice && (
            <div className="mt-3 p-2.5 rounded-xl bg-emerald-950/50 border border-emerald-500/40 text-emerald-300 text-xs flex items-center gap-2">
              <Printer className="w-4 h-4 shrink-0" />
              <span>{printNotice}</span>
            </div>
          )}
        </div>
        )}

        {/* المحتوى: مجلدات السكنر المؤرخة المفتوحة / أوبشنات الأقسام / المجلدات الصفراء */}
        {openArchiveDateFolder ? (
          <div className="h-[500px] overflow-y-auto pl-[32px] -ml-[1px] rounded-b-2xl">
            <div className="px-6 py-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-800">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setArchiveFileFilter('')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                    archiveFileFilter === ''
                      ? 'bg-amber-500 text-slate-950'
                      : 'bg-[#0a121e] text-slate-300 border border-slate-700 hover:border-slate-500'
                  }`}
                >
                  الكل
                </button>
                {openDateFolderFilterOptions.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setArchiveFileFilter(opt.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                      archiveFileFilter === opt.id
                        ? 'bg-amber-500 text-slate-950'
                        : 'bg-[#0a121e] text-slate-300 border border-slate-700 hover:border-slate-500'
                    }`}
                  >
                    {opt.name}
                  </button>
                ))}
              </div>
              <span className="text-[11px] font-mono text-slate-400">
                {openDeptId
                  ? `Archive/${openDeptId}/${openArchiveDateFolder}/`
                  : `Archive/${openArchiveDateFolder}/`}
              </span>
            </div>

            {idDocsInOpenDateFolder.length === 0 ? (
              <div className="py-16 text-center text-xs text-slate-400">
                لا توجد صور هويات مطابقة داخل هذا المجلد المؤرخ.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-right text-xs">
                  <thead className="bg-[#0a121e] text-slate-400 border-b border-slate-800">
                    <tr>
                      <th className="py-3 px-4">رقم الهوية</th>
                      <th className="py-3 px-4">الاسم الثلاثي</th>
                      <th className="py-3 px-4">المجلد</th>
                      <th className="py-3 px-4">الموظف</th>
                      <th className="py-3 px-4">وقت السحب</th>
                      <th className="py-3 px-4 text-center">معاينة الصورة وطباعة</th>
                      <th className="py-3 px-4 text-center">تنزيل</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/80 text-slate-200">
                    {idDocsInOpenDateFolder.map((doc) => (
                      <tr key={doc.docId} className="hover:bg-slate-800/40 transition">
                        <td className="py-3 px-4 font-mono tabular-nums font-bold text-amber-400 whitespace-nowrap">
                          <div>{doc.idNumber || doc.docId}</div>
                          {doc.transferCode && (
                            <div className="text-[10px] text-amber-300 font-mono">حوالة: {doc.transferCode}</div>
                          )}
                        </td>
                        <td className="py-3 px-4 font-bold text-slate-100 max-w-[230px] truncate">
                          <div>{doc.fullName || doc.documentLabel || '—'}</div>
                          {doc.transferStage && (
                            <div className="text-[10px] text-emerald-300 font-normal">
                              {DOC_STAGE_LABELS[doc.transferStage] || doc.transferStage}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span
                            className={`px-2 py-0.5 rounded text-[11px] font-bold ${getIdDocBadgeClasses(
                              doc.fileType
                            )}`}
                          >
                            {getIdDocFolderLabel(doc)}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-slate-300 whitespace-nowrap">
                          {doc.scannedByName}
                        </td>
                        <td className="py-3 px-4 font-mono tabular-nums text-slate-400 whitespace-nowrap">
                          {new Date(doc.scannedAt).toLocaleTimeString('ar-IQ')}
                        </td>
                        <td className="py-3 px-4 text-center whitespace-nowrap">
                          <div className="inline-flex items-center justify-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => void handleOpenIdDoc(doc)}
                              className="px-3 py-1.5 rounded-lg bg-[#1b3a4b] hover:bg-[#142238] text-amber-200 border border-amber-400/40 text-[11px] font-bold transition inline-flex items-center gap-1.5"
                            >
                              <Eye className="w-3.5 h-3.5 text-amber-300" />
                              <span>معاينة</span>
                            </button>
                            {canPrintExplorer && (
                              <button
                                type="button"
                                onClick={() => void handlePrintIdDoc(doc)}
                                className="px-2.5 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 text-[11px] font-bold transition inline-flex items-center gap-1"
                                title="طباعة الصورة مباشرة"
                              >
                                <Printer className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {canDeleteSensitiveDocs && (
                              <button
                                type="button"
                                onClick={() => {
                                  setDeleteDocTarget(doc);
                                  setDeleteDocReason('');
                                }}
                                className="px-2 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/35 text-rose-300 border border-rose-500/40 text-[11px] font-bold transition inline-flex items-center"
                                title="حذف المستند"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-center whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() =>
                              void AuthArchiveService.downloadDocument(
                                doc.docId,
                                doc.fileName || doc.pdfFilename
                              )
                            }
                            className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white text-[11px] font-bold transition inline-flex items-center gap-1"
                            title="تنزيل الصورة"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>تنزيل</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : showTopOrgOptions ? (
          /* واجهة الأقسام مطابقة تماماً للصفحة الرئيسية بنمط إصدار الحوالات (فحمي + ذهبي + فضي 3D) */
          <div className="fin-theme options-home-canvas options-home-chrome f1-studio-backdrop relative flex-1 flex flex-col overflow-hidden">
            <div
              aria-hidden="true"
              className="f1-studio-horizon-line absolute left-0 right-0 top-[42.8%] h-[3px] pointer-events-none"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 pointer-events-none"
              style={{
                background:
                  'radial-gradient(ellipse 80% 18% at 72% 43%, rgba(234, 239, 236, 0.24) 0%, rgba(189, 249, 242, 0.14) 36%, transparent 72%)',
              }}
            />

            {/* الشريط العلوي مطابق للشريط الكاربوني وخط السباق بتروناس/فضي/فولت */}
            <header className="no-print fin-dark-chrome f1-carbon-chrome relative z-10 px-5 sm:px-8 py-3 shadow-md flex items-center justify-between gap-4">
              <span aria-hidden="true" className="f1-racing-border absolute bottom-0 left-0 right-0 h-[3px] pointer-events-none" />
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => onNavigateBack?.()}
                  title="رجوع للصفحة السابقة"
                  className="h-9 px-3.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white flex items-center gap-1.5 text-xs font-bold transition whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00d2be]"
                >
                  <ArrowRight className="w-4 h-4 shrink-0 text-[#2ee6d5]" />
                  <span>رجوع</span>
                </button>

                <div className="flex items-center gap-2.5">
                  <div className="fin-header-badge w-9 h-9 rounded-xl flex items-center justify-center shrink-0">
                    <FolderArchive className="w-5 h-5 stroke-[2.2]" />
                  </div>
                  <div className="leading-tight">
                    <h1 className="text-base sm:text-lg font-black text-white whitespace-nowrap">
                      محفوظات الأرشفة
                    </h1>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                {currentUser && (
                  hasSettingsAccess && onNavigateToSettings ? (
                    <button
                      type="button"
                      onClick={onNavigateToSettings}
                      title="الإعدادات والحساب"
                      className="h-9 px-3.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white flex items-center gap-2 transition shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00d2be]"
                    >
                      <User className="w-4 h-4 shrink-0 text-[#2ee6d5]" />
                      <span className="text-xs font-bold hidden sm:inline max-w-[140px] truncate">
                        {currentUser.username}
                      </span>
                    </button>
                  ) : (
                    <div className="h-9 px-3.5 rounded-xl bg-white/10 border border-white/15 text-white flex items-center gap-2 shrink-0">
                      <User className="w-4 h-4 shrink-0 text-[#2ee6d5]" />
                      <span className="text-xs font-bold hidden sm:inline max-w-[140px] truncate">
                        {currentUser.username}
                      </span>
                    </div>
                  )
                )}

                {onLogout && (
                  <button
                    type="button"
                    onClick={onLogout}
                    title="تسجيل الخروج"
                    className="fin-btn-danger h-9 px-3.5 rounded-xl text-white flex items-center gap-1.5 text-xs font-bold transition whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <LogOut className="w-4 h-4 shrink-0" />
                    <span className="hidden sm:inline">تسجيل الخروج</span>
                  </button>
                )}
              </div>
            </header>

            {/* المحتوى المركزي: صندوق عداد الأقسام + شبكة البطاقات الفضية ثلاثية الأبعاد */}
            <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-5 sm:px-8 py-8 sm:py-12 max-w-5xl w-full mx-auto space-y-10">
              {/* صندوق عداد الأقسام + زر البحث الشامل */}
              <div className="flex flex-wrap items-center justify-center gap-4">
                <div className="fin-total-dark rounded-2xl px-7 sm:px-10 py-3.5 flex items-center gap-5">
                  <span className="text-sm sm:text-lg font-bold text-white whitespace-nowrap">
                    الأقسام بالسجل
                  </span>
                  <span className="w-px h-8 bg-[#00d2be]/35 shrink-0" aria-hidden="true" />
                  <span className="text-2xl sm:text-3xl font-black text-[#2ee6d5] font-mono tabular-nums">
                    {orgDepartments.length}
                  </span>
                  <div className="fin-header-badge w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center shrink-0">
                    <FolderArchive className="w-5 h-5 stroke-[2.2]" />
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedOrgId('__search_all__')}
                  className="fin-btn-gold px-5 py-3.5 rounded-2xl font-black text-xs sm:text-sm flex items-center gap-2 transition cursor-pointer"
                >
                  <Search className="w-4 h-4" />
                  <span>بحث متقدم بالحوالات والهويات والكتب</span>
                </button>
              </div>

              {/* شبكة بطاقات الأقسام الفضية بنفس تصميم أوبشنات الصفحة الرئيسية */}
              <div className="flex flex-wrap items-center justify-center gap-4 sm:gap-5 max-w-4xl w-full">
                {orgDepartments.map((org, idx) => (
                  <button
                    key={org.id}
                    type="button"
                    onClick={() => {
                      setSelectedOrgId(org.id);
                      setQuickOrgDeptId(org.id);
                      setOpenDeptId(null);
                      setOpenArchiveDateFolder(null);
                      setArchiveFileFilter('');
                      clearAllFilters();
                      setShowQuickSubForm(false);
                    }}
                    className="group relative w-[148px] sm:w-[168px] h-[142px] sm:h-[150px] bg-[linear-gradient(158deg,#f3f5f6_0%,#e2e6e8_34%,#cfd5d9_68%,#b9c2c8_100%)] hover:bg-[linear-gradient(158deg,#ffffff_0%,#eef2f4_34%,#dce2e6_72%,#c6cfd4_100%)] border border-[#7c8890]/55 border-t-[3.5px] border-t-[#00d2be] hover:border-t-[#42f0df] hover:border-[#00d2be] rounded-tl-[28px] rounded-br-[28px] rounded-tr-[4px] rounded-bl-[4px] shadow-[0_14px_28px_rgba(2,10,13,0.48),inset_0_1px_0_rgba(255,255,255,0.95)] hover:shadow-[0_18px_36px_rgba(2,10,13,0.6),0_0_0_1.5px_rgba(66,240,223,0.65)] hover:-translate-y-1 active:translate-y-0 transition-all duration-150 p-4 flex flex-col items-center justify-center gap-3 text-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d8f236] overflow-hidden"
                  >
                    <span aria-hidden="true" className="f1-volt-dot absolute bottom-2.5 left-3 w-1.5 h-1.5 rounded-full opacity-0 group-hover:opacity-100 transition-opacity duration-150" />
                    <div className="transform transition-transform duration-150 group-hover:scale-105">
                      {idx % 2 === 0 ? (
                        <svg viewBox="0 0 48 48" className="w-12 h-12" fill="none" aria-hidden="true">
                          <rect x="8" y="10" width="12" height="28" rx="2" fill="#00d2be" stroke="#071115" strokeWidth="1.6" />
                          <rect x="11" y="14" width="6" height="5" rx="1" fill="#ffffff" />
                          <circle cx="14" cy="31" r="2.2" fill="#071115" />
                          <rect x="24" y="10" width="13" height="28" rx="2" fill="#13212a" />
                          <rect x="27.5" y="14" width="6" height="5" rx="1" fill="#2ee6d5" />
                          <circle cx="30.5" cy="31" r="2.2" fill="#ffffff" />
                          <path d="M6 40h34" stroke="#13212a" strokeWidth="2.4" strokeLinecap="round" />
                        </svg>
                      ) : (
                        <svg viewBox="0 0 48 48" className="w-12 h-12" fill="none" aria-hidden="true">
                          <rect x="9" y="10" width="13" height="13" rx="3" fill="#13212a" />
                          <rect x="26" y="10" width="13" height="13" rx="3" fill="#00d2be" stroke="#071115" strokeWidth="1.6" />
                          <rect x="9" y="27" width="13" height="13" rx="3" fill="#13212a" />
                          <rect x="26" y="27" width="13" height="13" rx="3" stroke="#13212a" strokeWidth="2.8" />
                        </svg>
                      )}
                    </div>
                    <span className="text-xs sm:text-[13px] font-black text-[#071115] leading-snug line-clamp-2">
                      {org.name}
                    </span>
                  </button>
                ))}
              </div>
            </main>

            <footer className="no-print relative z-10 py-3.5 text-center text-[11px] text-slate-400">
              نظام الصيرفة والأرشفة الإلكترونية · إدارة الأقسام والسجل الموحد
            </footer>
          </div>
        ) : !openDeptId ? (
          <div className="pt-6 pr-6 pb-6 md:pt-8 md:pr-8 md:pb-8 pl-[32px] h-[500px] overflow-y-auto -ml-[1px] rounded-b-2xl">
            {orgDepartments.length === 0 &&
            departments.length === 0 &&
            orphanBooks.length === 0 &&
            orphanDatedFolders.length === 0 ? (
              <div className="py-16 text-center space-y-3">
                <div className="mx-auto w-24 h-20 opacity-50 flex items-center justify-center">
                  <WindowsYellowFolderIcon hasFiles={false} />
                </div>
                <p className="text-sm font-bold text-slate-200">
                  لا توجد أقسام أو مجلدات متاحة حالياً
                </p>
                {canManageFolders && (
                  <>
                    <p className="text-xs text-slate-400">
                      قم بإنشاء الأقسام والمجلدات التابعة لها من نافذة «إدارة الأقسام» لتظهر على شكل أوبشنات في السجل.
                    </p>
                    <div className="pt-2">
                      <button
                        type="button"
                        onClick={onNavigateToDepartments}
                        className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs transition inline-flex items-center gap-1.5"
                      >
                        <FolderPlus className="w-4 h-4" />
                        <span>فتح إدارة الأقسام</span>
                      </button>
                    </div>
                  </>
                )}
              </div>
            ) : childFoldersAtCurrentLevel.length === 0 &&
              orphanDatedFolders.length === 0 &&
              orphanBooks.length === 0 &&
              globalMatchingBooks.length === 0 &&
              globalMatchingIdDocs.length === 0 &&
              !isSearchingIdDocs &&
              hasAnySearch ? (
              <div className="py-16 text-center space-y-2">
                <p className="text-xs font-bold text-slate-200">
                  لا توجد مجلدات أو معاملات أو كتب مطابقة لبحثك
                </p>
              </div>
            ) : (
              <div className="space-y-6">
                {(() => {
                  const renderYellowFolderCard = (dept: Department) => {
                    const stats = getFolderStats(dept.id);

                    return (
                      <button
                        key={dept.id}
                        type="button"
                        onClick={() => {
                          const targetOrg = getOrgDepartmentIdForFolder(dept, departments);
                          if (targetOrg && validOrgIdsSet.has(targetOrg)) {
                            setSelectedOrgId(targetOrg);
                          }
                          setOpenDeptId(dept.id);
                          clearAllFilters();
                          setShowQuickSubForm(false);
                        }}
                        className="group flex flex-col items-center p-4 rounded-xl border border-transparent hover:border-amber-400/35 hover:bg-slate-800/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 transition duration-150 text-center"
                      >
                        <div className="transform transition-transform duration-150 group-hover:-translate-y-0.5 group-hover:scale-[1.03]">
                          <WindowsYellowFolderIcon
                            hasFiles={stats.totalBooks > 0 || stats.subCount > 0 || stats.totalIdDocs > 0}
                            className="w-24 h-20"
                          />
                        </div>

                        <span className="mt-2 text-xs font-bold text-slate-100 group-hover:text-amber-300 transition-colors line-clamp-2 leading-snug">
                          {dept.name}
                        </span>

                        <span className="mt-1 text-[11px] text-slate-400 tabular-nums">
                          {formatFolderSubtitle(stats)}
                        </span>
                      </button>
                    );
                  };

                  const renderOtherDateAndOrphanCards = () => (
                    <>
                      {orphanDatedFolders.map((folder) => (
                        <button
                          key={`archive-${folder.dateFolder}`}
                          type="button"
                          onClick={() => {
                            setOpenArchiveDateFolder(folder.dateFolder);
                            setArchiveFileFilter('');
                            setSearchQuery('');
                            setShowQuickSubForm(false);
                          }}
                          className="group flex flex-col items-center p-4 rounded-xl border border-transparent hover:border-amber-400/35 hover:bg-slate-800/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 transition duration-150 text-center"
                        >
                          <div className="transform transition-transform duration-150 group-hover:-translate-y-0.5 group-hover:scale-[1.03]">
                            <WindowsYellowFolderIcon
                              hasFiles={folder.totalCount > 0}
                              className="w-24 h-20"
                            />
                          </div>

                          <span className="mt-2 text-xs font-bold font-mono text-slate-100 group-hover:text-amber-300 transition-colors leading-snug">
                            {folder.dateFolder}
                          </span>

                          <span className="mt-1 text-[11px] text-slate-400 tabular-nums">
                            {folder.totalCount === 0
                              ? 'مجلد مؤرخ'
                              : folder.totalCount === 1
                              ? 'وثيقة واحدة'
                              : folder.totalCount === 2
                              ? 'وثيقتان'
                              : `${folder.totalCount} وثائق`}
                          </span>
                        </button>
                      ))}
                      {orphanBooks.length > 0 && !hasAnySearch && (
                        <button
                          type="button"
                          onClick={() => {
                            setOpenDeptId('__orphan__');
                            clearAllFilters();
                            setShowQuickSubForm(false);
                          }}
                          className="group flex flex-col items-center p-4 rounded-xl border border-transparent hover:border-amber-400/35 hover:bg-slate-800/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 transition duration-150 text-center"
                        >
                          <div className="transform transition-transform duration-150 group-hover:-translate-y-0.5 group-hover:scale-[1.03]">
                            <WindowsYellowFolderIcon hasFiles={true} className="w-24 h-20" />
                          </div>
                          <span className="mt-2 text-xs font-bold text-slate-300 group-hover:text-amber-300 transition-colors">
                            كتب غير مصنفة
                          </span>
                          <span className="mt-1 text-[11px] text-slate-400 tabular-nums">
                            {orphanBooks.length} كتب
                          </span>
                        </button>
                      )}
                    </>
                  );

                  if (activeOrgObj && !hasAnySearch) {
                    const foldersInOrg = childFoldersAtCurrentLevel.filter(
                      (dept) => getOrgDepartmentIdForFolder(dept, departments) === activeOrgObj.id
                    );

                    if (foldersInOrg.length === 0) {
                      return (
                        <div className="py-12 text-center space-y-3">
                          <div className="mx-auto w-24 h-20 opacity-45 flex items-center justify-center">
                            <WindowsYellowFolderIcon hasFiles={false} />
                          </div>
                          <p className="text-sm font-bold text-slate-200">
                            لا توجد مجلدات داخل قسم «{activeOrgObj.name}» بعد
                          </p>
                          {canManageFolders && (
                            <button
                              type="button"
                              onClick={() => {
                                setQuickOrgDeptId(activeOrgObj.id);
                                setShowQuickSubForm(true);
                              }}
                              className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs transition inline-flex items-center gap-1.5"
                            >
                              <FolderPlus className="w-4 h-4" />
                              <span>أضف أول مجلد لقسم «{activeOrgObj.name}»</span>
                            </button>
                          )}
                        </div>
                      );
                    }

                    return (
                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                        {foldersInOrg.map((dept) => renderYellowFolderCard(dept))}
                      </div>
                    );
                  }

                  const foldersToShow =
                    selectedOrgId === '__other__' && orgDepartments.length > 0
                      ? childFoldersAtCurrentLevel.filter((dept) => {
                          const oid = getOrgDepartmentIdForFolder(dept, departments);
                          return !oid || !validOrgIdsSet.has(oid);
                        })
                      : activeOrgObj
                      ? childFoldersAtCurrentLevel.filter(
                          (dept) => getOrgDepartmentIdForFolder(dept, departments) === activeOrgObj.id
                        )
                      : childFoldersAtCurrentLevel;

                  return (
                    (foldersToShow.length > 0 ||
                      orphanDatedFolders.length > 0 ||
                      (orphanBooks.length > 0 && !hasAnySearch)) && (
                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                        {foldersToShow.map((dept) => renderYellowFolderCard(dept))}
                        {renderOtherDateAndOrphanCards()}
                      </div>
                    )
                  );
                })()}

                {/* نتائج البحث الشامل في جميع الكتب المؤرشفة عند البحث برقم الكتاب أو الموضوع أو التاريخ */}
                {hasAnySearch &&
                  (globalMatchingBooks.length > 0 ||
                    (globalMatchingIdDocs.length === 0 && !isSearchingIdDocs)) && (
                  <div className="rounded-xl border border-slate-800 overflow-hidden bg-[#0a121e]">
                    <div className="px-4 py-3 bg-[#0e192a] border-b border-slate-800 flex items-center justify-between text-xs">
                      <span className="font-bold text-amber-400">
                        نتائج البحث في الكتب المؤرشفة ({globalMatchingBooks.length} كتاب)
                      </span>
                      <button
                        type="button"
                        onClick={clearAllFilters}
                        className="text-[11px] text-slate-200 hover:text-white font-bold"
                      >
                        إلغاء البحث
                      </button>
                    </div>

                    {globalMatchingBooks.length === 0 ? (
                      <div className="p-10 text-center text-xs text-slate-300">
                        لا توجد كتب مطابقة لمعايير البحث المدخلة في جميع المجلدات.
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-right text-xs">
                          <thead className="bg-[#0a121e] text-slate-400 border-b border-slate-800">
                            <tr>
                              <th className="py-3 px-4">رقم الكتاب</th>
                              <th className="py-3 px-4">تاريخ الكتاب</th>
                              <th className="py-3 px-4">موضوع الكتاب</th>
                              <th className="py-3 px-4">الجهة الصادر منها</th>
                              <th className="py-3 px-4">المجلد</th>
                              <th className="py-3 px-4 text-center">المرفق والمعاينة</th>
                              <th className="py-3 px-4 text-center">إجراءات</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-800/80 text-slate-200">
                            {globalMatchingBooks.map((book) => {
                              const resolvedPath =
                                getDepartmentFullPathName(book.departmentId, departments) ||
                                book.departmentName;
                              const folderExists = validDeptIds.has(book.departmentId);

                              return (
                                <tr key={book.id} className="hover:bg-slate-800/40 transition">
                                  <td className="py-3 px-4 font-mono tabular-nums font-bold text-amber-400 whitespace-nowrap">
                                    {book.bookNumber}
                                  </td>
                                  <td className="py-3 px-4 font-mono tabular-nums text-slate-400 whitespace-nowrap">
                                    {book.bookDate}
                                  </td>
                                  <td className="py-3 px-4 font-bold text-slate-100 max-w-[210px] truncate">
                                    {book.bookSubject}
                                  </td>
                                  <td className="py-3 px-4 font-medium text-white max-w-[150px] truncate">
                                    {book.issuingAuthority}
                                  </td>
                                  <td className="py-3 px-4 max-w-[180px] truncate">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        if (folderExists) {
                                          const targetDeptObj = departments.find((d) => d.id === book.departmentId);
                                          const targetOrg = targetDeptObj
                                            ? getOrgDepartmentIdForFolder(targetDeptObj, departments)
                                            : null;
                                          setSelectedOrgId(
                                            targetOrg && orgDepartments.some((o) => o.id === targetOrg)
                                              ? targetOrg
                                              : orgDepartments.length > 0
                                              ? '__other__'
                                              : null
                                          );
                                          setOpenDeptId(book.departmentId);
                                        } else {
                                          setSelectedOrgId(orgDepartments.length > 0 ? '__other__' : null);
                                          setOpenDeptId('__orphan__');
                                        }
                                        clearAllFilters();
                                      }}
                                      className="text-amber-300 hover:underline font-bold truncate"
                                      title="فتح هذا المجلد"
                                    >
                                      {resolvedPath}
                                    </button>
                                  </td>
                                  <td className="py-3 px-4 text-center whitespace-nowrap">
                                    {book.attachmentDataUrl ? (
                                      <div className="inline-flex items-center justify-center gap-1.5">
                                        <button
                                          type="button"
                                          onClick={() => setPreviewingBook(book)}
                                          className="px-3 py-1.5 rounded-lg bg-[#1b3a4b] hover:bg-[#142238] text-amber-200 border border-amber-400/40 text-[11px] font-bold transition inline-flex items-center gap-1.5"
                                        >
                                          <Eye className="w-3.5 h-3.5 text-amber-300" />
                                          <span>
                                            معاينة ({book.attachmentType === 'scanner' ? 'سكنر' : book.attachmentType === 'image' ? 'صورة' : 'PDF'})
                                          </span>
                                        </button>

                                        {canPrintExplorer && (
                                          <button
                                            type="button"
                                            disabled={printingBookId === book.id}
                                            onClick={() => handlePrintBook(book)}
                                            className="px-2.5 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 text-[11px] font-bold transition inline-flex items-center gap-1 disabled:opacity-50"
                                            title="طباعة الكتاب مباشرة"
                                          >
                                            <Printer className="w-3.5 h-3.5" />
                                            <span>{printingBookId === book.id ? '...' : 'طباعة'}</span>
                                          </button>
                                        )}
                                      </div>
                                    ) : canEditExplorer ? (
                                      <button
                                        type="button"
                                        onClick={() => setScanningTargetBook(book)}
                                        className="px-2.5 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40 text-[11px] font-bold transition inline-flex items-center gap-1"
                                      >
                                        <Scan className="w-3.5 h-3.5" />
                                        <span>سحب سكنر وإرفاق صورة</span>
                                      </button>
                                    ) : (
                                      <span className="text-[11px] text-slate-500">لا يوجد مرفق</span>
                                    )}
                                  </td>
                                  <td className="py-3 px-4 text-center whitespace-nowrap">
                                    <div className="flex items-center justify-center gap-1.5">
                                      {canEditExplorer && (
                                        <button
                                          type="button"
                                          onClick={() => setScanningTargetBook(book)}
                                          className="p-1.5 rounded-lg bg-slate-800 hover:bg-emerald-600 text-emerald-300 hover:text-white transition"
                                          title="مسح صفحات من السكنر وربط صورة بالكتاب"
                                        >
                                          <Scan className="w-3.5 h-3.5" />
                                        </button>
                                      )}
                                      {book.attachmentDataUrl && (
                                        <a
                                          href={book.attachmentDataUrl}
                                          download={book.attachmentFileName || `كتاب_${book.bookNumber}`}
                                          className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition"
                                          title="تنزيل المرفق"
                                        >
                                          <Download className="w-3.5 h-3.5" />
                                        </a>
                                      )}
                                      {canDeleteBooks && (confirmDeleteBookId === book.id ? (
                                        <div className="inline-flex items-center gap-1">
                                          <button
                                            type="button"
                                            onClick={() => void handleConfirmDeleteBook(book.id)}
                                            className="px-2 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[10px] font-bold transition"
                                          >
                                            تأكيد
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => setConfirmDeleteBookId(null)}
                                            className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-[10px] font-bold transition"
                                          >
                                            إلغاء
                                          </button>
                                        </div>
                                      ) : (
                                        <button
                                          type="button"
                                          onClick={() => setConfirmDeleteBookId(book.id)}
                                          className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-600 text-slate-400 hover:text-white transition"
                                          title="حذف الكتاب"
                                        >
                                          <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                      ))}
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}

                {/* مؤشر تحميل البحث في المعاملات والهويات */}
                {hasAnySearch && showDatedIdFolders && isSearchingIdDocs && (
                  <div className="p-4 rounded-xl border border-slate-800 bg-[#0a121e] text-center text-xs text-amber-300 font-bold">
                    جاري البحث في معاملات المجلدات المفعّلة...
                  </div>
                )}

                {/* نتائج البحث في صور الهويات والمعاملات المؤرخة من سكنر الموظفين */}
                {hasAnySearch && globalMatchingIdDocs.length > 0 && (
                  <div className="rounded-xl border border-slate-800 overflow-hidden bg-[#0a121e]">
                    <div className="px-4 py-3 bg-[#0e192a] border-b border-slate-800 flex items-center justify-between text-xs">
                      <span className="font-bold text-amber-300">
                        نتائج البحث في المعاملات والهويات المؤرخة ({globalMatchingIdDocs.length})
                      </span>
                      <button
                        type="button"
                        onClick={clearAllFilters}
                        className="text-[11px] text-slate-200 hover:text-white font-bold"
                      >
                        إلغاء البحث
                      </button>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-right text-xs">
                        <thead className="bg-[#0a121e] text-slate-400 border-b border-slate-800">
                          <tr>
                            <th className="py-3 px-4">رقم الهوية</th>
                            <th className="py-3 px-4">الاسم الثلاثي</th>
                            <th className="py-3 px-4">المجلد</th>
                            <th className="py-3 px-4">الموظف</th>
                            <th className="py-3 px-4">المجلد المؤرخ</th>
                            <th className="py-3 px-4 text-center">معاينة الصورة وطباعة</th>
                            <th className="py-3 px-4 text-center">تنزيل</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800/80 text-slate-200">
                          {globalMatchingIdDocs.map((doc) => (
                            <tr key={doc.docId} className="hover:bg-slate-800/40 transition">
                              <td className="py-3 px-4 font-mono tabular-nums font-bold text-amber-400 whitespace-nowrap">
                                {doc.idNumber || doc.docId}
                              </td>
                              <td className="py-3 px-4 font-bold text-slate-100 max-w-[230px] truncate">
                                {doc.fullName || doc.documentLabel || '—'}
                              </td>
                              <td className="py-3 px-4 whitespace-nowrap">
                                <span
                                  className={`px-2 py-0.5 rounded text-[11px] font-bold ${getIdDocBadgeClasses(
                                    doc.fileType
                                  )}`}
                                >
                                  {getIdDocFolderLabel(doc)}
                                </span>
                              </td>
                              <td className="py-3 px-4 text-slate-300 whitespace-nowrap">
                                {doc.scannedByName}
                              </td>
                              <td className="py-3 px-4 whitespace-nowrap">
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (validDeptIds.has(doc.fileType)) {
                                      const targetDeptObj = departments.find((d) => d.id === doc.fileType);
                                      const targetOrg = targetDeptObj
                                        ? getOrgDepartmentIdForFolder(targetDeptObj, departments)
                                        : null;
                                      setSelectedOrgId(
                                        targetOrg && orgDepartments.some((o) => o.id === targetOrg)
                                          ? targetOrg
                                          : orgDepartments.length > 0
                                          ? '__other__'
                                          : null
                                      );
                                      setOpenDeptId(doc.fileType);
                                    } else {
                                      setSelectedOrgId(orgDepartments.length > 0 ? '__other__' : null);
                                      setOpenDeptId(null);
                                    }
                                    setOpenArchiveDateFolder(doc.dateFolder);
                                    clearAllFilters();
                                  }}
                                  className="font-mono text-amber-300 hover:underline font-bold"
                                >
                                  {doc.dateFolder}
                                </button>
                              </td>
                              <td className="py-3 px-4 text-center whitespace-nowrap">
                                <div className="inline-flex items-center justify-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => void handleOpenIdDoc(doc)}
                                    className="px-3 py-1.5 rounded-lg bg-[#1b3a4b] hover:bg-[#142238] text-amber-200 border border-amber-400/40 text-[11px] font-bold transition inline-flex items-center gap-1.5"
                                  >
                                    <Eye className="w-3.5 h-3.5 text-amber-300" />
                                    <span>معاينة الصورة</span>
                                  </button>
                                  {canPrintExplorer && (
                                    <button
                                      type="button"
                                      onClick={() => void handlePrintIdDoc(doc)}
                                      className="px-2.5 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 text-[11px] font-bold transition inline-flex items-center gap-1"
                                      title="طباعة الصورة مباشرة"
                                    >
                                      <Printer className="w-3.5 h-3.5" />
                                      <span>طباعة</span>
                                    </button>
                                  )}
                                </div>
                              </td>
                              <td className="py-3 px-4 text-center whitespace-nowrap">
                                <button
                                  type="button"
                                  onClick={() =>
                                    void AuthArchiveService.downloadDocument(
                                      doc.docId,
                                      doc.fileName || doc.pdfFilename
                                    )
                                  }
                                  className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white text-[11px] font-bold transition inline-flex items-center gap-1"
                                  title="تنزيل الصورة"
                                >
                                  <Download className="w-3.5 h-3.5" />
                                  <span>تنزيل</span>
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        ) : (
          /* شاشة المجلد المفتوح: تعرض المجلدات الفرعية + المجلدات المؤرخة التابعة لهذا المجلد + نتائج البحث أو الكتب إن وُجدت */
          <div className="h-[500px] overflow-y-auto pl-[32px] -ml-[1px] rounded-b-2xl">
            {(childFoldersAtCurrentLevel.length > 0 || datedFoldersInOpenDept.length > 0) && (
              <div
                className={`p-6 space-y-4 ${
                  booksInOpenFolder.length > 0 ||
                  (hasAnySearch && (openFolderMatchingIdDocs.length > 0 || isSearchingIdDocs))
                    ? 'border-b border-slate-800/80'
                    : ''
                }`}
              >
                <div className="text-[11px] font-bold text-amber-400">
                  المحتويات والمجلدات داخل «{currentDepartment?.name}»:
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                  {childFoldersAtCurrentLevel.map((sub) => {
                    const stats = getFolderStats(sub.id);
                    return (
                      <button
                        key={sub.id}
                        type="button"
                        onClick={() => {
                          setOpenDeptId(sub.id);
                          setSearchQuery('');
                          setShowQuickSubForm(false);
                        }}
                        className="group flex flex-col items-center p-4 rounded-xl border border-transparent hover:border-amber-400/35 hover:bg-slate-800/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 transition duration-150 text-center"
                      >
                        <div className="transform transition-transform duration-150 group-hover:-translate-y-0.5 group-hover:scale-[1.03]">
                          <WindowsYellowFolderIcon
                            hasFiles={stats.totalBooks > 0 || stats.subCount > 0 || stats.totalIdDocs > 0}
                            className="w-24 h-20"
                          />
                        </div>
                        <span className="mt-2 text-xs font-bold text-slate-100 group-hover:text-amber-300 transition-colors line-clamp-2 leading-snug">
                          {sub.name}
                        </span>
                        <span className="mt-1 text-[11px] text-slate-400 tabular-nums">
                          {formatFolderSubtitle(stats)}
                        </span>
                      </button>
                    );
                  })}

                  {/* المجلدات المؤرخة التابعة لهذا المجلد فقط (مثال: الحوالات / 2026-11-17) */}
                  {datedFoldersInOpenDept.map((df) => (
                    <button
                      key={`dept-${openDeptId}-date-${df.dateFolder}`}
                      type="button"
                      onClick={() => {
                        setOpenArchiveDateFolder(df.dateFolder);
                        setArchiveFileFilter('');
                        setSearchQuery('');
                        setShowQuickSubForm(false);
                      }}
                      className="group flex flex-col items-center p-4 rounded-xl border border-transparent hover:border-amber-400/35 hover:bg-slate-800/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 transition duration-150 text-center"
                    >
                      <div className="transform transition-transform duration-150 group-hover:-translate-y-0.5 group-hover:scale-[1.03]">
                        <WindowsYellowFolderIcon
                          hasFiles={df.totalCount > 0}
                          className="w-24 h-20"
                        />
                      </div>
                      <span className="mt-2 text-xs font-bold font-mono text-slate-100 group-hover:text-amber-300 transition-colors leading-snug">
                        {df.dateFolder}
                      </span>
                      <span className="mt-1 text-[11px] text-slate-400 tabular-nums">
                        {df.totalCount === 0
                          ? 'مجلد مؤرخ'
                          : df.totalCount === 1
                          ? 'صورة هوية واحدة'
                          : df.totalCount === 2
                          ? 'صورتان'
                          : `${df.totalCount} صور هويات`}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {hasAnySearch && showDatedIdFolders && isSearchingIdDocs && (
              <div className="m-6 p-4 rounded-xl border border-slate-800 bg-[#0a121e] text-center text-xs text-amber-300 font-bold">
                جاري البحث في المعاملات والهويات داخل هذا المجلد...
              </div>
            )}

            {hasAnySearch && showDatedIdFolders && openFolderMatchingIdDocs.length > 0 && (
              <div
                className={`p-6 space-y-3 ${
                  booksInOpenFolder.length > 0 ? 'border-b border-slate-800/80' : ''
                }`}
              >
                <div className="rounded-xl border border-slate-800 overflow-hidden bg-[#0a121e]">
                  <div className="px-4 py-3 bg-[#0e192a] border-b border-slate-800 flex items-center justify-between text-xs">
                    <span className="font-bold text-amber-300">
                      نتائج البحث في المعاملات والهويات داخل هذا المجلد ({openFolderMatchingIdDocs.length})
                    </span>
                    <button
                      type="button"
                      onClick={clearAllFilters}
                      className="text-[11px] text-slate-200 hover:text-white font-bold"
                    >
                      إلغاء البحث
                    </button>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-right text-xs">
                      <thead className="bg-[#0a121e] text-slate-300 border-b border-slate-800">
                        <tr>
                          <th className="py-3 px-4">رقم الهوية</th>
                          <th className="py-3 px-4">الاسم الثلاثي</th>
                          <th className="py-3 px-4">المجلد</th>
                          <th className="py-3 px-4">الموظف</th>
                          <th className="py-3 px-4">المجلد المؤرخ</th>
                          <th className="py-3 px-4 text-center">معاينة الصورة وطباعة</th>
                          <th className="py-3 px-4 text-center">تنزيل</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/80 text-slate-200">
                        {openFolderMatchingIdDocs.map((doc) => (
                          <tr key={doc.docId} className="hover:bg-slate-800/40 transition">
                            <td className="py-3 px-4 font-mono tabular-nums font-bold text-amber-400 whitespace-nowrap">
                              {doc.idNumber || doc.docId}
                            </td>
                            <td className="py-3 px-4 font-bold text-slate-100 max-w-[230px] truncate">
                              {doc.fullName || doc.documentLabel || '—'}
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              <span
                                className={`px-2 py-0.5 rounded text-[11px] font-bold ${getIdDocBadgeClasses(
                                  doc.fileType
                                )}`}
                              >
                                {getIdDocFolderLabel(doc)}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-slate-200 whitespace-nowrap">
                              {doc.scannedByName}
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenArchiveDateFolder(doc.dateFolder);
                                  clearAllFilters();
                                }}
                                className="font-mono text-amber-300 hover:underline font-bold"
                              >
                                {doc.dateFolder}
                              </button>
                            </td>
                            <td className="py-3 px-4 text-center whitespace-nowrap">
                              <div className="inline-flex items-center justify-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => void handleOpenIdDoc(doc)}
                                  className="px-3 py-1.5 rounded-lg bg-[#1b3a4b] hover:bg-[#142238] text-amber-200 border border-amber-400/40 text-[11px] font-bold transition inline-flex items-center gap-1.5"
                                >
                                  <Eye className="w-3.5 h-3.5 text-amber-300" />
                                  <span>معاينة الصورة</span>
                                </button>
                                {canPrintExplorer && (
                                  <button
                                    type="button"
                                    onClick={() => void handlePrintIdDoc(doc)}
                                    className="px-2.5 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 text-[11px] font-bold transition inline-flex items-center gap-1"
                                    title="طباعة الصورة مباشرة"
                                  >
                                    <Printer className="w-3.5 h-3.5" />
                                    <span>طباعة</span>
                                  </button>
                                )}
                              </div>
                            </td>
                            <td className="py-3 px-4 text-center whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() =>
                                  void AuthArchiveService.downloadDocument(
                                    doc.docId,
                                    doc.fileName || doc.pdfFilename
                                  )
                                }
                                className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white text-[11px] font-bold transition inline-flex items-center gap-1"
                                title="تنزيل الصورة"
                              >
                                <Download className="w-3.5 h-3.5" />
                                <span>تنزيل</span>
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {booksInOpenFolder.length === 0 ? (
              ((childFoldersAtCurrentLevel.length === 0 && datedFoldersInOpenDept.length === 0) || hasAnySearch) &&
              openFolderMatchingIdDocs.length === 0 &&
              !isSearchingIdDocs ? (
                <div className="p-16 text-center text-slate-300 space-y-3">
                  <FileText className="w-10 h-10 mx-auto text-white/40" />
                  <p className="text-xs font-bold text-slate-200">
                    {hasAnySearch
                      ? 'لا توجد كتب أو معاملات مطابقة لمعايير البحث داخل هذا المجلد أو مجلداته الفرعية'
                      : 'هذا المجلد فارغ حالياً ولا يحتوي على مجلدات فرعية أو كتب أو مستمسكات مؤرخة'}
                  </p>
                  {hasAnySearch ? (
                    <button
                      type="button"
                      onClick={clearAllFilters}
                      className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-300 font-bold text-xs transition inline-flex items-center gap-1.5"
                    >
                      <span>مسح حقول البحث</span>
                    </button>
                  ) : openDeptId !== '__orphan__' ? (
                    <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                      {canManageFolders && (
                        <button
                          type="button"
                          onClick={() => setShowQuickSubForm(true)}
                          className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-amber-300 font-bold text-xs transition inline-flex items-center gap-1.5"
                        >
                          <FolderPlus className="w-3.5 h-3.5" />
                          <span>إضافة مجلد فرعي هنا</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onNavigateToArchive(openDeptId)}
                        className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs transition inline-flex items-center gap-1.5"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>أرشفة كتاب في هذا المجلد</span>
                      </button>
                    </div>
                  ) : null}
                </div>
              ) : null
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-right text-xs">
                  <thead className="bg-[#0a121e] text-slate-400 border-b border-slate-800">
                    <tr>
                      <th className="py-3 px-4">رقم الكتاب</th>
                      <th className="py-3 px-4">تاريخ الكتاب</th>
                      <th className="py-3 px-4">الجهة الصادر منها</th>
                      <th className="py-3 px-4">الدائرة</th>
                      <th className="py-3 px-4">موضوع الكتاب</th>
                      <th className="py-3 px-4 text-center">المرفق والمعاينة</th>
                      <th className="py-3 px-4 text-center">إجراءات</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/80 text-slate-200">
                    {booksInOpenFolder.map((book) => (
                      <tr key={book.id} className="hover:bg-slate-800/40 transition">
                        <td className="py-3 px-4 font-mono tabular-nums font-bold text-amber-400 whitespace-nowrap">
                          {book.bookNumber}
                        </td>

                        <td className="py-3 px-4 font-mono tabular-nums text-slate-400 whitespace-nowrap">
                          {book.bookDate}
                        </td>

                        <td className="py-3 px-4 font-medium text-white max-w-[150px] truncate">
                          {book.issuingAuthority}
                        </td>

                        <td className="py-3 px-4 text-slate-300 max-w-[140px] truncate">
                          {book.issuingDepartment}
                        </td>

                        <td className="py-3 px-4 font-bold text-slate-100 max-w-[230px]">
                          <div className="truncate">{book.bookSubject}</div>
                          {book.departmentId !== openDeptId && (
                            <div className="text-[10px] text-amber-400 font-normal truncate mt-0.5">
                              في: {getDepartmentFullPathName(book.departmentId, departments) || book.departmentName}
                            </div>
                          )}
                        </td>

                        <td className="py-3 px-4 text-center whitespace-nowrap">
                          {book.attachmentDataUrl ? (
                            <div className="inline-flex items-center justify-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setPreviewingBook(book)}
                                className="px-3 py-1.5 rounded-lg bg-[#1b3a4b] hover:bg-[#142238] text-amber-200 border border-amber-400/40 text-[11px] font-bold transition inline-flex items-center gap-1.5"
                              >
                                <Eye className="w-3.5 h-3.5 text-amber-300" />
                                <span>
                                  معاينة ({book.attachmentType === 'scanner' ? 'سكنر' : book.attachmentType === 'image' ? 'صورة' : 'PDF'})
                                </span>
                              </button>

                              {canPrintExplorer && (
                                <button
                                  type="button"
                                  disabled={printingBookId === book.id}
                                  onClick={() => handlePrintBook(book)}
                                  className="px-2.5 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 text-[11px] font-bold transition inline-flex items-center gap-1 disabled:opacity-50"
                                  title="طباعة الكتاب مباشرة"
                                >
                                  <Printer className="w-3.5 h-3.5" />
                                  <span>{printingBookId === book.id ? '...' : 'طباعة'}</span>
                                </button>
                              )}
                            </div>
                          ) : canEditExplorer ? (
                            <button
                              type="button"
                              onClick={() => setScanningTargetBook(book)}
                              className="px-2.5 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40 text-[11px] font-bold transition inline-flex items-center gap-1"
                            >
                              <Scan className="w-3.5 h-3.5" />
                              <span>سحب سكنر وإرفاق صورة</span>
                            </button>
                          ) : (
                            <span className="text-[11px] text-slate-500">لا يوجد مرفق</span>
                          )}
                        </td>

                        <td className="py-3 px-4 text-center whitespace-nowrap">
                          <div className="flex items-center justify-center gap-1.5">
                            {canEditExplorer && (
                              <button
                                type="button"
                                onClick={() => setScanningTargetBook(book)}
                                className="p-1.5 rounded-lg bg-slate-800 hover:bg-emerald-600 text-emerald-300 hover:text-white transition"
                                title="مسح صفحات من السكنر وربط صورة بالكتاب"
                              >
                                <Scan className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {book.attachmentDataUrl && (
                              <a
                                href={book.attachmentDataUrl}
                                download={book.attachmentFileName || `كتاب_${book.bookNumber}`}
                                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition"
                                title="تنزيل المرفق"
                              >
                                <Download className="w-3.5 h-3.5" />
                              </a>
                            )}

                            {canDeleteBooks && (confirmDeleteBookId === book.id ? (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => void handleConfirmDeleteBook(book.id)}
                                  className="px-2 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[10px] font-bold transition"
                                >
                                  تأكيد
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteBookId(null)}
                                  className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-[10px] font-bold transition"
                                >
                                  إلغاء
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteBookId(book.id)}
                                className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-600 text-slate-400 hover:text-white transition"
                                title="حذف الكتاب"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            ))}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>

      {/* نافذة المعاينة الكبيرة للمرفق */}
      {previewingBook && previewingBook.attachmentDataUrl && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-[#0a1d29]/75 p-4 backdrop-blur-md">
          <div className="w-full max-w-4xl rounded-2xl bg-[#1f4a60]/90 border border-white/25 shadow-2xl overflow-hidden flex flex-col max-h-[90vh] backdrop-blur-xl">
            <div className="p-4 bg-[#183e52]/85 border-b border-white/20 flex items-center justify-between gap-4">
              <div className="min-w-0">
                <h3 className="text-xs font-bold text-white truncate">
                  معاينة مرفق الكتاب رقم ({previewingBook.bookNumber}) · {previewingBook.bookSubject}
                </h3>
                <span className="text-[11px] text-amber-400 block mt-0.5 truncate">
                  المجلد: {previewingBook.departmentName} · الصادر من: {previewingBook.issuingAuthority} ({previewingBook.issuingDepartment})
                </span>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {canPrintExplorer && (
                  <button
                    type="button"
                    disabled={printingBookId === previewingBook.id}
                    onClick={() => handlePrintBook(previewingBook)}
                    className="px-3 py-1.5 rounded-lg bg-[#1b3a4b] hover:bg-[#142238] text-white font-bold text-xs flex items-center gap-1.5 border border-amber-400/30 disabled:opacity-50"
                  >
                    <Printer className="w-3.5 h-3.5 text-amber-300" />
                    <span>{printingBookId === previewingBook.id ? 'جاري التجهيز...' : 'طباعة'}</span>
                  </button>
                )}
                <a
                  href={previewingBook.attachmentDataUrl}
                  download={previewingBook.attachmentFileName || `كتاب_${previewingBook.bookNumber}`}
                  className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>تنزيل</span>
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewingBook(null)}
                  className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
                >
                  ✕
                </button>
              </div>
            </div>

            {printNotice && (
              <div className="px-4 py-2 bg-emerald-950/70 border-b border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2">
                <Printer className="w-4 h-4 shrink-0" />
                <span>{printNotice}</span>
              </div>
            )}

            <div className="flex-1 p-4 bg-slate-950 flex flex-col items-center justify-center overflow-auto min-h-[500px] gap-4">
              {previewingBook.attachmentType === 'pdf' ||
              previewingBook.attachmentDataUrl?.startsWith('data:application/pdf') ||
              previewingBook.attachmentDataUrl?.toLowerCase().endsWith('.pdf') ? (
                <iframe
                  ref={pdfIframeRef}
                  src={previewingBook.attachmentDataUrl}
                  title="معاينة ملف PDF"
                  className="w-full h-full min-h-[500px] border-none rounded-xl"
                />
              ) : previewingBook.attachmentPages && previewingBook.attachmentPages.length > 1 ? (
                previewingBook.attachmentPages.map((imgSrc, idx) => (
                  <div key={idx} className="flex flex-col items-center gap-1.5 w-full">
                    <span className="self-start text-[11px] font-mono font-bold text-amber-400 bg-slate-900 px-2 py-0.5 rounded border border-slate-800">
                      صورة #{idx + 1}
                    </span>
                    <img
                      src={imgSrc}
                      alt={`صورة كتاب ${previewingBook.bookNumber} - ${idx + 1}`}
                      className="max-h-[650px] max-w-full object-contain rounded-lg shadow-lg border border-slate-800 bg-white"
                    />
                  </div>
                ))
              ) : (
                <div className="flex items-center justify-center w-full h-full">
                  <img
                    src={previewingBook.attachmentDataUrl}
                    alt={`صورة كتاب ${previewingBook.bookNumber}`}
                    className="max-h-[650px] max-w-full object-contain rounded-lg shadow-lg border border-slate-800 bg-white"
                  />
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* نافذة السكنر لربط صور السكنر مباشرة بكتاب محدد في الأرشيف المركزي */}
      <ScannerModal
        isOpen={Boolean(scanningTargetBook)}
        onClose={() => setScanningTargetBook(null)}
        defaultScanSize="a4"
        onNavigateToSettings={onNavigateToSettings}
        onScanComplete={(images, pages) => {
          void handleAttachScanToBook(images, pages);
        }}
      />

      {/* نافذة اختيار الطابعة المحلية في Windows */}
      <PrintDialogModal
        isOpen={isPrintModalOpen}
        onClose={() => setIsPrintModalOpen(false)}
        pages={dialogPrintPages}
        documentTitle={dialogPrintTitle || 'كتاب مؤرشف'}
        onBrowserPrintFallback={() => setPrintPages(dialogPrintPages)}
        onPrinted={(printerName) => {
          setPrintNotice(`تم إرسال الكتاب للطباعة على الطابعة: ${printerName}`);
          setTimeout(() => setPrintNotice(''), 4000);
        }}
      />

      {/* نافذة معاينة صورة الهوية المؤرخة */}
      {previewIdDoc && (
        <div className="no-print fixed inset-0 z-50 bg-[#0a1d29]/75 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-[#1f4a60]/90 border border-white/25 rounded-2xl w-full max-w-4xl h-[85vh] flex flex-col overflow-hidden shadow-2xl backdrop-blur-xl">
            <div className="p-4 bg-[#183e52]/85 border-b border-white/20 flex items-center justify-between gap-3">
              <div>
                <div className="text-sm font-bold text-white flex items-center gap-2">
                  <ImageIcon className="w-4 h-4 text-amber-400" />
                  <span>{previewIdDoc.documentLabel}</span>
                  <span className="font-mono text-xs text-amber-300">({previewIdDoc.docId})</span>
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5 font-mono">
                  {previewIdDoc.relativePath} · {previewIdDoc.scannedByName}
                </div>
              </div>
              <div className="flex items-center gap-2">
                {canPrintExplorer && (
                  <button
                    type="button"
                    onClick={() => void handlePrintIdDoc(previewIdDoc)}
                    className="px-3 py-1.5 rounded-lg bg-[#1b3a4b] hover:bg-[#142238] text-white text-xs font-bold flex items-center gap-1.5 border border-amber-400/30"
                  >
                    <Printer className="w-3.5 h-3.5 text-amber-300" />
                    <span>طباعة</span>
                  </button>
                )}
                {previewIdBlobUrl && (
                  <a
                    href={previewIdBlobUrl}
                    download={previewIdDoc.fileName || previewIdDoc.pdfFilename}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>تنزيل الصورة</span>
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setPreviewIdDoc(null);
                    if (previewIdBlobUrl) {
                      URL.revokeObjectURL(previewIdBlobUrl);
                      setPreviewIdBlobUrl(null);
                    }
                  }}
                  className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 bg-slate-950 flex items-center justify-center overflow-auto p-4">
              {isLoadingIdPreview || !previewIdBlobUrl ? (
                <div className="text-xs text-slate-400">جاري تحميل الصورة من الأرشيف المركزي...</div>
              ) : previewIdDoc.mimeType === 'application/pdf' ||
                previewIdDoc.pdfFilename.toLowerCase().endsWith('.pdf') ? (
                <iframe
                  src={previewIdBlobUrl}
                  title={previewIdDoc.docId}
                  className="w-full h-full border-0"
                />
              ) : (
                <img
                  src={previewIdBlobUrl}
                  alt={previewIdDoc.documentLabel || previewIdDoc.docId}
                  className="max-w-full max-h-full object-contain rounded-lg shadow-xl"
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* نافذة تأكيد حذف مستند حساس مع سبب التدقيق */}
      {deleteDocTarget && (
        <div className="no-print fixed inset-0 z-50 bg-[#0a1d29]/75 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-[#1f4a60]/90 border border-rose-400/45 rounded-2xl w-full max-w-md p-5 space-y-4 text-right shadow-2xl backdrop-blur-xl">
            <h3 className="text-sm font-black text-rose-300">
              تأكيد حذف مستند من الأرشيف ({deleteDocTarget.fullName || deleteDocTarget.docId})
            </h3>
            <p className="text-xs text-slate-300">
              سيتم حذف الملف نهائياً وتوثيق عملية الحذف واسم الموظف والسبب في سجل التدقيق.
            </p>
            <div>
              <label className="block text-[11px] font-bold text-slate-300 mb-1">سبب الحذف (اختياري):</label>
              <input
                type="text"
                value={deleteDocReason}
                onChange={(e) => setDeleteDocReason(e.target.value)}
                placeholder="مثال: مسح مكرر أو صورة غير واضحة"
                className="w-full px-3 py-2 rounded-xl bg-[#0a121e] border border-slate-700 text-xs text-white focus:outline-none focus:border-rose-500"
              />
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setDeleteDocTarget(null);
                  setDeleteDocReason('');
                }}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={isDeletingDoc}
                onClick={() => void handleConfirmDeleteIdDoc()}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-60 text-white text-xs font-black"
              >
                {isDeletingDoc ? 'جاري الحذف...' : 'تأكيد الحذف'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* طبقة الطباعة المخصصة (صور أو صفحات PDF محولة لدقة عالية A4) */}
      {printPages.length > 0 && (
        <div className="hidden print-only">
          {printPages.map((src, idx) => (
            <div key={idx} className="print-attachment-page">
              <img src={src} alt={`صفحة ${idx + 1}`} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
