import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Camera,
  Check,
  CheckCircle2,
  Download,
  Eye,
  FileText,
  FolderOpen,
  IdCard,
  Loader2,
  Plus,
  RefreshCw,
  RotateCw,
  Scan,
  ShieldAlert,
  Sparkles,
  Trash2,
  Upload,
  X,
  ZoomIn,
} from 'lucide-react';
import {
  ExtractedIdentityData,
  IdArchiveDocument,
  ScanSizeMode,
  ScanSourceMode,
  StagedTransferDocument,
  TransferDocStage,
} from '../types';
import { AuthArchiveService } from '../services/authArchive';
import { BrowserScannerService } from '../services/browserScanner';
import { RegulaService } from '../services/regulaService';
import { cropScannedImageByMode, rotateImageByDegrees } from '../services/scanCropper';
import { ScannerBridgeService } from '../services/scannerBridge';
import { ArchiveStorage } from '../services/storage';
import { ScanProgressBanner } from './ScanProgressBanner';
import { ScannerModal } from './ScannerModal';

export interface TransferDocumentsPanelProps {
  mode: 'issue' | 'payout' | 'client';
  transferCode?: string;
  clientName?: string;
  clientPhone?: string;
  clientIdNumber?: string;
  stagedDocs: StagedTransferDocument[];
  onChangeStagedDocs: (docs: StagedTransferDocument[]) => void;
  onIdentityExtracted?: (data: ExtractedIdentityData) => void;
  archivedDocs?: IdArchiveDocument[];
  isLoadingArchived?: boolean;
  canAddDocs?: boolean;
  canViewSensitiveDocs?: boolean;
  canDeleteSensitiveDocs?: boolean;
  onDeletedArchivedDoc?: (docId: string) => void;
  compact?: boolean;
  variant?: 'inline' | 'modal_trigger';
  onSaveDirectToArchive?: () => Promise<void>;
  isSavingDirect?: boolean;
}

const STAGE_LABELS: Record<string, string> = {
  sender_id: 'هوية المرسل',
  recipient_id: 'هوية المستلم',
  issue_doc: 'مستند إصدار',
  payout_doc: 'مستند تسليم',
  receipt: 'سند / وصل حوالة',
  client_personal: 'مستند عميل',
  '': 'مستند مرفق',
};

/**
 * Generates a crisp high-resolution receipt JPEG DataURL for auto-archiving
 * inside `ملفات الحوالات` when issuing or paying out a transfer.
 */
export function renderTransferReceiptImage(params: {
  transferCode: string;
  stage: 'إصدار حوالة' | 'تسليم حوالة نقدية' | 'تسليم حوالة على حساب وكيل';
  senderName: string;
  receiverName: string;
  amount: number;
  currency: string;
  fee?: number;
  employeeName: string;
  companyName?: string;
  receiverIdNumber?: string;
  notes?: string;
  operationAt?: string;
}): string {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 1040;
    canvas.height = 660;
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Header band
    ctx.fillStyle = '#0f2942';
    ctx.fillRect(0, 0, canvas.width, 118);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(0, 112, canvas.width, 6);

    ctx.direction = 'rtl';
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 30px Tahoma, Arial, sans-serif';
    ctx.fillText(params.companyName || 'شركة الصرافة والأرشفة الموحدة', 990, 52);

    ctx.fillStyle = '#fbbf24';
    ctx.font = 'bold 20px Tahoma, Arial, sans-serif';
    ctx.fillText(`وثيقة أرشفة آلية · ${params.stage}`, 990, 90);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 26px monospace';
    ctx.fillText(`#${params.transferCode}`, 48, 62);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '16px monospace';
    ctx.fillText(params.operationAt || new Date().toISOString().slice(0, 16).replace('T', ' '), 48, 94);

    // Body container
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 2;
    ctx.strokeRect(42, 148, canvas.width - 84, 464);

    const rows: Array<[string, string]> = [
      ['نوع العملية', params.stage],
      ['رقم الحوالة (MTCN)', `#${params.transferCode}`],
      ['اسم المرسل', params.senderName || '—'],
      ['اسم المستفيد', params.receiverName || '—'],
      [
        'المبلغ والعملة',
        `${Number(params.amount || 0).toLocaleString('en-US')} ${params.currency}${
          params.fee ? `  (العمولة: ${params.fee.toLocaleString('en-US')})` : ''
        }`,
      ],
      ['رقم هوية المستلم', params.receiverIdNumber || '—'],
      ['الموظف المنفذ', params.employeeName || '—'],
      ['تاريخ ووقت التنفيذ', params.operationAt || new Date().toLocaleString('ar-IQ')],
      ['ملاحظات', (params.notes || '—').slice(0, 72)],
    ];

    let y = 196;
    rows.forEach(([label, value], idx) => {
      if (idx % 2 === 0) {
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(44, y - 30, canvas.width - 88, 44);
      }
      ctx.direction = 'rtl';
      ctx.textAlign = 'right';
      ctx.fillStyle = '#475569';
      ctx.font = 'bold 19px Tahoma, Arial, sans-serif';
      ctx.fillText(label + ':', 972, y);

      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 21px Tahoma, Arial, sans-serif';
      ctx.fillText(value, 710, y);
      y += 48;
    });

    ctx.textAlign = 'center';
    ctx.fillStyle = '#64748b';
    ctx.font = '15px Tahoma, Arial, sans-serif';
    ctx.fillText('تم التوليد والأرشفة تلقائياً ضمن ملفات الحوالات — سجل موثق', canvas.width / 2, 640);

    return canvas.toDataURL('image/jpeg', 0.9);
  } catch {
    return '';
  }
}

