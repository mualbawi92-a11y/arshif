import React, { useState, useRef, useEffect } from 'react';
import {
  FolderArchive,
  Scan,
  Image as ImageIcon,
  FileText,
  CheckCircle,
  AlertCircle,
  X,
  FolderOpen,
  Printer,
  Sparkles,
  Loader2,
  Plus,
  Settings,
  Settings2,
  Monitor,
} from 'lucide-react';
import { ArchivedBook, Department, OrgDepartment } from '../types';
import { ArchiveStorage } from '../services/storage';
import { ScannerBridgeService } from '../services/scannerBridge';
import { useAutoDevices } from '../services/deviceAutoManager';
import { BrowserScannerService } from '../services/browserScanner';
import { triggerBrowserPrintWhenReady } from '../services/printHelper';
import { renderAllPdfPagesToImages } from '../services/pdfRenderer';
import { cropScannedImageByMode } from '../services/scanCropper';
import {
  extractBookInfoFromFile,
  extractBookInfoWithAi,
  ExtractedBookField,
  ExtractedBookInfo,
} from '../services/bookAiExtractor';
import { ScannerModal } from './ScannerModal';
import { PrintDialogModal } from './PrintDialogModal';
import { ScanProgressBanner } from './ScanProgressBanner';
import { SearchableFolderDropdown } from './SearchableFolderDropdown';
import { getDepartmentFullPathName } from '../utils/departmentTree';

interface ArchiveBookViewProps {
  orgDepartments?: OrgDepartment[];
  departments: Department[];
  preselectedDeptId?: string;
  canManageFolders?: boolean;
  onRefresh: () => void;
  onNavigateToDepartments: () => void;
  onNavigateToExplorer: () => void;
  onNavigateToSettings?: () => void;
}

