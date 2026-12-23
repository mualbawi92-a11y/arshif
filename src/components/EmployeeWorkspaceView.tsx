import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Scan,
  Save,
  Trash2,
  Eye,
  Search,
  CheckCircle,
  AlertCircle,
  Plus,
  X,
  Lock,
  Settings,
  FolderOpen,
  Download,
  Image as ImageIcon,
  RefreshCw,
  Monitor,
  ArrowRight,
  Printer,
  Crop,
  RotateCw,
  Sparkles,
} from 'lucide-react';
import {
  Department,
  EmployeeFileType,
  IdArchiveDocument,
  OrgDepartment,
  ScanSizeMode,
  ScanSourceMode,
  SystemUser,
} from '../types';
import { AuthArchiveService } from '../services/authArchive';
import { ArchiveStorage } from '../services/storage';
import { ScannerBridgeService } from '../services/scannerBridge';
import { useAutoDevices } from '../services/deviceAutoManager';
import { BrowserScannerService } from '../services/browserScanner';
import { triggerBrowserPrintWhenReady } from '../services/printHelper';
import { renderAllPdfPagesToImages } from '../services/pdfRenderer';
import {
  SCAN_SIZE_OPTIONS,
  cropScannedImageByMode,
  rotateImageByDegrees,
} from '../services/scanCropper';
import { ScannerModal } from './ScannerModal';
import { ImageCropModal } from './ImageCropModal';
import { PrintDialogModal } from './PrintDialogModal';
import { ScanProgressBanner } from './ScanProgressBanner';
import { WindowsYellowFolderIcon } from './WindowsYellowFolderIcon';
import { SearchableFolderDropdown } from './SearchableFolderDropdown';

export type EmployeeSection = 'scan' | 'records';

interface EmployeeWorkspaceViewProps {
  user: SystemUser;
  activeSection: EmployeeSection;
  onSectionChange: (section: EmployeeSection) => void;
  orgDepartments?: OrgDepartment[];
  departments?: Department[];
  stayOnScanAfterSave?: boolean;
  onScanSaved?: (doc: IdArchiveDocument) => void;
  onNavigateToSettings?: () => void;
}

function getLocalTodayFolder(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('تعذر قراءة الصورة الممسوحة'));
    img.src = src;
  });
}

async function combineImagesIntoSingleImage(images: string[]): Promise<string> {
  if (images.length === 0) {
    throw new Error('لا توجد صور ممسوحة للحفظ');
  }
  if (images.length === 1) {
    return images[0];
  }

  const loaded = await Promise.all(images.map((src) => loadImageElement(src)));
  const gap = 24;
  const maxW = Math.max(...loaded.map((img) => img.naturalWidth || 1200));
  const totalH =
    loaded.reduce((acc, img) => {
      const scale = maxW / (img.naturalWidth || maxW);
      return acc + Math.round((img.naturalHeight || 900) * scale);
    }, 0) +
    gap * (loaded.length - 1);

  const canvas = document.createElement('canvas');
  canvas.width = maxW;
  canvas.height = totalH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return images[0];
  }

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  let y = 0;
  for (const img of loaded) {
    const scale = maxW / (img.naturalWidth || maxW);
    const drawH = Math.round((img.naturalHeight || 900) * scale);
    ctx.drawImage(img, 0, y, maxW, drawH);
    y += drawH + gap;
  }

  return canvas.toDataURL('image/jpeg', 0.94);
}

function isDocumentPdf(doc: IdArchiveDocument): boolean {
  return (
    doc.mimeType === 'application/pdf' ||
    doc.pdfFilename.toLowerCase().endsWith('.pdf')
  );
}

