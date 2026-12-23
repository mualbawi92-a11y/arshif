import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Download,
  Eye,
  FolderPlus,
  Image as ImageIcon,
  Printer,
  RefreshCw,
  Search,
  X,
  Building2,
} from 'lucide-react';
import { Department, EmployeeFileType, IdArchiveDocument, OrgDepartment } from '../types';
import {
  AuthArchiveService,
  DatedArchiveFolderSummary,
} from '../services/authArchive';
import { ArchiveStorage } from '../services/storage';
import { ScannerBridgeService } from '../services/scannerBridge';
import { triggerBrowserPrintWhenReady } from '../services/printHelper';
import { PrintDialogModal } from './PrintDialogModal';
import { WindowsYellowFolderIcon } from './WindowsYellowFolderIcon';
import {
  getChildDepartments,
  getDepartmentPath,
  getDepartmentSection,
  getDescendantDeptIds,
  getOrgDepartmentIdForFolder,
  getOrgDepartmentName,
  groupFoldersByOrgDepartment,
} from '../utils/departmentTree';

interface EmployeeArchiveExplorerViewProps {
  orgDepartments?: OrgDepartment[];
  onCountChange?: (totalDocs: number) => void;
  onRefresh?: () => void;
}

export const EmployeeArchiveExplorerView: React.FC<EmployeeArchiveExplorerViewProps> = ({
  orgDepartments = [],
  onCountChange,
  onRefresh,
}) => {
  const [folders, setFolders] = useState<DatedArchiveFolderSummary[]>([]);
  const [centralFolders, setCentralFolders] = useState<Department[]>([]);
  const [documents, setDocuments] = useState<IdArchiveDocument[]>([]);
  const [todayFolder, setTodayFolder] = useState('');
  const [isLoading, setIsLoading] = useState(true);

  const [openFolderId, setOpenFolderId] = useState<string | null>(null);
  const [openDateFolder, setOpenDateFolder] = useState<string | null>(null);
  const [fileFilter, setFileFilter] = useState<'' | EmployeeFileType>('');

  // Search filters matching ArchiveExplorerView
  const [searchQuery, setSearchQuery] = useState('');
  const [searchDocId, setSearchDocId] = useState('');
  const [searchLabelOrUser, setSearchLabelOrUser] = useState('');
  const [searchDate, setSearchDate] = useState('');

  // Preview & Print state
  const [previewDoc, setPreviewDoc] = useState<IdArchiveDocument | null>(null);
  const [previewBlobUrl, setPreviewBlobUrl] = useState<string | null>(null);
  const [isLoadingPreview, setIsLoadingPreview] = useState(false);
  const [printPages, setPrintPages] = useState<string[]>([]);
  const [dialogPrintPages, setDialogPrintPages] = useState<string[]>([]);
  const [dialogPrintTitle, setDialogPrintTitle] = useState('');
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);
  const [printNotice, setPrintNotice] = useState('');
  const pdfIframeRef = useRef<HTMLIFrameElement>(null);

  // إضافة مجلد / مجلد فرعي مباشرة داخل سجل المعاملات
  const [showQuickFolderForm, setShowQuickFolderForm] = useState(false);
  const [quickFolderName, setQuickFolderName] = useState('');
  const [quickOrgDeptId, setQuickOrgDeptId] = useState<string>(
    () => orgDepartments[0]?.id || ''
  );
  const [folderActionError, setFolderActionError] = useState('');
  const [isCreatingFolder, setIsCreatingFolder] = useState(false);

  const [allCentralFolders, setAllCentralFolders] = useState<Department[]>([]);

  useEffect(() => {
    if (orgDepartments.length > 0 && (!quickOrgDeptId || !orgDepartments.some((o) => o.id === quickOrgDeptId))) {
      setQuickOrgDeptId(orgDepartments[0].id);
    }
  }, [orgDepartments, quickOrgDeptId]);

  const loadOverview = async () => {
    setIsLoading(true);
    try {
      const [overview, depts] = await Promise.all([
        AuthArchiveService.getAdminOverview(),
        ArchiveStorage.getDepartments(),
      ]);
      setFolders(overview.folders);
      setDocuments(overview.documents);
      setTodayFolder(overview.todayFolder);
      setAllCentralFolders(depts);
      setCentralFolders(depts.filter((d) => getDepartmentSection(d, depts) === 'transactions'));
      onCountChange?.(overview.documents.length);
    } catch {
      // ignore silently
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void loadOverview();
  }, []);

  useEffect(() => {
    const onFocus = () => {
      void loadOverview();
    };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, []);

  useEffect(() => {
    return () => {
      if (previewBlobUrl) URL.revokeObjectURL(previewBlobUrl);
    };
  }, [previewBlobUrl]);

  useEffect(() => {
    if (printPages.length === 0) return;
    const handleAfterPrint = () => setPrintPages([]);
    window.addEventListener('afterprint', handleAfterPrint);
    void triggerBrowserPrintWhenReady(printPages);
    return () => {
      window.removeEventListener('afterprint', handleAfterPrint);
    };
  }, [printPages]);

  const hasFieldFilters = Boolean(
    searchDocId.trim() || searchLabelOrUser.trim() || searchDate.trim() || fileFilter
  );
  const hasAnySearch = Boolean(searchQuery.trim() || hasFieldFilters);

  const clearAllFilters = () => {
    setSearchQuery('');
    setSearchDocId('');
    setSearchLabelOrUser('');
    setSearchDate('');
    setFileFilter('');
  };

  const normalizeForSearch = (value: unknown): string =>
    String(value ?? '')
      .trim()
      .toLowerCase()
      .replace(/[أإآ]/g, 'ا')
      .replace(/ة/g, 'ه')
      .replace(/ى/g, 'ي');

  const folderNameMap = new Map(centralFolders.map((f) => [f.id, f.name]));
  const getFolderLabel = (doc: IdArchiveDocument) =>
    doc.folderName ||
    folderNameMap.get(doc.fileType) ||
    (doc.fileType === 'general'
      ? 'المعاملات العامة'
      : doc.fileType === 'transfers'
      ? 'الحوالات'
      : doc.fileType === 'travelers'
      ? 'المسافرين'
      : doc.fileType);

  const bookFolderIds = new Set(
    allCentralFolders
      .filter((d) => getDepartmentSection(d, allCentralFolders) === 'books')
      .map((d) => d.id)
  );

  const groupedCentralTx = groupFoldersByOrgDepartment(centralFolders, orgDepartments);
  const extraTxFilterOptions = (() => {
    const centralSet = new Set(centralFolders.map((d) => d.id));
    const map = new Map<string, { id: string; label: string }>();
    for (const d of documents) {
      if (!bookFolderIds.has(d.fileType) && !centralSet.has(d.fileType) && !map.has(d.fileType)) {
        const lbl = getFolderLabel(d);
        map.set(d.fileType, { id: d.fileType, label: lbl });
      }
    }
    return Array.from(map.values());
  })();

  const selectedFolderScope = fileFilter
    ? new Set(getDescendantDeptIds(fileFilter, centralFolders))
    : null;

  const matchesDocFilters = (doc: IdArchiveDocument): boolean => {
    if (selectedFolderScope) {
      if (!selectedFolderScope.has(doc.fileType) && doc.fileType !== fileFilter) return false;
    } else if (fileFilter && doc.fileType !== fileFilter) {
      return false;
    }
    if (searchDate.trim() && doc.dateFolder !== searchDate.trim()) return false;

    const idQ = normalizeForSearch(searchDocId);
    if (
      idQ &&
      !normalizeForSearch(doc.idNumber).includes(idQ) &&
      !normalizeForSearch(doc.docId).includes(idQ)
    ) {
      return false;
    }

    const labelQ = normalizeForSearch(searchLabelOrUser);
    if (
      labelQ &&
      !normalizeForSearch(doc.fullName).includes(labelQ) &&
      !normalizeForSearch(doc.documentLabel).includes(labelQ) &&
      !normalizeForSearch(doc.scannedByName).includes(labelQ)
    ) {
      return false;
    }

    const q = normalizeForSearch(searchQuery);
    if (q) {
      const typeAr = getFolderLabel(doc);
      const hit =
        normalizeForSearch(doc.idNumber).includes(q) ||
        normalizeForSearch(doc.fullName).includes(q) ||
        normalizeForSearch(doc.docId).includes(q) ||
        normalizeForSearch(doc.documentLabel).includes(q) ||
        normalizeForSearch(doc.scannedByName).includes(q) ||
        normalizeForSearch(doc.dateFolder).includes(q) ||
        normalizeForSearch(typeAr).includes(q) ||
        normalizeForSearch(doc.fileName || doc.pdfFilename).includes(q);
      if (!hit) return false;
    }

    return true;
  };

  const normalizedQuery = normalizeForSearch(searchQuery);
  const centralFolderIdsSet = new Set(centralFolders.map((f) => f.id));

  // المجلدات الفرعية في المستوى المفتوح حالياً (الجذر أو داخل مجلد معاملات)
  const currentChildFolderCards = (() => {
    const childDepts = getChildDepartments(openFolderId, centralFolders);
    const items: Array<{
      id: string;
      name: string;
      orgDeptName: string;
      subCount: number;
      datesCount: number;
      docsCount: number;
    }> = childDepts.map((dept) => {
      const scopeIds = new Set(getDescendantDeptIds(dept.id, centralFolders));
      const docsInScope = documents.filter((d) => scopeIds.has(d.fileType));
      return {
        id: dept.id,
        name: dept.name,
        orgDeptName: getOrgDepartmentName(dept, centralFolders, orgDepartments),
        subCount: getChildDepartments(dept.id, centralFolders).length,
        datesCount: new Set(docsInScope.map((d) => d.dateFolder)).size,
        docsCount: docsInScope.length,
      };
    });

    if (!openFolderId) {
      const extraIds = new Set<string>();
      for (const d of documents) {
        if (!bookFolderIds.has(d.fileType) && !centralFolderIdsSet.has(d.fileType)) {
          extraIds.add(d.fileType);
        }
      }
      for (const extId of extraIds) {
        const docsInFolder = documents.filter((d) => d.fileType === extId);
        items.push({
          id: extId,
          name: getFolderLabel(docsInFolder[0]),
          orgDeptName: '',
          subCount: 0,
          datesCount: new Set(docsInFolder.map((d) => d.dateFolder)).size,
          docsCount: docsInFolder.length,
        });
      }
    }

    return items.filter((card) => {
      const cardScopeIds = centralFolderIdsSet.has(card.id)
        ? new Set(getDescendantDeptIds(card.id, centralFolders))
        : new Set([card.id]);
      if (fileFilter) {
        const filterAncestorsOrChildren =
          cardScopeIds.has(fileFilter) || Boolean(selectedFolderScope?.has(card.id));
        if (!filterAncestorsOrChildren) return false;
      }
      if (searchDate.trim()) {
        const hitDate = documents.some(
          (d) =>
            cardScopeIds.has(d.fileType) &&
            d.dateFolder === searchDate.trim() &&
            matchesDocFilters(d)
        );
        if (!hitDate) return false;
      }
      if (normalizedQuery || searchDocId.trim() || searchLabelOrUser.trim()) {
        const folderNameHit =
          normalizedQuery && normalizeForSearch(card.name).includes(normalizedQuery);
        const anyDocHit = documents.some(
          (d) => cardScopeIds.has(d.fileType) && matchesDocFilters(d)
        );
        if (!folderNameHit && !anyDocHit) return false;
      }
      return true;
    });
  })();

  const parentFolderCards = currentChildFolderCards;

  const datedFoldersInOpenParent = openFolderId
    ? (() => {
        const grouped = new Map<string, number>();
        for (const d of documents) {
          if (d.fileType !== openFolderId) continue;
          if (searchDate.trim() && d.dateFolder !== searchDate.trim()) continue;
          if (
            normalizedQuery &&
            !normalizeForSearch(d.dateFolder).includes(normalizedQuery) &&
            !matchesDocFilters(d)
          ) {
            continue;
          }
          if ((searchDocId.trim() || searchLabelOrUser.trim()) && !matchesDocFilters(d)) {
            continue;
          }
          grouped.set(d.dateFolder, (grouped.get(d.dateFolder) || 0) + 1);
        }
        return Array.from(grouped.entries())
          .sort((a, b) => b[0].localeCompare(a[0]))
          .map(([dateFolder, totalCount]) => ({ dateFolder, totalCount }));
      })()
    : [];

  const docsInOpenFolder = openDateFolder
    ? documents.filter(
        (d) =>
          d.dateFolder === openDateFolder &&
          (!openFolderId || d.fileType === openFolderId) &&
          matchesDocFilters(d)
      )
    : [];

  const openScopeSet =
    openFolderId && centralFolderIdsSet.has(openFolderId)
      ? new Set(getDescendantDeptIds(openFolderId, centralFolders))
      : openFolderId
      ? new Set([openFolderId])
      : null;

  const globalMatchingDocs =
    !openDateFolder && hasAnySearch
      ? documents.filter(
          (d) =>
            !bookFolderIds.has(d.fileType) &&
            (!openScopeSet || openScopeSet.has(d.fileType)) &&
            matchesDocFilters(d)
        )
      : [];

  const openBreadcrumbPath = openFolderId
    ? getDepartmentPath(openFolderId, centralFolders)
    : [];

  const openFolderLabel = openFolderId
    ? folderNameMap.get(openFolderId) ||
      (openFolderId === 'transfers'
        ? 'الحوالات'
        : openFolderId === 'travelers'
        ? 'المسافرين'
        : openFolderId)
    : '';

  const handleCreateQuickTxFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    setFolderActionError('');
    const cleanName = quickFolderName.trim();
    if (!cleanName) {
      setFolderActionError('يرجى إدخال اسم المجلد أولاً.');
      return;
    }

    const parentId = openFolderId && centralFolderIdsSet.has(openFolderId) ? openFolderId : null;
    const duplicate = centralFolders.some(
      (d) =>
        (d.parentId || null) === parentId &&
        d.name.trim().toLowerCase() === cleanName.toLowerCase()
    );
    if (duplicate) {
      setFolderActionError('يوجد مجلد بنفس الاسم ضمن هذا المستوى مسبقاً.');
      return;
    }

    setIsCreatingFolder(true);
    try {
      const targetOrgId = parentId
        ? centralFolders.find((d) => d.id === parentId)?.orgDepartmentId || null
        : quickOrgDeptId || orgDepartments[0]?.id || null;
      await ArchiveStorage.addDepartment(cleanName, parentId, 'transactions', targetOrgId);
      setQuickFolderName('');
      setShowQuickFolderForm(false);
      await loadOverview();
      onRefresh?.();
    } catch (err: any) {
      setFolderActionError(err?.message || 'تعذر إنشاء المجلد.');
    } finally {
      setIsCreatingFolder(false);
    }
  };

  const handleOpenDoc = async (doc: IdArchiveDocument) => {
    setPreviewDoc(doc);
    setIsLoadingPreview(true);
    if (previewBlobUrl) {
      URL.revokeObjectURL(previewBlobUrl);
      setPreviewBlobUrl(null);
    }
    try {
      const url = await AuthArchiveService.fetchDocumentBlobUrl(doc.docId);
      setPreviewBlobUrl(url);
    } catch {
      setPreviewDoc(null);
    } finally {
      setIsLoadingPreview(false);
    }
  };

  const handlePrintDoc = async (doc: IdArchiveDocument) => {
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
        setDialogPrintTitle(`${doc.documentLabel} (${doc.docId})`);
        setIsPrintModalOpen(true);
      } else {
        setPrintPages([dataUrl]);
      }
    } catch {
      // ignore print errors silently
    }
  };

  return (
    <div className="space-y-4 w-full flex-1 text-right print:max-w-none print:space-y-0">
      {/* نافذة مستعرض الملفات على غرار ويندوز — مطابقة تماماً لقسم سجل الكتب (الأقسام) */}
      <div className="no-print rounded-2xl bg-[#142238] border border-slate-800 shadow-2xl overflow-hidden">
        {/* شريط العنوان والمسار والبحث */}
        <div className="p-4 bg-[#0e192a] border-b border-slate-800 space-y-3">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0 flex-wrap">
              {(openFolderId || openDateFolder) && (
                <button
                  type="button"
                  onClick={() => {
                    if (openDateFolder) {
                      setOpenDateFolder(null);
                    } else {
                      const currentNode = centralFolders.find((f) => f.id === openFolderId);
                      const parentUp =
                        currentNode?.parentId && centralFolderIdsSet.has(currentNode.parentId)
                          ? currentNode.parentId
                          : null;
                      setOpenFolderId(parentUp);
                    }
                    setFileFilter('');
                    setSearchQuery('');
                    setShowQuickFolderForm(false);
                  }}
                  className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold transition flex items-center gap-1.5 shrink-0"
                  title="رجوع للمستوى الأعلى"
                >
                  <ArrowRight className="w-4 h-4" />
                  <span>رجوع</span>
                </button>
              )}

              {/* شريط المسار (Breadcrumb) */}
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-200 bg-[#0a121e] border border-slate-800 px-3.5 py-2 rounded-xl min-w-0 flex-1 md:flex-initial overflow-x-auto">
                <button
                  type="button"
                  onClick={() => {
                    setOpenFolderId(null);
                    setOpenDateFolder(null);
                    setShowQuickFolderForm(false);
                    clearAllFilters();
                  }}
                  className={`whitespace-nowrap transition ${
                    openFolderId || openDateFolder
                      ? 'text-slate-400 hover:text-amber-400'
                      : 'text-amber-400'
                  }`}
                >
                  سجل المعاملات
                </button>

                {openBreadcrumbPath.length > 0 ? (
                  openBreadcrumbPath.map((node, idx) => {
                    const isLast = !openDateFolder && idx === openBreadcrumbPath.length - 1;
                    return (
                      <React.Fragment key={node.id}>
                        <span className="text-slate-600 select-none">/</span>
                        <button
                          type="button"
                          onClick={() => {
                            setOpenFolderId(node.id);
                            setOpenDateFolder(null);
                            setSearchQuery('');
                            setShowQuickFolderForm(false);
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
                ) : openFolderId ? (
                  <>
                    <span className="text-slate-600 select-none">/</span>
                    <button
                      type="button"
                      onClick={() => {
                        setOpenDateFolder(null);
                        setSearchQuery('');
                      }}
                      className={`whitespace-nowrap transition ${
                        openDateFolder
                          ? 'text-slate-400 hover:text-amber-300'
                          : 'text-amber-400'
                      }`}
                    >
                      {openFolderLabel}
                    </button>
                  </>
                ) : null}

                {openDateFolder && (
                  <>
                    <span className="text-slate-600 select-none">/</span>
                    <span className="text-amber-400 font-mono whitespace-nowrap">
                      {openDateFolder}
                    </span>
                  </>
                )}
              </div>

              <div className="hidden sm:flex items-center gap-2 text-xs text-slate-400 tabular-nums whitespace-nowrap">
                {openDateFolder ? (
                  <span>{docsInOpenFolder.length} صورة هوية</span>
                ) : openFolderId ? (
                  <>
                    {currentChildFolderCards.length > 0 && (
                      <>
                        <span>{currentChildFolderCards.length} مجلد فرعي</span>
                        <span aria-hidden="true">·</span>
                      </>
                    )}
                    <span>{datedFoldersInOpenParent.length} مجلد مؤرخ</span>
                  </>
                ) : (
                  <>
                    <span>{parentFolderCards.length} مجلد</span>
                    <span aria-hidden="true">·</span>
                    <span>{documents.length} صورة هوية</span>
                  </>
                )}
              </div>
            </div>

            {/* مربع البحث السريع وزر التحديث وإضافة مجلد */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 sm:w-56">
                <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={
                    openDateFolder
                      ? 'بحث بالاسم أو الموظف أو DOC-...'
                      : 'بحث عن مجلد تاريخ أو هوية...'
                  }
                  className="w-full pr-9 pl-3 py-2 rounded-xl bg-[#0a121e] border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-500"
                />
              </div>

              <button
                type="button"
                disabled={isLoading}
                onClick={() => void loadOverview()}
                className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-amber-300 font-bold text-xs transition flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`}
                />
                <span>تحديث</span>
              </button>

              {!openDateFolder && (
                <button
                  type="button"
                  onClick={() => {
                    setFolderActionError('');
                    setShowQuickFolderForm((v) => !v);
                  }}
                  className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-amber-300 font-bold text-xs transition flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <FolderPlus className="w-3.5 h-3.5" />
                  <span>{openFolderId ? 'إضافة مجلد فرعي' : 'إضافة مجلد'}</span>
                </button>
              )}
            </div>
          </div>

          {/* شريط البحث المتخصص: رقم الهوية · الاسم الثلاثي · التاريخ · الملف */}
          <div className="p-3 rounded-xl bg-[#0a121e] border border-slate-800 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5 items-end">
            <div className="lg:col-span-3">
              <label className="block text-[11px] font-bold text-slate-400 mb-1">
                بحث برقم الهوية:
              </label>
              <input
                type="text"
                value={searchDocId}
                onChange={(e) => setSearchDocId(e.target.value)}
                placeholder="مثال: 99412830 أو DOC-..."
                className="w-full px-3 py-1.5 rounded-lg bg-[#142238] border border-slate-700 text-xs text-white placeholder-slate-500 font-mono focus:outline-none focus:border-amber-500"
              />
            </div>

            <div className="lg:col-span-4">
              <label className="block text-[11px] font-bold text-slate-400 mb-1">
                بحث بالاسم الثلاثي أو الموظف:
              </label>
              <input
                type="text"
                value={searchLabelOrUser}
                onChange={(e) => setSearchLabelOrUser(e.target.value)}
                placeholder="اكتب الاسم الثلاثي أو اسم الموظف..."
                className="w-full px-3 py-1.5 rounded-lg bg-[#142238] border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-500"
              />
            </div>

            <div className="lg:col-span-2">
              <label className="block text-[11px] font-bold text-slate-400 mb-1">
                بحث بالتاريخ:
              </label>
              <input
                type="date"
                value={searchDate}
                onChange={(e) => setSearchDate(e.target.value)}
                className="w-full px-3 py-1.5 rounded-lg bg-[#142238] border border-slate-700 text-xs text-white font-mono focus:outline-none focus:border-amber-500"
              />
            </div>

            <div className="lg:col-span-2">
              <label className="block text-[11px] font-bold text-slate-400 mb-1">
                المجلد:
              </label>
              <select
                value={fileFilter}
                onChange={(e) =>
                  setFileFilter(e.target.value as '' | EmployeeFileType)
                }
                className="w-full px-2.5 py-1.5 rounded-lg bg-[#142238] border border-slate-700 text-xs text-white focus:outline-none focus:border-amber-500"
              >
                <option value="">الكل</option>
                {groupedCentralTx.map((group) => (
                  <optgroup
                    key={group.orgDept?.id || '__unassigned__'}
                    label={group.orgDept ? `القسم: ${group.orgDept.name}` : 'مجلدات عامة'}
                  >
                    {group.folders.map(({ dept, depth }) => (
                      <option key={dept.id} value={dept.id}>
                        {depth > 0 ? `${'— '.repeat(depth)}↳ ${dept.name}` : dept.name}
                      </option>
                    ))}
                  </optgroup>
                ))}
                {extraTxFilterOptions.length > 0 && (
                  <optgroup label="مجلدات سابقة">
                    {extraTxFilterOptions.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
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
          </div>

          {/* نموذج إضافة مجلد / مجلد فرعي سريع داخل سجل المعاملات */}
          {!openDateFolder && showQuickFolderForm && (
            <form
              onSubmit={(e) => void handleCreateQuickTxFolder(e)}
              className="p-3 rounded-xl bg-[#0a121e] border border-amber-500/40 flex flex-col sm:flex-row items-stretch sm:items-center gap-2"
            >
              {!openFolderId && orgDepartments.length > 0 && (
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
                value={quickFolderName}
                onChange={(e) => setQuickFolderName(e.target.value)}
                placeholder={
                  openFolderId
                    ? `اسم المجلد الفرعي الجديد داخل "${openFolderLabel}"...`
                    : 'اسم مجلد المعاملات الجديد (مثال: الصرافة، الجوازات...)...'
                }
                className="flex-1 px-3 py-2 rounded-lg bg-[#142238] border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-500"
              />
              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  disabled={isCreatingFolder}
                  className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-slate-950 font-bold text-xs transition"
                >
                  {isCreatingFolder ? 'جاري الإنشاء...' : 'إنشاء المجلد'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowQuickFolderForm(false);
                    setQuickFolderName('');
                    setFolderActionError('');
                  }}
                  className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold transition"
                >
                  إلغاء
                </button>
              </div>
            </form>
          )}

          {folderActionError && (
            <div className="p-2.5 rounded-xl bg-rose-950/50 border border-rose-500/40 text-rose-200 text-xs flex items-center justify-between gap-2">
              <span>{folderActionError}</span>
              <button
                type="button"
                onClick={() => setFolderActionError('')}
                className="text-rose-300 hover:text-white font-bold"
              >
                إغلاق
              </button>
            </div>
          )}

          {printNotice && (
            <div className="p-2.5 rounded-xl bg-emerald-950/50 border border-emerald-500/40 text-emerald-300 text-xs flex items-center gap-2">
              <Printer className="w-4 h-4 shrink-0" />
              <span>{printNotice}</span>
            </div>
          )}
        </div>

        {/* المحتوى: المجلدات الرئيسية -> المجلدات الفرعية ومجلدات التاريخ -> الصور */}
        {!openDateFolder ? (
          <div className="p-6 md:p-8 min-h-[420px]">
            {!openFolderId ? (
              orgDepartments.length === 0 && parentFolderCards.length === 0 && !hasAnySearch ? (
                <div className="py-16 text-center space-y-3">
                  <div className="mx-auto w-24 h-20 opacity-50 flex items-center justify-center">
                    <WindowsYellowFolderIcon hasFiles={false} />
                  </div>
                  <p className="text-sm font-bold text-slate-200">
                    لا توجد مجلدات مضافة حالياً
                  </p>
                  <p className="text-xs text-slate-400 max-w-md mx-auto">
                    أضف مجلد معاملات جديد من الزر أعلاه، أو عند أرشفة أي معاملة بالسكنر يُنشأ مجلد تاريخ اليوم (
                    <span className="font-mono text-amber-400">{todayFolder || 'YYYY-MM-DD'}</span>
                    ) تلقائياً.
                  </p>
                  <div className="pt-2">
                    <button
                      type="button"
                      onClick={() => setShowQuickFolderForm(true)}
                      className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs transition inline-flex items-center gap-1.5"
                    >
                      <FolderPlus className="w-4 h-4" />
                      <span>إضافة مجلد جديد</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-6">
                  {(() => {
                    const renderTxFolderCard = (
                      card: (typeof parentFolderCards)[number],
                      showOrgBadge: boolean
                    ) => (
                      <button
                        key={card.id}
                        type="button"
                        onClick={() => {
                          setOpenFolderId(card.id);
                          setSearchQuery('');
                          setShowQuickFolderForm(false);
                        }}
                        className="group flex flex-col items-center p-4 rounded-xl border border-transparent hover:border-amber-400/35 hover:bg-slate-800/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 transition duration-150 text-center"
                      >
                        <div className="transform transition-transform duration-150 group-hover:-translate-y-0.5 group-hover:scale-[1.03]">
                          <WindowsYellowFolderIcon
                            hasFiles={card.docsCount > 0 || card.subCount > 0}
                            className="w-24 h-20"
                          />
                        </div>

                        <span className="mt-2 text-xs font-bold text-slate-100 group-hover:text-amber-300 transition-colors leading-snug">
                          {card.name}
                        </span>

                        {showOrgBadge && card.orgDeptName && (
                          <span className="mt-1 px-2 py-0.5 rounded bg-slate-800/90 border border-slate-700 text-[10px] font-bold text-amber-300/90 max-w-full truncate">
                            {card.orgDeptName}
                          </span>
                        )}

                        <span className="mt-1 text-[11px] text-slate-400 tabular-nums">
                          {card.docsCount === 0 && card.subCount === 0
                            ? 'مجلد فارغ'
                            : [
                                card.subCount > 0
                                  ? card.subCount === 1
                                    ? 'مجلد فرعي واحد'
                                    : `${card.subCount} مجلد فرعي`
                                  : '',
                                card.docsCount > 0
                                  ? `${card.datesCount} مؤرخ · ${card.docsCount} ${
                                      card.docsCount === 1 ? 'صورة' : 'صور'
                                    }`
                                  : '',
                              ]
                                .filter(Boolean)
                                .join(' · ')}
                        </span>
                      </button>
                    );

                    if (orgDepartments.length > 0) {
                      const validOrgIds = new Set(orgDepartments.map((o) => o.id));
                      const deptById = new Map(centralFolders.map((d) => [d.id, d]));
                      const getCardOrgId = (cardId: string): string | null => {
                        const d = deptById.get(cardId);
                        if (!d) return null;
                        const oid = getOrgDepartmentIdForFolder(d, centralFolders);
                        return oid && validOrgIds.has(oid) ? oid : null;
                      };

                      const orgSections = orgDepartments
                        .map((org) => ({
                          org,
                          cards: parentFolderCards.filter((c) => getCardOrgId(c.id) === org.id),
                        }))
                        .filter((sec) => !hasAnySearch || sec.cards.length > 0);

                      const unassignedCards = parentFolderCards.filter((c) => !getCardOrgId(c.id));

                      if (hasAnySearch && parentFolderCards.length === 0) {
                        return (
                          <div className="py-10 text-center text-xs text-slate-400">
                            لا توجد مجلدات مطابقة لمعايير البحث.
                          </div>
                        );
                      }

                      return (
                        <div className="space-y-5">
                          {orgSections.map(({ org, cards }, idx) => (
                            <div
                              key={org.id}
                              className="rounded-2xl bg-[#0e192a]/70 border border-slate-800 overflow-hidden"
                            >
                              <div className="px-4 py-3 bg-[#0a121e]/80 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-2.5">
                                  <div className="w-8 h-8 rounded-lg bg-amber-500/15 border border-amber-500/30 flex items-center justify-center shrink-0">
                                    <Building2 className="w-4 h-4 text-amber-400" />
                                  </div>
                                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                                    <span>{idx + 1}. {org.name}</span>
                                    <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-slate-800 text-amber-300 border border-slate-700 tabular-nums">
                                      {cards.length} مجلد
                                    </span>
                                  </h3>
                                </div>

                                <button
                                  type="button"
                                  onClick={() => {
                                    setQuickOrgDeptId(org.id);
                                    setShowQuickFolderForm(true);
                                  }}
                                  className="px-3 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-300 text-[11px] font-bold transition inline-flex items-center gap-1.5"
                                >
                                  <FolderPlus className="w-3.5 h-3.5" />
                                  <span>إضافة مجلد في هذا القسم</span>
                                </button>
                              </div>

                              <div className="p-4">
                                {cards.length === 0 ? (
                                  <div className="py-5 text-center text-xs text-slate-400">
                                    لا توجد مجلدات معاملات داخل قسم «{org.name}» بعد.
                                  </div>
                                ) : (
                                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                                    {cards.map((card) => renderTxFolderCard(card, false))}
                                  </div>
                                )}
                              </div>
                            </div>
                          ))}

                          {unassignedCards.length > 0 && (
                            <div className="rounded-2xl bg-[#0e192a]/50 border border-slate-800 overflow-hidden">
                              <div className="px-4 py-3 bg-[#0a121e]/80 border-b border-slate-800">
                                <span className="text-xs font-bold text-slate-300">
                                  مجلدات معاملات عامة
                                </span>
                              </div>
                              <div className="p-4 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                                {unassignedCards.map((card) => renderTxFolderCard(card, false))}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    }

                    return parentFolderCards.length > 0 ? (
                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                        {parentFolderCards.map((card) => renderTxFolderCard(card, true))}
                      </div>
                    ) : (
                      <div className="py-10 text-center text-xs text-slate-400">
                        لا توجد مجلدات مطابقة لمعايير البحث.
                      </div>
                    );
                  })()}
                </div>
              )
            ) : currentChildFolderCards.length === 0 &&
              datedFoldersInOpenParent.length === 0 &&
              !hasAnySearch ? (
              <div className="py-16 text-center space-y-3">
                <div className="mx-auto w-24 h-20 opacity-50 flex items-center justify-center">
                  <WindowsYellowFolderIcon hasFiles={false} />
                </div>
                <p className="text-sm font-bold text-slate-200">
                  مجلد «{openFolderLabel}» فارغ حالياً
                </p>
                <p className="text-xs text-slate-400 max-w-md mx-auto">
                  عند سحب أي مستمسك داخل «{openFolderLabel}»، سيظهر هنا مجلد أصفر بتاريخ اليوم (
                  <span className="font-mono text-amber-400">{todayFolder || 'YYYY-MM-DD'}</span>
                  )، أو يمكنك إضافة مجلد فرعي بداخله.
                </p>
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => setShowQuickFolderForm(true)}
                    className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-amber-300 font-bold text-xs transition inline-flex items-center gap-1.5"
                  >
                    <FolderPlus className="w-3.5 h-3.5" />
                    <span>إضافة مجلد فرعي هنا</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-6">
                {currentChildFolderCards.length > 0 || datedFoldersInOpenParent.length > 0 ? (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                    {currentChildFolderCards.map((sub) => (
                      <button
                        key={sub.id}
                        type="button"
                        onClick={() => {
                          setOpenFolderId(sub.id);
                          setSearchQuery('');
                          setShowQuickFolderForm(false);
                        }}
                        className="group flex flex-col items-center p-4 rounded-xl border border-transparent hover:border-amber-400/35 hover:bg-slate-800/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 transition duration-150 text-center"
                      >
                        <div className="transform transition-transform duration-150 group-hover:-translate-y-0.5 group-hover:scale-[1.03]">
                          <WindowsYellowFolderIcon
                            hasFiles={sub.docsCount > 0 || sub.subCount > 0}
                            className="w-24 h-20"
                          />
                        </div>
                        <span className="mt-2 text-xs font-bold text-slate-100 group-hover:text-amber-300 transition-colors leading-snug">
                          {sub.name}
                        </span>
                        <span className="mt-1 text-[11px] text-slate-400 tabular-nums">
                          {sub.docsCount === 0 && sub.subCount === 0
                            ? 'مجلد فارغ'
                            : [
                                sub.subCount > 0 ? `${sub.subCount} فرعي` : '',
                                sub.docsCount > 0
                                  ? `${sub.datesCount} مؤرخ · ${sub.docsCount} ${
                                      sub.docsCount === 1 ? 'صورة' : 'صور'
                                    }`
                                  : '',
                              ]
                                .filter(Boolean)
                                .join(' · ')}
                        </span>
                      </button>
                    ))}

                    {datedFoldersInOpenParent.map((folder) => (
                      <button
                        key={`${openFolderId}-${folder.dateFolder}`}
                        type="button"
                        onClick={() => {
                          setOpenDateFolder(folder.dateFolder);
                          setSearchQuery('');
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
                          {folder.totalCount === 1
                            ? 'صورة هوية واحدة'
                            : folder.totalCount === 2
                            ? 'صورتان'
                            : `${folder.totalCount} صور`}
                        </span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="py-10 text-center text-xs text-slate-400">
                    لا توجد مجلدات مؤرخة مطابقة لمعايير البحث داخل «{openFolderLabel}».
                  </div>
                )}
              </div>
            )}

            <div className="mt-6">

                {hasAnySearch && (
                  <div className="rounded-xl border border-slate-800 overflow-hidden bg-[#0a121e]">
                    <div className="px-4 py-3 bg-[#0e192a] border-b border-slate-800 flex items-center justify-between text-xs">
                      <span className="font-bold text-amber-400">
                        نتائج البحث في الهويات المؤرخة ({globalMatchingDocs.length} صورة)
                      </span>
                      <button
                        type="button"
                        onClick={clearAllFilters}
                        className="text-[11px] text-slate-400 hover:text-white font-bold"
                      >
                        إلغاء البحث
                      </button>
                    </div>

                    {globalMatchingDocs.length === 0 ? (
                      <div className="p-10 text-center text-xs text-slate-400">
                        لا توجد هويات مطابقة لمعايير البحث المدخلة.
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
                              <th className="py-3 px-4">المجلد المؤرخ</th>
                              <th className="py-3 px-4 text-center">معاينة الصورة وطباعة</th>
                              <th className="py-3 px-4 text-center">تنزيل</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-800/80 text-slate-200">
                            {globalMatchingDocs.map((doc) => (
                              <tr key={doc.docId} className="hover:bg-slate-800/40 transition">
                                <td className="py-3 px-4 font-mono tabular-nums font-bold text-amber-400 whitespace-nowrap">
                                  {doc.idNumber || doc.docId}
                                </td>
                                <td className="py-3 px-4 font-bold text-slate-100 max-w-[220px] truncate">
                                  {doc.fullName || doc.documentLabel || '—'}
                                </td>
                                <td className="py-3 px-4 whitespace-nowrap">
                                  <span
                                    className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                                      doc.fileType === 'transfers'
                                        ? 'bg-amber-500/20 text-amber-300'
                                        : doc.fileType === 'travelers'
                                        ? 'bg-[#1b3a4b] text-amber-300 border border-amber-500/30'
                                        : 'bg-emerald-500/20 text-emerald-300'
                                    }`}
                                  >
                                    {getFolderLabel(doc)}
                                  </span>
                                </td>
                                <td className="py-3 px-4 text-slate-300 whitespace-nowrap">
                                  {doc.scannedByName}
                                </td>
                                <td className="py-3 px-4 whitespace-nowrap">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setOpenFolderId(doc.fileType);
                                      setOpenDateFolder(doc.dateFolder);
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
                                      onClick={() => void handleOpenDoc(doc)}
                                      className="px-3 py-1.5 rounded-lg bg-[#1b3a4b] hover:bg-[#234b60] text-amber-300 border border-amber-500/40 text-[11px] font-bold transition inline-flex items-center gap-1.5"
                                    >
                                      <Eye className="w-3.5 h-3.5" />
                                      <span>معاينة الصورة</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => void handlePrintDoc(doc)}
                                      className="px-2.5 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 text-[11px] font-bold transition inline-flex items-center gap-1"
                                    >
                                      <Printer className="w-3.5 h-3.5" />
                                      <span>طباعة</span>
                                    </button>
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
                )}
            </div>
          </div>
        ) : (
          /* محتوى المجلد المؤرخ المفتوح — بنفس جدول سجل الكتب */
          <div className="min-h-[420px]">
            {docsInOpenFolder.length === 0 ? (
              <div className="p-16 text-center text-xs text-slate-400">
                لا توجد صور هويات مطابقة داخل هذا المجلد.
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
                    {docsInOpenFolder.map((doc) => (
                      <tr key={doc.docId} className="hover:bg-slate-800/40 transition">
                        <td className="py-3 px-4 font-mono tabular-nums font-bold text-amber-400 whitespace-nowrap">
                          {doc.idNumber || doc.docId}
                        </td>
                        <td className="py-3 px-4 font-bold text-slate-100 max-w-[230px] truncate">
                          {doc.fullName || doc.documentLabel || '—'}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span
                            className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                              doc.fileType === 'transfers'
                                ? 'bg-amber-500/20 text-amber-300'
                                : doc.fileType === 'travelers'
                                ? 'bg-[#1b3a4b] text-amber-300 border border-amber-500/30'
                                : 'bg-emerald-500/20 text-emerald-300'
                            }`}
                          >
                            {getFolderLabel(doc)}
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
                              onClick={() => void handleOpenDoc(doc)}
                              className="px-3 py-1.5 rounded-lg bg-[#1b3a4b] hover:bg-[#234b60] text-amber-300 border border-amber-500/40 text-[11px] font-bold transition inline-flex items-center gap-1.5"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>معاينة الصورة</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => void handlePrintDoc(doc)}
                              className="px-2.5 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 text-[11px] font-bold transition inline-flex items-center gap-1"
                              title="طباعة الصورة مباشرة"
                            >
                              <Printer className="w-3.5 h-3.5" />
                              <span>طباعة</span>
                            </button>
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
        )}
      </div>

      {/* نافذة معاينة الصورة / الوثيقة */}
      {previewDoc && (
        <div className="no-print fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#142238] border border-slate-700 rounded-2xl w-full max-w-4xl h-[85vh] flex flex-col overflow-hidden">
            <div className="p-4 border-b border-slate-800 flex items-center justify-between gap-3">
              <div>
                <div className="text-sm font-bold text-white flex items-center gap-2">
                  <ImageIcon className="w-4 h-4 text-amber-400" />
                  <span>{previewDoc.documentLabel}</span>
                  <span className="font-mono text-xs text-amber-400">
                    ({previewDoc.docId})
                  </span>
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5 font-mono">
                  {previewDoc.relativePath} · {previewDoc.scannedByName}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handlePrintDoc(previewDoc)}
                  className="px-3 py-1.5 rounded-lg bg-[#1b3a4b] hover:bg-[#234b60] border border-amber-400/30 text-white text-xs font-bold flex items-center gap-1.5"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>طباعة</span>
                </button>
                {previewBlobUrl && (
                  <a
                    href={previewBlobUrl}
                    download={previewDoc.fileName || previewDoc.pdfFilename}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>تنزيل</span>
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setPreviewDoc(null);
                    if (previewBlobUrl) {
                      URL.revokeObjectURL(previewBlobUrl);
                      setPreviewBlobUrl(null);
                    }
                  }}
                  className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 bg-slate-950 flex items-center justify-center overflow-auto p-4">
              {isLoadingPreview || !previewBlobUrl ? (
                <div className="text-xs text-slate-400">
                  جاري تحميل الصورة من الأرشيف المركزي...
                </div>
              ) : previewDoc.mimeType === 'application/pdf' ||
                previewDoc.pdfFilename.toLowerCase().endsWith('.pdf') ? (
                <iframe
                  ref={pdfIframeRef}
                  src={previewBlobUrl}
                  title={previewDoc.docId}
                  className="w-full h-full border-0"
                />
              ) : (
                <img
                  src={previewBlobUrl}
                  alt={previewDoc.documentLabel || previewDoc.docId}
                  className="max-w-full max-h-full object-contain rounded-lg shadow-xl"
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* نافذة اختيار الطابعة المحلية في Windows */}
      <PrintDialogModal
        isOpen={isPrintModalOpen}
        onClose={() => setIsPrintModalOpen(false)}
        pages={dialogPrintPages}
        documentTitle={dialogPrintTitle || 'صورة هوية مؤرخة'}
        onBrowserPrintFallback={() => setPrintPages(dialogPrintPages)}
        onPrinted={(printerName) => {
          setPrintNotice(`تم إرسال الصورة للطباعة على الطابعة: ${printerName}`);
          setTimeout(() => setPrintNotice(''), 4000);
        }}
      />

      {/* طبقة الطباعة المخصصة */}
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