export const ArchiveBookView: React.FC<ArchiveBookViewProps> = ({
  orgDepartments = [],
  departments: rawDepartments,
  preselectedDeptId,
  canManageFolders = true,
  onRefresh,
  onNavigateToDepartments,
  onNavigateToExplorer,
  onNavigateToSettings,
}) => {
  const departments = rawDepartments;
  // تفاصيل الكتاب المطلوبة
  const [bookNumber, setBookNumber] = useState('');
  const [bookDate, setBookDate] = useState(new Date().toISOString().split('T')[0]);
  const [issuingAuthority, setIssuingAuthority] = useState('');
  const [issuingDepartment, setIssuingDepartment] = useState('');
  const [bookSubject, setBookSubject] = useState('');
  const [selectedDeptId, setSelectedDeptId] = useState(
    preselectedDeptId || (departments.length === 1 ? departments[0].id : '')
  );

  useEffect(() => {
    if (preselectedDeptId) {
      setSelectedDeptId(preselectedDeptId);
    } else if (departments.length === 1) {
      setSelectedDeptId(departments[0].id);
    } else if (selectedDeptId && !departments.some((d) => d.id === selectedDeptId)) {
      setSelectedDeptId('');
    }
  }, [preselectedDeptId, departments]);

  // المرفق (سكنر، صورة، أو بي دي اف) ومعاينته
  const [attachmentType, setAttachmentType] = useState<'scanner' | 'image' | 'pdf' | 'none'>('none');
  const [attachmentDataUrl, setAttachmentDataUrl] = useState<string | null>(null);
  const [attachmentFileName, setAttachmentFileName] = useState<string>('');
  const [pageCount, setPageCount] = useState<number>(0);

  // السكنر (إذن المتصفح المباشر بدون تنصيب)
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [scannerInitialMode, setScannerInitialMode] = useState<'browser_usb' | 'network_escl' | 'doc_camera' | 'local_pc' | undefined>(undefined);
  const [scannerInitialError, setScannerInitialError] = useState<string>('');
  const {
    bridgeStatus: autoBridgeStatus,
    usbDevices: autoUsbDevices,
    activeScannerLabel,
    refreshDevices,
  } = useAutoDevices();
  const [isDirectScanning, setIsDirectScanning] = useState(false);
  const [isSavingBook, setIsSavingBook] = useState(false);
  const [scannedPageImages, setScannedPageImages] = useState<string[]>([]);
  const [scanNotice, setScanNotice] = useState('');
  const [scanWarning, setScanWarning] = useState('');
  const [scanWarningKind, setScanWarningKind] = useState<'none' | 'usb_not_found' | 'iframe_blocked'>('none');
  const [scanSetupError, setScanSetupError] = useState('');

  useEffect(() => {
    if (autoBridgeStatus.connected && autoBridgeStatus.scanners.length > 0) {
      setScanSetupError('');
      setScanWarning('');
    }
  }, [autoBridgeStatus]);

  // الطباعة المباشرة للمرفق
  const [printPages, setPrintPages] = useState<string[]>([]);
  const [dialogPrintPages, setDialogPrintPages] = useState<string[]>([]);
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);
  const [isPreparingPrint, setIsPreparingPrint] = useState(false);
  const [printNotice, setPrintNotice] = useState('');

  // قراءة بيانات الكتاب بالذكاء الاصطناعي
  const [isAiExtracting, setIsAiExtracting] = useState(false);
  const [aiError, setAiError] = useState('');
  const [aiExtracted, setAiExtracted] = useState<ExtractedBookInfo | null>(null);
  const [aiDurationSec, setAiDurationSec] = useState<string | null>(null);

  // رسائل الحالة
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  // مراجع رفع الملفات
  const imageInputRef = useRef<HTMLInputElement>(null);
  const pdfInputRef = useRef<HTMLInputElement>(null);

  // تم الاستغناء عن التنبيه القسري للمشغّل المحلي والاعتماد على أذونات المتصفح المباشرة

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

  const handlePrintAttachment = async () => {
    if (!attachmentDataUrl) return;
    setIsPreparingPrint(true);
    setPrintNotice('');
    try {
      const images =
        attachmentType === 'pdf'
          ? await renderAllPdfPagesToImages(attachmentDataUrl)
          : scannedPageImages.length > 0
          ? scannedPageImages
          : [attachmentDataUrl];

      if (images.length > 0) {
        const bridgeStatus = await ScannerBridgeService.checkBridgeStatus();
        if (bridgeStatus.connected && bridgeStatus.printers.length > 0) {
          setDialogPrintPages(images);
          setIsPrintModalOpen(true);
          return;
        }
        setPrintPages(images);
      } else {
        window.print();
      }
    } catch {
      window.print();
    } finally {
      setIsPreparingPrint(false);
    }
  };

  const applyStreamedField = (field: ExtractedBookField, value: string) => {
    if (!value) return;
    switch (field) {
      case 'bookNumber':
        setBookNumber(value);
        break;
      case 'bookDate':
        if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
          setBookDate(value);
        }
        break;
      case 'bookSubject':
        setBookSubject(value);
        break;
      case 'recipientAuthority':
        setIssuingAuthority(value);
        break;
      case 'recipientDepartment':
        setIssuingDepartment(value);
        break;
      case 'senderAuthority':
        setIssuingAuthority((prev) => prev || value);
        break;
      case 'senderDepartment':
        setIssuingDepartment((prev) => prev || value);
        break;
    }
  };

  const applyFinalAiInfo = (info: ExtractedBookInfo, startMs: number) => {
    setAiExtracted(info);
    setAiDurationSec(((performance.now() - startMs) / 1000).toFixed(1));
    if (info.bookNumber) setBookNumber(info.bookNumber);
    if (info.bookDate && /^\d{4}-\d{2}-\d{2}$/.test(info.bookDate)) {
      setBookDate(info.bookDate);
    }
    if (info.bookSubject) setBookSubject(info.bookSubject);

    const auth = info.recipientAuthority || info.senderAuthority;
    const dept = info.recipientDepartment || info.senderDepartment;
    if (auth) setIssuingAuthority(auth);
    if (dept) setIssuingDepartment(dept);
  };

  const runAiExtraction = async (
    dataUrl: string,
    type: 'image' | 'pdf' | 'scanner'
  ) => {
    const startMs = performance.now();
    setIsAiExtracting(true);
    setAiError('');
    setAiExtracted(null);
    setAiDurationSec(null);
    try {
      const info = await extractBookInfoWithAi(dataUrl, type, applyStreamedField);
      applyFinalAiInfo(info, startMs);
    } catch (err: any) {
      setAiError(err?.message || 'تعذر قراءة بيانات الكتاب بالذكاء الاصطناعي');
    } finally {
      setIsAiExtracting(false);
    }
  };

  const runAiExtractionFromFile = async (file: File, type: 'image' | 'pdf') => {
    const startMs = performance.now();
    setIsAiExtracting(true);
    setAiError('');
    setAiExtracted(null);
    setAiDurationSec(null);
    try {
      const info = await extractBookInfoFromFile(file, type, applyStreamedField);
      applyFinalAiInfo(info, startMs);
    } catch (err: any) {
      setAiError(err?.message || 'تعذر قراءة بيانات الكتاب بالذكاء الاصطناعي');
    } finally {
      setIsAiExtracting(false);
    }
  };

  const executeApprovedLocalScan = async (
    approvedScannerId: string,
    approvedDuplex: boolean,
    appendPage: boolean,
    bridgeOverride?: typeof autoBridgeStatus
  ) => {
    const activeBridge = bridgeOverride || autoBridgeStatus;
    const saved = ArchiveStorage.getDeviceSettings();
    const targetScanner =
      activeBridge.scanners.find((s) => s.id === approvedScannerId) ||
      activeBridge.scanners[0];
    if (!targetScanner) {
      setScanWarning('لا يوجد جهاز سكنر متصل بالخدمة المحلية حالياً.');
      return;
    }

    ArchiveStorage.saveDeviceSettings({
      ...saved,
      defaultScanMode: 'local_pc',
      defaultScannerId: targetScanner.id,
      defaultScannerName: targetScanner.name,
      defaultDuplex: approvedDuplex,
    });

    setScanWarning('');
    setScanWarningKind('none');
    setScanSetupError('');
    setScanNotice('');
    setIsDirectScanning(true);

    try {
      const scannedBatch = await ScannerBridgeService.scanPagesFromLocalWIA(
        targetScanner.id,
        saved.defaultDpi,
        saved.defaultColorMode,
        activeBridge,
        { duplex: approvedDuplex, feeder: approvedDuplex }
      );
      const deskewedBatch = await Promise.all(
        scannedBatch.map((raw) => cropScannedImageByMode(raw, 'a4'))
      );
      const nextImages = appendPage ? [...scannedPageImages, ...deskewedBatch] : deskewedBatch;
      setScannedPageImages(nextImages);
      setAttachmentType('scanner');
      setAttachmentDataUrl(nextImages[0]);
      setAttachmentFileName(
        nextImages.length === 1
          ? 'صورة_ممسوحة.jpg'
          : `صور_ممسوحة_${nextImages.length}.jpg`
      );
      setPageCount(nextImages.length);
      setScanNotice(
        `تم سحب (${nextImages.length}) صورة عبر ${targetScanner.protocol || 'WIA'} من: ${targetScanner.name}`
      );
      setTimeout(() => setScanNotice(''), 5000);

      if (!appendPage && nextImages[0]) {
        void runAiExtraction(nextImages[0], 'image');
      }
    } catch (err: any) {
      setScanWarning(
        String(err?.message || 'تعذر السحب من السكنر عبر خدمة Windows المحلية.')
      );
    } finally {
      setIsDirectScanning(false);
    }
  };

  // السحب المباشر عبر الجهاز المعرّف في الإعدادات حصراً
  const handleDirectQuickScan = async (appendPage: boolean = false) => {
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
      setIsScannerOpen(true);
      return;
    }

    setScanWarning('');
    setScanWarningKind('none');
    setScanSetupError('');
    setScanNotice('');

    try {
      let scannedBatch: string[] = [];
      let usedDeviceLabel = '';

      if (saved.defaultScanMode === 'network_escl') {
        if (!saved.networkScannerUrl) {
          setScanSetupError('لم يتم تعريف عنوان سكنر الشبكة — يتم تعريف الأجهزة من الإعدادات حصراً.');
          return;
        }
        setIsDirectScanning(true);
        const one = await BrowserScannerService.scanViaNetworkEscl(
          saved.networkScannerUrl,
          saved.defaultDpi,
          saved.defaultColorMode
        );
        const deskewedOne = await cropScannedImageByMode(one, 'a4');
        scannedBatch = [deskewedOne];
        usedDeviceLabel = saved.networkScannerUrl;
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

        setIsDirectScanning(true);
        usedDeviceLabel = usbDev.productName || usbDev.manufacturerName || 'سكنر USB';
        const one = await BrowserScannerService.scanViaWebUsbDevice(
          usbDev,
          saved.defaultDpi,
          saved.defaultColorMode
        );
        const deskewedOne = await cropScannedImageByMode(one, 'a4');
        scannedBatch = [deskewedOne];
      } else if (saved.defaultScanMode === 'browser_usb') {
        setScanSetupError('لا يوجد جهاز سكنر USB معرّف — يرجى تعريف السكنر من الإعدادات أولاً.');
        return;
      } else {
        // استخدام خدمة Windows المحلية (WIA / TWAIN) المعرّفة في الإعدادات
        let activeBridge = autoBridgeStatus;
        if (!activeBridge.connected) {
          const freshSnap = await refreshDevices(false);
          activeBridge = freshSnap.bridgeStatus;
        }
        if (activeBridge.connected && activeBridge.scanners.length > 0) {
          const targetScanner =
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

      const nextImages = appendPage ? [...scannedPageImages, ...scannedBatch] : scannedBatch;

      setScannedPageImages(nextImages);
      setAttachmentType('scanner');
      setAttachmentDataUrl(nextImages[0]);
      setAttachmentFileName(
        nextImages.length === 1
          ? `صورة_سكنر.jpg`
          : `صور_سكنر_${nextImages.length}_صفحات.jpg`
      );
      setPageCount(nextImages.length);
      setScanNotice(`تم سحب (${nextImages.length}) صورة بنجاح من: ${usedDeviceLabel}`);
      setTimeout(() => setScanNotice(''), 4000);

      if (!appendPage && nextImages[0]) {
        void runAiExtraction(nextImages[0], 'image');
      }
    } catch (err: any) {
      const msg = String(err?.message || '');
      if (err?.requiresWindowsDriver || err?.name === 'NotFoundError' || msg.includes('No device selected')) {
        setScanSetupError(msg || 'لا يوجد جهاز سكنر معرّف أو مربوط حالياً — يرجى مراجعة الإعدادات.');
      } else {
        setScanWarning(msg || 'تعذر السحب المباشر من السكنر. تأكد من توصيل الجهاز وتشغيله.');
      }
    } finally {
      setIsDirectScanning(false);
    }
  };

  // 1. استلام صور السكنر مباشرة (بدون تحويلها إلى ملف PDF)
  const handleScanComplete = (images: string[], pages: number) => {
    setScanWarning('');
    setScanSetupError('');
    setScannedPageImages(images);
    setAttachmentType('scanner');
    setAttachmentDataUrl(images[0] || null);
    setAttachmentFileName(
      pages <= 1 ? 'صورة_سكنر.jpg' : `صور_سكنر_${pages}_صفحات.jpg`
    );
    setPageCount(pages);
    if (images[0]) {
      void runAiExtraction(images[0], 'image');
    }
  };

  // 2. إرفاق صورة
  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // ابدأ قراءة الذكاء الاصطناعي فوراً من الملف دون انتظار FileReader
    void runAiExtractionFromFile(file, 'image');

    const reader = new FileReader();
    reader.onload = (event) => {
      const result = event.target?.result as string;
      setAttachmentType('image');
      setAttachmentDataUrl(result);
      setAttachmentFileName(file.name);
      setPageCount(1);
    };
    reader.readAsDataURL(file);
  };

  // 3. إرفاق ملف بي دي اف (PDF)
  const handlePdfUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.name.toLowerCase().endsWith('.pdf')) {
      setErrorMessage('يرجى اختيار ملف بصيغة PDF');
      return;
    }

    // ابدأ قراءة الذكاء الاصطناعي فوراً من الملف دون انتظار FileReader
    void runAiExtractionFromFile(file, 'pdf');

    const reader = new FileReader();
    reader.onload = (event) => {
      const result = event.target?.result as string;
      setAttachmentType('pdf');
      setAttachmentDataUrl(result);
      setAttachmentFileName(file.name);
      setPageCount(1);
    };
    reader.readAsDataURL(file);
  };

  // إزالة المرفق الحالي
  const handleRemoveAttachment = () => {
    setAttachmentType('none');
    setAttachmentDataUrl(null);
    setAttachmentFileName('');
    setPageCount(0);
    setScannedPageImages([]);
    setScanNotice('');
    setScanSetupError('');
    setAiExtracted(null);
    setAiError('');
    setAiDurationSec(null);
    setIsAiExtracting(false);
    if (imageInputRef.current) imageInputRef.current.value = '';
    if (pdfInputRef.current) pdfInputRef.current.value = '';
  };

  // حفظ عملية الأرشفة
  const handleSaveBook = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    setSuccessMessage('');

    if (!bookNumber.trim()) {
      setErrorMessage('يرجى إدخال رقم الكتاب');
      return;
    }
    if (!bookDate.trim()) {
      setErrorMessage('يرجى إدخال تاريخ الكتاب');
      return;
    }
    if (!issuingAuthority.trim()) {
      setErrorMessage('يرجى إدخال الجهة الصادرة منه الكتاب');
      return;
    }
    if (!issuingDepartment.trim()) {
      setErrorMessage('يرجى إدخال من أي دائرة صادر الكتاب');
      return;
    }
    if (!bookSubject.trim()) {
      setErrorMessage('يرجى إدخال موضوع الكتاب');
      return;
    }
    if (!selectedDeptId) {
      setErrorMessage('يرجى اختيار المجلد الذي سيتم حفظ وأرشفة الكتاب فيه');
      return;
    }

    const targetDept = departments.find((d) => d.id === selectedDeptId);
    if (!targetDept) {
      setErrorMessage('المجلد المختار غير صالح');
      return;
    }

    const fullDeptName = getDepartmentFullPathName(targetDept.id, departments) || targetDept.name;

    setIsSavingBook(true);
    try {
      let finalAttachmentType = attachmentType;
      let finalAttachmentDataUrl = attachmentDataUrl || undefined;
      let finalAttachmentPages: string[] | undefined = undefined;
      let finalFileName = attachmentFileName || undefined;

      // حفظ الصفحات الممسوحة من السكنر كصور مباشرة في الأرشيف المركزي
      if (attachmentType === 'scanner' && scannedPageImages.length > 0) {
        const safeNum = bookNumber.trim().replace(/[\\/:*?"<>|]/g, '_');
        finalAttachmentType = 'image';
        finalAttachmentDataUrl = scannedPageImages[0];
        finalAttachmentPages = scannedPageImages.length > 1 ? scannedPageImages : undefined;
        finalFileName = `كتاب_${safeNum}.jpg`;
      }

      const newBook: ArchivedBook = {
        id: 'book-' + Date.now(),
        bookNumber: bookNumber.trim(),
        bookDate: bookDate.trim(),
        issuingAuthority: issuingAuthority.trim(),
        issuingDepartment: issuingDepartment.trim(),
        bookSubject: bookSubject.trim(),
        departmentId: targetDept.id,
        departmentName: fullDeptName,
        attachmentType: finalAttachmentType,
        attachmentDataUrl: finalAttachmentDataUrl,
        attachmentPages: finalAttachmentPages,
        attachmentFileName: finalFileName,
        pageCount: pageCount,
        archivedAt: new Date().toISOString(),
      };

      await ArchiveStorage.addArchivedBook(newBook);

      // تصفير الحقول بعد الحفظ
      setBookNumber('');
      setIssuingAuthority('');
      setIssuingDepartment('');
      setBookSubject('');
      handleRemoveAttachment();

      setSuccessMessage(`تم حفظ وأرشفة الكتاب رقم (${newBook.bookNumber}) كصورة في الأرشيف المركزي وربطه بقسم (${newBook.departmentName}).`);
      onRefresh();
      setTimeout(() => setSuccessMessage(''), 5000);
    } catch (err: any) {
      setErrorMessage(err?.message || 'تعذر حفظ الكتاب في نظام الأرشفة المركزي');
    } finally {
      setIsSavingBook(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto text-right print:max-w-none">
      <div className="no-print space-y-8">
      {/* Header */}
      <div className="p-5 rounded-2xl bg-[#142238] border border-slate-800">
        <h2 className="text-xl font-bold text-white flex items-center gap-2">
          <FolderArchive className="w-5 h-5 text-amber-400" />
          <span>أرشفة كتاب</span>
        </h2>
        <p className="text-xs text-slate-400 mt-1">
          تسجيل تفاصيل الكتاب (رقم، تاريخ، الجهة الصادر منها، الدائرة، والموضوع) مع إرفاقه صورة أو سكنر أو PDF ومعاينته
        </p>
      </div>

      {/* تحذير إذا لم تكن هناك مجلدات */}
      {departments.length === 0 && (
        <div className="p-4 rounded-xl bg-amber-950/70 border border-amber-500/40 text-amber-200 text-xs flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
            <span>
              {canManageFolders
                ? 'لا توجد مجلدات مسجلة في الأقسام بعد. يرجى إنشاء قسم وإضافة مجلد بداخله أولاً لتتمكن من أرشفة الكتاب.'
                : 'لم يتم تفعيل أي مجلد لحسابك بعد. راجع مدير النظام لتفعيل المجلدات المطلوبة.'}
            </span>
          </div>
          {canManageFolders && (
            <button
              onClick={onNavigateToDepartments}
              className="px-3 py-1.5 rounded-lg bg-amber-500 text-slate-950 font-bold hover:bg-amber-400 transition shrink-0"
            >
              إدارة الأقسام
            </button>
          )}
        </div>
      )}

      {/* نموذج أرشفة كتاب */}
      <div className="p-6 rounded-2xl bg-[#142238] border border-slate-800 space-y-6">
        <div className="border-b border-slate-800 pb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-bold text-amber-400 uppercase tracking-wider">
            1. تفاصيل الكتاب المراد أرشفته:
          </h3>

          {isAiExtracting && (
            <span className="text-[11px] font-bold text-sky-300 flex items-center gap-1.5">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>جاري قراءة البيانات تلقائياً بالذكاء الاصطناعي...</span>
            </span>
          )}
        </div>

        {errorMessage && (
          <div className="p-3.5 rounded-xl bg-rose-950/80 border border-rose-500/40 text-rose-200 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {successMessage && (
          <div className="p-3.5 rounded-xl bg-emerald-950/80 border border-emerald-500/40 text-emerald-300 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>{successMessage}</span>
            </div>
            <button
              type="button"
              onClick={onNavigateToExplorer}
              className="px-3 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-200 font-bold text-[11px] flex items-center gap-1.5 whitespace-nowrap self-end sm:self-auto transition"
            >
              <FolderOpen className="w-3.5 h-3.5" />
              <span>فتح السجل</span>
            </button>
          </div>
        )}

        <form onSubmit={handleSaveBook} className="space-y-6">
          {/* الحقول الأساسية للكتاب */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* رقم الكتاب */}
            <div>
              <label className="block text-xs text-slate-300 mb-1.5 font-bold">
                رقم الكتاب:
              </label>
              <input
                type="text"
                required
                value={bookNumber}
                onChange={(e) => setBookNumber(e.target.value)}
                placeholder="اكتب رقم الكتاب (مثال: 1526 أو ق/84)..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#0a121e] border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-500 font-mono"
              />
            </div>

            {/* تاريخ الكتاب */}
            <div>
              <label className="block text-xs text-slate-300 mb-1.5 font-bold">
                تاريخ الكتاب:
              </label>
              <input
                type="date"
                required
                value={bookDate}
                onChange={(e) => setBookDate(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#0a121e] border border-slate-700 text-xs text-white focus:outline-none focus:border-amber-500 font-mono"
              />
            </div>

            {/* الجهة (إلى / أو الجهة الصادرة) */}
            <div>
              <label className="block text-xs text-slate-300 mb-1.5 font-bold">
                الجهة (الجهة الصادرة أو الموجه إليها):
              </label>
              <input
                type="text"
                required
                value={issuingAuthority}
                onChange={(e) => setIssuingAuthority(e.target.value)}
                placeholder="مثال: البنك المركزي العراقي، وزارة التربية، شركة المطار..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#0a121e] border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-500"
              />
            </div>

            {/* الدائرة (إلى / أو من أي دائرة) */}
            <div>
              <label className="block text-xs text-slate-300 mb-1.5 font-bold">
                الدائرة (إلى / من أي دائرة):
              </label>
              <input
                type="text"
                required
                value={issuingDepartment}
                onChange={(e) => setIssuingDepartment(e.target.value)}
                placeholder="مثال: دائرة مراقبة الصيرفة، الشؤون الإدارية، الموارد البشرية..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#0a121e] border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-500"
              />
            </div>
          </div>

          {/* موضوع الكتاب */}
          <div>
            <label className="block text-xs text-slate-300 mb-1.5 font-bold">
              موضوع الكتاب:
            </label>
            <input
              type="text"
              required
              value={bookSubject}
              onChange={(e) => setBookSubject(e.target.value)}
              placeholder="اكتب موضوع أو مضمون الكتاب (مثال: طلب نقل موظف، تعميم وزاري، أمر إداري)..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#0a121e] border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-500 font-medium"
            />
          </div>

          {/* المجلد الذي سيتم حفظ وأرشفة الكتاب فيه */}
          <div>
            <label className="block text-xs text-slate-300 mb-1.5 font-bold">
              القسم والمجلد الذي سيتم أرشفة الكتاب فيه:
            </label>
            <SearchableFolderDropdown
              required
              value={selectedDeptId}
              onChange={setSelectedDeptId}
              departments={departments}
              orgDepartments={orgDepartments}
              placeholder="-- اختر القسم والمجلد المفعّل للحفظ --"
              emptyText="لا توجد مجلدات مفعّلة — أضفها من إدارة الأقسام"
            />
          </div>

          {/* قسم إرفاق نسخة الكتاب (سكنر، صورة، بي دي اف) */}
          <div className="pt-4 border-t border-slate-800 space-y-3">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-bold text-amber-400 uppercase tracking-wider">
                2. إرفاق نسخة الكتاب (سكنر / صورة / PDF):
              </label>

              {attachmentType !== 'none' && (
                <button
                  type="button"
                  onClick={handleRemoveAttachment}
                  className="text-xs text-rose-400 hover:text-rose-300 flex items-center gap-1"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>إزالة المرفق الحالي</span>
                </button>
              )}
            </div>

            {/* شريط عرض الجهاز المعرّف فقط (تعريف وحذف الأجهزة حصراً من الإعدادات) */}
            <div className="p-3 rounded-xl bg-[#0a121e] border border-slate-800 flex flex-wrap items-center justify-between gap-2.5 text-xs">
              <div className="flex items-center gap-2">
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
                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-amber-300 font-bold text-[11px] inline-flex items-center gap-1.5 transition"
                >
                  <Settings className="w-3.5 h-3.5" />
                  <span>إدارة الأجهزة في الإعدادات</span>
                </button>
              )}
            </div>

            {/* الأزرار الثلاثة لاختيار المرفق */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {/* خيار 1: سكنر (سحب فوري من الجهاز المعرّف دون نافذة وسيطة) */}
              <button
                type="button"
                disabled={isDirectScanning}
                onClick={() => void handleDirectQuickScan(false)}
                className={`p-3 rounded-xl border flex items-center justify-center gap-2 text-xs font-bold transition shadow-sm disabled:opacity-60 ${
                  attachmentType === 'scanner'
                    ? 'bg-sky-500/20 text-sky-300 border-sky-500'
                    : 'bg-[#0a121e] text-slate-300 border-slate-700 hover:border-sky-500/50 hover:text-white'
                }`}
              >
                {isDirectScanning ? (
                  <Loader2 className="w-4 h-4 text-sky-400 animate-spin" />
                ) : (
                  <Scan className="w-4 h-4 text-sky-400" />
                )}
                <span>{isDirectScanning ? 'جاري السحب من السكنر...' : 'أخذه سكنر (سحب فوري)'}</span>
              </button>

              {/* خيار 2: صورة */}
              <input
                ref={imageInputRef}
                type="file"
                accept="image/*"
                onChange={handleImageUpload}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => imageInputRef.current?.click()}
                className={`p-3 rounded-xl border flex items-center justify-center gap-2 text-xs font-bold transition shadow-sm ${
                  attachmentType === 'image'
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500'
                    : 'bg-[#0a121e] text-slate-300 border-slate-700 hover:border-emerald-500/50 hover:text-white'
                }`}
              >
                <ImageIcon className="w-4 h-4 text-emerald-400" />
                <span>إرفاق على شكل صورة</span>
              </button>

              {/* خيار 3: ملف بي دي اف PDF */}
              <input
                ref={pdfInputRef}
                type="file"
                accept=".pdf,application/pdf"
                onChange={handlePdfUpload}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => pdfInputRef.current?.click()}
                className={`p-3 rounded-xl border flex items-center justify-center gap-2 text-xs font-bold transition shadow-sm ${
                  attachmentType === 'pdf'
                    ? 'bg-amber-500/20 text-amber-300 border-amber-500'
                    : 'bg-[#0a121e] text-slate-300 border-slate-700 hover:border-amber-500/50 hover:text-white'
                }`}
              >
                <FileText className="w-4 h-4 text-amber-400" />
                <span>إرفاق ملف بي دي اف (PDF)</span>
              </button>
            </div>

            {/* مؤشر التحميل المدمج داخل البرنامج أثناء السحب */}
            <ScanProgressBanner
              isScanning={isDirectScanning}
              label="جاري سحب صورة الكتاب من السكنر..."
            />

            {scanSetupError && (
              <div className="p-3.5 rounded-xl bg-amber-950/60 border border-amber-500/40 text-amber-100 text-xs flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>{scanSetupError}</span>
                </div>
                {onNavigateToSettings && (
                  <button
                    type="button"
                    onClick={onNavigateToSettings}
                    className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-[11px] transition inline-flex items-center gap-1.5 shrink-0"
                  >
                    <Settings className="w-3.5 h-3.5" />
                    <span>فتح الإعدادات لتعريف السكنر</span>
                  </button>
                )}
              </div>
            )}

            {scanWarning && (
              <div className="p-3 rounded-xl bg-amber-950/70 border border-amber-500/40 text-amber-200 text-xs flex flex-wrap items-center justify-between gap-2.5 font-bold">
                <div className="flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>{scanWarning}</span>
                </div>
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
              </div>
            )}

            {scanNotice && (
              <div className="p-2.5 rounded-xl bg-emerald-950/50 border border-emerald-500/40 text-emerald-300 text-xs flex items-center gap-2">
                <Scan className="w-4 h-4 shrink-0" />
                <span>{scanNotice}</span>
              </div>
            )}

            {/* معاينة المرفق المباشرة داخل الفورمة قبل الحفظ (و اكو معاينة) */}
            {attachmentDataUrl && (
              <div className="mt-4 p-4 rounded-xl bg-[#0a121e] border border-slate-700 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-emerald-400 flex items-center gap-1.5 min-w-0 truncate">
                    <CheckCircle className="w-4 h-4 shrink-0" />
                    <span className="truncate">
                      معاينة المرفق المرفوع ({attachmentType === 'scanner' ? 'سكنر' : attachmentType === 'image' ? 'صورة' : 'ملف PDF'}): {attachmentFileName}
                    </span>
                  </span>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {attachmentType === 'scanner' && (
                      <>
                        <button
                          type="button"
                          disabled={isDirectScanning}
                          onClick={() => void handleDirectQuickScan(true)}
                          className="px-2.5 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40 text-[11px] font-bold transition inline-flex items-center gap-1 disabled:opacity-50"
                        >
                          {isDirectScanning ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Plus className="w-3.5 h-3.5" />
                          )}
                          <span>سحب صفحة إضافية</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setIsScannerOpen(true)}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 text-[11px] font-bold transition inline-flex items-center gap-1"
                          title="فتح خيارات السكنر المتقدمة أو تدوير الصفحات"
                        >
                          <Settings2 className="w-3.5 h-3.5" />
                          <span>خيارات السكنر</span>
                        </button>
                      </>
                    )}

                    {attachmentType !== 'none' && (
                      <button
                        type="button"
                        disabled={isAiExtracting}
                        onClick={() => runAiExtraction(attachmentDataUrl, attachmentType)}
                        className="px-3 py-1.5 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 text-sky-300 border border-sky-500/40 text-[11px] font-bold transition inline-flex items-center gap-1.5 disabled:opacity-50"
                      >
                        {isAiExtracting ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Sparkles className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {isAiExtracting ? 'جاري القراءة...' : 'قراءة البيانات بالذكاء الاصطناعي'}
                        </span>
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={isPreparingPrint}
                      onClick={handlePrintAttachment}
                      className="px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 text-[11px] font-bold transition inline-flex items-center gap-1.5 shrink-0 disabled:opacity-50"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>{isPreparingPrint ? 'جاري التجهيز...' : 'طباعة'}</span>
                    </button>
                  </div>
                </div>

                {/* حالة الطباعة المباشرة على طابعة الحاسوب */}
                {printNotice && (
                  <div className="p-2.5 rounded-lg bg-emerald-950/50 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2">
                    <Printer className="w-4 h-4 shrink-0" />
                    <span>{printNotice}</span>
                  </div>
                )}

                {/* حالة القراءة التلقائية بالذكاء الاصطناعي */}
                {isAiExtracting && (
                  <div className="p-3 rounded-lg bg-sky-950/50 border border-sky-500/30 text-sky-200 text-xs flex items-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin text-sky-400 shrink-0" />
                    <span>
                      يتم الآن تحليل الصورة بالذكاء الاصطناعي لاستخراج: رقم الكتاب، التاريخ، الموضوع، الجهة، والدائرة...
                    </span>
                  </div>
                )}

                {aiError && !isAiExtracting && (
                  <div className="p-3 rounded-lg bg-rose-950/60 border border-rose-500/30 text-rose-200 text-xs flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                      <span>{aiError}</span>
                    </div>
                  </div>
                )}

                {aiExtracted && !isAiExtracting && (
                  <div className="p-3 rounded-lg bg-emerald-950/40 border border-emerald-500/30 text-xs space-y-2">
                    <div className="flex items-center justify-between gap-2 font-bold text-emerald-300">
                      <div className="flex items-center gap-1.5">
                        <Sparkles className="w-4 h-4 text-emerald-400 shrink-0" />
                        <span>تمت قراءة بيانات الكتاب وتعبئة الحقول تلقائياً — يمكنك مراجعتها أو تعديلها أعلاه.</span>
                      </div>
                      {aiDurationSec && (
                        <span className="text-[11px] font-mono tabular-nums text-emerald-400/90 whitespace-nowrap">
                          ({aiDurationSec} ثانية)
                        </span>
                      )}
                    </div>

                    {(aiExtracted.senderAuthority || aiExtracted.recipientAuthority) && (
                      <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px]">
                        <span className="text-slate-400">تبديل الجهة/الدائرة المقروءة:</span>
                        {aiExtracted.senderAuthority && (
                          <button
                            type="button"
                            onClick={() => {
                              setIssuingAuthority(aiExtracted.senderAuthority);
                              if (aiExtracted.senderDepartment) {
                                setIssuingDepartment(aiExtracted.senderDepartment);
                              }
                            }}
                            className="px-2.5 py-1 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition"
                          >
                            من الترويسة: {aiExtracted.senderAuthority}
                            {aiExtracted.senderDepartment ? ` (${aiExtracted.senderDepartment})` : ''}
                          </button>
                        )}
                        {aiExtracted.recipientAuthority && (
                          <button
                            type="button"
                            onClick={() => {
                              setIssuingAuthority(aiExtracted.recipientAuthority);
                              if (aiExtracted.recipientDepartment) {
                                setIssuingDepartment(aiExtracted.recipientDepartment);
                              }
                            }}
                            className="px-2.5 py-1 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition"
                          >
                            إلى الجهة: {aiExtracted.recipientAuthority}
                            {aiExtracted.recipientDepartment ? ` (${aiExtracted.recipientDepartment})` : ''}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}

                <div className="rounded-lg overflow-hidden border border-slate-800 bg-slate-950 flex flex-col items-center justify-center min-h-[240px] max-h-[420px] overflow-y-auto p-2 gap-3">
                  {attachmentType === 'pdf' ? (
                    <iframe
                      src={attachmentDataUrl}
                      title="معاينة ملف PDF"
                      className="w-full h-[340px] border-none"
                    />
                  ) : scannedPageImages.length > 1 ? (
                    scannedPageImages.map((imgSrc, idx) => (
                      <div key={idx} className="relative w-full flex flex-col items-center">
                        <span className="self-start mb-1 px-2 py-0.5 rounded bg-slate-800 text-amber-300 font-mono text-[10px] font-bold">
                          صورة #{idx + 1}
                        </span>
                        <img
                          src={imgSrc}
                          alt={`صورة السكنر ${idx + 1}`}
                          className="max-h-[340px] max-w-full object-contain rounded border border-slate-800 bg-white"
                        />
                      </div>
                    ))
                  ) : (
                    <img
                      src={attachmentDataUrl}
                      alt="معاينة صورة الكتاب"
                      className="max-h-[360px] max-w-full object-contain rounded bg-white"
                    />
                  )}
                </div>
              </div>
            )}
          </div>

          {/* زر حفظ الأرشفة */}
          <div className="pt-4 border-t border-slate-800 flex items-center justify-end">
            <button
              type="submit"
              disabled={departments.length === 0 || isSavingBook}
              className="px-8 py-3 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 text-slate-950 font-black text-xs transition shadow-lg shadow-amber-500/20 disabled:opacity-40 flex items-center gap-2"
            >
              {isSavingBook && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{isSavingBook ? 'جاري الحفظ في الأرشيف...' : 'حفظ عملية الأرشفة'}</span>
            </button>
          </div>
        </form>
      </div>

      {/* نافذة السكنر لسحب الصفحات */}
      <ScannerModal
        isOpen={isScannerOpen}
        onClose={() => {
          setIsScannerOpen(false);
          setScannerInitialMode(undefined);
          setScannerInitialError('');
        }}
        defaultScanSize="a4"
        onNavigateToSettings={onNavigateToSettings}
        onScanComplete={handleScanComplete}
        initialMode={scannerInitialMode}
        initialError={scannerInitialError}
      />
      </div>

      {/* نافذة اختيار الطابعة المحلية في Windows */}
      <PrintDialogModal
        isOpen={isPrintModalOpen}
        onClose={() => setIsPrintModalOpen(false)}
        pages={dialogPrintPages}
        documentTitle={bookNumber ? `الكتاب رقم ${bookNumber}` : 'مرفق الكتاب'}
        onBrowserPrintFallback={() => setPrintPages(dialogPrintPages)}
        onPrinted={(printerName) => {
          setPrintNotice(`تم إرسال المرفق للطباعة على الطابعة: ${printerName}`);
          setTimeout(() => setPrintNotice(''), 4000);
        }}
      />

      {/* طبقة الطباعة المخصصة للمرفق */}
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