export const TransferDocumentsPanel: React.FC<TransferDocumentsPanelProps> = ({
  mode,
  transferCode,
  clientName,
  stagedDocs,
  onChangeStagedDocs,
  onIdentityExtracted,
  archivedDocs = [],
  isLoadingArchived = false,
  canAddDocs = true,
  canViewSensitiveDocs = true,
  canDeleteSensitiveDocs = false,
  onDeletedArchivedDoc,
  compact = false,
  variant = 'inline',
  onSaveDirectToArchive,
  isSavingDirect = false,
}) => {
  const defaultStage: TransferDocStage =
    mode === 'issue' ? 'sender_id' : mode === 'payout' ? 'recipient_id' : 'client_personal';

  const [selectedStage, setSelectedStage] = useState<TransferDocStage>(defaultStage);
  const [isDocsModalOpen, setIsDocsModalOpen] = useState(false);
  const [draftRows, setDraftRows] = useState<Array<{ draftId: string; fullName: string; idNumber: string }>>([
    { draftId: 'draft_initial', fullName: '', idNumber: '' },
  ]);
  const [targetRowDraftId, setTargetRowDraftId] = useState<string | null>(null);
  const [extractingRowId, setExtractingRowId] = useState<string | null>(null);

  const [scannerOpen, setScannerOpen] = useState(false);
  const [scannerMode, setScannerMode] = useState<ScanSourceMode>('local_pc');
  const [rescanTargetLocalId, setRescanTargetLocalId] = useState<string | null>(null);
  const [autoExtractNextScan, setAutoExtractNextScan] = useState(false);
  const [isDirectScanning, setIsDirectScanning] = useState(false);
  const [scanningRowKey, setScanningRowKey] = useState<string | null>(null);

  const [regulaOnline, setRegulaOnline] = useState<boolean | null>(null);
  const [isExtractingId, setIsExtractingId] = useState(false);
  const [lastExtracted, setLastExtracted] = useState<ExtractedIdentityData | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err' | 'info'; text: string } | null>(null);

  // Lightbox preview modal state (supports both staged & archived docs)
  const [previewItem, setPreviewItem] = useState<{
    title: string;
    subtitle?: string;
    url: string;
    mimeType: string;
    isBlobUrl?: boolean;
  } | null>(null);
  const [previewZoom, setPreviewZoom] = useState(1);

  // Inline delete confirmation state for archived sensitive docs
  const [deleteTargetDoc, setDeleteTargetDoc] = useState<IdArchiveDocument | null>(null);
  const [deleteReason, setDeleteReason] = useState('استبدال بمستند أوضح');
  const [isDeletingDoc, setIsDeletingDoc] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setSelectedStage(defaultStage);
  }, [defaultStage]);

  useEffect(() => {
    let active = true;
    const dev = ArchiveStorage.getDeviceSettings();
    if (dev.regulaEnabled === false) {
      setRegulaOnline(false);
      return;
    }
    RegulaService.probeRegulaStatus(dev.regulaServiceUrl).then((res) => {
      if (active) setRegulaOnline(res.online);
    });
    return () => {
      active = false;
    };
  }, []);

  const closePreview = () => {
    if (previewItem?.isBlobUrl && previewItem.url) {
      URL.revokeObjectURL(previewItem.url);
    }
    setPreviewItem(null);
    setPreviewZoom(1);
  };

  const runSmartExtractionOnImages = async (
    imageDataUrls: string[],
    sourceKind: 'regula' | 'scanner' | 'camera' | 'upload_image',
    rowKey?: string
  ): Promise<{ extracted?: ExtractedIdentityData; correctedImages: string[] }> => {
    const corrected = [...imageDataUrls];
    if (corrected.length === 0) return { correctedImages: corrected };

    setIsExtractingId(true);
    if (rowKey) setExtractingRowId(rowKey);
    setFeedback({
      type: 'info',
      text: 'جارٍ قراءة الاسم ورقم الهوية تلقائياً بالذكاء الاصطناعي المدمج (بدون نت)...',
    });
    try {
      const settings = ArchiveStorage.getDeviceSettings();
      const extracted = await RegulaService.extractIdentitySmart(corrected, settings);

      if (extracted.faceRotationsNeeded && extracted.faceRotationsNeeded.length > 0) {
        for (let i = 0; i < corrected.length; i++) {
          const deg = extracted.faceRotationsNeeded[i] || 0;
          if (deg === 90 || deg === 180 || deg === 270) {
            corrected[i] = await rotateImageByDegrees(corrected[i], deg);
          }
        }
      }

      setLastExtracted(extracted);
      if (extracted.fullName || extracted.idNumber) {
        onIdentityExtracted?.(extracted);
      }
      const engineLabel =
        extracted.source === 'regula'
          ? 'Regula'
          : extracted.source === 'offline_ai'
          ? 'الذكاء الاصطناعي المدمج بدون نت'
          : 'AI';
      setFeedback({
        type: extracted.fullName || extracted.idNumber ? 'ok' : 'info',
        text:
          extracted.fullName || extracted.idNumber
            ? `تمت القراءة (${engineLabel}): ${extracted.fullName || '—'} · رقم الهوية: ${extracted.idNumber || '—'}`
            : `تم إرفاق الصورة (${engineLabel}) — يمكنك إكمال الاسم أو رقم الهوية يدوياً إذا كانت الصورة غير واضحة.`,
      });
      return { extracted, correctedImages: corrected };
    } catch (err: any) {
      setFeedback({
        type: 'err',
        text: err?.message || 'تم إرفاق الصورة ولكن تعذر استخراج النص آلياً — يمكنك الإدخال يدوياً.',
      });
      return { correctedImages: corrected };
    } finally {
      setIsExtractingId(false);
      setExtractingRowId(null);
    }
  };

  const handleOpenScanner = (
    targetMode: ScanSourceMode,
    autoExtract: boolean,
    rescanId: string | null = null,
    draftId: string | null = null
  ) => {
    setScannerMode(targetMode);
    setAutoExtractNextScan(autoExtract);
    setRescanTargetLocalId(rescanId);
    setTargetRowDraftId(draftId);
    setScannerOpen(true);
  };

  const handleDirectScannerCapture = async (
    autoExtract: boolean,
    rescanId: string | null = null,
    draftId: string | null = null
  ) => {
    if (isDirectScanning) return;
    const rowKey = rescanId || draftId || 'direct_scan';
    setIsDirectScanning(true);
    setScanningRowKey(rowKey);
    setFeedback(null);

    try {
      const saved = ArchiveStorage.getDeviceSettings();
      if (saved.scannerCleared) {
        throw new Error('لا يوجد جهاز سكنر معرّف — يرجى تعريف السكنر من الإعدادات أولاً.');
      }

      const dpi = saved.defaultDpi || 300;
      const colorMode = saved.defaultColorMode || 'color';
      const duplex = rescanId ? false : Boolean(saved.defaultDuplex);
      const targetScanSize: ScanSizeMode =
        selectedStage === 'sender_id' || selectedStage === 'recipient_id'
          ? 'id_card'
          : saved.defaultScanSize || 'auto';

      const tryLocalWia = async (): Promise<string[] | null> => {
        const bridge = await ScannerBridgeService.checkBridgeStatus().catch(() => ({
          connected: false,
          scanners: [],
          printers: [],
        }));
        if (bridge.connected && bridge.scanners.length > 0) {
          const matched =
            (saved.defaultScannerId &&
              bridge.scanners.find((s) => s.id === saved.defaultScannerId)) ||
            bridge.scanners[0];
          return await ScannerBridgeService.scanPagesFromLocalWIA(
            matched.id,
            dpi,
            colorMode,
            bridge,
            { duplex, feeder: duplex }
          );
        }
        return null;
      };

      const tryBrowserUsb = async (): Promise<string[] | null> => {
        const usbDevices = await BrowserScannerService.getAuthorizedUsbDevices();
        if (usbDevices.length > 0) {
          const matched =
            (saved.defaultScannerId &&
              usbDevices.find((d) => BrowserScannerService.isUsbDeviceId(d) === saved.defaultScannerId)) ||
            usbDevices[0];
          const single = await BrowserScannerService.scanViaWebUsbDevice(matched, dpi, colorMode);
          return single ? [single] : [];
        }
        return null;
      };

      const tryNetworkEscl = async (): Promise<string[] | null> => {
        if (saved.networkScannerUrl?.trim()) {
          const single = await BrowserScannerService.scanViaNetworkEscl(
            saved.networkScannerUrl,
            dpi,
            colorMode
          );
          return single ? [single] : [];
        }
        return null;
      };

      let rawUrls: string[] = [];
      const preferredMode = saved.defaultScanMode || 'local_pc';

      if (preferredMode === 'browser_usb') {
        const usbPages = await tryBrowserUsb();
        if (usbPages !== null) {
          rawUrls = usbPages;
        } else {
          const localPages = await tryLocalWia();
          if (localPages !== null) {
            rawUrls = localPages;
          } else {
            throw new Error('لا يوجد جهاز سكنر USB معرّف حالياً — يرجى تعريف السكنر من الإعدادات أولاً.');
          }
        }
      } else if (preferredMode === 'network_escl') {
        const netPages = await tryNetworkEscl();
        if (netPages !== null) {
          rawUrls = netPages;
        } else {
          throw new Error('لم يتم تعريف عنوان سكنر الشبكة — يرجى تعريفه من الإعدادات أولاً.');
        }
      } else {
        const localPages = await tryLocalWia();
        if (localPages !== null) {
          rawUrls = localPages;
        } else {
          const usbPages = await tryBrowserUsb();
          if (usbPages !== null) {
            rawUrls = usbPages;
          } else {
            const netPages = await tryNetworkEscl();
            if (netPages !== null) {
              rawUrls = netPages;
            } else {
              throw new Error(
                preferredMode === 'doc_camera'
                  ? 'لا يوجد جهاز سكنر متصل أو معرّف — يرجى تعريف السكنر من الإعدادات أو استخدام زر الكاميرا.'
                  : 'جهاز السكنر غير متصل أو غير معرّف — يرجى فحص وتعريف الجهاز من الإعدادات أولاً.'
              );
            }
          }
        }
      }

      if (!rawUrls || rawUrls.length === 0) {
        throw new Error('لم يتم استلام أي صفحة من السكنر — تأكد من وضع المستند وتشغيل الجهاز.');
      }

      const croppedImages = await Promise.all(
        rawUrls.map((rawUrl) => cropScannedImageByMode(rawUrl, targetScanSize))
      );

      setIsDirectScanning(false);
      setScanningRowKey(null);

      await handleScanComplete(croppedImages, {
        rescanId,
        draftId,
        autoExtract,
        scanSource: autoExtract && regulaOnline ? 'regula' : 'scanner',
        originalImages: rawUrls,
      });
    } catch (err: any) {
      setFeedback({
        type: 'err',
        text: err?.message || 'تعذر السحب المباشر من السكنر — تأكد من توصيل الجهاز وتعريفه من الإعدادات.',
      });
    } finally {
      setIsDirectScanning(false);
      setScanningRowKey(null);
    }
  };

  const handleScanComplete = async (
    images: string[],
    overrides?: {
      rescanId?: string | null;
      draftId?: string | null;
      autoExtract?: boolean;
      scanSource?: StagedTransferDocument['scanSource'];
      originalImages?: string[];
    }
  ) => {
    setScannerOpen(false);
    const activeRescanId = overrides?.rescanId !== undefined ? overrides.rescanId : rescanTargetLocalId;
    const activeDraftId = overrides?.draftId !== undefined ? overrides.draftId : targetRowDraftId;
    const activeAutoExtract = overrides?.autoExtract !== undefined ? overrides.autoExtract : autoExtractNextScan;

    if (!images || images.length === 0) {
      setTargetRowDraftId(null);
      setRescanTargetLocalId(null);
      return;
    }

    const mappedSource: StagedTransferDocument['scanSource'] =
      overrides?.scanSource ||
      (scannerMode === 'doc_camera' ? 'camera' : activeAutoExtract && regulaOnline ? 'regula' : 'scanner');

    const activeDraft = activeDraftId
      ? draftRows.find((r) => r.draftId === activeDraftId)
      : undefined;

    let finalImages = images;
    let extracted: ExtractedIdentityData | undefined;

    if (
      activeAutoExtract ||
      variant === 'modal_trigger' ||
      selectedStage === 'sender_id' ||
      selectedStage === 'recipient_id'
    ) {
      const res = await runSmartExtractionOnImages(
        images,
        mappedSource === 'camera' ? 'camera' : mappedSource === 'regula' ? 'regula' : 'scanner',
        activeRescanId || activeDraftId || undefined
      );
      finalImages = res.correctedImages;
      extracted = res.extracted;
    }

    const rawOriginals =
      overrides?.originalImages && overrides.originalImages.length === images.length
        ? overrides.originalImages
        : images;

    if (activeRescanId) {
      onChangeStagedDocs(
        stagedDocs.map((d) =>
          d.localId === activeRescanId
            ? {
                ...d,
                dataUrl: finalImages[0],
                originalDataUrl: rawOriginals[0],
                scanSource: mappedSource,
                fullName: extracted?.fullName || d.fullName || clientName || '',
                idNumber: extracted?.idNumber || d.idNumber || '',
                documentType: extracted?.documentType || d.documentType,
                dateOfBirth: extracted?.dateOfBirth || d.dateOfBirth,
                expiryDate: extracted?.expiryDate || d.expiryDate,
                nationality: extracted?.nationality || d.nationality,
              }
            : d
        )
      );
      setRescanTargetLocalId(null);
      setTargetRowDraftId(null);
      return;
    }

    const resolvedName = extracted?.fullName || activeDraft?.fullName || (variant === 'modal_trigger' ? '' : clientName || '');
    const resolvedId = extracted?.idNumber || activeDraft?.idNumber || '';

    const added: StagedTransferDocument[] = finalImages.map((img, idx) => ({
      localId: `stg_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
      dataUrl: img,
      originalDataUrl: rawOriginals[idx],
      fileName: `${selectedStage || 'doc'}_${idx + 1}.jpg`,
      mimeType: 'image/jpeg',
      docStage: selectedStage,
      documentLabel: `${STAGE_LABELS[selectedStage] || 'مستند'}${
        resolvedName ? ` - ${resolvedName}` : clientName ? ` - ${clientName}` : ''
      }`,
      documentType: extracted?.documentType || STAGE_LABELS[selectedStage] || 'وثيقة',
      fullName: resolvedName,
      idNumber: resolvedId,
      dateOfBirth: extracted?.dateOfBirth || '',
      expiryDate: extracted?.expiryDate || '',
      nationality: extracted?.nationality || '',
      scanSource: mappedSource,
      pageCount: 1,
    }));

    if (activeDraftId) {
      setDraftRows((prev) => prev.filter((r) => r.draftId !== activeDraftId));
      setTargetRowDraftId(null);
    }

    onChangeStagedDocs([...stagedDocs, ...added]);
  };

  const handleFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) {
      setRescanTargetLocalId(null);
      setTargetRowDraftId(null);
      return;
    }

    const activeDraft = targetRowDraftId
      ? draftRows.find((r) => r.draftId === targetRowDraftId)
      : undefined;

    const newItems: StagedTransferDocument[] = [];
    const imageUrlsToRead: string[] = [];

    for (const file of files) {
      const dataUrl = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
        reader.onerror = () => resolve('');
        reader.readAsDataURL(file);
      });
      if (!dataUrl) continue;

      const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
      if (!isPdf) {
        imageUrlsToRead.push(dataUrl);
      }

      newItems.push({
        localId: `stg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        dataUrl,
        originalDataUrl: dataUrl,
        fileName: file.name,
        mimeType: isPdf ? 'application/pdf' : file.type || 'image/jpeg',
        docStage: selectedStage,
        documentLabel: `${STAGE_LABELS[selectedStage] || 'مستند'} - ${file.name}`,
        documentType: isPdf ? 'ملف PDF' : STAGE_LABELS[selectedStage] || 'صورة',
        fullName: activeDraft?.fullName || (variant === 'modal_trigger' ? '' : clientName || ''),
        idNumber: activeDraft?.idNumber || '',
        scanSource: isPdf ? 'upload_pdf' : 'upload_image',
        pageCount: 1,
      });
    }

    if (newItems.length === 0) {
      setRescanTargetLocalId(null);
      setTargetRowDraftId(null);
      return;
    }

    // Auto-extract when an image is attached in modal_trigger mode or under sender_id / recipient_id stage
    if (
      imageUrlsToRead.length > 0 &&
      (variant === 'modal_trigger' || selectedStage === 'sender_id' || selectedStage === 'recipient_id')
    ) {
      const { extracted, correctedImages } = await runSmartExtractionOnImages(
        imageUrlsToRead,
        'upload_image',
        rescanTargetLocalId || targetRowDraftId || undefined
      );
      let imgIdx = 0;
      for (const item of newItems) {
        if (item.mimeType !== 'application/pdf') {
          if (correctedImages[imgIdx]) item.dataUrl = correctedImages[imgIdx];
          if (extracted) {
            item.fullName = extracted.fullName || item.fullName;
            item.idNumber = extracted.idNumber || item.idNumber;
            item.dateOfBirth = extracted.dateOfBirth || '';
            item.expiryDate = extracted.expiryDate || '';
            item.nationality = extracted.nationality || '';
            item.documentType = extracted.documentType || item.documentType;
          }
          imgIdx++;
        }
      }
    }

    if (rescanTargetLocalId) {
      const first = newItems[0];
      onChangeStagedDocs(
        stagedDocs.map((d) =>
          d.localId === rescanTargetLocalId
            ? {
                ...d,
                dataUrl: first.dataUrl,
                originalDataUrl: first.originalDataUrl,
                fileName: first.fileName,
                mimeType: first.mimeType,
                scanSource: first.scanSource,
                fullName: first.fullName || d.fullName,
                idNumber: first.idNumber || d.idNumber,
                documentType: first.documentType || d.documentType,
                dateOfBirth: first.dateOfBirth || d.dateOfBirth,
                expiryDate: first.expiryDate || d.expiryDate,
                nationality: first.nationality || d.nationality,
              }
            : d
        )
      );
      setRescanTargetLocalId(null);
      setTargetRowDraftId(null);
      return;
    }

    if (targetRowDraftId) {
      setDraftRows((prev) => prev.filter((r) => r.draftId !== targetRowDraftId));
      setTargetRowDraftId(null);
    }

    onChangeStagedDocs([...stagedDocs, ...newItems]);
  };

  const handleUpdateStagedField = (
    localId: string,
    field: 'fullName' | 'idNumber',
    value: string
  ) => {
    onChangeStagedDocs(
      stagedDocs.map((d) =>
        d.localId === localId
          ? {
              ...d,
              [field]: value,
              ...(field === 'fullName'
                ? {
                    documentLabel: `${STAGE_LABELS[d.docStage] || 'مستند'}${
                      value.trim() ? ` - ${value.trim()}` : ''
                    }`,
                  }
                : {}),
            }
          : d
      )
    );
  };

  const handleConfirmDocsModal = () => {
    const firstWithData = stagedDocs.find((d) => (d.fullName || '').trim() || (d.idNumber || '').trim());
    const draftWithData = draftRows.find((r) => r.fullName.trim() || r.idNumber.trim());
    const bestName = (firstWithData?.fullName || draftWithData?.fullName || '').trim();
    const bestId = (firstWithData?.idNumber || draftWithData?.idNumber || '').trim();
    if (bestName || bestId) {
      onIdentityExtracted?.({
        fullName: bestName,
        idNumber: bestId,
        source: 'offline_ai',
      });
    }
    setIsDocsModalOpen(false);
  };

  const handleRotateStaged = async (localId: string) => {
    const target = stagedDocs.find((d) => d.localId === localId);
    if (!target || target.mimeType === 'application/pdf') return;
    const rotated = await rotateImageByDegrees(target.dataUrl, 90);
    onChangeStagedDocs(stagedDocs.map((d) => (d.localId === localId ? { ...d, dataUrl: rotated } : d)));
  };

  const handleExtractStagedDoc = async (doc: StagedTransferDocument) => {
    if (doc.mimeType === 'application/pdf') {
      setFeedback({ type: 'info', text: 'القراءة الآلية للهوية متاحة لملفات الصور والماسح الضوئي' });
      return;
    }
    const { extracted, correctedImages } = await runSmartExtractionOnImages([doc.dataUrl], 'upload_image', doc.localId);
    if (extracted) {
      onChangeStagedDocs(
        stagedDocs.map((d) =>
          d.localId === doc.localId
            ? {
                ...d,
                dataUrl: correctedImages[0] || d.dataUrl,
                fullName: extracted.fullName || d.fullName,
                idNumber: extracted.idNumber || d.idNumber,
                documentType: extracted.documentType || d.documentType,
                dateOfBirth: extracted.dateOfBirth || d.dateOfBirth,
                expiryDate: extracted.expiryDate || d.expiryDate,
                nationality: extracted.nationality || d.nationality,
              }
            : d
        )
      );
    }
  };

  const handleRemoveStaged = (localId: string) => {
    onChangeStagedDocs(stagedDocs.filter((d) => d.localId !== localId));
  };

  const handleOpenArchivedDoc = async (doc: IdArchiveDocument) => {
    try {
      const blobUrl = await AuthArchiveService.fetchDocumentBlobUrl(doc.docId);
      setPreviewZoom(1);
      setPreviewItem({
        title: doc.documentLabel || doc.docId,
        subtitle: [
          doc.fullName,
          doc.idNumber ? `هوية: ${doc.idNumber}` : '',
          doc.transferCode ? `حوالة #${doc.transferCode}` : '',
          doc.scannedByName ? `الموظف: ${doc.scannedByName}` : '',
        ]
          .filter(Boolean)
          .join(' · '),
        url: blobUrl,
        mimeType: doc.mimeType || (doc.pdfFilename.endsWith('.pdf') ? 'application/pdf' : 'image/jpeg'),
        isBlobUrl: true,
      });
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'تعذر فتح المستند المؤرشف' });
    }
  };

  const handleConfirmDeleteArchived = async () => {
    if (!deleteTargetDoc) return;
    setIsDeletingDoc(true);
    try {
      await AuthArchiveService.deleteDocument(deleteTargetDoc.docId, deleteReason || 'حذف إداري');
      onDeletedArchivedDoc?.(deleteTargetDoc.docId);
      setFeedback({ type: 'ok', text: `تم حذف المستند (${deleteTargetDoc.docId}) وتوثيقه في سجل التدقيق` });
      setDeleteTargetDoc(null);
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'تعذر حذف المستند' });
    } finally {
      setIsDeletingDoc(false);
    }
  };

  const stageOptions: Array<{ value: TransferDocStage; label: string }> =
    mode === 'payout'
      ? [
          { value: 'recipient_id', label: 'هوية المستلم' },
          { value: 'payout_doc', label: 'مستند تسليم' },
          { value: 'sender_id', label: 'هوية المرسل' },
          { value: '', label: 'مستند إضافي' },
        ]
      : mode === 'client'
      ? [
          { value: 'client_personal', label: 'مستند / هوية عميل' },
          { value: 'sender_id', label: 'هوية وطنية / جواز' },
          { value: '', label: 'مرفق عام' },
        ]
      : [
          { value: 'sender_id', label: 'هوية المرسل' },
          { value: 'issue_doc', label: 'مستند إصدار الحوالة' },
          { value: 'recipient_id', label: 'هوية المستلم' },
          { value: '', label: 'مستند إضافي' },
        ];

  const overlaysPortal = (
    <>
      {/* Scanner Modal */}
      {scannerOpen && (
        <div className="fixed inset-0 z-[95] fin-theme fin-archive-surface">
          <ScannerModal
            isOpen={scannerOpen}
            onClose={() => {
              setScannerOpen(false);
              setRescanTargetLocalId(null);
              setTargetRowDraftId(null);
            }}
            onScanComplete={(imgs) => void handleScanComplete(imgs)}
            initialMode={scannerMode}
            defaultScanSize={selectedStage === 'sender_id' || selectedStage === 'recipient_id' ? 'id_card' : 'auto'}
          />
        </div>
      )}

      {/* Lightbox Document Preview Modal */}
      {previewItem && (
        <div
          className="fixed inset-0 z-[120] fin-theme bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={closePreview}
          dir="rtl"
        >
          <div
            className="fin-window w-full max-w-4xl rounded-2xl overflow-hidden flex flex-col max-h-[90vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="fin-window-header px-4 py-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h5 className="text-sm font-black text-white truncate">{previewItem.title}</h5>
                {previewItem.subtitle && (
                  <p className="text-xs text-[#2ee6d5] truncate font-bold">{previewItem.subtitle}</p>
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {previewItem.mimeType !== 'application/pdf' && (
                  <button
                    type="button"
                    onClick={() => setPreviewZoom((z) => (z >= 2 ? 1 : z + 0.5))}
                    className="fin-btn-dark px-2.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <ZoomIn className="w-3.5 h-3.5 text-[#2ee6d5]" />
                    <span>{Math.round(previewZoom * 100)}%</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={closePreview}
                  className="p-1.5 rounded-lg bg-white/10 hover:bg-red-600/80 text-white cursor-pointer transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-auto bg-[#070c10] flex items-center justify-center p-4">
              {previewItem.mimeType === 'application/pdf' ? (
                <iframe src={previewItem.url} title={previewItem.title} className="w-full h-[70vh] rounded-xl bg-white" />
              ) : (
                <img
                  src={previewItem.url}
                  alt={previewItem.title}
                  style={{ transform: `scale(${previewZoom})`, transformOrigin: 'center' }}
                  className="max-h-[72vh] object-contain rounded-lg transition-transform duration-150"
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* Protected Delete Confirmation Modal */}
      {deleteTargetDoc && (
        <div
          className="fixed inset-0 z-[120] fin-theme bg-black/75 flex items-center justify-center p-4"
          onClick={() => setDeleteTargetDoc(null)}
          dir="rtl"
        >
          <div
            className="fin-window w-full max-w-md rounded-2xl overflow-hidden text-[#071115]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="fin-window-header px-4 py-3 flex items-center justify-between">
              <h5 className="text-sm font-black text-white flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-[#2ee6d5]" />
                <span>تأكيد حذف مستند مؤرشف</span>
              </h5>
            </div>
            <div className="p-4 space-y-3">
              <p className="text-xs text-[#3f4652] font-bold">
                سيتم حذف المستند <strong className="text-[#071115]">{deleteTargetDoc.documentLabel}</strong> بشكل نهائي وتوثيق العملية في سجل التدقيق الأمني.
              </p>
              <div>
                <label className="block text-[11px] font-bold text-[#3f4652] mb-1">سبب الحذف (إلزامي للتدقيق):</label>
                <input
                  type="text"
                  value={deleteReason}
                  onChange={(e) => setDeleteReason(e.target.value)}
                  className="fin-input w-full px-3 py-2 rounded-xl text-xs font-bold"
                />
              </div>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setDeleteTargetDoc(null)}
                  className="fin-btn-silver px-3.5 py-1.5 rounded-xl text-xs font-bold cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="button"
                  disabled={isDeletingDoc}
                  onClick={() => void handleConfirmDeleteArchived()}
                  className="fin-btn-danger px-4 py-1.5 rounded-xl text-white text-xs font-black cursor-pointer flex items-center gap-1.5"
                >
                  {isDeletingDoc && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>تأكيد الحذف</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );

  if (variant === 'modal_trigger') {
    const visibleDraftRows =
      stagedDocs.length === 0 && draftRows.length === 0
        ? [{ draftId: 'draft_fallback', fullName: '', idNumber: '' }]
        : draftRows;

    const firstValidExtracted = stagedDocs.find((d) => d.fullName || d.idNumber);

    return (
      <div className="bg-gradient-to-b from-[#ffffff] to-[#f1f4f8] border border-[#bfc7d4] rounded-xl px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 shadow-xs" dir="rtl">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => {
              if (stagedDocs.length === 0 && draftRows.length === 0) {
                setDraftRows([{ draftId: `draft_${Date.now()}`, fullName: '', idNumber: '' }]);
              }
              setIsDocsModalOpen(true);
            }}
            className="fin-btn-dark h-8 px-3.5 rounded-lg text-xs flex items-center gap-2 cursor-pointer shrink-0"
          >
            <IdCard className="w-3.5 h-3.5 text-[#2ee6d5]" />
            <span>المستندات</span>
            {(stagedDocs.length > 0 || archivedDocs.length > 0) && (
              <span className="px-1.5 py-0.5 rounded bg-[#00d2be] text-[#071115] text-[10px] font-mono tabular-nums font-black">
                {stagedDocs.length + archivedDocs.length}
              </span>
            )}
          </button>

          {firstValidExtracted && (
            <span className="px-2.5 py-1 rounded-lg bg-[#e6faf7] border border-[#009e94] text-[#071115] font-bold text-[10.5px] truncate">
              {firstValidExtracted.fullName ? firstValidExtracted.fullName : ''}
              {firstValidExtracted.fullName && firstValidExtracted.idNumber ? ' · ' : ''}
              {firstValidExtracted.idNumber ? `#${firstValidExtracted.idNumber}` : ''}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 text-[11px] font-bold shrink-0">
          <span className="text-[#4b5563] font-mono tabular-nums">
            المرفقة: <strong className="text-[#071115]">{stagedDocs.length}</strong>
            {archivedDocs.length > 0 && (
              <>
                {' · '}المؤرشفة: <strong className="text-emerald-700">{archivedDocs.length}</strong>
              </>
            )}
          </span>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*,application/pdf"
          multiple
          className="hidden"
          onChange={(e) => void handleFilesSelected(e)}
        />

        {isDocsModalOpen &&
          typeof document !== 'undefined' &&
          createPortal(
            <div
              className="fixed inset-0 z-[80] bg-black/70 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-5"
              onClick={() => setIsDocsModalOpen(false)}
              dir="rtl"
            >
              <div
                className="fin-window fin-theme w-full max-w-[820px] max-h-[88vh] flex flex-col overflow-hidden text-[#071115] font-['Cairo',sans-serif]"
                onClick={(e) => e.stopPropagation()}
              >
                {/* Modal Top Header */}
                <div className="fin-window-header px-4 py-3 flex items-center justify-between gap-3 shrink-0">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="fin-header-badge w-8 h-8 rounded-lg flex items-center justify-center shrink-0">
                      <IdCard className="w-4 h-4" />
                    </div>
                    <h3 className="text-base font-black text-white">المستندات</h3>
                    <span className="hidden sm:inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-[#091015] border border-[#00d2be]/40 text-[#2ee6d5] text-[10.5px] font-bold">
                      <Sparkles className="w-3 h-3" />
                      <span>قراءة تلقائية بالذكاء الاصطناعي المدمج بدون نت</span>
                    </span>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <div className="flex items-center gap-1.5 bg-white border border-[#b0bcc6] rounded-lg px-2 h-8">
                      <span className="text-[11px] font-bold text-[#3f4652] whitespace-nowrap">التصنيف:</span>
                      <select
                        value={selectedStage}
                        onChange={(e) => setSelectedStage(e.target.value as TransferDocStage)}
                        className="fin-raw bg-transparent text-xs font-black text-[#071115] focus:outline-none cursor-pointer"
                      >
                        {stageOptions.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsDocsModalOpen(false)}
                      className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer transition-colors"
                      title="إغلاق"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Modal Body: Structured RTL Table */}
                <div className="p-4 flex-1 min-h-0 overflow-y-auto space-y-3 bg-[#e8ecf2]">
                  <div className="fin-panel overflow-hidden">
                    <table className="fin-table w-full border-collapse text-xs">
                      <thead>
                        <tr>
                          <th className="py-2.5 px-3 text-center font-black border-l border-white/15 w-[215px]">
                            الصورة
                          </th>
                          <th className="py-2.5 px-3 text-center font-black border-l border-white/15">
                            الاسم
                          </th>
                          <th className="py-2.5 px-3 text-center font-black border-l border-white/15 w-[195px]">
                            رقم الهوية
                          </th>
                          <th className="py-2.5 px-2 text-center font-black w-[68px]">
                            حذف
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 bg-white">
                        {stagedDocs.map((doc) => {
                          const isPdf = doc.mimeType === 'application/pdf';
                          const isRowExtracting = extractingRowId === doc.localId;
                          return (
                            <tr key={doc.localId} className="hover:bg-slate-50/70">
                              {/* 1. الصورة (التقاط كاميرا + سكنر + إرفاق ملف + معاينة) */}
                              <td className="p-2 border-l border-slate-200 align-middle">
                                <div className="flex items-center justify-center gap-1.5 flex-wrap">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setPreviewZoom(1);
                                      setPreviewItem({
                                        title: doc.documentLabel || doc.fileName,
                                        subtitle: [doc.fullName, doc.idNumber].filter(Boolean).join(' · '),
                                        url: doc.dataUrl,
                                        mimeType: doc.mimeType,
                                      });
                                    }}
                                    className="w-12 h-8 rounded border border-slate-300 overflow-hidden bg-slate-100 flex items-center justify-center shrink-0 cursor-pointer hover:border-[#124e47]"
                                    title="معاينة الصورة"
                                  >
                                    {isPdf ? (
                                      <FileText className="w-4 h-4 text-rose-600" />
                                    ) : (
                                      <img src={doc.dataUrl} alt={doc.documentLabel} className="w-full h-full object-cover" />
                                    )}
                                  </button>

                                  {canAddDocs && (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => handleOpenScanner('doc_camera', true, doc.localId)}
                                        className="w-8 h-8 rounded bg-[#124e47] hover:bg-[#0d3b35] text-white flex items-center justify-center cursor-pointer transition-colors"
                                        title="التقاط صورة بالكاميرا"
                                      >
                                        <Camera className="w-4 h-4" />
                                      </button>
                                      <button
                                        type="button"
                                        disabled={isDirectScanning}
                                        onClick={() => void handleDirectScannerCapture(true, doc.localId, null)}
                                        className="w-8 h-8 rounded bg-[#1b3a4b] hover:bg-[#132936] text-white flex items-center justify-center cursor-pointer transition-colors disabled:opacity-60"
                                        title="أخذ صورة ضوئية (سكنر)"
                                      >
                                        {isDirectScanning && scanningRowKey === doc.localId ? (
                                          <Loader2 className="w-4 h-4 animate-spin" />
                                        ) : (
                                          <Scan className="w-4 h-4" />
                                        )}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setRescanTargetLocalId(doc.localId);
                                          setTargetRowDraftId(null);
                                          fileInputRef.current?.click();
                                        }}
                                        className="w-8 h-8 rounded bg-white hover:bg-amber-50 text-amber-600 border border-amber-500 flex items-center justify-center cursor-pointer transition-colors"
                                        title="إرفاق ملف (صورة أو PDF)"
                                      >
                                        <Upload className="w-4 h-4" />
                                      </button>
                                      {!isPdf && (
                                        <button
                                          type="button"
                                          disabled={isExtractingId}
                                          onClick={() => void handleExtractStagedDoc(doc)}
                                          className="w-7 h-8 rounded bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-300 flex items-center justify-center cursor-pointer transition-colors disabled:opacity-50"
                                          title="إعادة القراءة التلقائية (بدون نت)"
                                        >
                                          {isRowExtracting ? (
                                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                          ) : (
                                            <Sparkles className="w-3.5 h-3.5" />
                                          )}
                                        </button>
                                      )}
                                    </>
                                  )}
                                </div>
                              </td>

                              {/* 2. حقل للاسم */}
                              <td className="p-2 border-l border-slate-200 align-middle">
                                <input
                                  type="text"
                                  value={doc.fullName || ''}
                                  onChange={(e) => handleUpdateStagedField(doc.localId, 'fullName', e.target.value)}
                                  placeholder="الاسم الكامل..."
                                  className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded text-xs font-bold text-slate-900 focus:outline-none focus:border-[#124e47]"
                                />
                              </td>

                              {/* 3. حقل لرقم الهوية (يقرأ تلقائياً بالذكاء الاصطناعي المدمج بدون نت) */}
                              <td className="p-2 border-l border-slate-200 align-middle">
                                <div className="relative">
                                  <input
                                    type="text"
                                    dir="ltr"
                                    value={doc.idNumber || ''}
                                    onChange={(e) => handleUpdateStagedField(doc.localId, 'idNumber', e.target.value)}
                                    placeholder={isRowExtracting ? 'جاري القراءة...' : 'رقم الهوية...'}
                                    className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded text-xs font-mono font-bold text-right text-slate-900 focus:outline-none focus:border-[#124e47]"
                                  />
                                  {isRowExtracting && (
                                    <Loader2 className="w-3.5 h-3.5 text-[#124e47] animate-spin absolute left-2 top-1/2 -translate-y-1/2" />
                                  )}
                                </div>
                              </td>

                              {/* 4. حذف */}
                              <td className="p-2 text-center align-middle">
                                <button
                                  type="button"
                                  onClick={() => handleRemoveStaged(doc.localId)}
                                  className="w-8 h-8 rounded bg-[#8f2424] hover:bg-[#731a1a] text-white flex items-center justify-center mx-auto cursor-pointer transition-colors"
                                  title="حذف"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </td>
                            </tr>
                          );
                        })}

                        {visibleDraftRows.map((row) => {
                          const isRowExtracting = extractingRowId === row.draftId;
                          return (
                            <tr key={row.draftId} className="hover:bg-slate-50/70">
                              {/* 1. الصورة (التقاط كاميرا + سكنر + إرفاق ملف) */}
                              <td className="p-2 border-l border-slate-200 align-middle">
                                <div className="flex items-center justify-center gap-1.5">
                                  <button
                                    type="button"
                                    disabled={!canAddDocs}
                                    onClick={() => handleOpenScanner('doc_camera', true, null, row.draftId)}
                                    className="w-8 h-8 rounded bg-[#124e47] hover:bg-[#0d3b35] text-white flex items-center justify-center cursor-pointer transition-colors disabled:opacity-50"
                                    title="التقاط صورة بالكاميرا"
                                  >
                                    <Camera className="w-4 h-4" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={!canAddDocs || isDirectScanning}
                                    onClick={() => void handleDirectScannerCapture(true, null, row.draftId)}
                                    className="w-8 h-8 rounded bg-[#1b3a4b] hover:bg-[#132936] text-white flex items-center justify-center cursor-pointer transition-colors disabled:opacity-50"
                                    title="أخذ صورة ضوئية (سكنر)"
                                  >
                                    {isDirectScanning && scanningRowKey === row.draftId ? (
                                      <Loader2 className="w-4 h-4 animate-spin" />
                                    ) : (
                                      <Scan className="w-4 h-4" />
                                    )}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={!canAddDocs}
                                    onClick={() => {
                                      setRescanTargetLocalId(null);
                                      setTargetRowDraftId(row.draftId);
                                      fileInputRef.current?.click();
                                    }}
                                    className="w-8 h-8 rounded bg-white hover:bg-amber-50 text-amber-600 border border-amber-500 flex items-center justify-center cursor-pointer transition-colors disabled:opacity-50"
                                    title="إرفاق ملف (صورة أو PDF)"
                                  >
                                    <Upload className="w-4 h-4" />
                                  </button>
                                </div>
                              </td>

                              {/* 2. حقل للاسم */}
                              <td className="p-2 border-l border-slate-200 align-middle">
                                <input
                                  type="text"
                                  value={row.fullName}
                                  onChange={(e) => {
                                    const v = e.target.value;
                                    setDraftRows((prev) =>
                                      prev.some((r) => r.draftId === row.draftId)
                                        ? prev.map((r) => (r.draftId === row.draftId ? { ...r, fullName: v } : r))
                                        : [{ draftId: row.draftId, fullName: v, idNumber: row.idNumber }]
                                    );
                                  }}
                                  placeholder="الاسم الكامل (يُقرأ تلقائياً)..."
                                  className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded text-xs font-bold text-slate-900 focus:outline-none focus:border-[#124e47]"
                                />
                              </td>

                              {/* 3. حقل لرقم الهوية */}
                              <td className="p-2 border-l border-slate-200 align-middle">
                                <div className="relative">
                                  <input
                                    type="text"
                                    dir="ltr"
                                    value={row.idNumber}
                                    onChange={(e) => {
                                      const v = e.target.value;
                                      setDraftRows((prev) =>
                                        prev.some((r) => r.draftId === row.draftId)
                                          ? prev.map((r) => (r.draftId === row.draftId ? { ...r, idNumber: v } : r))
                                          : [{ draftId: row.draftId, fullName: row.fullName, idNumber: v }]
                                      );
                                    }}
                                    placeholder={isRowExtracting ? 'جاري القراءة...' : 'رقم الهوية (تلقائي)...'}
                                    className="w-full h-8 px-2.5 bg-white border border-slate-300 rounded text-xs font-mono font-bold text-right text-slate-900 focus:outline-none focus:border-[#124e47]"
                                  />
                                  {isRowExtracting && (
                                    <Loader2 className="w-3.5 h-3.5 text-[#124e47] animate-spin absolute left-2 top-1/2 -translate-y-1/2" />
                                  )}
                                </div>
                              </td>

                              {/* 4. حذف */}
                              <td className="p-2 text-center align-middle">
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (stagedDocs.length > 0 || visibleDraftRows.length > 1) {
                                      setDraftRows((prev) => prev.filter((r) => r.draftId !== row.draftId));
                                    } else {
                                      setDraftRows([{ draftId: `draft_${Date.now()}`, fullName: '', idNumber: '' }]);
                                    }
                                  }}
                                  className="w-8 h-8 rounded bg-[#8f2424] hover:bg-[#731a1a] text-white flex items-center justify-center mx-auto cursor-pointer transition-colors"
                                  title="حذف"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* Quick Row Controls + Feedback */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    {canAddDocs && (
                      <button
                        type="button"
                        onClick={() =>
                          setDraftRows((prev) => [
                            ...prev,
                            { draftId: `draft_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`, fullName: '', idNumber: '' },
                          ])
                        }
                        className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>إضافة مستند آخر</span>
                      </button>
                    )}

                    <div className="flex items-center gap-2 text-[11px] text-slate-500">
                      <Camera className="w-3.5 h-3.5 text-[#124e47]" />
                      <span>التقاط صورة</span>
                      <span>·</span>
                      <Scan className="w-3.5 h-3.5 text-[#1b3a4b]" />
                      <span>صورة ضوئية (سكنر)</span>
                      <span>·</span>
                      <Upload className="w-3.5 h-3.5 text-amber-600" />
                      <span>إرفاق ملف</span>
                    </div>
                  </div>

                  <ScanProgressBanner
                    isScanning={isDirectScanning}
                    label="جاري السحب من السكنر..."
                  />

                  {feedback && (
                    <div
                      className={`rounded-lg px-3 py-2 text-xs font-bold flex items-center justify-between gap-2 border ${
                        feedback.type === 'ok'
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                          : feedback.type === 'err'
                          ? 'bg-rose-50 border-rose-200 text-rose-800'
                          : 'bg-sky-50 border-sky-200 text-sky-900'
                      }`}
                    >
                      <span>{feedback.text}</span>
                      <button type="button" onClick={() => setFeedback(null)} className="cursor-pointer opacity-70 hover:opacity-100">
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  {/* Archived Documents Section inside Modal if present */}
                  {(isLoadingArchived || archivedDocs.length > 0) && (
                    <div className="space-y-2 border-t border-slate-200 pt-3">
                      <div className="flex items-center justify-between text-xs font-bold text-slate-700">
                        <span>المستندات المحفوظة في الأرشيف ({archivedDocs.length})</span>
                        {isLoadingArchived && <Loader2 className="w-3.5 h-3.5 animate-spin text-[#124e47]" />}
                      </div>
                      {!canViewSensitiveDocs ? (
                        <div className="bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 text-xs text-amber-800 flex items-center gap-2">
                          <ShieldAlert className="w-4 h-4 shrink-0" />
                          <span>ليس لديك صلاحية استعراض المستندات الحساسة المؤرشفة.</span>
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {archivedDocs.map((doc) => (
                            <div
                              key={doc.docId}
                              className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 flex items-center justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <div className="text-xs font-bold text-slate-900 truncate">{doc.documentLabel}</div>
                                <div className="text-[10.5px] text-slate-500 truncate font-mono">
                                  {doc.fullName ? `${doc.fullName} · ` : ''}
                                  {doc.idNumber ? `#${doc.idNumber} · ` : ''}
                                  {(doc.operationAt || doc.scannedAt || '').slice(0, 16).replace('T', ' ')}
                                </div>
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => void handleOpenArchivedDoc(doc)}
                                  className="p-1.5 rounded bg-white hover:bg-slate-100 border border-slate-300 text-[#124e47] cursor-pointer"
                                  title="عرض المستند"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void AuthArchiveService.downloadDocument(doc.docId, doc.pdfFilename)}
                                  className="p-1.5 rounded bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 cursor-pointer"
                                  title="تحميل"
                                >
                                  <Download className="w-3.5 h-3.5" />
                                </button>
                                {canDeleteSensitiveDocs && (
                                  <button
                                    type="button"
                                    onClick={() => setDeleteTargetDoc(doc)}
                                    className="p-1.5 rounded bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 cursor-pointer"
                                    title="حذف محمي"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Modal Bottom Footer: موافق + إغلاق */}
                <div className="fin-footer-bar px-4 py-3 flex flex-wrap items-center justify-between gap-2 shrink-0">
                  <div className="flex items-center gap-2 text-[11px] text-[#3f4652] font-bold">
                    <FolderOpen className="w-3.5 h-3.5 text-[#071115]" />
                    <span>تُحفظ المستندات تلقائياً في الأرشيف عند حفظ الحوالة</span>
                  </div>

                  <div className="flex items-center gap-2 mr-auto">
                    {onSaveDirectToArchive && stagedDocs.length > 0 && (
                      <button
                        type="button"
                        disabled={isSavingDirect}
                        onClick={() => void onSaveDirectToArchive()}
                        className="fin-btn-dark h-8 px-3.5 rounded-lg text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        {isSavingDirect ? <Loader2 className="w-3.5 h-3.5 animate-spin text-[#2ee6d5]" /> : <FolderOpen className="w-3.5 h-3.5 text-[#2ee6d5]" />}
                        <span>حفظ بالأرشيف الآن</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={handleConfirmDocsModal}
                      className="fin-btn-gold h-8 px-4 rounded-lg text-xs flex items-center gap-1.5 cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>موافق</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setIsDocsModalOpen(false)}
                      className="fin-btn-danger h-8 px-4 rounded-lg text-xs flex items-center gap-1.5 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>إغلاق</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>,
            document.body
          )}

        {typeof document !== 'undefined' && createPortal(overlaysPortal, document.body)}
      </div>
    );
  }

  return (
    <div className="fin-panel p-3 sm:p-3.5 text-[#071115] space-y-3" dir="rtl">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#bcc7cf] pb-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <div className="fin-header-badge w-8 h-8 rounded-lg flex items-center justify-center shrink-0">
            <IdCard className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h4 className="text-xs sm:text-sm font-black text-[#071115] flex items-center gap-2 truncate">
              <span>المستندات والهويات المرتبطة بالعملية</span>
              {transferCode && (
                <span className="font-mono text-[11px] text-[#007673]">#{transferCode}</span>
              )}
            </h4>
            <p className="text-[11px] text-[#4b5563] truncate">
              مسح السكنر · قراءة Regula والذكاء الاصطناعي · الكاميرا · رفع صور و PDF · حفظ آلي بالأرشيف
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 text-[11px] font-bold">
          <span className={regulaOnline ? 'text-emerald-700' : 'text-[#4b5563]'}>
            {regulaOnline === null
              ? 'جاري فحص Regula...'
              : regulaOnline
              ? 'قارئ Regula متصل'
              : 'القراءة الذكية (AI) جاهزة'}
          </span>
          <span className="text-[#b0bcc6]">·</span>
          <span className="text-[#071115] bg-[#e6faf7] border border-[#009e94] px-2 py-0.5 rounded font-mono tabular-nums">
            المرفق: {stagedDocs.length} · المؤرشف: {archivedDocs.length}
          </span>
        </div>
      </div>

      {/* Action Controls Bar */}
      {canAddDocs && (
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 bg-slate-800/80 border border-slate-700 rounded-xl px-2.5 h-9">
            <span className="text-[11px] font-bold text-slate-400 whitespace-nowrap">تصنيف المستند:</span>
            <select
              value={selectedStage}
              onChange={(e) => setSelectedStage(e.target.value as TransferDocStage)}
              className="bg-transparent text-xs font-bold text-amber-300 focus:outline-none cursor-pointer"
            >
              {stageOptions.map((opt) => (
                <option key={opt.value} value={opt.value} className="bg-slate-900 text-slate-100">
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            disabled={isDirectScanning}
            onClick={() => void handleDirectScannerCapture(false, null, null)}
            className="h-9 px-3 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-slate-950 font-black text-xs flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            {isDirectScanning ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Scan className="w-3.5 h-3.5" />}
            <span>{isDirectScanning ? 'جاري السحب...' : 'مسح بالسكنر'}</span>
          </button>

          <button
            type="button"
            disabled={isExtractingId || isDirectScanning}
            onClick={() => void handleDirectScannerCapture(true, null, null)}
            className="h-9 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            {isExtractingId || isDirectScanning ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Sparkles className="w-3.5 h-3.5" />
            )}
            <span>قراءة Regula / الهوية آلياً</span>
          </button>

          <button
            type="button"
            onClick={() => handleOpenScanner('doc_camera', true)}
            className="h-9 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-100 font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Camera className="w-3.5 h-3.5 text-amber-400" />
            <span>تصوير الهوية بالكاميرا</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="h-9 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-100 font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5 text-amber-400" />
            <span>رفع صورة أو PDF</span>
          </button>

          {onSaveDirectToArchive && stagedDocs.length > 0 && (
            <button
              type="button"
              disabled={isSavingDirect}
              onClick={() => void onSaveDirectToArchive()}
              className="h-9 px-3.5 rounded-xl bg-[#1b3a4b] hover:bg-[#234b60] border border-amber-400/30 disabled:opacity-60 text-white font-black text-xs flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap mr-auto"
            >
              {isSavingDirect ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FolderOpen className="w-3.5 h-3.5" />}
              <span>حفظ في الأرشيف الآن</span>
            </button>
          )}

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*,application/pdf"
            multiple
            className="hidden"
            onChange={(e) => void handleFilesSelected(e)}
          />
        </div>
      )}

      {/* Extracted ID Result Banner */}
      {lastExtracted && (lastExtracted.fullName || lastExtracted.idNumber) && (
        <div className="bg-emerald-950/50 border border-emerald-500/40 rounded-xl px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1.5 font-black text-emerald-300">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>بيانات الوثيقة المقروءة ({lastExtracted.source === 'regula' ? 'Regula' : lastExtracted.source === 'offline_ai' ? 'AI مدمج بدون نت' : 'AI'}):</span>
            </span>
            {lastExtracted.fullName && (
              <span className="text-white font-bold">الاسم: {lastExtracted.fullName}</span>
            )}
            {lastExtracted.idNumber && (
              <span className="text-amber-300 font-mono font-bold">رقم الوثيقة: {lastExtracted.idNumber}</span>
            )}
            {lastExtracted.dateOfBirth && (
              <span className="text-slate-300 font-mono">الميلاد: {lastExtracted.dateOfBirth}</span>
            )}
            {lastExtracted.expiryDate && (
              <span className="text-slate-300 font-mono">الانتهاء: {lastExtracted.expiryDate}</span>
            )}
            {lastExtracted.nationality && (
              <span className="text-slate-300">الجنسية: {lastExtracted.nationality}</span>
            )}
          </div>
          <button
            type="button"
            onClick={() => setLastExtracted(null)}
            className="text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <ScanProgressBanner
        isScanning={isDirectScanning}
        label="جاري السحب من السكنر..."
      />

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`rounded-xl px-3 py-2 text-xs font-bold flex items-center justify-between gap-2 border ${
            feedback.type === 'ok'
              ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-300'
              : feedback.type === 'err'
              ? 'bg-rose-950/50 border-rose-500/40 text-rose-300'
              : 'bg-[#1b3a4b]/50 border-amber-500/40 text-amber-200'
          }`}
        >
          <span>{feedback.text}</span>
          <button type="button" onClick={() => setFeedback(null)} className="cursor-pointer opacity-75 hover:opacity-100">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Staged Documents Grid (Ready to be saved with Transfer) */}
      {stagedDocs.length > 0 && (
        <div className="space-y-2">
          <div className="text-[11px] font-bold text-amber-300">
            مستندات مرفقة بانتظار الحفظ مع العملية ({stagedDocs.length}):
          </div>
          <div className={`grid gap-2.5 ${compact ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'}`}>
            {stagedDocs.map((doc) => {
              const isPdf = doc.mimeType === 'application/pdf';
              return (
                <div
                  key={doc.localId}
                  className="bg-slate-800/80 border border-slate-700 rounded-xl p-2.5 flex gap-2.5 items-start"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setPreviewZoom(1);
                      setPreviewItem({
                        title: doc.documentLabel || doc.fileName,
                        subtitle: [doc.fullName, doc.idNumber].filter(Boolean).join(' · '),
                        url: doc.dataUrl,
                        mimeType: doc.mimeType,
                      });
                    }}
                    className="w-16 h-16 rounded-lg overflow-hidden bg-slate-950 border border-slate-700 flex items-center justify-center shrink-0 cursor-pointer hover:border-amber-400 transition-colors"
                    title="معاينة المستند قبل الحفظ"
                  >
                    {isPdf ? (
                      <FileText className="w-7 h-7 text-rose-400" />
                    ) : (
                      <img src={doc.dataUrl} alt={doc.documentLabel} className="w-full h-full object-cover" />
                    )}
                  </button>

                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-bold text-white truncate" title={doc.documentLabel}>
                        {doc.documentLabel || doc.fileName}
                      </span>
                    </div>
                    <div className="text-[10.5px] text-slate-400 truncate">
                      {STAGE_LABELS[doc.docStage] || 'مستند'}
                      {doc.idNumber ? ` · #${doc.idNumber}` : ''}
                    </div>

                    <div className="flex flex-wrap items-center gap-1 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setPreviewZoom(1);
                          setPreviewItem({
                            title: doc.documentLabel || doc.fileName,
                            subtitle: [doc.fullName, doc.idNumber].filter(Boolean).join(' · '),
                            url: doc.dataUrl,
                            mimeType: doc.mimeType,
                          });
                        }}
                        className="px-2 py-1 rounded-lg bg-slate-900 hover:bg-slate-700 text-slate-200 text-[10.5px] font-bold flex items-center gap-1 cursor-pointer"
                        title="معاينة"
                      >
                        <Eye className="w-3 h-3 text-amber-400" />
                        <span>معاينة</span>
                      </button>

                      {!isPdf && (
                        <>
                          <button
                            type="button"
                            disabled={isExtractingId}
                            onClick={() => void handleExtractStagedDoc(doc)}
                            className="px-2 py-1 rounded-lg bg-slate-900 hover:bg-slate-700 text-emerald-300 text-[10.5px] font-bold flex items-center gap-1 cursor-pointer"
                            title="استخراج الاسم ورقم الهوية"
                          >
                            <Sparkles className="w-3 h-3" />
                            <span>قراءة</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => void handleRotateStaged(doc.localId)}
                            className="p-1 rounded-lg bg-slate-900 hover:bg-slate-700 text-slate-200 cursor-pointer"
                            title="تدوير 90 درجة"
                          >
                            <RotateCw className="w-3 h-3" />
                          </button>

                          <button
                            type="button"
                            disabled={isDirectScanning}
                            onClick={() => void handleDirectScannerCapture(true, doc.localId, null)}
                            className="p-1 rounded-lg bg-slate-900 hover:bg-slate-700 text-amber-300 cursor-pointer disabled:opacity-60"
                            title="إعادة المسح"
                          >
                            {isDirectScanning && scanningRowKey === doc.localId ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <RefreshCw className="w-3 h-3" />
                            )}
                          </button>
                        </>
                      )}

                      <button
                        type="button"
                        onClick={() => handleRemoveStaged(doc.localId)}
                        className="p-1 rounded-lg bg-rose-950/60 hover:bg-rose-900 text-rose-300 cursor-pointer mr-auto"
                        title="إزالة المستند"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Existing Archived Documents Linked to this Transfer / Client */}
      {(isLoadingArchived || archivedDocs.length > 0) && (
        <div className="space-y-2 border-t border-slate-700/70 pt-2.5">
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-300">
            <span>المستندات المؤرشفة المرتبطة في الأرشيف ({archivedDocs.length})</span>
            {isLoadingArchived && <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-400" />}
          </div>

          {!canViewSensitiveDocs ? (
            <div className="bg-amber-950/40 border border-amber-500/40 rounded-xl px-3 py-2 text-xs text-amber-300 flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>ليس لديك صلاحية استعراض المستندات الحساسة المؤرشفة.</span>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {archivedDocs.map((doc) => (
                <div
                  key={doc.docId}
                  className="bg-slate-950/70 border border-slate-800 rounded-xl px-3 py-2 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-white truncate">{doc.documentLabel}</div>
                    <div className="text-[10.5px] text-slate-400 truncate font-mono">
                      {STAGE_LABELS[doc.docStage || ''] || 'مؤرشف'} · {doc.scannedByName} ·{' '}
                      {(doc.operationAt || doc.scannedAt || '').slice(0, 16).replace('T', ' ')}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleOpenArchivedDoc(doc)}
                      className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 cursor-pointer"
                      title="عرض المستند"
                    >
                      <Eye className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void AuthArchiveService.downloadDocument(doc.docId, doc.pdfFilename)}
                      className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 cursor-pointer"
                      title="تحميل"
                    >
                      <Download className="w-3.5 h-3.5" />
                    </button>
                    {canDeleteSensitiveDocs && (
                      <button
                        type="button"
                        onClick={() => setDeleteTargetDoc(doc)}
                        className="p-1.5 rounded-lg bg-rose-950/60 hover:bg-rose-900 text-rose-300 cursor-pointer"
                        title="حذف محمي"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Scanner Modal */}
      {scannerOpen && (
        <ScannerModal
          isOpen={scannerOpen}
          onClose={() => {
            setScannerOpen(false);
            setRescanTargetLocalId(null);
            setTargetRowDraftId(null);
          }}
          onScanComplete={(imgs) => void handleScanComplete(imgs)}
          initialMode={scannerMode}
          defaultScanSize={selectedStage === 'sender_id' || selectedStage === 'recipient_id' ? 'id_card' : 'auto'}
        />
      )}

      {/* Lightbox Document Preview Modal */}
      {previewItem && (
        <div
          className="fixed inset-0 z-120 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={closePreview}
          dir="rtl"
        >
          <div
            className="w-full max-w-4xl bg-slate-900 border border-slate-700 rounded-2xl overflow-hidden flex flex-col max-h-[90vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h5 className="text-sm font-black text-white truncate">{previewItem.title}</h5>
                {previewItem.subtitle && (
                  <p className="text-xs text-slate-400 truncate">{previewItem.subtitle}</p>
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {previewItem.mimeType !== 'application/pdf' && (
                  <button
                    type="button"
                    onClick={() => setPreviewZoom((z) => (z >= 2 ? 1 : z + 0.5))}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <ZoomIn className="w-3.5 h-3.5" />
                    <span>{Math.round(previewZoom * 100)}%</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={closePreview}
                  className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-900 text-slate-300 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-auto bg-slate-950 flex items-center justify-center p-4">
              {previewItem.mimeType === 'application/pdf' ? (
                <iframe src={previewItem.url} title={previewItem.title} className="w-full h-[70vh] rounded-xl bg-white" />
              ) : (
                <img
                  src={previewItem.url}
                  alt={previewItem.title}
                  style={{ transform: `scale(${previewZoom})`, transformOrigin: 'center' }}
                  className="max-h-[72vh] object-contain rounded-lg transition-transform duration-150"
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* Protected Delete Confirmation Modal */}
      {deleteTargetDoc && (
        <div
          className="fixed inset-0 z-120 bg-slate-950/80 flex items-center justify-center p-4"
          onClick={() => setDeleteTargetDoc(null)}
          dir="rtl"
        >
          <div
            className="w-full max-w-md bg-slate-900 border border-rose-500/40 rounded-2xl p-4 space-y-3 text-slate-100"
            onClick={(e) => e.stopPropagation()}
          >
            <h5 className="text-sm font-black text-rose-300 flex items-center gap-2">
              <ShieldAlert className="w-4 h-4" />
              <span>تأكيد حذف مستند مؤرشف</span>
            </h5>
            <p className="text-xs text-slate-300">
              سيتم حذف المستند <strong className="text-white">{deleteTargetDoc.documentLabel}</strong> بشكل نهائي وتوثيق العملية في سجل التدقيق الأمني.
            </p>
            <div>
              <label className="block text-[11px] font-bold text-slate-400 mb-1">سبب الحذف (إلزامي للتدقيق):</label>
              <input
                type="text"
                value={deleteReason}
                onChange={(e) => setDeleteReason(e.target.value)}
                className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white focus:border-rose-400 focus:outline-none"
              />
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTargetDoc(null)}
                className="px-3.5 py-1.5 rounded-xl bg-slate-800 text-slate-200 text-xs font-bold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={isDeletingDoc}
                onClick={() => void handleConfirmDeleteArchived()}
                className="px-4 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-black cursor-pointer flex items-center gap-1.5"
              >
                {isDeletingDoc && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>تأكيد الحذف</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