export const EmployeeWorkspaceView: React.FC<EmployeeWorkspaceViewProps> = ({
  user,
  activeSection,
  onSectionChange,
  orgDepartments: passedOrgDepartments,
  departments: passedDepartments,
  stayOnScanAfterSave = false,
  onScanSaved,
  onNavigateToSettings,
}) => {
  const [orgDepartments, setOrgDepartments] = useState<OrgDepartment[]>(
    () => passedOrgDepartments || []
  );
  const [enabledFolders, setEnabledFolders] = useState<Department[]>([]);
  const [isLoadingFolders, setIsLoadingFolders] = useState(true);

  const [activeFile, setActiveFile] = useState<EmployeeFileType>('');

  // Records ("السجل") Windows Explorer navigation state
  const [recordsFile, setRecordsFile] = useState<EmployeeFileType | null>(null);
  const [recordsDateFolder, setRecordsDateFolder] = useState<string | null>(null);

  const buildAvailableTxFolders = (allDepts: Department[]): Department[] => {
    if (user.role === 'admin') {
      return allDepts;
    }

    const allowedSet = new Set(user.permissions.allowedFolderIds || []);
    return allDepts.filter((f) => allowedSet.has(f.id));
  };

  useEffect(() => {
    if (Array.isArray(passedOrgDepartments)) {
      setOrgDepartments(passedOrgDepartments);
    }
  }, [passedOrgDepartments]);

  useEffect(() => {
    if (Array.isArray(passedDepartments)) {
      const avail = buildAvailableTxFolders(passedDepartments);
      setEnabledFolders(avail);
      setActiveFile((prev) =>
        prev && avail.some((f) => f.id === prev)
          ? prev
          : avail.length === 1
          ? avail[0].id
          : ''
      );
      setRecordsFile((prev) =>
        prev && avail.some((f) => f.id === prev) ? prev : null
      );
      setIsLoadingFolders(false);
      return;
    }

    let cancelled = false;
    setIsLoadingFolders(true);
    void Promise.all([
      ArchiveStorage.getOrgDepartments().catch(() => []),
      ArchiveStorage.getDepartments(),
    ])
      .then(([orgList, list]) => {
        if (cancelled) return;
        setOrgDepartments(orgList);
        const avail = buildAvailableTxFolders(list);
        setEnabledFolders(avail);
        setActiveFile((prev) =>
          prev && avail.some((f) => f.id === prev)
            ? prev
            : avail.length === 1
            ? avail[0].id
            : ''
        );
        setRecordsFile((prev) =>
          prev && avail.some((f) => f.id === prev) ? prev : null
        );
      })
      .finally(() => {
        if (!cancelled) setIsLoadingFolders(false);
      });
    return () => {
      cancelled = true;
    };
  }, [user.id, user.role, JSON.stringify(user.permissions.allowedFolderIds || []), passedDepartments]);

  // Scanner workspace state per file
  const [scanSize, setScanSize] = useState<ScanSizeMode>(
    () => ArchiveStorage.getDeviceSettings().defaultScanSize || 'auto'
  );
  const [scannedImages, setScannedImages] = useState<string[]>([]);
  const [scannedOriginals, setScannedOriginals] = useState<string[]>([]);
  const scannedOriginalsRef = useRef<string[]>([]);
  useEffect(() => {
    scannedOriginalsRef.current = scannedOriginals;
  }, [scannedOriginals]);
  const [cropIndex, setCropIndex] = useState<number | null>(null);
  const [fullName, setFullName] = useState('');
  const [idNumber, setIdNumber] = useState('');
  const [isScanning, setIsScanning] = useState(false);
  const [isExtractingId, setIsExtractingId] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [scanError, setScanError] = useState('');
  const [scanErrorKind, setScanErrorKind] = useState<'none' | 'usb_not_found' | 'iframe_blocked'>('none');
  const [scanSetupError, setScanSetupError] = useState('');
  const [scanSuccess, setScanSuccess] = useState('');
  const [extractNotice, setExtractNotice] = useState('');
  const [extractError, setExtractError] = useState('');

  // Automatic integrated device discovery (configured exclusively in Settings)
  const {
    bridgeStatus,
    usbDevices: autoUsbDevices,
    activeScannerLabel,
    refreshDevices,
  } = useAutoDevices();
  const scanImageUploadInputRef = useRef<HTMLInputElement>(null);
  const [selectedLocalScannerId, setSelectedLocalScannerId] = useState<string>(() =>
    ArchiveStorage.getDeviceSettings().defaultScannerId || ''
  );

  useEffect(() => {
    const saved = ArchiveStorage.getDeviceSettings();
    if (saved.scannerCleared) {
      setSelectedLocalScannerId('');
      return;
    }
    if (bridgeStatus.connected && bridgeStatus.scanners.length > 0) {
      const matched =
        (saved.defaultScannerId &&
          bridgeStatus.scanners.find((s) => s.id === saved.defaultScannerId)) ||
        bridgeStatus.scanners[0];
      setSelectedLocalScannerId(matched.id);
      setScanSetupError('');
      setScanError('');
    }
  }, [bridgeStatus]);

  // Modal fallback for document-camera capture using device configured in Settings
  const [isScannerModalOpen, setIsScannerModalOpen] = useState(false);
  const [scannerInitialMode, setScannerInitialMode] = useState<ScanSourceMode | undefined>(undefined);
  const [scannerInitialError, setScannerInitialError] = useState('');

  // Employee's own isolated scans + shared dated folder structure across permitted folders
  const [myAllScans, setMyAllScans] = useState<IdArchiveDocument[]>([]);
  const [sharedDatedFolders, setSharedDatedFolders] = useState<
    Array<{ folderId: string; dateFolder: string }>
  >([]);
  const [isLoadingMyScans, setIsLoadingMyScans] = useState(false);

  // Explorer Search inside السجل
  const [searchQuery, setSearchQuery] = useState('');
  const [searchDate, setSearchDate] = useState('');
  const [searchFileFilter, setSearchFileFilter] = useState<EmployeeFileType | ''>('');
  const [searchResults, setSearchResults] = useState<IdArchiveDocument[]>([]);
  const [hasSearched, setHasSearched] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState('');

  // Authenticated Image/Document Preview & Print Modal
  const [previewDoc, setPreviewDoc] = useState<IdArchiveDocument | null>(null);
  const [previewBlobUrl, setPreviewBlobUrl] = useState<string | null>(null);
  const [isLoadingPreview, setIsLoadingPreview] = useState(false);
  const [printPages, setPrintPages] = useState<string[]>([]);
  const [dialogPrintPages, setDialogPrintPages] = useState<string[]>([]);
  const [dialogPrintTitle, setDialogPrintTitle] = useState('');
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);
  const [printNotice, setPrintNotice] = useState('');

  const loadMyScans = async () => {
    if (enabledFolders.length === 0) {
      setMyAllScans([]);
      setSharedDatedFolders([]);
      return;
    }
    setIsLoadingMyScans(true);
    try {
      const state = await AuthArchiveService.getMyArchiveState();
      setMyAllScans(state.documents);
      setSharedDatedFolders(state.datedFolders);
    } catch {
      setMyAllScans([]);
      setSharedDatedFolders([]);
    } finally {
      setIsLoadingMyScans(false);
    }
  };

  useEffect(() => {
    if (!isLoadingFolders) {
      void loadMyScans();
    }
  }, [user.id, enabledFolders.length, isLoadingFolders, activeSection]);

  useEffect(() => {
    const onFocus = () => {
      if (!isLoadingFolders) {
        void loadMyScans();
      }
    };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [isLoadingFolders, enabledFolders.length, user.id]);

  useEffect(() => {
    setScannedImages([]);
    setScannedOriginals([]);
    setCropIndex(null);
    setFullName('');
    setIdNumber('');
    setScanError('');
    setScanSetupError('');
    setExtractNotice('');
    setExtractError('');
  }, [activeFile]);

  useEffect(() => {
    return () => {
      if (previewBlobUrl) URL.revokeObjectURL(previewBlobUrl);
    };
  }, [previewBlobUrl]);

  useEffect(() => {
    if (printPages.length === 0) return;
    let cancelled = false;
    const handleAfterPrint = () => setPrintPages([]);
    window.addEventListener('afterprint', handleAfterPrint);
    void triggerBrowserPrintWhenReady(printPages).then(() => {
      if (cancelled) return;
    });
    return () => {
      cancelled = true;
      window.removeEventListener('afterprint', handleAfterPrint);
    };
  }, [printPages]);

  const folderNameMap = useMemo(
    () => new Map(enabledFolders.map((f) => [f.id, f.name])),
    [enabledFolders]
  );

  // Stats for root permitted folders in السجل (shared dated folder count + user's own docs count)
  const folderStatsMap = useMemo(() => {
    const stats = new Map<string, { folderCount: number; totalImages: number }>();
    for (const f of enabledFolders) {
      const docs = myAllScans.filter((d) => d.fileType === f.id);
      const dates = new Set<string>(docs.map((d) => d.dateFolder));
      for (const df of sharedDatedFolders) {
        if (df.folderId === f.id && df.dateFolder) {
          dates.add(df.dateFolder);
        }
      }
      stats.set(f.id, {
        folderCount: dates.size,
        totalImages: docs.length,
      });
    }
    return stats;
  }, [myAllScans, sharedDatedFolders, enabledFolders]);

  // Dated folders inside the selected file in السجل:
  // Any dated folder created by ANY employee shows up, while docs inside stay filtered to current user only
  const datedFoldersInSelectedFile = useMemo(() => {
    if (!recordsFile) return [];
    const map = new Map<string, IdArchiveDocument[]>();
    const dateFilter = searchDate.trim();

    for (const df of sharedDatedFolders) {
      if (df.folderId !== recordsFile || !df.dateFolder) continue;
      if (dateFilter && df.dateFolder !== dateFilter) continue;
      if (!map.has(df.dateFolder)) {
        map.set(df.dateFolder, []);
      }
    }

    for (const doc of myAllScans) {
      if (doc.fileType !== recordsFile) continue;
      if (dateFilter && doc.dateFolder !== dateFilter) continue;
      const existing = map.get(doc.dateFolder) || [];
      existing.push(doc);
      map.set(doc.dateFolder, existing);
    }

    return Array.from(map.entries())
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([dateFolder, docs]) => ({ dateFolder, docs }));
  }, [myAllScans, sharedDatedFolders, recordsFile, searchDate]);

  // Docs inside the opened date folder in السجل
  const docsInOpenedDateFolder = useMemo(() => {
    if (!recordsFile || !recordsDateFolder) return [];
    return myAllScans.filter(
      (d) => d.fileType === recordsFile && d.dateFolder === recordsDateFolder
    );
  }, [myAllScans, recordsFile, recordsDateFolder]);

  const handleSelectFileForScan = (ft: EmployeeFileType) => {
    if (!ft) {
      setActiveFile('');
      return;
    }
    if (!enabledFolders.some((f) => f.id === ft)) return;
    setActiveFile(ft);
  };

  const persistImagesDirectly = async (imagesToSave: string[]) => {
    if (!activeFile || !enabledFolders.some((f) => f.id === activeFile)) {
      setScanError('يرجى اختيار مجلد من المجلدات المفعّلة أولاً قبل الحفظ.');
      return;
    }
    setIsSaving(true);
    setScanError('');
    setScanSuccess('');
    try {
      const imageToSave =
        imagesToSave.length === 1
          ? imagesToSave[0]
          : await combineImagesIntoSingleImage(imagesToSave);
      const savedDoc = await AuthArchiveService.saveIdScan({
        folderId: activeFile,
        fullName: fullName.trim(),
        idNumber: idNumber.trim(),
        imageDataUrl: imageToSave,
        pageCount: imagesToSave.length,
      });

      setScannedImages([]);
      setScannedOriginals([]);
      setCropIndex(null);
      setFullName('');
      setIdNumber('');
      setMyAllScans((prev) => [savedDoc, ...prev]);
      setSharedDatedFolders((prev) =>
        prev.some(
          (x) => x.folderId === activeFile && x.dateFolder === savedDoc.dateFolder
        )
          ? prev
          : [{ folderId: activeFile, dateFolder: savedDoc.dateFolder }, ...prev]
      );

      // Clear any previous search and open the dated folder inside السجل directly
      setHasSearched(false);
      setSearchResults([]);
      setSearchQuery('');
      setSearchDate('');
      setRecordsFile(activeFile);
      setRecordsDateFolder(savedDoc.dateFolder);
      setScanSuccess(
        `تم حفظ الصورة (${imagesToSave.length} ${imagesToSave.length === 1 ? 'صفحة' : 'صفحات'}) في الأرشيف المركزي (${savedDoc.dateFolder} / ${savedDoc.fileName || savedDoc.pdfFilename})`
      );
      onScanSaved?.(savedDoc);
      if (!stayOnScanAfterSave) {
        onSectionChange('records');
      }
      setTimeout(() => setScanSuccess(''), 7000);
    } catch (err: any) {
      setScanError(err?.message || 'تعذر حفظ الصورة في الأرشيف المركزي');
    } finally {
      setIsSaving(false);
    }
  };

  const downscaleForIdOcr = async (src: string, maxDim: number = 1800): Promise<string> => {
    try {
      const img = await loadImageElement(src);
      const w = img.naturalWidth || img.width;
      const h = img.naturalHeight || img.height;
      if (!w || !h) return src;
      if (Math.max(w, h) <= maxDim && src.startsWith('data:image/jpeg')) {
        return src;
      }
      const scale = Math.min(1, maxDim / Math.max(w, h));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(w * scale));
      canvas.height = Math.max(1, Math.round(h * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) return src;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL('image/jpeg', 0.9);
    } catch {
      return src;
    }
  };

  const runIdExtraction = async (images: string[], forceOverwrite: boolean = false) => {
    if (images.length === 0) return;
    setIsExtractingId(true);
    setExtractError('');
    setExtractNotice('');
    try {
      const preparedImages = await Promise.all(
        images.slice(0, 4).map((img) => downscaleForIdOcr(img))
      );
      const extracted = await AuthArchiveService.extractIdInfo(preparedImages);

      const rotations = Array.isArray(extracted.faceRotationsNeeded)
        ? extracted.faceRotationsNeeded
        : [];
      const rotEntries = images
        .slice(0, 4)
        .map((src, idx) => ({
          idx,
          src,
          deg: Number(rotations[idx] || 0),
        }))
        .filter((item) => item.deg === 90 || item.deg === 180 || item.deg === 270);

      let autoRotatedCount = 0;
      if (rotEntries.length > 0) {
        const rotatedImgMap = new Map<string, string>();
        const rotatedOrigMap = new Map<string, string>();
        const currentOriginals = scannedOriginalsRef.current;

        await Promise.all(
          rotEntries.map(async ({ idx, src, deg }) => {
            const fixedImg = await rotateImageByDegrees(src, deg);
            if (fixedImg && fixedImg !== src) {
              rotatedImgMap.set(src, fixedImg);
              autoRotatedCount++;
            }
            const orig = currentOriginals[idx];
            if (orig) {
              const fixedOrig = await rotateImageByDegrees(orig, deg);
              if (fixedOrig && fixedOrig !== orig) {
                rotatedOrigMap.set(orig, fixedOrig);
              }
            }
          })
        );

        if (rotatedImgMap.size > 0) {
          setScannedImages((prev) => prev.map((img) => rotatedImgMap.get(img) || img));
        }
        if (rotatedOrigMap.size > 0) {
          setScannedOriginals((prev) => prev.map((orig) => rotatedOrigMap.get(orig) || orig));
        }
      }

      if (extracted.fullName) {
        setFullName((prev) => (forceOverwrite || !prev.trim() ? extracted.fullName : prev));
      }
      if (extracted.idNumber) {
        setIdNumber((prev) => (forceOverwrite || !prev.trim() ? extracted.idNumber : prev));
      }

      const orientationSuffix =
        autoRotatedCount > 0 ? ' — وتم تعديل اتجاه المستمسك تلقائياً للأعلى' : '';
      if (extracted.fullName || extracted.idNumber) {
        setExtractNotice(
          `تمت قراءة البيانات${extracted.documentType ? ` (${extracted.documentType})` : ''} بنجاح${orientationSuffix} — يمكنك مراجعتها أو تعديلها قبل الحفظ.`
        );
      } else if (autoRotatedCount > 0) {
        setExtractNotice(
          'تم تعديل اتجاه المستمسك تلقائياً للأعلى — يرجى إدخال الاسم ورقم الهوية يدوياً أو إعادة القراءة.'
        );
      } else {
        setExtractError('لم يتم العثور على نص واضح للاسم أو رقم الهوية في الصورة، يرجى إدخالهما يدوياً أو تدوير الصورة ثم إعادة القراءة.');
      }
    } catch (err: any) {
      setExtractError(err?.message || 'تعذر قراءة الاسم ورقم الهوية تلقائياً');
    } finally {
      setIsExtractingId(false);
    }
  };

  const rotateDataUrl90 = (src: string): Promise<string> =>
    new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.height;
        canvas.height = img.width;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(src);
          return;
        }
        ctx.translate(canvas.width / 2, canvas.height / 2);
        ctx.rotate((90 * Math.PI) / 180);
        ctx.drawImage(img, -img.width / 2, -img.height / 2);
        resolve(canvas.toDataURL('image/jpeg', 0.94));
      };
      img.onerror = () => resolve(src);
      img.src = src;
    });

  const handleRotateScannedImage = async (idx: number) => {
    const curImg = scannedImages[idx];
    if (!curImg) return;
    const rotated = await rotateDataUrl90(curImg);
    const origSrc = scannedOriginals[idx];
    const rotatedOrig = origSrc ? await rotateDataUrl90(origSrc) : undefined;
    setScannedImages((prev) => prev.map((img, i) => (i === idx ? rotated : img)));
    if (rotatedOrig) {
      setScannedOriginals((prev) => prev.map((img, i) => (i === idx ? rotatedOrig : img)));
    }
  };

  const executeApprovedLocalScan = async (
    approvedScannerId: string,
    approvedDuplex: boolean,
    appendPage: boolean,
    bridgeOverride?: typeof bridgeStatus
  ) => {
    const activeBridge = bridgeOverride || bridgeStatus;
    const saved = ArchiveStorage.getDeviceSettings();
    const targetScanner =
      (approvedScannerId && activeBridge.scanners.find((s) => s.id === approvedScannerId)) ||
      activeBridge.scanners[0];
    if (!targetScanner) {
      setScanError('لا يوجد جهاز سكنر محدد على هذه الحاسبة.');
      return;
    }

    setSelectedLocalScannerId(targetScanner.id);
    ArchiveStorage.saveDeviceSettings({
      ...saved,
      defaultScanMode: 'local_pc',
      defaultScannerId: targetScanner.id,
      defaultScannerName: targetScanner.name,
      defaultDuplex: approvedDuplex,
    });

    setIsScanning(true);
    setScanError('');
    setScanErrorKind('none');
    setScanSetupError('');
    setScanSuccess('');
    setExtractError('');

    try {
      const batch = await ScannerBridgeService.scanPagesFromLocalWIA(
        targetScanner.id,
        saved.defaultDpi,
        saved.defaultColorMode,
        activeBridge,
        { duplex: approvedDuplex, feeder: approvedDuplex }
      );
      const croppedBatch = await Promise.all(
        batch.map((raw) => cropScannedImageByMode(raw, scanSize))
      );
      const nextImages = appendPage ? [...scannedImages, ...croppedBatch] : croppedBatch;
      setScannedOriginals((prev) => (appendPage ? [...prev, ...batch] : batch));
      setScannedImages(nextImages);
      if (nextImages.length > 0) {
        if (!appendPage) {
          setFullName('');
          setIdNumber('');
        }
        void runIdExtraction(nextImages, !appendPage);
      }
    } catch (err: any) {
      setScanError(err?.message || 'تعذر السحب من السكنر عبر خدمة Windows المحلية.');
    } finally {
      setIsScanning(false);
    }
  };

  // Direct scanner capture using device configured in Settings exclusively
  const handleDirectScan = async (appendPage: boolean = false) => {
    if (!user.permissions.canScan) {
      setScanError('ليس لديك صلاحية تنفيذ السكنر. راجع مدير النظام.');
      return;
    }

    if (!activeFile || !enabledFolders.some((f) => f.id === activeFile)) {
      setScanError('يرجى اختيار مجلد من المجلدات المفعّلة أولاً قبل أخذ السكنر.');
      return;
    }

    const saved = ArchiveStorage.getDeviceSettings();
    if (saved.scannerCleared) {
      setScanSetupError('لا يوجد جهاز سكنر معرّف حالياً — يتم تعريف وحذف الأجهزة من الإعدادات حصراً.');
      return;
    }

    if (saved.defaultScanMode === 'doc_camera') {
      if (saved.cameraCleared) {
        setScanSetupError('تم حذف تعريف الكاميرا — يرجى تعريفها من الإعدادات أولاً.');
        return;
      }
      const devices = navigator.mediaDevices?.enumerateDevices
        ? await navigator.mediaDevices.enumerateDevices().catch(() => [] as MediaDeviceInfo[])
        : [];
      const hasCam = devices.some((d) => d.kind === 'videoinput');
      if (!hasCam) {
        setScanSetupError('لا توجد كاميرا موصولة حالياً — راجع تعريف الكاميرا في الإعدادات.');
        return;
      }
      setScannerInitialMode('doc_camera');
      setScannerInitialError('');
      setIsScannerModalOpen(true);
      return;
    }

    setScanError('');
    setScanErrorKind('none');
    setScanSetupError('');
    setScanSuccess('');
    setExtractError('');

    try {
      let batch: string[] = [];

      if (saved.defaultScanMode === 'network_escl') {
        if (!saved.networkScannerUrl) {
          setScanSetupError('لم يتم تعريف سكنر الشبكة — يتم تعريف الأجهزة من الإعدادات حصراً.');
          return;
        }
        setIsScanning(true);
        const one = await BrowserScannerService.scanViaNetworkEscl(
          saved.networkScannerUrl,
          saved.defaultDpi,
          saved.defaultColorMode
        );
        batch = [one];
      } else if (
        saved.defaultScanMode === 'browser_usb' &&
        autoUsbDevices.some((d) => BrowserScannerService.hasIppUsbInterface(d))
      ) {
        const compatibleUsb = autoUsbDevices.filter((d) =>
          BrowserScannerService.hasIppUsbInterface(d)
        );
        const usbDev =
          compatibleUsb.find(
            (d) => BrowserScannerService.isUsbDeviceId(d) === saved.defaultScannerId
          ) || compatibleUsb[0];

        setIsScanning(true);
        const one = await BrowserScannerService.scanViaWebUsbDevice(
          usbDev,
          saved.defaultDpi,
          saved.defaultColorMode
        );
        batch = [one];
      } else if (saved.defaultScanMode === 'browser_usb') {
        setScanSetupError('لا يوجد جهاز سكنر USB معرّف — يرجى تعريف السكنر من الإعدادات أولاً.');
        return;
      } else {
        // الوضع القياسي (خدمة Windows المحلية WIA / TWAIN المعرّفة في الإعدادات)
        let activeBridge = bridgeStatus;
        if (!activeBridge.connected) {
          const freshSnap = await refreshDevices(false);
          activeBridge = freshSnap.bridgeStatus;
        }
        if (activeBridge.connected && activeBridge.scanners.length > 0) {
          const targetScanner =
            (selectedLocalScannerId &&
              activeBridge.scanners.find((s) => s.id === selectedLocalScannerId)) ||
            (saved.defaultScannerId &&
              activeBridge.scanners.find((s) => s.id === saved.defaultScannerId)) ||
            activeBridge.scanners[0];
          await executeApprovedLocalScan(
            targetScanner.id,
            Boolean(saved.defaultDuplex),
            appendPage,
            activeBridge
          );
          return;
        }
        setScanSetupError(
          activeBridge.connected && activeBridge.scanners.length === 0
            ? 'لا توجد أجهزة سكنر WIA/TWAIN نشطة — يرجى فحص وتعريف السكنر من الإعدادات.'
            : 'جهاز السكنر غير متصل أو غير معرّف — يرجى تعريف وربط السكنر من الإعدادات حصراً.'
        );
        return;
      }

      const croppedBatch = await Promise.all(
        batch.map((raw) => cropScannedImageByMode(raw, scanSize))
      );

      const nextImages = appendPage ? [...scannedImages, ...croppedBatch] : croppedBatch;
      setScannedOriginals((prev) => (appendPage ? [...prev, ...batch] : batch));
      setScannedImages(nextImages);
      if (nextImages.length > 0) {
        if (!appendPage) {
          setFullName('');
          setIdNumber('');
        }
        void runIdExtraction(nextImages, !appendPage);
      }
    } catch (err: any) {
      const msg = String(err?.message || '');
      if (err?.requiresWindowsDriver || err?.name === 'NotFoundError' || msg.includes('No device selected')) {
        setScanSetupError(msg || 'لا يوجد جهاز سكنر معرّف أو مربوط حالياً — يرجى مراجعة الإعدادات.');
      } else {
        setScanError(msg || 'تعذر السحب المباشر من السكنر. تأكد من توصيل الجهاز وتشغيله.');
      }
    } finally {
      setIsScanning(false);
    }
  };

  const handleFallbackImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setScanError('');
    setScanErrorKind('none');
    setScanSetupError('');
    try {
      const raw = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('تعذر قراءة الصورة'));
        reader.readAsDataURL(file);
      });
      if (!raw) return;
      const cropped = await cropScannedImageByMode(raw, scanSize);
      setScannedOriginals([raw]);
      setScannedImages([cropped]);
      setFullName('');
      setIdNumber('');
      void runIdExtraction([cropped], true);
    } catch (err: any) {
      setScanError(err?.message || 'تعذر قراءة ملف الصورة المختار');
    }
  };

  const handleManualSaveAsImage = async () => {
    if (scannedImages.length === 0) {
      setScanError('يرجى سحب صورة واحدة على الأقل قبل الحفظ.');
      return;
    }
    await persistImagesDirectly(scannedImages);
  };

  const clearExplorerSearch = () => {
    setSearchQuery('');
    setSearchDate('');
    setSearchFileFilter('');
    setSearchResults([]);
    setHasSearched(false);
    setSearchError('');
  };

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

  const executeExplorerSearch = async (
    qRaw: string,
    dateRaw: string,
    folderRaw: EmployeeFileType | ''
  ) => {
    setSearchError('');
    const qTrim = qRaw.trim();
    const dTrim = dateRaw.trim();

    if (!qTrim && !dTrim) {
      setSearchResults([]);
      setHasSearched(false);
      return;
    }

    if (user.permissions.canSearchSharedArchive) {
      setIsSearching(true);
      try {
        const results = await AuthArchiveService.searchSharedArchive({
          q: qTrim,
          dateFolder: dTrim,
          fileType: folderRaw,
        });
        setSearchResults(results);
        setHasSearched(true);
      } catch (err: any) {
        setSearchError(err?.message || 'تعذر تنفيذ البحث في الأرشيف المشترك');
        setSearchResults([]);
      } finally {
        setIsSearching(false);
      }
    } else {
      // Search strictly within this employee's own scans if shared archive search is not granted
      const normQ = normalizeSearchText(qTrim);
      const tokens = normQ.split(' ').filter(Boolean);
      const filtered = myAllScans.filter((doc) => {
        if (folderRaw && doc.fileType !== folderRaw) return false;
        if (dTrim && doc.dateFolder !== dTrim) return false;
        if (tokens.length > 0) {
          const haystack = normalizeSearchText(
            [
              doc.fullName,
              doc.idNumber,
              doc.documentLabel,
              doc.docId,
              doc.fileName || doc.pdfFilename,
            ].join(' ')
          );
          if (!tokens.every((t) => haystack.includes(t))) return false;
        }
        return true;
      });
      setSearchResults(filtered);
      setHasSearched(true);
    }
  };

  useEffect(() => {
    if (activeSection !== 'records') return;
    const qTrim = searchQuery.trim();
    const dTrim = searchDate.trim();
    if (!qTrim && !dTrim) {
      if (hasSearched) {
        setHasSearched(false);
        setSearchResults([]);
        setSearchError('');
      }
      return;
    }
    const timer = setTimeout(() => {
      void executeExplorerSearch(searchQuery, searchDate, searchFileFilter);
    }, 250);
    return () => clearTimeout(timer);
  }, [searchQuery, searchDate, searchFileFilter, activeSection, user.permissions.canSearchSharedArchive]);

  const handleExplorerSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim() && !searchDate.trim()) {
      setSearchError('يرجى إدخال الاسم أو رقم المعرف DOC-... أو اختيار التاريخ للبحث.');
      return;
    }
    await executeExplorerSearch(searchQuery, searchDate, searchFileFilter);
  };

  const handleOpenDocument = async (doc: IdArchiveDocument) => {
    setSearchError('');
    setScanError('');
    setPreviewDoc(doc);
    setIsLoadingPreview(true);
    if (previewBlobUrl) {
      URL.revokeObjectURL(previewBlobUrl);
      setPreviewBlobUrl(null);
    }
    try {
      const url = await AuthArchiveService.fetchDocumentBlobUrl(doc.docId);
      setPreviewBlobUrl(url);
    } catch (err: any) {
      setSearchError(err?.message || 'ليس لديك صلاحية فتح هذه الهوية');
      setPreviewDoc(null);
    } finally {
      setIsLoadingPreview(false);
    }
  };

  const handlePrintDoc = async (doc: IdArchiveDocument) => {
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

      const pagesToPrint = isDocumentPdf(doc)
        ? await renderAllPdfPagesToImages(dataUrl)
        : [dataUrl];
      if (pagesToPrint.length === 0) return;

      const status = await ScannerBridgeService.checkBridgeStatus();
      if (status.connected && status.printers.length > 0) {
        setDialogPrintPages(pagesToPrint);
        setDialogPrintTitle(`${doc.fullName || doc.documentLabel} (${doc.idNumber || doc.docId})`);
        setIsPrintModalOpen(true);
      } else {
        setPrintPages(pagesToPrint);
      }
    } catch {
      // ignore print errors silently
    }
  };

  const formatFileNameAr = (ft: EmployeeFileType, fallbackName?: string) =>
    fallbackName ||
    folderNameMap.get(ft) ||
    (ft === 'transfers'
      ? 'الحوالات'
      : ft === 'travelers'
      ? 'المسافرين'
      : ft || 'المجلد المفعّل');

  const todayFolder = getLocalTodayFolder();
  const permittedFoldersCount = enabledFolders.length;

  if (isLoadingFolders) {
    return (
      <div className="max-w-xl mx-auto mt-10 p-8 rounded-2xl bg-[#142238] border border-slate-800 text-center text-xs text-slate-400">
        جاري تحميل المجلدات المفعّلة للحساب...
      </div>
    );
  }

  if (enabledFolders.length === 0) {
    return (
      <div className="max-w-xl mx-auto mt-10 p-8 rounded-2xl bg-[#142238] border border-slate-800 text-center space-y-3">
        <Lock className="w-10 h-10 text-amber-400 mx-auto" />
        <h2 className="text-base font-bold text-white">لم يتم تفعيل أي مجلد لهذا الحساب بعد</h2>
        <p className="text-xs text-slate-400">
          تواصل مع مدير النظام لتحديد المجلدات المفعّلة لحسابك من شاشة إدارة المستخدمين.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6 text-right print:space-y-0">
      <div className="no-print space-y-6">
      {activeSection === 'scan' ? (
        <>
          {/* نافذة أخذ السكنر وأرشفة المعاملات */}
          <div className="p-6 rounded-2xl bg-[#142238] border border-slate-800 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
              <div>
                <h2 className="text-base font-extrabold text-white flex items-center gap-2">
                  <Scan className="w-5 h-5 text-amber-400" />
                  <span>أرشفة المعاملات والمستمسكات بالسكنر</span>
                </h2>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  {activeFile
                    ? `تُحفظ الوثيقة بصيغة صورة داخل مجلد بتاريخ اليوم (${formatFileNameAr(activeFile)} / ${todayFolder}) تلقائياً`
                    : `يرجى اختيار مجلد من المجلدات المفعّلة أولاً لحفظ الوثيقة بتاريخ اليوم (${todayFolder})`}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setRecordsFile(activeFile || null);
                    setRecordsDateFolder(null);
                    onSectionChange('records');
                  }}
                  className="px-3 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 text-amber-300 text-xs font-bold flex items-center gap-1.5 transition"
                >
                  <FolderOpen className="w-3.5 h-3.5" />
                  <span>فتح السجل</span>
                </button>
              </div>
            </div>

            {/* شريط عرض الجهاز المعرّف فقط (تعريف وحذف الأجهزة حصراً من الإعدادات) */}
            <div className="p-3 rounded-xl bg-[#0a121e] border border-slate-800 flex flex-wrap items-center justify-between gap-2.5 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <Monitor
                  className={`w-4 h-4 shrink-0 ${
                    activeScannerLabel ? 'text-emerald-400' : 'text-amber-400'
                  }`}
                />
                {activeScannerLabel ? (
                  <span className="text-emerald-400 font-bold">
                    السكنر المعرّف: {activeScannerLabel}
                  </span>
                ) : (
                  <span className="text-slate-300">
                    لا يوجد سكنر معرّف حالياً — يتم تعريف وحذف الأجهزة من الإعدادات حصراً
                  </span>
                )}
              </div>

              {onNavigateToSettings && (
                <button
                  type="button"
                  onClick={onNavigateToSettings}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-amber-300 text-[11px] font-bold transition inline-flex items-center gap-1.5 shrink-0"
                >
                  <Settings className="w-3.5 h-3.5" />
                  <span>إدارة الأجهزة في الإعدادات</span>
                </button>
              )}
            </div>

            <input
              ref={scanImageUploadInputRef}
              type="file"
              accept="image/*"
              onChange={handleFallbackImageUpload}
              className="hidden"
            />

            {scanSetupError && (
              <div className="p-3.5 rounded-xl bg-amber-950/60 border border-amber-500/40 text-amber-100 text-xs flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>{scanSetupError}</span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {onNavigateToSettings && (
                    <button
                      type="button"
                      onClick={onNavigateToSettings}
                      className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-[11px] transition inline-flex items-center gap-1.5"
                    >
                      <Settings className="w-3.5 h-3.5" />
                      <span>فتح الإعدادات لتعريف السكنر</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => scanImageUploadInputRef.current?.click()}
                    className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-bold text-[11px] transition"
                  >
                    اختيار صورة من الحاسوب
                  </button>
                </div>
              </div>
            )}

            {scanError && (
              <div className="p-3.5 rounded-xl bg-rose-950/70 border border-rose-500/40 text-rose-200 text-xs flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                  <span>{scanError}</span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {onNavigateToSettings && (
                    <button
                      type="button"
                      onClick={onNavigateToSettings}
                      className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-[11px] transition inline-flex items-center gap-1.5 shrink-0"
                    >
                      <Settings className="w-3.5 h-3.5" />
                      <span>فتح الإعدادات</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => scanImageUploadInputRef.current?.click()}
                    className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-bold text-[11px] transition shrink-0"
                  >
                    اختيار صورة من الحاسوب
                  </button>
                </div>
              </div>
            )}

            {scanSuccess && (
              <div className="p-3.5 rounded-xl bg-emerald-950/70 border border-emerald-500/40 text-emerald-200 text-xs flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>{scanSuccess}</span>
                </div>
                <button
                  type="button"
                  onClick={() => onSectionChange('records')}
                  className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold transition shrink-0"
                >
                  عرض في السجل
                </button>
              </div>
            )}

            {!user.permissions.canScan ? (
              <div className="p-5 rounded-xl bg-[#0a121e] border border-slate-800 text-xs text-slate-400 flex items-center gap-2">
                <Lock className="w-4 h-4 text-amber-400 shrink-0" />
                <span>صلاحية تنفيذ السكنر غير مفعلة لهذا الحساب حالياً. يمكنك فتح تبويب «السجل» للبحث والاطلاع وفق صلاحياتك.</span>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="w-full md:w-1/2">
                  <label className="block text-xs font-bold text-slate-300 mb-1.5">
                    القسم ومجلد الحفظ في السجل (إلزامي):
                  </label>
                  <SearchableFolderDropdown
                    required
                    highlightedWhenEmpty
                    value={activeFile}
                    onChange={handleSelectFileForScan}
                    departments={enabledFolders}
                    orgDepartments={orgDepartments}
                    placeholder="-- اختر المجلد المفعّل للحفظ --"
                    emptyText="لا توجد مجلدات مفعّلة لهذا الحساب"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                  <div className="md:col-span-4">
                    <label className="block text-xs font-bold text-slate-300 mb-1.5">
                      الاسم الثلاثي:
                    </label>
                    <input
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="مثال: أحمد كريم محمد"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#0a121e] border border-slate-700 text-xs text-white focus:outline-none focus:border-amber-500"
                    />
                  </div>

                  <div className="md:col-span-3">
                    <label className="block text-xs font-bold text-slate-300 mb-1.5">
                      رقم الهوية / الوثيقة:
                    </label>
                    <input
                      type="text"
                      value={idNumber}
                      onChange={(e) => setIdNumber(e.target.value)}
                      placeholder="مثال: 99412830"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#0a121e] border border-slate-700 text-xs text-white font-mono focus:outline-none focus:border-amber-500"
                    />
                  </div>

                  <div className="md:col-span-2">
                    <label className="block text-xs font-bold text-slate-300 mb-1.5">
                      أبعاد السحب:
                    </label>
                    <select
                      value={scanSize}
                      onChange={async (e) => {
                        const nextSize = e.target.value as ScanSizeMode;
                        setScanSize(nextSize);
                        const saved = ArchiveStorage.getDeviceSettings();
                        ArchiveStorage.saveDeviceSettings({
                          ...saved,
                          defaultScanSize: nextSize,
                        });
                        if (scannedOriginals.length > 0) {
                          const recropped = await Promise.all(
                            scannedOriginals.map((orig) =>
                              cropScannedImageByMode(orig, nextSize)
                            )
                          );
                          setScannedImages(recropped);
                        }
                      }}
                      className="w-full px-2.5 py-2.5 rounded-xl bg-[#0a121e] border border-slate-700 text-xs text-white focus:outline-none focus:border-amber-500"
                    >
                      {SCAN_SIZE_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.shortLabel}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="md:col-span-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={isScanning || isSaving}
                      onClick={() => void handleDirectScan(false)}
                      className="flex-1 px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-slate-950 font-black text-xs transition flex items-center justify-center gap-2"
                    >
                      <Scan className="w-4 h-4" />
                      <span>
                        {isScanning
                          ? 'جاري السحب...'
                          : isSaving
                          ? 'جاري الحفظ...'
                          : scannedImages.length > 0
                          ? 'سحب جديد'
                          : 'سحب من السكنر'}
                      </span>
                    </button>

                    {scannedImages.length > 0 && (
                      <button
                        type="button"
                        disabled={isScanning || isSaving}
                        onClick={() => void handleDirectScan(true)}
                        className="px-3.5 py-2.5 rounded-xl bg-[#1b3a4b] hover:bg-[#234b60] border border-amber-400/30 text-white font-bold text-xs transition flex items-center gap-1.5"
                        title="إضافة وجه ثاني لدمجه في نفس الصورة"
                      >
                        <Plus className="w-4 h-4 text-amber-300" />
                        <span>إضافة وجه ثاني</span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="text-xs text-slate-400">
                    لا يتم الحفظ تلقائياً: بعد السحب يمكنك مراجعة القراءة أو إضافة وجه ثاني بنفس الصورة ثم الضغط على زر الحفظ.
                  </div>

                  {scannedImages.length > 0 && (
                    <button
                      type="button"
                      disabled={isExtractingId || isSaving}
                      onClick={() => void runIdExtraction(scannedImages, true)}
                      className="px-3.5 py-1.5 rounded-xl bg-[#1b3a4b]/70 hover:bg-[#1b3a4b] border border-amber-500/40 text-amber-300 text-xs font-bold transition flex items-center gap-1.5 disabled:opacity-60"
                    >
                      <Sparkles className={`w-3.5 h-3.5 ${isExtractingId ? 'animate-pulse' : ''}`} />
                      <span>
                        {isExtractingId
                          ? 'جاري قراءة الاسم ورقم الهوية...'
                          : 'قراءة الاسم ورقم الهوية من الصورة'}
                      </span>
                    </button>
                  )}
                </div>

                {isExtractingId && (
                  <div className="p-3 rounded-xl bg-[#1b3a4b]/60 border border-amber-500/40 text-amber-200 text-xs flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-amber-400 animate-pulse shrink-0" />
                    <span>جاري قراءة الاسم الثلاثي ورقم الهوية من الصورة تلقائياً...</span>
                  </div>
                )}

                {extractNotice && (
                  <div className="p-3 rounded-xl bg-[#1b3a4b]/60 border border-amber-500/40 text-amber-200 text-xs flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-amber-400 shrink-0" />
                      <span>{extractNotice}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setExtractNotice('')}
                      className="text-amber-300 hover:text-white text-[11px] font-bold"
                    >
                      إخفاء
                    </button>
                  </div>
                )}

                {extractError && (
                  <div className="p-3 rounded-xl bg-amber-950/60 border border-amber-500/40 text-amber-200 text-xs flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
                      <span>{extractError}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setExtractError('')}
                      className="text-amber-300 hover:text-white text-[11px] font-bold"
                    >
                      إخفاء
                    </button>
                  </div>
                )}

                <ScanProgressBanner
                  isScanning={isScanning}
                  label={`جاري سحب الوثيقة إلى ${formatFileNameAr(activeFile)}...`}
                />

                {scannedImages.length > 0 && (
                  <div className="p-4 rounded-xl bg-[#0a121e] border border-slate-800 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="space-y-0.5">
                        <span className="text-xs font-bold text-emerald-300 block">
                          {scannedImages.length === 1
                            ? `تم سحب وجه واحد جاهز للمعاينة أو الحفظ في مجلد اليوم (${todayFolder})`
                            : `تم سحب (${scannedImages.length}) أوجه — سيتم دمجها تلقائياً في صورة واحدة عند الحفظ (${todayFolder})`}
                        </span>
                        <span className="text-[11px] text-slate-400 block">
                          يمكنك إضافة وجه ثاني ليُدمج بنفس الصورة، أو الحفظ مباشرة كوجه واحد.
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setScannedImages([]);
                          setScannedOriginals([]);
                          setExtractNotice('');
                          setExtractError('');
                        }}
                        className="text-[11px] text-rose-400 hover:text-rose-300 flex items-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>إلغاء الصور المسحوبة</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                      {scannedImages.map((src, idx) => (
                        <div
                          key={idx}
                          className="relative rounded-xl overflow-hidden border border-slate-700 bg-black aspect-[4/3]"
                        >
                          <img
                            src={src}
                            alt={`الوجه ${idx + 1}`}
                            className="w-full h-full object-contain"
                          />
                          <span className="absolute top-1.5 right-1.5 px-2 py-0.5 rounded bg-black/80 text-[11px] font-bold text-white">
                            {idx === 0 ? 'الوجه الأول' : idx === 1 ? 'الوجه الثاني' : `وجه ${idx + 1}`}
                          </span>
                          <div className="absolute top-1.5 left-1.5 flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => void handleRotateScannedImage(idx)}
                              className="p-1.5 rounded bg-slate-800/90 hover:bg-amber-500 hover:text-slate-950 text-white"
                              title="تدوير 90 درجة"
                            >
                              <RotateCw className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setCropIndex(idx)}
                              className="p-1.5 rounded bg-amber-500 hover:bg-amber-400 text-slate-950"
                              title="قص وتعديل الأبعاد"
                            >
                              <Crop className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setScannedImages((prev) => prev.filter((_, i) => i !== idx));
                                setScannedOriginals((prev) => prev.filter((_, i) => i !== idx));
                              }}
                              className="p-1.5 rounded bg-rose-600/90 hover:bg-rose-500 text-white"
                              title="حذف الصورة"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={isScanning || isSaving}
                          onClick={() => void handleDirectScan(true)}
                          className="px-4 py-2.5 rounded-xl bg-[#1b3a4b] hover:bg-[#234b60] border border-amber-400/30 disabled:opacity-60 text-white font-bold text-xs transition flex items-center gap-1.5"
                        >
                          <Plus className="w-4 h-4" />
                          <span>إضافة وجه ثاني (بنفس الصورة)</span>
                        </button>
                      </div>

                      <button
                        type="button"
                        disabled={isSaving}
                        onClick={() => void handleManualSaveAsImage()}
                        className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white font-black text-xs transition flex items-center gap-2 shadow-lg shadow-emerald-600/20"
                      >
                        <Save className="w-4 h-4" />
                        <span>
                          {isSaving
                            ? 'جاري الحفظ...'
                            : scannedImages.length > 1
                            ? `حفظ (${scannedImages.length}) صور في الأرشيف المركزي`
                            : 'حفظ الصورة في الأرشيف المركزي'}
                        </span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </>
      ) : (
        /* تبويب «السجل» — نفس تصميم مستعرض المجلدات الصفراء عند المستخدم الرئيسي */
        <div className="rounded-2xl bg-[#142238] border border-slate-800 shadow-2xl overflow-hidden">
          {/* شريط العنوان والمسار والبحث (Windows Explorer Header) */}
          <div className="p-4 bg-[#0e192a] border-b border-slate-800 space-y-3">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0 flex-wrap">
                {(recordsFile || hasSearched) && (
                  <button
                    type="button"
                    onClick={() => {
                      if (hasSearched) {
                        clearExplorerSearch();
                        return;
                      }
                      if (recordsDateFolder) {
                        setRecordsDateFolder(null);
                      } else {
                        setRecordsFile(null);
                      }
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
                      clearExplorerSearch();
                      setRecordsFile(null);
                      setRecordsDateFolder(null);
                    }}
                    className={`whitespace-nowrap transition ${
                      recordsFile || hasSearched
                        ? 'text-slate-400 hover:text-amber-400'
                        : 'text-amber-400'
                    }`}
                  >
                    السجل
                  </button>

                  {!hasSearched && recordsFile && (
                    <>
                      <span className="text-slate-600 select-none">/</span>
                      <button
                        type="button"
                        onClick={() => setRecordsDateFolder(null)}
                        className={`whitespace-nowrap transition ${
                          recordsDateFolder
                            ? 'text-slate-400 hover:text-amber-300'
                            : 'text-amber-400'
                        }`}
                      >
                        {formatFileNameAr(recordsFile)}
                      </button>
                    </>
                  )}

                  {!hasSearched && recordsFile && recordsDateFolder && (
                    <>
                      <span className="text-slate-600 select-none">/</span>
                      <span className="text-amber-400 font-mono whitespace-nowrap">
                        {recordsDateFolder}
                      </span>
                    </>
                  )}

                  {hasSearched && (
                    <>
                      <span className="text-slate-600 select-none">/</span>
                      <span className="text-amber-400 whitespace-nowrap">نتائج البحث</span>
                    </>
                  )}
                </div>

                <div className="hidden sm:flex items-center gap-2 text-xs text-slate-400 tabular-nums whitespace-nowrap">
                  {hasSearched ? (
                    <span>{searchResults.length} نتيجة</span>
                  ) : recordsDateFolder ? (
                    <span>{docsInOpenedDateFolder.length} صورة هوية</span>
                  ) : recordsFile ? (
                    <span>{datedFoldersInSelectedFile.length} مجلد مؤرخ</span>
                  ) : (
                    <>
                      <span>{permittedFoldersCount} مجلد</span>
                      <span aria-hidden="true">·</span>
                      <span>{myAllScans.length} صورة</span>
                    </>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void loadMyScans()}
                  disabled={isLoadingMyScans}
                  className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-bold text-xs transition flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <RefreshCw className={`w-3.5 h-3.5 text-amber-400 ${isLoadingMyScans ? 'animate-spin' : ''}`} />
                  <span>تحديث</span>
                </button>

                {user.permissions.canScan && (
                  <button
                    type="button"
                    onClick={() => {
                      if (recordsFile) setActiveFile(recordsFile);
                      onSectionChange('scan');
                    }}
                    className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs transition flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>أخذ سكنر جديد</span>
                  </button>
                )}
              </div>
            </div>

            {/* شريط البحث داخل السجل (بنفس أسلوب مستعرض ويندوز لدى المستخدم الرئيسي) */}
            <form
              onSubmit={handleExplorerSearch}
              className="p-3 rounded-xl bg-[#0a121e] border border-slate-800 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5 items-end"
            >
              <div className="lg:col-span-5">
                <label className="block text-[11px] font-bold text-slate-400 mb-1">
                  {user.permissions.canSearchSharedArchive
                    ? 'بحث في الأرشيف المشترك (الاسم / رقم الهوية / DOC-...):'
                    : 'بحث في سجلي (الاسم / DOC-...):'}
                </label>
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="الاسم / رقم الهوية / DOC-..."
                  className="w-full px-3 py-1.5 rounded-lg bg-[#142238] border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-500"
                />
              </div>

              <div className="lg:col-span-3">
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
                  value={searchFileFilter}
                  onChange={(e) =>
                    setSearchFileFilter(e.target.value as EmployeeFileType | '')
                  }
                  className="w-full px-2.5 py-1.5 rounded-lg bg-[#142238] border border-slate-700 text-xs text-white focus:outline-none focus:border-amber-500"
                >
                  <option value="">كل المجلدات</option>
                  {enabledFolders.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="lg:col-span-2 flex items-center gap-1.5">
                <button
                  type="submit"
                  disabled={isSearching}
                  className="flex-1 px-3 py-1.5 rounded-lg bg-[#1b3a4b] hover:bg-[#234b60] border border-amber-400/30 disabled:opacity-60 text-white font-bold text-xs transition flex items-center justify-center gap-1"
                >
                  <Search className="w-3.5 h-3.5" />
                  <span>{isSearching ? 'جاري...' : 'بحث'}</span>
                </button>
                {(hasSearched || searchQuery || searchDate || searchFileFilter) && (
                  <button
                    type="button"
                    onClick={clearExplorerSearch}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-rose-600 text-slate-200 hover:text-white text-xs font-bold transition"
                  >
                    مسح
                  </button>
                )}
              </div>
            </form>

            {searchError && (
              <div className="p-3 rounded-xl bg-rose-950/70 border border-rose-500/40 text-rose-200 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                <span>{searchError}</span>
              </div>
            )}

            {scanSuccess && (
              <div className="p-3 rounded-xl bg-emerald-950/70 border border-emerald-500/40 text-emerald-200 text-xs flex items-center gap-2">
                <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>{scanSuccess}</span>
              </div>
            )}
            {printNotice && (
              <div className="p-3 rounded-xl bg-emerald-950/70 border border-emerald-500/40 text-emerald-200 text-xs flex items-center gap-2">
                <Printer className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>{printNotice}</span>
              </div>
            )}
          </div>

          {/* محتوى السجل: نتائج البحث الصريح / المجلدات الصفراء الرئيسية / المجلدات المؤرخة / جدول الهويات مثل الكتب */}
          <div className={hasSearched || recordsDateFolder ? 'min-h-[420px]' : 'p-6 md:p-8 min-h-[420px]'}>
            {hasSearched ? (
              searchResults.length === 0 ? (
                <div className="p-16 text-center space-y-3">
                  <Search className="w-10 h-10 mx-auto text-slate-600 opacity-50" />
                  <p className="text-xs font-bold text-slate-300">
                    لا توجد صور هويات مطابقة لمعايير البحث أو غير مصرح بالوصول إليها.
                  </p>
                  <button
                    type="button"
                    onClick={clearExplorerSearch}
                    className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-300 text-xs font-bold transition"
                  >
                    العودة للمجلدات
                  </button>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-right text-xs">
                    <thead className="bg-[#0a121e] text-slate-400 border-b border-slate-800">
                      <tr>
                        <th className="py-3 px-4">رقم الهوية</th>
                        <th className="py-3 px-4">الاسم الثلاثي</th>
                        <th className="py-3 px-4">المجلد</th>
                        <th className="py-3 px-4">التاريخ</th>
                        <th className="py-3 px-4 text-center">معاينة الصورة وطباعة</th>
                        <th className="py-3 px-4 text-center">تنزيل</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/80 text-slate-200">
                      {searchResults.map((doc) => (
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
                              {formatFileNameAr(doc.fileType, doc.folderName)}
                            </span>
                          </td>
                          <td className="py-3 px-4 font-mono tabular-nums text-slate-400 whitespace-nowrap">
                            {doc.dateFolder}
                          </td>
                          <td className="py-3 px-4 text-center whitespace-nowrap">
                            <div className="inline-flex items-center justify-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => void handleOpenDocument(doc)}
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
              )
            ) : !recordsFile ? (
              /* المستوى الجذري في السجل: المجلدات الصفراء المفعّلة للموظف من الإدارة */
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                {enabledFolders.map((folder) => {
                  const stat = folderStatsMap.get(folder.id) || {
                    folderCount: 0,
                    totalImages: 0,
                  };
                  return (
                    <button
                      key={folder.id}
                      type="button"
                      onClick={() => {
                        setRecordsFile(folder.id);
                        setRecordsDateFolder(null);
                      }}
                      className="group flex flex-col items-center p-4 rounded-xl border border-transparent hover:border-amber-400/35 hover:bg-slate-800/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 transition duration-150 text-center"
                    >
                      <div className="transform transition-transform duration-150 group-hover:-translate-y-0.5 group-hover:scale-[1.03]">
                        <WindowsYellowFolderIcon
                          hasFiles={stat.folderCount > 0 || stat.totalImages > 0}
                          className="w-24 h-20"
                        />
                      </div>
                      <span className="mt-2 text-xs font-bold text-slate-100 group-hover:text-amber-300 transition-colors leading-snug">
                        {folder.name}
                      </span>
                      <span className="mt-1 text-[11px] text-slate-400 tabular-nums">
                        {stat.folderCount === 0 && stat.totalImages === 0
                          ? 'مجلد فارغ'
                          : stat.totalImages === 0
                          ? `${stat.folderCount} مجلد · 0 صورة لك`
                          : `${stat.folderCount} مجلد · ${stat.totalImages} صورة`}
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : !recordsDateFolder ? (
              /* مستوى الملف المفتوح: المجلدات الصفراء المؤرخة (YYYY-MM-DD) */
              datedFoldersInSelectedFile.length === 0 ? (
                <div className="py-16 text-center space-y-3">
                  <div className="mx-auto w-24 h-20 opacity-50 flex items-center justify-center">
                    <WindowsYellowFolderIcon hasFiles={false} />
                  </div>
                  <p className="text-sm font-bold text-slate-200">
                    لا توجد مجلدات مؤرخة داخل «{formatFileNameAr(recordsFile)}» حتى الآن
                  </p>
                  <p className="text-xs text-slate-400 max-w-md mx-auto">
                    بمجرد أخذ سكنر لأي هوية، سيُنشأ هنا مجلد أصفر بتاريخ اليوم (
                    <span className="font-mono text-amber-400">{todayFolder}</span>
                    ) وتنزل بداخله الهوية بصيغة صورة.
                  </p>
                  {user.permissions.canScan && (
                    <div className="pt-2">
                      <button
                        type="button"
                        onClick={() => {
                          setActiveFile(recordsFile);
                          onSectionChange('scan');
                        }}
                        className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs transition inline-flex items-center gap-1.5"
                      >
                        <Scan className="w-4 h-4" />
                        <span>أخذ سكنر الآن</span>
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                  {datedFoldersInSelectedFile.map((folder) => {
                    const count = folder.docs.length;
                    return (
                      <button
                        key={folder.dateFolder}
                        type="button"
                        onClick={() => setRecordsDateFolder(folder.dateFolder)}
                        className="group flex flex-col items-center p-4 rounded-xl border border-transparent hover:border-amber-400/35 hover:bg-slate-800/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 transition duration-150 text-center"
                      >
                        <div className="transform transition-transform duration-150 group-hover:-translate-y-0.5 group-hover:scale-[1.03]">
                          <WindowsYellowFolderIcon
                            hasFiles={count > 0}
                            className="w-24 h-20"
                          />
                        </div>

                        <span className="mt-2 text-xs font-bold font-mono text-slate-100 group-hover:text-amber-300 transition-colors leading-snug">
                          {folder.dateFolder}
                        </span>

                        <span className="mt-1 text-[11px] text-slate-400 tabular-nums">
                          {count === 0
                            ? '0 صورة لك'
                            : count === 1
                            ? 'صورة واحدة'
                            : count === 2
                            ? 'صورتان'
                            : `${count} صور`}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )
            ) : docsInOpenedDateFolder.length === 0 ? (
              <div className="p-16 text-center space-y-3">
                <p className="text-xs font-bold text-slate-300">
                  لا توجد مستمسكات مسحوبة من حسابك داخل هذا المجلد المؤرخ حتى الآن.
                </p>
                {user.permissions.canScan && (
                  <button
                    type="button"
                    onClick={() => {
                      if (recordsFile) setActiveFile(recordsFile);
                      onSectionChange('scan');
                    }}
                    className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs transition inline-flex items-center gap-1.5"
                  >
                    <Scan className="w-4 h-4" />
                    <span>أخذ سكنر الآن</span>
                  </button>
                )}
              </div>
            ) : (
              /* مستوى مجلد اليوم المفتوح: جدول الهويات مثل الكتب */
              <div className="overflow-x-auto">
                <table className="w-full text-right text-xs">
                  <thead className="bg-[#0a121e] text-slate-400 border-b border-slate-800">
                    <tr>
                      <th className="py-3 px-4">رقم الهوية</th>
                      <th className="py-3 px-4">الاسم الثلاثي</th>
                      <th className="py-3 px-4">المجلد</th>
                      <th className="py-3 px-4">وقت السحب</th>
                      <th className="py-3 px-4 text-center">معاينة الصورة وطباعة</th>
                      <th className="py-3 px-4 text-center">تنزيل</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/80 text-slate-200">
                    {docsInOpenedDateFolder.map((doc) => (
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
                            {formatFileNameAr(doc.fileType, doc.folderName)}
                          </span>
                        </td>
                        <td className="py-3 px-4 font-mono tabular-nums text-slate-400 whitespace-nowrap">
                          {new Date(doc.scannedAt).toLocaleTimeString('ar-IQ')}
                        </td>
                        <td className="py-3 px-4 text-center whitespace-nowrap">
                          <div className="inline-flex items-center justify-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => void handleOpenDocument(doc)}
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
        </div>
      )}

      {/* Local Scanner Modal */}
      <ScannerModal
        isOpen={isScannerModalOpen}
        onClose={() => setIsScannerModalOpen(false)}
        defaultScanSize={scanSize}
        onNavigateToSettings={onNavigateToSettings}
        onScanComplete={(imgs) => {
          const isAddingFace = scannedImages.length > 0;
          const nextImages = isAddingFace ? [...scannedImages, ...imgs] : imgs;
          setScannedImages(nextImages);
          setScannedOriginals((prev) => (prev.length > 0 ? [...prev, ...imgs] : imgs));
          if (nextImages.length > 0) {
            if (!isAddingFace) {
              setFullName('');
              setIdNumber('');
            }
            void runIdExtraction(nextImages, !isAddingFace);
          }
        }}
        initialMode={scannerInitialMode}
        initialError={scannerInitialError}
      />

      {/* Interactive Crop Refinement Modal */}
      <ImageCropModal
        isOpen={cropIndex !== null && Boolean(scannedImages[cropIndex])}
        imageUrl={
          cropIndex !== null && scannedImages[cropIndex]
            ? scannedOriginals[cropIndex] || scannedImages[cropIndex]
            : ''
        }
        initialMode={scanSize}
        onClose={() => setCropIndex(null)}
        onApply={(croppedUrl) => {
          if (cropIndex === null) return;
          setScannedImages((prev) =>
            prev.map((img, i) => (i === cropIndex ? croppedUrl : img))
          );
          setCropIndex(null);
        }}
      />

      {/* Authenticated Image Preview Lightbox Modal */}
      {previewDoc && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4">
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
                    <span>{isDocumentPdf(previewDoc) ? 'تنزيل PDF' : 'تنزيل الصورة'}</span>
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
              ) : isDocumentPdf(previewDoc) ? (
                <iframe
                  src={previewBlobUrl}
                  title={previewDoc.docId}
                  className="w-full h-full border-0"
                />
              ) : (
                <img
                  src={previewBlobUrl}
                  alt={previewDoc.fullName || previewDoc.documentLabel || previewDoc.docId}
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
      </div>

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
