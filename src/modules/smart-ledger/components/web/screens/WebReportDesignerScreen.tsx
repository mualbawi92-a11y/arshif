import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertCircle,
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowDownToLine,
  ArrowUp,
  ArrowUpToLine,
  Box,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  Copy,
  Database,
  Download,
  Eye,
  FileJson,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Grid3X3,
  GripVertical,
  Image as ImageIcon,
  Layers,
  LayoutTemplate,
  Loader2,
  Minus,
  PenTool,
  Pin,
  Plus,
  Printer,
  QrCode,
  Redo2,
  Save,
  Signature,
  SlidersHorizontal,
  Table2,
  Trash2,
  Type,
  Undo2,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { AccountItem, CurrencyRate, TransactionRecord } from '../../../types';
import { AuthArchiveService } from '../../../../../services/authArchive';
import { exportElementToPdf } from '../../../utils/pdfExport';
import {
  TEMPLATE_OPTION_LIST,
  TemplateOptionKey,
  getTemplateOptionLabel,
  inferOptionKeyFromDoc,
  setCachedBoundTemplate,
} from '../../../utils/templateBindings';
import {
  buildColumnsForSource,
  buildSourceRows,
  ColumnAggregate,
  ColumnAlign,
  ColumnFormat,
  computeAggregate,
  DATA_SOURCE_META,
  escapeHtml,
  formatCellValue,
  ReportColumnConfig,
  ReportDataSourceKey,
} from './reportDesignerTypes';
import {
  buildStudioPreset,
  buildTokenMap,
  CanvasElement,
  CanvasElementKind,
  createToolboxElement,
  DICTIONARY_GROUPS,
  genElId,
  isStudioDocument,
  makeDefaultStyle,
  PAPER_DIMENSIONS_PX,
  resolveTokens,
  STUDIO_TEMPLATE_CATALOG,
  StudioOrientation,
  StudioPaperSize,
  StudioReportDocument,
  StudioTemplatePresetId,
} from './designerCanvasTypes';
import { DesignerCanvasElement, ResizeHandle } from './DesignerCanvasElement';

export interface WebReportDesignerScreenProps {
  accounts: AccountItem[];
  transactions: TransactionRecord[];
  currencies: CurrencyRate[];
  companyName?: string;
  companyPhone?: string;
  companyAddress?: string;
  companyLogo?: string;
  systemUser?: string;
  onClose?: () => void;
}

interface SavedTemplateSummary {
  id: string;
  name: string;
  category: string;
  boundOption?: string;
  updatedAt: string;
  updatedBy: string;
}

interface DragInteraction {
  kind: 'move' | 'resize';
  elId: string;
  handle?: ResizeHandle;
  startClientX: number;
  startClientY: number;
  origX: number;
  origY: number;
  origW: number;
  origH: number;
}

const TOOLBOX_ITEMS: Array<{ kind: CanvasElementKind; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { kind: 'text', label: 'نص / عنوان', icon: Type },
  { kind: 'field', label: 'حقل بيانات', icon: Database },
  { kind: 'table', label: 'جدول بيانات', icon: Table2 },
  { kind: 'rect', label: 'إطار / مربع', icon: Box },
  { kind: 'line', label: 'خط فاصل', icon: Minus },
  { kind: 'image', label: 'شعار / صورة', icon: ImageIcon },
  { kind: 'qr', label: 'باركود QR', icon: QrCode },
  { kind: 'signature', label: 'خانة توقيع', icon: Signature },
];

const STATUS_OPTIONS = [
  { value: 'all', label: 'جميع الحالات' },
  { value: 'completed', label: 'تم التسليم' },
  { value: 'pending', label: 'معلقة' },
  { value: 'ready_for_pickup', label: 'جاهزة للاستلام' },
  { value: 'processing', label: 'قيد المعالجة' },
  { value: 'canceled', label: 'ملغاة' },
];

function snapValue(val: number, enabled: boolean, size: number): number {
  if (!enabled || size <= 1) return Math.round(val);
  return Math.round(val / size) * size;
}

export const WebReportDesignerScreen: React.FC<WebReportDesignerScreenProps> = ({
  accounts,
  transactions,
  currencies,
  companyName = '',
  companyPhone = '',
  companyAddress = '',
  companyLogo = '',
  systemUser = '',
  onClose,
}) => {
  const [doc, setDoc] = useState<StudioReportDocument>(() =>
    buildStudioPreset('receipt_issue_a5', accounts[0]?.id || '', transactions[0]?.id || '')
  );
  const [historyPast, setHistoryPast] = useState<StudioReportDocument[]>([]);
  const [historyFuture, setHistoryFuture] = useState<StudioReportDocument[]>([]);

  const [mode, setMode] = useState<'designer' | 'preview'>('designer');
  const [rightTab, setRightTab] = useState<'toolbox' | 'dictionary'>('toolbox');
  const [openDictGroups, setOpenDictGroups] = useState<Record<string, boolean>>({
    company: true,
    transfer: true,
    account: true,
  });

  const [selectedElId, setSelectedElId] = useState<string | null>(null);
  const [selectedTableColId, setSelectedTableColId] = useState<string | null>(null);
  const [zoom, setZoom] = useState<number>(0.92);

  const [savedTemplates, setSavedTemplates] = useState<SavedTemplateSummary[]>([]);
  const [activeTemplateId, setActiveTemplateId] = useState<string | null>(null);
  const [activeTemplateName, setActiveTemplateName] = useState<string>('إيصال إصدار حوالة');
  const [isTemplatesModalOpen, setIsTemplatesModalOpen] = useState(false);
  const [isSaveModalOpen, setIsSaveModalOpen] = useState(false);
  const [saveName, setSaveName] = useState('');
  const [saveCategory, setSaveCategory] = useState('إيصالات وتقارير');
  const [saveBoundOption, setSaveBoundOption] = useState<string>('receipt_issue');
  const [activeBoundOption, setActiveBoundOption] = useState<string>('');
  const [isSaving, setIsSaving] = useState(false);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const paperRef = useRef<HTMLDivElement | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const imageUploadRef = useRef<HTMLInputElement | null>(null);
  const interactionRef = useRef<DragInteraction | null>(null);
  const docBeforeDragRef = useRef<StudioReportDocument | null>(null);

  const showNotice = useCallback((type: 'success' | 'error', text: string) => {
    setNotice({ type, text });
    window.setTimeout(() => {
      setNotice((prev) => (prev?.text === text ? null : prev));
    }, 3800);
  }, []);

  const commitDoc = useCallback((updater: (prev: StudioReportDocument) => StudioReportDocument) => {
    setDoc((prev) => {
      const next = updater(prev);
      if (next === prev) return prev;
      setHistoryPast((p) => [...p.slice(-29), prev]);
      setHistoryFuture([]);
      return next;
    });
  }, []);

  const handleUndo = useCallback(() => {
    setHistoryPast((past) => {
      if (past.length === 0) return past;
      const previous = past[past.length - 1];
      setDoc((cur) => {
        setHistoryFuture((f) => [cur, ...f.slice(0, 29)]);
        return previous;
      });
      return past.slice(0, -1);
    });
  }, []);

  const handleRedo = useCallback(() => {
    setHistoryFuture((future) => {
      if (future.length === 0) return future;
      const next = future[0];
      setDoc((cur) => {
        setHistoryPast((p) => [...p.slice(-29), cur]);
        return next;
      });
      return future.slice(1);
    });
  }, []);

  const fetchTemplates = useCallback(async () => {
    try {
      const res = await fetch('/api/report-templates', {
        headers: AuthArchiveService.getAuthHeaders(),
      });
      const data = await res.json();
      if (data?.ok && Array.isArray(data.templates)) {
        setSavedTemplates(data.templates);
      }
    } catch {
      // ignore offline
    }
  }, []);

  useEffect(() => {
    void fetchTemplates();
  }, [fetchTemplates]);

  const pageDims = PAPER_DIMENSIONS_PX[doc.page.paperSize][doc.page.orientation];

  const activeTx = useMemo(() => {
    if (doc.selectedTxId) {
      const found = transactions.find((t) => t.id === doc.selectedTxId);
      if (found) return found;
    }
    return transactions[0] || null;
  }, [transactions, doc.selectedTxId]);

  const activeAccount = useMemo(() => {
    if (doc.selectedAccountId) {
      const found = accounts.find((a) => a.id === doc.selectedAccountId);
      if (found) return found;
    }
    return accounts[0] || null;
  }, [accounts, doc.selectedAccountId]);

  const tokenMap = useMemo(
    () =>
      buildTokenMap({
        companyName,
        companyPhone,
        companyAddress,
        systemUser,
        tx: activeTx,
        account: activeAccount,
      }),
    [companyName, companyPhone, companyAddress, systemUser, activeTx, activeAccount]
  );

  const selectedEl = useMemo(
    () => doc.elements.find((e) => e.id === selectedElId) || null,
    [doc.elements, selectedElId]
  );

  const selectedTableCol = useMemo(() => {
    if (!selectedEl || selectedEl.kind !== 'table' || !selectedEl.tableConfig || !selectedTableColId) {
      return null;
    }
    return selectedEl.tableConfig.columns.find((c) => c.id === selectedTableColId) || null;
  }, [selectedEl, selectedTableColId]);

  // Cache live rows per dataSource used in any table element on the canvas
  const rowsBySource = useMemo(() => {
    const map: Record<string, Array<Record<string, any>>> = {};
    const needed = new Set<ReportDataSourceKey>();
    doc.elements.forEach((e) => {
      if (e.kind === 'table' && e.tableConfig) needed.add(e.tableConfig.dataSource);
    });
    needed.forEach((src) => {
      let rows = buildSourceRows(src, accounts, transactions, currencies, {
        selectedAccountId: activeAccount?.id || '',
        currencyFilter: doc.currencyFilter,
        balanceFilter: doc.balanceFilter,
        dateFrom: doc.dateFrom,
        dateTo: doc.dateTo,
      });
      if ((src === 'transfers' || src === 'issue_transfers') && doc.statusFilter !== 'all') {
        rows = rows.filter((r) => r.status === doc.statusFilter);
      }
      if (
        (src === 'transfers' ||
          src === 'issue_transfers' ||
          src === 'payout_transfers' ||
          src === 'unpaid_incoming' ||
          src === 'exchange' ||
          src === 'cash_flow' ||
          src === 'deposits_journal' ||
          src === 'commissions_expenses') &&
        doc.currencyFilter !== 'all'
      ) {
        rows = rows.filter((r) => r.currency === doc.currencyFilter);
      }
      if (src === 'accounts' && doc.accountTypeFilter !== 'all') {
        rows = rows.filter((r) => r.type === doc.accountTypeFilter);
      }
      if (doc.sortField) {
        const f = doc.sortField;
        const mult = doc.sortDir === 'asc' ? 1 : -1;
        rows = [...rows].sort((a, b) => {
          const an = Number(a[f]);
          const bn = Number(b[f]);
          if (Number.isFinite(an) && Number.isFinite(bn) && a[f] !== '' && b[f] !== '') {
            return (an - bn) * mult;
          }
          return String(a[f] ?? '').localeCompare(String(b[f] ?? ''), 'ar') * mult;
        });
      }
      if (doc.rowLimit > 0) rows = rows.slice(0, doc.rowLimit);
      map[src] = rows;
    });
    return map;
  }, [
    doc.elements,
    doc.currencyFilter,
    doc.balanceFilter,
    doc.statusFilter,
    doc.accountTypeFilter,
    doc.dateFrom,
    doc.dateTo,
    doc.sortField,
    doc.sortDir,
    doc.rowLimit,
    accounts,
    transactions,
    currencies,
    activeAccount?.id,
  ]);

  const updateElement = useCallback(
    (id: string, patch: Partial<CanvasElement>, recordHistory = true) => {
      const fn = (prev: StudioReportDocument) => ({
        ...prev,
        elements: prev.elements.map((el) => (el.id === id ? { ...el, ...patch } : el)),
      });
      if (recordHistory) commitDoc(fn);
      else setDoc(fn);
    },
    [commitDoc]
  );

  const updateElementStyle = useCallback(
    (id: string, stylePatch: Partial<CanvasElement['style']>) => {
      commitDoc((prev) => ({
        ...prev,
        elements: prev.elements.map((el) =>
          el.id === id ? { ...el, style: { ...el.style, ...stylePatch } } : el
        ),
      }));
    },
    [commitDoc]
  );

  const updateTableConfig = useCallback(
    (elId: string, tcPatch: Partial<NonNullable<CanvasElement['tableConfig']>>) => {
      commitDoc((prev) => ({
        ...prev,
        elements: prev.elements.map((el) =>
          el.id === elId && el.tableConfig
            ? { ...el, tableConfig: { ...el.tableConfig, ...tcPatch } }
            : el
        ),
      }));
    },
    [commitDoc]
  );

  const handleTableColumnReorder = useCallback(
    (elId: string, fromColId: string, toColId: string) => {
      commitDoc((prev) => ({
        ...prev,
        elements: prev.elements.map((el) => {
          if (el.id !== elId || !el.tableConfig) return el;
          const cols = [...el.tableConfig.columns];
          const fromIdx = cols.findIndex((c) => c.id === fromColId);
          const toIdx = cols.findIndex((c) => c.id === toColId);
          if (fromIdx === -1 || toIdx === -1) return el;
          const [moved] = cols.splice(fromIdx, 1);
          cols.splice(toIdx, 0, moved);
          return { ...el, tableConfig: { ...el.tableConfig, columns: cols } };
        }),
      }));
    },
    [commitDoc]
  );

  const handleDeleteSelected = useCallback(() => {
    if (!selectedElId) return;
    commitDoc((prev) => ({
      ...prev,
      elements: prev.elements.filter((e) => e.id !== selectedElId),
    }));
    setSelectedElId(null);
    setSelectedTableColId(null);
  }, [commitDoc, selectedElId]);

  const handleDuplicateSelected = useCallback(() => {
    if (!selectedEl) return;
    const copy: CanvasElement = {
      ...JSON.parse(JSON.stringify(selectedEl)),
      id: genElId(selectedEl.kind),
      x: Math.min(pageDims.w - 40, selectedEl.x + 16),
      y: Math.min(pageDims.h - 20, selectedEl.y + 16),
      zIndex: doc.elements.reduce((m, e) => Math.max(m, e.zIndex), 1) + 1,
    };
    commitDoc((prev) => ({ ...prev, elements: [...prev.elements, copy] }));
    setSelectedElId(copy.id);
  }, [commitDoc, doc.elements, pageDims.h, pageDims.w, selectedEl]);

  const handleLayerShift = useCallback(
    (dir: 'front' | 'back') => {
      if (!selectedElId) return;
      commitDoc((prev) => {
        const zs = prev.elements.map((e) => e.zIndex);
        const maxZ = zs.length ? Math.max(...zs) : 1;
        const minZ = zs.length ? Math.min(...zs) : 1;
        return {
          ...prev,
          elements: prev.elements.map((e) =>
            e.id === selectedElId
              ? { ...e, zIndex: dir === 'front' ? maxZ + 1 : Math.max(0, minZ - 1) }
              : e
          ),
        };
      });
    },
    [commitDoc, selectedElId]
  );

  // Smooth global pointer move/up for dragging and resizing elements
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const inter = interactionRef.current;
      if (!inter) return;
      const dx = (e.clientX - inter.startClientX) / zoom;
      const dy = (e.clientY - inter.startClientY) / zoom;
      const snap = doc.page.snapToGrid;
      const gs = doc.page.gridSize || 10;

      if (inter.kind === 'move') {
        const nx = snapValue(Math.max(0, Math.min(pageDims.w - 20, inter.origX + dx)), snap, gs);
        const ny = snapValue(Math.max(0, Math.min(pageDims.h - 10, inter.origY + dy)), snap, gs);
        updateElement(inter.elId, { x: nx, y: ny }, false);
      } else if (inter.kind === 'resize' && inter.handle) {
        let nx = inter.origX;
        let ny = inter.origY;
        let nw = inter.origW;
        let nh = inter.origH;
        const h = inter.handle;

        if (h.includes('e')) nw = Math.max(20, inter.origW + dx);
        if (h.includes('s')) nh = Math.max(4, inter.origH + dy);
        if (h.includes('w')) {
          const nextW = Math.max(20, inter.origW - dx);
          nx = inter.origX + (inter.origW - nextW);
          nw = nextW;
        }
        if (h.includes('n')) {
          const nextH = Math.max(4, inter.origH - dy);
          ny = inter.origY + (inter.origH - nextH);
          nh = nextH;
        }

        updateElement(
          inter.elId,
          {
            x: snapValue(Math.max(0, nx), snap, gs),
            y: snapValue(Math.max(0, ny), snap, gs),
            w: snapValue(nw, snap, gs),
            h: snapValue(nh, snap, gs),
          },
          false
        );
      }
    };

    const onUp = () => {
      if (interactionRef.current && docBeforeDragRef.current) {
        const snapshot = docBeforeDragRef.current;
        setHistoryPast((p) => [...p.slice(-29), snapshot]);
        setHistoryFuture([]);
      }
      interactionRef.current = null;
      docBeforeDragRef.current = null;
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [doc.page.gridSize, doc.page.snapToGrid, pageDims.h, pageDims.w, updateElement, zoom]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (mode !== 'designer') return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd' && selectedElId) {
        e.preventDefault();
        handleDuplicateSelected();
        return;
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedElId) {
        e.preventDefault();
        handleDeleteSelected();
        return;
      }
      if (selectedEl && ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) {
        e.preventDefault();
        const step = e.shiftKey ? 10 : 1;
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
        const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
        updateElement(selectedEl.id, {
          x: Math.max(0, selectedEl.x + dx),
          y: Math.max(0, selectedEl.y + dy),
        });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleDeleteSelected, handleDuplicateSelected, handleRedo, handleUndo, mode, selectedEl, selectedElId, updateElement]);

  const handleSelectElement = (id: string, e: React.PointerEvent) => {
    setSelectedElId(id);
    const el = doc.elements.find((item) => item.id === id);
    if (!el) return;
    if (el.kind !== 'table') setSelectedTableColId(null);
    docBeforeDragRef.current = doc;
    interactionRef.current = {
      kind: 'move',
      elId: id,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: el.x,
      origY: el.y,
      origW: el.w,
      origH: el.h,
    };
  };

  const handleStartResize = (id: string, handle: ResizeHandle, e: React.PointerEvent) => {
    const el = doc.elements.find((item) => item.id === id);
    if (!el) return;
    docBeforeDragRef.current = doc;
    interactionRef.current = {
      kind: 'resize',
      elId: id,
      handle,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: el.x,
      origY: el.y,
      origW: el.w,
      origH: el.h,
    };
  };

  const addElementAt = (
    kind: CanvasElementKind,
    x: number,
    y: number,
    extraField?: { label: string; expr: string; w?: number; h?: number }
  ) => {
    const maxZ = doc.elements.reduce((m, e) => Math.max(m, e.zIndex), 1);
    const sx = snapValue(Math.max(8, Math.min(pageDims.w - 40, x)), doc.page.snapToGrid, doc.page.gridSize);
    const sy = snapValue(Math.max(8, Math.min(pageDims.h - 24, y)), doc.page.snapToGrid, doc.page.gridSize);
    const newEl = createToolboxElement(kind, sx, sy, maxZ + 1, doc.primarySource);
    if (extraField) {
      newEl.name = extraField.label;
      newEl.fieldExpr = `${extraField.label}: ${extraField.expr}`;
      newEl.w = extraField.w || newEl.w;
      newEl.h = extraField.h || newEl.h;
    }
    commitDoc((prev) => ({ ...prev, elements: [...prev.elements, newEl] }));
    setSelectedElId(newEl.id);
    setSelectedTableColId(null);
  };

  // Drag-and-drop from Toolbox or Data Dictionary directly onto paper
  const handlePaperDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (!paperRef.current) return;
    const rect = paperRef.current.getBoundingClientRect();
    const dropX = (e.clientX - rect.left) / zoom;
    const dropY = (e.clientY - rect.top) / zoom;

    const toolKind = e.dataTransfer.getData('application/x-designer-tool') as CanvasElementKind;
    const fieldPayload = e.dataTransfer.getData('application/x-designer-field');

    if (fieldPayload) {
      try {
        const parsed = JSON.parse(fieldPayload);
        addElementAt('field', dropX - (parsed.w || 180) / 2, dropY - 14, parsed);
      } catch {
        // ignore
      }
      return;
    }
    if (toolKind) {
      addElementAt(toolKind, dropX - 80, dropY - 18);
    }
  };

  const handleLoadPreset = (presetId: StudioTemplatePresetId) => {
    const next = buildStudioPreset(presetId, accounts[0]?.id || '', transactions[0]?.id || '');
    setDoc(next);
    setHistoryPast([]);
    setHistoryFuture([]);
    setSelectedElId(null);
    setSelectedTableColId(null);
    setActiveTemplateId(null);
    setActiveTemplateName(next.name);
    setActiveBoundOption('');
    showNotice('success', `تم فتح قالب «${next.name}» — يمكنك تحريك أي حقل أو إضافة حقول جديدة بحرية.`);
  };

  const handleSaveTemplate = async (overwriteId?: string | null, nameToUse?: string) => {
    const finalName = (nameToUse ?? saveName ?? doc.name).trim();
    if (!finalName) {
      showNotice('error', 'يرجى إدخال اسم للقالب.');
      return;
    }
    setIsSaving(true);
    try {
      const payload: StudioReportDocument = { ...doc, name: finalName };
      const res = await fetch('/api/report-templates', {
        method: 'POST',
        headers: AuthArchiveService.getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          id: overwriteId || undefined,
          name: finalName,
          category: saveCategory.trim() || 'إيصالات وتقارير',
          boundOption: saveBoundOption || '',
          reportJson: JSON.stringify(payload),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) throw new Error(data?.error || 'تعذر حفظ القالب');
      setDoc(payload);
      setActiveTemplateId(data.template.id);
      setActiveTemplateName(data.template.name);
      const savedOpt = String(data.template.boundOption || '') as TemplateOptionKey | '';
      setActiveBoundOption(savedOpt);

      // Update local instant cache so printing from the bound option uses this design right away
      if (savedOpt) {
        setCachedBoundTemplate(savedOpt, {
          id: data.template.id,
          name: data.template.name,
          boundOption: savedOpt,
          updatedAt: data.template.updatedAt,
          doc: payload,
        });
      }

      setIsSaveModalOpen(false);
      await fetchTemplates();
      const optLabel = getTemplateOptionLabel(savedOpt);
      showNotice(
        'success',
        optLabel
          ? `تم حفظ وتثبيت القالب «${data.template.name}» على «${optLabel}» — سيظهر تلقائياً عند الطباعة.`
          : `تم حفظ القالب «${data.template.name}» بنجاح.`
      );
    } catch (err: any) {
      showNotice('error', err?.message || 'حدث خطأ أثناء حفظ القالب');
    } finally {
      setIsSaving(false);
    }
  };

  const handleBindSavedTemplate = async (tpl: SavedTemplateSummary, optionKey: string) => {
    try {
      const res = await fetch(`/api/report-templates/${encodeURIComponent(tpl.id)}/bind`, {
        method: 'POST',
        headers: AuthArchiveService.getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ boundOption: optionKey || '' }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) throw new Error(data?.error || 'تعذر تثبيت القالب');

      if (tpl.boundOption && tpl.boundOption !== optionKey) {
        setCachedBoundTemplate(tpl.boundOption as TemplateOptionKey, null);
      }
      if (optionKey) {
        const fullRes = await fetch(`/api/report-templates/${encodeURIComponent(tpl.id)}`, {
          headers: AuthArchiveService.getAuthHeaders(),
        });
        const fullData = await fullRes.json();
        if (fullRes.ok && fullData?.ok && fullData?.template?.reportJson) {
          const parsedDoc = JSON.parse(fullData.template.reportJson);
          if (isStudioDocument(parsedDoc)) {
            setCachedBoundTemplate(optionKey as TemplateOptionKey, {
              id: tpl.id,
              name: tpl.name,
              boundOption: optionKey,
              updatedAt: data.template.updatedAt,
              doc: parsedDoc,
            });
          }
        }
      }

      if (activeTemplateId === tpl.id) {
        setActiveBoundOption(optionKey);
      }
      await fetchTemplates();
      const optLabel = getTemplateOptionLabel(optionKey);
      showNotice(
        'success',
        optLabel
          ? `تم تثبيت القالب «${tpl.name}» على «${optLabel}» بنجاح.`
          : `تم إلغاء ربط القالب «${tpl.name}».`
      );
    } catch (err: any) {
      showNotice('error', err?.message || 'تعذر تحديث ربط القالب');
    }
  };

  const handleOpenTemplate = async (tpl: SavedTemplateSummary) => {
    try {
      const res = await fetch(`/api/report-templates/${encodeURIComponent(tpl.id)}`, {
        headers: AuthArchiveService.getAuthHeaders(),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok || !data?.template?.reportJson) {
        throw new Error(data?.error || 'تعذر فتح القالب');
      }
      const parsed = JSON.parse(data.template.reportJson);
      if (isStudioDocument(parsed)) {
        setDoc(parsed);
        setHistoryPast([]);
        setHistoryFuture([]);
        setSelectedElId(null);
        setActiveTemplateId(tpl.id);
        setActiveTemplateName(tpl.name);
        setActiveBoundOption(String(data.template.boundOption || tpl.boundOption || ''));
        setIsTemplatesModalOpen(false);
        showNotice('success', `تم فتح القالب «${tpl.name}».`);
      } else {
        throw new Error('هذا القالب محفوظ بنسخة قديمة غير متوافقة مع الاستوديو الحر.');
      }
    } catch (err: any) {
      showNotice('error', err?.message || 'تعذر فتح القالب');
    }
  };

  const handleDeleteTemplate = async (tpl: SavedTemplateSummary) => {
    try {
      const res = await fetch(`/api/report-templates/${encodeURIComponent(tpl.id)}`, {
        method: 'DELETE',
        headers: AuthArchiveService.getAuthHeaders(),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) throw new Error(data?.error || 'تعذر حذف القالب');
      if (tpl.boundOption) {
        setCachedBoundTemplate(tpl.boundOption as TemplateOptionKey, null);
      }
      if (activeTemplateId === tpl.id) {
        setActiveTemplateId(null);
        setActiveBoundOption('');
      }
      await fetchTemplates();
      showNotice('success', `تم حذف القالب «${tpl.name}».`);
    } catch (err: any) {
      showNotice('error', err?.message || 'تعذر حذف القالب');
    }
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(doc, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(activeTemplateName || doc.name || 'design').replace(/[/\\?%*:|"<>]/g, '_')}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showNotice('success', 'تم تصدير ملف التصميم (.json).');
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || ''));
        if (!isStudioDocument(parsed)) throw new Error('ملف القالب غير متوافق');
        setDoc(parsed);
        setHistoryPast([]);
        setHistoryFuture([]);
        setActiveTemplateId(null);
        setActiveTemplateName(parsed.name || file.name.replace(/\.json$/i, ''));
        showNotice('success', `تم استيراد التصميم «${parsed.name}».`);
      } catch (err: any) {
        showNotice('error', err?.message || 'ملف التصميم غير صالح');
      }
    };
    reader.readAsText(file);
  };

  const handleUploadImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !selectedEl || selectedEl.kind !== 'image') return;
    const reader = new FileReader();
    reader.onload = () => {
      updateElement(selectedEl.id, { imageSrc: String(reader.result || '') });
      showNotice('success', 'تم تحديث الصورة بنجاح.');
    };
    reader.readAsDataURL(file);
  };

  const handleExportPdf = async () => {
    if (!paperRef.current) return;
    const prevMode = mode;
    const prevSel = selectedElId;
    const prevZoom = zoom;
    setSelectedElId(null);
    setMode('preview');
    setZoom(1);
    await new Promise((r) => window.setTimeout(r, 200));

    const ok = await exportElementToPdf(paperRef.current, {
      orientation: doc.page.orientation,
      marginMm: doc.page.paperSize.startsWith('thermal') ? 2 : 6,
      filename: `${(activeTemplateName || doc.name || 'report').replace(/[/\\?%*:|"<>]/g, '_')}.pdf`,
      onProgress: setIsExportingPdf,
    });

    setMode(prevMode);
    setSelectedElId(prevSel);
    setZoom(prevZoom);
    if (ok) showNotice('success', 'تم تصدير ملف PDF بدون أي علامة مائية.');
  };

  const handleExportExcel = () => {
    const tbl = doc.elements.find((e) => e.kind === 'table' && e.tableConfig);
    if (!tbl || !tbl.tableConfig) {
      showNotice('error', 'لا يوجد جدول بيانات في هذه الصفحة لتصديره إلى Excel.');
      return;
    }
    const tc = tbl.tableConfig;
    const rows = rowsBySource[tc.dataSource] || [];
    const visCols = tc.columns.filter((c) => c.visible);
    const headers = [...(tc.showRowNumbers ? ['ت'] : []), ...visCols.map((c) => c.label)];
    const aoa: Array<Array<string | number>> = [
      [doc.name],
      [`تاريخ التقرير: ${tokenMap['Print.Date']} ${tokenMap['Print.Time']}`],
      [],
      headers,
    ];
    rows.forEach((row, idx) => {
      const line: Array<string | number> = [];
      if (tc.showRowNumbers) line.push(idx + 1);
      visCols.forEach((col) => {
        if (col.isCustom) line.push(col.customValue || '');
        else if ((col.format === 'number' || col.format === 'decimal') && Number.isFinite(Number(row[col.field]))) {
          line.push(Number(row[col.field]));
        } else {
          line.push(formatCellValue(row[col.field], col.format));
        }
      });
      aoa.push(line);
    });
    if (tc.showTotalsRow && visCols.some((c) => c.aggregate !== 'none')) {
      const tot: Array<string | number> = [];
      if (tc.showRowNumbers) tot.push('الإجمالي');
      visCols.forEach((col) => tot.push(computeAggregate(rows, col)));
      aoa.push(tot);
    }
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!cols'] = [...(tc.showRowNumbers ? [{ wch: 6 }] : []), ...visCols.map((c) => ({ wch: Math.max(12, Math.round(c.width * 1.4)) }))];
    const wb = XLSX.utils.book_new();
    wb.Workbook = { Views: [{ RTL: true }] };
    XLSX.utils.book_append_sheet(wb, ws, DATA_SOURCE_META[tc.dataSource].shortLabel.slice(0, 30));
    XLSX.writeFile(wb, `${(activeTemplateName || doc.name || 'table').replace(/[/\\?%*:|"<>]/g, '_')}.xlsx`);
    showNotice('success', 'تم تصدير الجدول إلى Excel بنجاح.');
  };

  const handlePrint = async () => {
    if (!paperRef.current) return;
    const prevMode = mode;
    const prevSel = selectedElId;
    const prevZoom = zoom;
    setSelectedElId(null);
    setMode('preview');
    setZoom(1);
    await new Promise((r) => window.setTimeout(r, 180));

    const contentHtml = paperRef.current.outerHTML;
    const sizeCss =
      doc.page.paperSize === 'thermal_80'
        ? '80mm auto'
        : doc.page.paperSize === 'thermal_58'
        ? '58mm auto'
        : `${doc.page.paperSize} ${doc.page.orientation}`;

    const html = `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(doc.name)}</title>
<style>
  @page { size: ${sizeCss}; margin: 0; }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
  body { margin: 0; padding: 0; background: #fff; font-family: 'Cairo', 'Tajawal', 'Segoe UI', Tahoma, Arial, sans-serif; direction: rtl; }
</style>
</head>
<body>${contentHtml}</body>
</html>`;

    setMode(prevMode);
    setSelectedElId(prevSel);
    setZoom(prevZoom);

    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);
    const idoc = iframe.contentDocument || iframe.contentWindow?.document;
    if (!idoc) {
      iframe.remove();
      return;
    }
    idoc.open();
    idoc.write(html);
    idoc.close();
    window.setTimeout(() => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } finally {
        window.setTimeout(() => iframe.remove(), 1500);
      }
    }, 250);
  };

  // Ruler ticks helper
  const rulerXTicks = useMemo(() => {
    const arr: number[] = [];
    for (let x = 0; x <= pageDims.w; x += 50) arr.push(x);
    return arr;
  }, [pageDims.w]);

  const rulerYTicks = useMemo(() => {
    const arr: number[] = [];
    for (let y = 0; y <= pageDims.h; y += 50) arr.push(y);
    return arr;
  }, [pageDims.h]);

  const hasTableOnCanvas = doc.elements.some((e) => e.kind === 'table');

  return (
    <div className="w-full flex-1 flex flex-col items-center justify-center min-h-0 text-[#071115]" dir="rtl">
      <div className="fin-window w-full max-w-[1540px] h-[calc(100dvh-76px)] max-h-[calc(100dvh-76px)] mx-auto my-auto flex flex-col overflow-hidden">
        {/* Top Ribbon Bar */}
        <div className="fin-window-header px-3 py-2 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <div className="fin-header-badge w-8 h-8 rounded-xl flex items-center justify-center shrink-0">
              <Table2 className="w-4 h-4 stroke-[2.3]" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-black text-white tracking-tight truncate">
                استوديو تصميم الإيصالات والجداول
              </h2>
              <div className="text-[10px] font-bold text-[#2ee6d5] truncate">
                {activeTemplateName} • اسحب أي حقل أو أداة للورقة وحرّكها بحرية
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1">
            {/* Designer / Preview */}
            <div className="flex items-center bg-[#091015] p-0.5 rounded-xl border border-white/15">
              <button
                type="button"
                onClick={() => setMode('designer')}
                className={`h-7 px-2.5 rounded-lg text-[11px] font-black flex items-center gap-1 cursor-pointer ${
                  mode === 'designer' ? 'bg-[#00d2be] text-[#071115]' : 'text-slate-200 hover:text-white'
                }`}
              >
                <PenTool className="w-3.5 h-3.5" />
                <span>المصمم</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedElId(null);
                  setMode('preview');
                }}
                className={`h-7 px-2.5 rounded-lg text-[11px] font-black flex items-center gap-1 cursor-pointer ${
                  mode === 'preview' ? 'bg-[#00d2be] text-[#071115]' : 'text-slate-200 hover:text-white'
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                <span>معاينة</span>
              </button>
            </div>

            {mode === 'designer' && (
              <>
                <button
                  type="button"
                  onClick={handleUndo}
                  disabled={historyPast.length === 0}
                  className="h-7 w-7 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer disabled:opacity-35 border border-white/10"
                  title="تراجع (Ctrl+Z)"
                >
                  <Undo2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleRedo}
                  disabled={historyFuture.length === 0}
                  className="h-7 w-7 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer disabled:opacity-35 border border-white/10"
                  title="إعادة (Ctrl+Y)"
                >
                  <Redo2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    commitDoc((p) => ({
                      ...p,
                      page: { ...p.page, showGrid: !p.page.showGrid, snapToGrid: !p.page.showGrid },
                    }))
                  }
                  className={`h-7 px-2 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer border ${
                    doc.page.showGrid
                      ? 'bg-amber-400/20 text-[#2ee6d5] border-amber-400/50'
                      : 'bg-white/10 text-slate-300 border-white/15'
                  }`}
                  title="إظهار / إخفاء الشبكة والمحاذاة"
                >
                  <Grid3X3 className="w-3.5 h-3.5" />
                </button>
                {selectedEl && (
                  <>
                    <button
                      type="button"
                      onClick={handleDuplicateSelected}
                      className="h-7 w-7 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer border border-white/10"
                      title="نسخ العنصر (Ctrl+D)"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleLayerShift('front')}
                      className="h-7 w-7 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer border border-white/10"
                      title="إحضار للأمام"
                    >
                      <ArrowUpToLine className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleLayerShift('back')}
                      className="h-7 w-7 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer border border-white/10"
                      title="إرسال للخلف"
                    >
                      <ArrowDownToLine className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={handleDeleteSelected}
                      className="h-7 w-7 rounded-lg bg-rose-500/80 hover:bg-rose-600 text-white flex items-center justify-center cursor-pointer"
                      title="حذف العنصر (Delete)"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </>
                )}
              </>
            )}

            <div className="w-px h-5 bg-white/20 mx-0.5 hidden sm:block" />

            <button
              type="button"
              onClick={() => {
                setSaveName(activeTemplateName || doc.name);
                setSaveBoundOption(activeBoundOption || inferOptionKeyFromDoc(doc));
                setIsSaveModalOpen(true);
              }}
              className="fin-btn-gold h-7 px-2.5 rounded-lg text-[11px] font-black flex items-center gap-1 cursor-pointer"
              title="حفظ التصميم وتثبيته على أوبشن الطباعة"
            >
              <Save className="w-3.5 h-3.5" />
              <span>حفظ وتثبيت</span>
            </button>
            <button
              type="button"
              onClick={() => {
                void fetchTemplates();
                setIsTemplatesModalOpen(true);
              }}
              className="fin-btn-silver h-7 px-2.5 rounded-lg text-[11px] font-black flex items-center gap-1 cursor-pointer"
            >
              <FolderOpen className="w-3.5 h-3.5 text-[#102027]" />
              <span>القوالب ({savedTemplates.length})</span>
            </button>
            <button
              type="button"
              onClick={() => void handlePrint()}
              className="fin-btn-dark h-7 px-2.5 rounded-lg text-[11px] font-black flex items-center gap-1 cursor-pointer border border-white/20"
            >
              <Printer className="w-3.5 h-3.5 text-[#2ee6d5]" />
              <span>طباعة</span>
            </button>
            <button
              type="button"
              onClick={() => void handleExportPdf()}
              disabled={isExportingPdf}
              className="fin-btn-danger h-7 px-2.5 rounded-lg text-[11px] font-black flex items-center gap-1 cursor-pointer disabled:opacity-50"
            >
              {isExportingPdf ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileText className="w-3.5 h-3.5" />}
              <span>PDF</span>
            </button>
            {hasTableOnCanvas && (
              <button
                type="button"
                onClick={handleExportExcel}
                className="fin-btn-emerald h-7 px-2.5 rounded-lg text-[11px] font-black flex items-center gap-1 cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Excel</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleExportJson}
              className="h-7 w-7 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer border border-white/15"
              title="تصدير ملف التصميم .json"
            >
              <Download className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => importInputRef.current?.click()}
              className="h-7 w-7 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer border border-white/15"
              title="استيراد ملف تصميم .json"
            >
              <Upload className="w-3.5 h-3.5" />
            </button>
            <input ref={importInputRef} type="file" accept=".json" className="hidden" onChange={handleImportJson} />
            <input ref={imageUploadRef} type="file" accept="image/*" className="hidden" onChange={handleUploadImage} />
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="w-7 h-7 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer border border-white/15"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Ready-Made Templates Strip */}
        <div className="px-3 py-1.5 bg-[#dfe5ee] border-b border-[#b0bcc6] flex items-center justify-between gap-2 text-[11px] shrink-0">
          <div className="flex items-center gap-1 overflow-x-auto flex-1 min-w-0 pb-0.5">
            <span className="font-black text-[#102027] flex items-center gap-1 ml-1 shrink-0">
              <LayoutTemplate className="w-3.5 h-3.5 text-[#007673]" />
              <span>الإيصالات:</span>
            </span>
            {STUDIO_TEMPLATE_CATALOG.filter((t) => t.group === 'receipts').map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => handleLoadPreset(t.id)}
                className={`px-2 py-0.5 rounded-lg border font-bold cursor-pointer shrink-0 transition ${
                  activeTemplateName === t.label
                    ? 'bg-[#0f1a21] text-[#2ee6d5] border-[#0f1a21]'
                    : 'bg-amber-50 hover:bg-amber-100 border-amber-300 text-[#071115]'
                }`}
              >
                {t.label}
              </button>
            ))}
            <span className="font-black text-[#102027] mx-1 shrink-0">| الجداول:</span>
            {STUDIO_TEMPLATE_CATALOG.filter((t) => t.group !== 'receipts').map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => handleLoadPreset(t.id)}
                className={`px-2 py-0.5 rounded-lg border font-bold cursor-pointer shrink-0 transition ${
                  activeTemplateName === t.label
                    ? 'bg-[#0f1a21] text-[#2ee6d5] border-[#0f1a21]'
                    : 'bg-white hover:bg-amber-50 border-[#b0bcc6] text-[#071115]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.1).toFixed(2))))}
              className="w-6 h-6 rounded bg-white border border-[#b0bcc6] flex items-center justify-center cursor-pointer"
            >
              <ZoomOut className="w-3 h-3" />
            </button>
            <span className="text-[10px] font-black w-9 text-center">{Math.round(zoom * 100)}%</span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(1.5, Number((z + 0.1).toFixed(2))))}
              className="w-6 h-6 rounded bg-white border border-[#b0bcc6] flex items-center justify-center cursor-pointer"
            >
              <ZoomIn className="w-3 h-3" />
            </button>
          </div>
        </div>

        {/* Inline Notice */}
        {notice && (
          <div
            className={`px-4 py-1 text-xs font-bold flex items-center justify-between gap-2 shrink-0 ${
              notice.type === 'success'
                ? 'bg-emerald-50 text-emerald-900 border-b border-emerald-300'
                : 'bg-rose-50 text-rose-900 border-b border-rose-300'
            }`}
          >
            <div className="flex items-center gap-2">
              {notice.type === 'success' ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              ) : (
                <AlertCircle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
              )}
              <span>{notice.text}</span>
            </div>
            <button type="button" onClick={() => setNotice(null)} className="cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* 3-Pane Stimulsoft-Style IDE Workspace */}
        <div className="flex-1 min-h-0 flex overflow-hidden bg-[#c8d0dc]">
          {/* RIGHT PANE: Toolbox & Data Dictionary */}
          {mode === 'designer' && (
            <aside className="w-[245px] shrink-0 bg-[#eef2f6] border-l border-[#b0bcc6] flex flex-col overflow-hidden">
              <div className="grid grid-cols-2 gap-1 p-1.5 bg-[#dfe5ee] border-b border-[#c7d0dd] shrink-0">
                <button
                  type="button"
                  onClick={() => setRightTab('toolbox')}
                  className={`h-8 rounded-lg text-[11px] font-black flex items-center justify-center gap-1 cursor-pointer ${
                    rightTab === 'toolbox'
                      ? 'bg-[#0f1a21] text-[#2ee6d5]'
                      : 'bg-white text-[#3f4652] border border-[#c7d0dd]'
                  }`}
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>الأدوات</span>
                </button>
                <button
                  type="button"
                  onClick={() => setRightTab('dictionary')}
                  className={`h-8 rounded-lg text-[11px] font-black flex items-center justify-center gap-1 cursor-pointer ${
                    rightTab === 'dictionary'
                      ? 'bg-[#0f1a21] text-[#2ee6d5]'
                      : 'bg-white text-[#3f4652] border border-[#c7d0dd]'
                  }`}
                >
                  <Database className="w-3.5 h-3.5" />
                  <span>حقول البيانات</span>
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-2 space-y-2 text-xs">
                {rightTab === 'toolbox' ? (
                  <>
                    <div className="text-[10px] font-bold text-slate-500 px-1">
                      اسحب أي أداة إلى الورقة أو اضغط عليها لإضافتها مباشرة:
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {TOOLBOX_ITEMS.map((tool) => (
                        <button
                          key={tool.kind}
                          type="button"
                          draggable
                          onDragStart={(e) => {
                            e.dataTransfer.setData('application/x-designer-tool', tool.kind);
                          }}
                          onClick={() => addElementAt(tool.kind, 40, 40)}
                          className="p-2.5 rounded-xl bg-white hover:bg-amber-50 border border-[#c7d0dd] hover:border-[#008e86] flex flex-col items-center gap-1.5 cursor-grab active:cursor-grabbing transition"
                        >
                          <tool.icon className="w-4 h-4 text-[#0f1a21]" />
                          <span className="text-[11px] font-black text-[#071115] text-center leading-tight">
                            {tool.label}
                          </span>
                        </button>
                      ))}
                    </div>

                    {/* Layers List */}
                    <div className="pt-2 border-t border-[#c7d0dd]">
                      <div className="text-[11px] font-black text-[#102027] mb-1.5 flex items-center justify-between px-1">
                        <span>عناصر الصفحة ({doc.elements.length})</span>
                      </div>
                      <div className="space-y-1 max-h-[240px] overflow-y-auto">
                        {[...doc.elements]
                          .sort((a, b) => b.zIndex - a.zIndex)
                          .map((item) => (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => setSelectedElId(item.id)}
                              className={`w-full px-2 py-1 rounded-lg text-[11px] font-bold flex items-center justify-between border cursor-pointer ${
                                selectedElId === item.id
                                  ? 'bg-amber-100 border-[#008e86] text-[#071115]'
                                  : 'bg-white border-[#d6dde8] text-[#334155] hover:bg-slate-50'
                              }`}
                            >
                              <span className="truncate">{item.name}</span>
                              <span className="text-[9px] text-slate-400 shrink-0 mr-1">
                                {item.kind}
                              </span>
                            </button>
                          ))}
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="space-y-1.5">
                    <div className="text-[10px] font-bold text-slate-500 px-1">
                      اسحب أي حقل مباشرة فوق الإيصال أو الجدول، أو اضغط لإضافته:
                    </div>
                    {DICTIONARY_GROUPS.map((grp) => {
                      const open = openDictGroups[grp.id] !== false;
                      return (
                        <div key={grp.id} className="bg-white rounded-xl border border-[#c7d0dd] overflow-hidden">
                          <button
                            type="button"
                            onClick={() =>
                              setOpenDictGroups((p) => ({ ...p, [grp.id]: !open }))
                            }
                            className="w-full px-2.5 py-1.5 bg-[#f1f5f9] flex items-center justify-between text-[11px] font-black text-[#0f1a21] cursor-pointer"
                          >
                            <span className="truncate">{grp.label}</span>
                            {open ? (
                              <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                            ) : (
                              <ChevronLeft className="w-3.5 h-3.5 shrink-0" />
                            )}
                          </button>
                          {open && (
                            <div className="p-1.5 space-y-1">
                              {grp.fields.map((f) => (
                                <button
                                  key={f.expr}
                                  type="button"
                                  draggable
                                  onDragStart={(e) => {
                                    e.dataTransfer.setData(
                                      'application/x-designer-field',
                                      JSON.stringify({
                                        label: f.label,
                                        expr: f.expr,
                                        w: f.sampleWidth || 180,
                                        h: f.sampleHeight || 28,
                                      })
                                    );
                                  }}
                                  onClick={() =>
                                    addElementAt('field', 50, 50, {
                                      label: f.label,
                                      expr: f.expr,
                                      w: f.sampleWidth || 180,
                                      h: f.sampleHeight || 28,
                                    })
                                  }
                                  className="w-full px-2 py-1 rounded-lg text-right bg-[#f8fafc] hover:bg-amber-50 border border-[#e2e8f0] hover:border-[#008e86] flex items-center gap-1.5 cursor-grab active:cursor-grabbing"
                                >
                                  <GripVertical className="w-3 h-3 text-slate-400 shrink-0" />
                                  <span className="text-[11px] font-bold text-[#1e293b] truncate flex-1">
                                    {f.label}
                                  </span>
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Quick Live Preview Record Switcher */}
              <div className="p-2 border-t border-[#c7d0dd] bg-[#e4e9f1] space-y-1.5 shrink-0 text-[11px]">
                <div className="font-black text-[#102027]">بيانات المعاينة الحية:</div>
                {transactions.length > 0 && (
                  <select
                    value={activeTx?.id || ''}
                    onChange={(e) => setDoc((p) => ({ ...p, selectedTxId: e.target.value }))}
                    className="w-full h-7 px-2 bg-white border border-[#b0bcc6] rounded-lg font-bold text-[10px]"
                    title="الحوالة / السند المعروض داخل الإيصال"
                  >
                    {transactions.slice(0, 50).map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.code} — {t.receiverName || t.senderName} ({t.amount} {t.currency})
                      </option>
                    ))}
                  </select>
                )}
                {accounts.length > 0 && (
                  <select
                    value={activeAccount?.id || ''}
                    onChange={(e) => setDoc((p) => ({ ...p, selectedAccountId: e.target.value }))}
                    className="w-full h-7 px-2 bg-white border border-[#b0bcc6] rounded-lg font-bold text-[10px]"
                    title="الحساب المعروض في كشف الحساب / الإيصال"
                  >
                    {accounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        حساب: {a.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </aside>
          )}

          {/* CENTER PANE: Freeform Rulers + WYSIWYG Paper Canvas */}
          <div
            className="flex-1 min-w-0 overflow-auto flex flex-col items-center p-5"
            onClick={() => {
              if (mode === 'designer') {
                setSelectedElId(null);
                setSelectedTableColId(null);
              }
            }}
          >
            <div
              style={{
                transform: `scale(${zoom})`,
                transformOrigin: 'top center',
                transition: 'transform 100ms ease',
              }}
            >
              <div className="inline-block relative" style={{ paddingTop: mode === 'designer' ? 18 : 0, paddingLeft: mode === 'designer' ? 22 : 0 }}>
                {/* Top Ruler */}
                {mode === 'designer' && (
                  <div
                    dir="ltr"
                    style={{
                      position: 'absolute',
                      top: 0,
                      left: 22,
                      width: pageDims.w,
                      height: 18,
                      backgroundColor: '#e2e8f0',
                      border: '1px solid #94a3b8',
                      borderBottom: 'none',
                      overflow: 'hidden',
                    }}
                  >
                    {rulerXTicks.map((x) => (
                      <div
                        key={x}
                        style={{
                          position: 'absolute',
                          left: x,
                          bottom: 0,
                          height: x % 100 === 0 ? 12 : 6,
                          borderLeft: '1px solid #64748b',
                          fontSize: 8,
                          color: '#334155',
                          paddingLeft: 2,
                          lineHeight: '8px',
                        }}
                      >
                        {x % 100 === 0 ? x : ''}
                      </div>
                    ))}
                  </div>
                )}

                {/* Left Ruler */}
                {mode === 'designer' && (
                  <div
                    dir="ltr"
                    style={{
                      position: 'absolute',
                      top: 18,
                      left: 0,
                      width: 22,
                      height: pageDims.h,
                      backgroundColor: '#e2e8f0',
                      border: '1px solid #94a3b8',
                      borderRight: 'none',
                      overflow: 'hidden',
                    }}
                  >
                    {rulerYTicks.map((y) => (
                      <div
                        key={y}
                        style={{
                          position: 'absolute',
                          top: y,
                          right: 0,
                          width: y % 100 === 0 ? 12 : 6,
                          borderTop: '1px solid #64748b',
                          fontSize: 7,
                          color: '#334155',
                          lineHeight: '9px',
                        }}
                      >
                        {y % 100 === 0 ? y : ''}
                      </div>
                    ))}
                  </div>
                )}

                {/* Actual Printable Freeform Paper Sheet */}
                <div
                  ref={paperRef}
                  dir="rtl"
                  onDragOver={(e) => {
                    if (mode === 'designer') e.preventDefault();
                  }}
                  onDrop={handlePaperDrop}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (mode === 'designer') {
                      setSelectedElId(null);
                      setSelectedTableColId(null);
                    }
                  }}
                  style={{
                    position: 'relative',
                    width: `${pageDims.w}px`,
                    height: `${pageDims.h}px`,
                    backgroundColor: doc.page.backgroundColor || '#ffffff',
                    boxShadow: '0 10px 30px rgba(15,23,42,0.22)',
                    border: doc.page.showBorderFrame
                      ? `2px solid ${doc.page.borderFrameColor}`
                      : '1px solid #94a3b8',
                    backgroundImage:
                      mode === 'designer' && doc.page.showGrid
                        ? `radial-gradient(#cbd5e1 0.9px, transparent 0.9px)`
                        : 'none',
                    backgroundSize: `${doc.page.gridSize}px ${doc.page.gridSize}px`,
                    fontFamily: "'Cairo', 'Tajawal', 'Segoe UI', Tahoma, Arial, sans-serif",
                    overflow: 'hidden',
                  }}
                >
                  {doc.elements.map((el) => (
                    <DesignerCanvasElement
                      key={el.id}
                      element={el}
                      mode={mode}
                      isSelected={selectedElId === el.id}
                      tokenMap={tokenMap}
                      companyLogo={companyLogo}
                      tableRows={el.tableConfig ? rowsBySource[el.tableConfig.dataSource] || [] : undefined}
                      onSelect={handleSelectElement}
                      onStartResize={handleStartResize}
                      onCommitInlineText={(id, val) => {
                        const target = doc.elements.find((item) => item.id === id);
                        if (!target) return;
                        if (target.kind === 'field') updateElement(id, { fieldExpr: val });
                        else updateElement(id, { text: val });
                      }}
                      onTableColumnReorder={handleTableColumnReorder}
                      onSelectTableColumn={(elId, colId) => {
                        setSelectedElId(elId);
                        setSelectedTableColId(colId);
                      }}
                      selectedTableColId={selectedTableColId}
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* LEFT PANE: Properties Inspector */}
          {mode === 'designer' && (
            <aside className="w-[290px] shrink-0 bg-[#eef2f6] border-r border-[#b0bcc6] flex flex-col overflow-hidden">
              <div className="px-3 py-2 bg-[#dfe5ee] border-b border-[#c7d0dd] flex items-center gap-1.5 shrink-0">
                <SlidersHorizontal className="w-3.5 h-3.5 text-[#0f1a21]" />
                <span className="text-xs font-black text-[#0f1a21]">
                  {selectedEl ? `خصائص: ${selectedEl.name}` : 'خصائص الصفحة والفلاتر'}
                </span>
              </div>

              <div className="flex-1 overflow-y-auto p-3 space-y-3 text-xs">
                {!selectedEl ? (
                  /* PAGE PROPERTIES */
                  <>
                    <div>
                      <label className="block text-[11px] font-black mb-1">اسم القالب / التقرير</label>
                      <input
                        type="text"
                        value={doc.name}
                        onChange={(e) => setDoc((p) => ({ ...p, name: e.target.value }))}
                        className="w-full h-8 px-2.5 bg-white border border-[#b0bcc6] rounded-lg font-bold"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[11px] font-black mb-1">حجم الورق</label>
                        <select
                          value={doc.page.paperSize}
                          onChange={(e) =>
                            commitDoc((p) => ({
                              ...p,
                              page: { ...p.page, paperSize: e.target.value as StudioPaperSize },
                            }))
                          }
                          className="w-full h-8 px-2 bg-white border border-[#b0bcc6] rounded-lg font-bold text-[11px]"
                        >
                          {(Object.keys(PAPER_DIMENSIONS_PX) as StudioPaperSize[]).map((sz) => (
                            <option key={sz} value={sz}>
                              {PAPER_DIMENSIONS_PX[sz].label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-black mb-1">الاتجاه</label>
                        <select
                          value={doc.page.orientation}
                          onChange={(e) =>
                            commitDoc((p) => ({
                              ...p,
                              page: { ...p.page, orientation: e.target.value as StudioOrientation },
                            }))
                          }
                          className="w-full h-8 px-2 bg-white border border-[#b0bcc6] rounded-lg font-bold text-[11px]"
                        >
                          <option value="portrait">عمودي</option>
                          <option value="landscape">أفقي</option>
                        </select>
                      </div>
                    </div>

                    <div className="space-y-1.5 bg-white p-2.5 rounded-xl border border-[#c7d0dd]">
                      <label className="flex items-center justify-between text-[11px] font-bold">
                        <span>لون خلفية الصفحة</span>
                        <input
                          type="color"
                          value={doc.page.backgroundColor}
                          onChange={(e) =>
                            commitDoc((p) => ({ ...p, page: { ...p.page, backgroundColor: e.target.value } }))
                          }
                          className="w-7 h-5 cursor-pointer"
                        />
                      </label>
                      <label className="flex items-center gap-2 text-[11px] font-bold cursor-pointer">
                        <input
                          type="checkbox"
                          checked={doc.page.showGrid}
                          onChange={(e) =>
                            commitDoc((p) => ({ ...p, page: { ...p.page, showGrid: e.target.checked } }))
                          }
                          className="accent-[#0f1a21]"
                        />
                        <span>إظهار شبكة التصميم</span>
                      </label>
                      <label className="flex items-center gap-2 text-[11px] font-bold cursor-pointer">
                        <input
                          type="checkbox"
                          checked={doc.page.snapToGrid}
                          onChange={(e) =>
                            commitDoc((p) => ({ ...p, page: { ...p.page, snapToGrid: e.target.checked } }))
                          }
                          className="accent-[#0f1a21]"
                        />
                        <span>المحاذاة التلقائية للشبكة (Snap)</span>
                      </label>
                      <label className="flex items-center gap-2 text-[11px] font-bold cursor-pointer">
                        <input
                          type="checkbox"
                          checked={doc.page.showBorderFrame}
                          onChange={(e) =>
                            commitDoc((p) => ({
                              ...p,
                              page: { ...p.page, showBorderFrame: e.target.checked },
                            }))
                          }
                          className="accent-[#0f1a21]"
                        />
                        <span>إطار خارجي حول الورقة</span>
                      </label>
                    </div>

                    {/* Global Data Filters */}
                    <div className="space-y-2 bg-white p-2.5 rounded-xl border border-[#c7d0dd]">
                      <div className="text-[11px] font-black text-[#0f1a21]">فلاتر بيانات الجداول</div>
                      <div className="grid grid-cols-2 gap-1.5">
                        <div>
                          <label className="block text-[10px] font-bold text-slate-600 mb-0.5">من تاريخ</label>
                          <input
                            type="date"
                            value={doc.dateFrom}
                            onChange={(e) => setDoc((p) => ({ ...p, dateFrom: e.target.value }))}
                            className="w-full h-7 px-1.5 bg-[#f8fafc] border border-[#cbd5e1] rounded text-[10px]"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-slate-600 mb-0.5">إلى تاريخ</label>
                          <input
                            type="date"
                            value={doc.dateTo}
                            onChange={(e) => setDoc((p) => ({ ...p, dateTo: e.target.value }))}
                            className="w-full h-7 px-1.5 bg-[#f8fafc] border border-[#cbd5e1] rounded text-[10px]"
                          />
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        <select
                          value={doc.currencyFilter}
                          onChange={(e) => setDoc((p) => ({ ...p, currencyFilter: e.target.value }))}
                          className="h-7 px-1.5 bg-[#f8fafc] border border-[#cbd5e1] rounded text-[10px] font-bold"
                        >
                          <option value="all">كل العملات</option>
                          {currencies.map((c) => (
                            <option key={c.code} value={c.code}>
                              {c.code}
                            </option>
                          ))}
                        </select>
                        <select
                          value={doc.statusFilter}
                          onChange={(e) => setDoc((p) => ({ ...p, statusFilter: e.target.value }))}
                          className="h-7 px-1.5 bg-[#f8fafc] border border-[#cbd5e1] rounded text-[10px] font-bold"
                        >
                          {STATUS_OPTIONS.map((o) => (
                            <option key={o.value} value={o.value}>
                              {o.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </>
                ) : (
                  /* SELECTED ELEMENT PROPERTIES */
                  <>
                    <div>
                      <label className="block text-[11px] font-black mb-1">اسم العنصر</label>
                      <input
                        type="text"
                        value={selectedEl.name}
                        onChange={(e) => updateElement(selectedEl.id, { name: e.target.value }, false)}
                        className="w-full h-8 px-2 bg-white border border-[#b0bcc6] rounded-lg font-bold"
                      />
                    </div>

                    {/* Position & Size */}
                    <div className="grid grid-cols-4 gap-1.5">
                      {(
                        [
                          { k: 'x', label: 'X' },
                          { k: 'y', label: 'Y' },
                          { k: 'w', label: 'W' },
                          { k: 'h', label: 'H' },
                        ] as const
                      ).map((pos) => (
                        <div key={pos.k}>
                          <label className="block text-[10px] font-bold text-slate-500 text-center">
                            {pos.label}
                          </label>
                          <input
                            type="number"
                            value={Math.round(selectedEl[pos.k])}
                            onChange={(e) =>
                              updateElement(selectedEl.id, { [pos.k]: Math.max(0, Number(e.target.value)) })
                            }
                            className="w-full h-7 px-1 text-center bg-white border border-[#b0bcc6] rounded font-bold text-[11px]"
                          />
                        </div>
                      ))}
                    </div>

                    {/* Text / Field Content */}
                    {(selectedEl.kind === 'text' || selectedEl.kind === 'signature') && (
                      <div>
                        <label className="block text-[11px] font-black mb-1">النص</label>
                        <textarea
                          rows={2}
                          value={selectedEl.text || ''}
                          onChange={(e) => updateElement(selectedEl.id, { text: e.target.value }, false)}
                          className="w-full p-2 bg-white border border-[#b0bcc6] rounded-lg font-bold text-xs"
                        />
                      </div>
                    )}

                    {selectedEl.kind === 'field' && (
                      <div className="space-y-1.5">
                        <label className="block text-[11px] font-black">تعبير الحقل الديناميكي</label>
                        <textarea
                          rows={2}
                          value={selectedEl.fieldExpr || ''}
                          onChange={(e) => updateElement(selectedEl.id, { fieldExpr: e.target.value }, false)}
                          className="w-full p-2 bg-white border border-[#b0bcc6] rounded-lg font-bold text-xs"
                        />
                        <select
                          defaultValue=""
                          onChange={(e) => {
                            if (!e.target.value) return;
                            updateElement(selectedEl.id, {
                              fieldExpr: `${selectedEl.fieldExpr || ''} ${e.target.value}`.trim(),
                            });
                            e.target.value = '';
                          }}
                          className="w-full h-7 px-2 bg-white border border-[#b0bcc6] rounded-lg text-[10px] font-bold"
                        >
                          <option value="">+ إدراج حقل بيانات سريع...</option>
                          {DICTIONARY_GROUPS.map((g) => (
                            <optgroup key={g.id} label={g.label}>
                              {g.fields.map((f) => (
                                <option key={f.expr} value={f.expr}>
                                  {f.label} ({f.expr})
                                </option>
                              ))}
                            </optgroup>
                          ))}
                        </select>
                      </div>
                    )}

                    {selectedEl.kind === 'qr' && (
                      <div>
                        <label className="block text-[11px] font-black mb-1">محتوى رمز QR</label>
                        <input
                          type="text"
                          value={selectedEl.qrValue || ''}
                          onChange={(e) => updateElement(selectedEl.id, { qrValue: e.target.value }, false)}
                          className="w-full h-8 px-2 bg-white border border-[#b0bcc6] rounded-lg font-bold text-[11px]"
                        />
                      </div>
                    )}

                    {selectedEl.kind === 'image' && (
                      <div className="space-y-1.5">
                        <button
                          type="button"
                          onClick={() => updateElement(selectedEl.id, { imageSrc: '__COMPANY_LOGO__' })}
                          className="w-full h-8 rounded-lg bg-white border border-[#b0bcc6] font-bold cursor-pointer hover:bg-amber-50"
                        >
                          استخدام شعار الشركة
                        </button>
                        <button
                          type="button"
                          onClick={() => imageUploadRef.current?.click()}
                          className="w-full h-8 rounded-lg bg-[#0f1a21] text-[#2ee6d5] font-black cursor-pointer"
                        >
                          رفع صورة مخصصة
                        </button>
                      </div>
                    )}

                    {/* TABLE PROPERTIES */}
                    {selectedEl.kind === 'table' && selectedEl.tableConfig && (
                      <div className="space-y-2.5 bg-white p-2.5 rounded-xl border border-[#c7d0dd]">
                        <div>
                          <label className="block text-[11px] font-black mb-1">مصدر بيانات الجدول</label>
                          <select
                            value={selectedEl.tableConfig.dataSource}
                            onChange={(e) => {
                              const nextSrc = e.target.value as ReportDataSourceKey;
                              updateTableConfig(selectedEl.id, {
                                dataSource: nextSrc,
                                columns: buildColumnsForSource(nextSrc),
                              });
                              setSelectedTableColId(null);
                            }}
                            className="w-full h-8 px-2 bg-[#f8fafc] border border-[#b0bcc6] rounded-lg font-bold text-[11px]"
                          >
                            {['محاسبة وتقارير', 'الحوالات', 'العمليات المالية', 'الدليل والأرصدة'].map((grp) => (
                              <optgroup key={grp} label={grp}>
                                {(Object.keys(DATA_SOURCE_META) as ReportDataSourceKey[])
                                  .filter((k) => DATA_SOURCE_META[k].group === grp)
                                  .map((key) => (
                                    <option key={key} value={key}>
                                      {DATA_SOURCE_META[key].label}
                                    </option>
                                  ))}
                              </optgroup>
                            ))}
                          </select>
                        </div>

                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-black">الأعمدة</span>
                          <button
                            type="button"
                            onClick={() => {
                              const cid = genElId('col');
                              const newCol: ReportColumnConfig = {
                                id: cid,
                                field: cid,
                                label: 'عمود جديد',
                                visible: true,
                                width: 12,
                                align: 'center',
                                format: 'text',
                                aggregate: 'none',
                                isCustom: true,
                                customValue: '',
                              };
                              updateTableConfig(selectedEl.id, {
                                columns: [...selectedEl.tableConfig!.columns, newCol],
                              });
                              setSelectedTableColId(cid);
                            }}
                            className="px-2 py-0.5 rounded bg-[#00d2be] text-[#071115] font-black text-[10px] flex items-center gap-0.5 cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                            <span>إضافة</span>
                          </button>
                        </div>

                        <div className="space-y-1 max-h-[160px] overflow-y-auto">
                          {selectedEl.tableConfig.columns.map((col, idx) => (
                            <div
                              key={col.id}
                              onClick={() => setSelectedTableColId(col.id)}
                              className={`px-1.5 py-1 rounded border flex items-center gap-1 cursor-pointer text-[10px] ${
                                selectedTableColId === col.id
                                  ? 'bg-amber-100 border-[#008e86]'
                                  : 'bg-[#f8fafc] border-[#e2e8f0]'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={col.visible}
                                onChange={(e) => {
                                  e.stopPropagation();
                                  updateTableConfig(selectedEl.id, {
                                    columns: selectedEl.tableConfig!.columns.map((c) =>
                                      c.id === col.id ? { ...c, visible: e.target.checked } : c
                                    ),
                                  });
                                }}
                                className="accent-[#0f1a21]"
                              />
                              <span className="flex-1 truncate font-bold">{col.label}</span>
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  const next = [...selectedEl.tableConfig!.columns];
                                  [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                                  updateTableConfig(selectedEl.id, { columns: next });
                                }}
                                className="disabled:opacity-30 cursor-pointer"
                              >
                                <ArrowUp className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === selectedEl.tableConfig!.columns.length - 1}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  const next = [...selectedEl.tableConfig!.columns];
                                  [next[idx + 1], next[idx]] = [next[idx], next[idx + 1]];
                                  updateTableConfig(selectedEl.id, { columns: next });
                                }}
                                className="disabled:opacity-30 cursor-pointer"
                              >
                                <ArrowDown className="w-3 h-3" />
                              </button>
                            </div>
                          ))}
                        </div>

                        {selectedTableCol && (
                          <div className="p-2 rounded-lg bg-amber-50 border border-amber-300 space-y-1.5 text-[10px]">
                            <input
                              type="text"
                              value={selectedTableCol.label}
                              onChange={(e) =>
                                updateTableConfig(selectedEl.id, {
                                  columns: selectedEl.tableConfig!.columns.map((c) =>
                                    c.id === selectedTableCol.id ? { ...c, label: e.target.value } : c
                                  ),
                                })
                              }
                              className="w-full h-7 px-2 bg-white border border-amber-300 rounded font-bold"
                              placeholder="اسم العمود"
                            />
                            <div className="grid grid-cols-2 gap-1">
                              <select
                                value={selectedTableCol.format}
                                onChange={(e) =>
                                  updateTableConfig(selectedEl.id, {
                                    columns: selectedEl.tableConfig!.columns.map((c) =>
                                      c.id === selectedTableCol.id
                                        ? { ...c, format: e.target.value as ColumnFormat }
                                        : c
                                    ),
                                  })
                                }
                                className="h-6 bg-white border border-amber-300 rounded font-bold"
                              >
                                <option value="text">نص</option>
                                <option value="number">1,000</option>
                                <option value="decimal">1,000.00</option>
                                <option value="date">تاريخ</option>
                              </select>
                              <select
                                value={selectedTableCol.aggregate}
                                onChange={(e) =>
                                  updateTableConfig(selectedEl.id, {
                                    columns: selectedEl.tableConfig!.columns.map((c) =>
                                      c.id === selectedTableCol.id
                                        ? { ...c, aggregate: e.target.value as ColumnAggregate }
                                        : c
                                    ),
                                  })
                                }
                                className="h-6 bg-white border border-amber-300 rounded font-bold"
                              >
                                <option value="none">بدون جمع</option>
                                <option value="sum">مجموع</option>
                                <option value="count">عدد</option>
                                <option value="avg">متوسط</option>
                              </select>
                            </div>
                            <div className="flex items-center justify-between gap-2">
                              <span>العرض: {selectedTableCol.width}</span>
                              <input
                                type="range"
                                min={5}
                                max={40}
                                value={selectedTableCol.width}
                                onChange={(e) =>
                                  updateTableConfig(selectedEl.id, {
                                    columns: selectedEl.tableConfig!.columns.map((c) =>
                                      c.id === selectedTableCol.id
                                        ? { ...c, width: Number(e.target.value) }
                                        : c
                                    ),
                                  })
                                }
                                className="flex-1 accent-[#008e86]"
                              />
                            </div>
                            <div className="grid grid-cols-3 gap-1">
                              {(['right', 'center', 'left'] as ColumnAlign[]).map((a) => (
                                <button
                                  key={a}
                                  type="button"
                                  onClick={() =>
                                    updateTableConfig(selectedEl.id, {
                                      columns: selectedEl.tableConfig!.columns.map((c) =>
                                        c.id === selectedTableCol.id ? { ...c, align: a } : c
                                      ),
                                    })
                                  }
                                  className={`h-6 rounded border font-bold cursor-pointer ${
                                    selectedTableCol.align === a
                                      ? 'bg-[#0f1a21] text-[#2ee6d5] border-[#0f1a21]'
                                      : 'bg-white border-amber-300'
                                  }`}
                                >
                                  {a === 'right' ? 'يمين' : a === 'center' ? 'وسط' : 'يسار'}
                                </button>
                              ))}
                            </div>
                            {selectedTableCol.isCustom && (
                              <button
                                type="button"
                                onClick={() => {
                                  updateTableConfig(selectedEl.id, {
                                    columns: selectedEl.tableConfig!.columns.filter(
                                      (c) => c.id !== selectedTableCol.id
                                    ),
                                  });
                                  setSelectedTableColId(null);
                                }}
                                className="w-full h-6 rounded bg-rose-600 text-white font-bold cursor-pointer"
                              >
                                حذف العمود المخصص
                              </button>
                            )}
                          </div>
                        )}

                        <div className="grid grid-cols-2 gap-1.5 text-[10px] font-bold">
                          <label className="flex items-center justify-between px-1.5 py-1 bg-[#f8fafc] border border-[#e2e8f0] rounded">
                            <span>رأس الجدول</span>
                            <input
                              type="color"
                              value={selectedEl.tableConfig.headerBg}
                              onChange={(e) =>
                                updateTableConfig(selectedEl.id, { headerBg: e.target.value })
                              }
                              className="w-5 h-4 cursor-pointer"
                            />
                          </label>
                          <label className="flex items-center justify-between px-1.5 py-1 bg-[#f8fafc] border border-[#e2e8f0] rounded">
                            <span>نص الرأس</span>
                            <input
                              type="color"
                              value={selectedEl.tableConfig.headerText}
                              onChange={(e) =>
                                updateTableConfig(selectedEl.id, { headerText: e.target.value })
                              }
                              className="w-5 h-4 cursor-pointer"
                            />
                          </label>
                        </div>

                        <div className="grid grid-cols-2 gap-1 text-[10px] font-bold">
                          <label className="flex items-center gap-1 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={selectedEl.tableConfig.showRowNumbers}
                              onChange={(e) =>
                                updateTableConfig(selectedEl.id, { showRowNumbers: e.target.checked })
                              }
                              className="accent-[#0f1a21]"
                            />
                            <span>التسلسل (ت)</span>
                          </label>
                          <label className="flex items-center gap-1 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={selectedEl.tableConfig.showTotalsRow}
                              onChange={(e) =>
                                updateTableConfig(selectedEl.id, { showTotalsRow: e.target.checked })
                              }
                              className="accent-[#0f1a21]"
                            />
                            <span>المجاميع</span>
                          </label>
                          <label className="flex items-center gap-1 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={selectedEl.tableConfig.showZebra}
                              onChange={(e) =>
                                updateTableConfig(selectedEl.id, { showZebra: e.target.checked })
                              }
                              className="accent-[#0f1a21]"
                            />
                            <span>تظليل الصفوف</span>
                          </label>
                          <label className="flex items-center gap-1 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={selectedEl.tableConfig.showBorders}
                              onChange={(e) =>
                                updateTableConfig(selectedEl.id, { showBorders: e.target.checked })
                              }
                              className="accent-[#0f1a21]"
                            />
                            <span>الحدود</span>
                          </label>
                        </div>
                      </div>
                    )}

                    {/* Style Section (Typography, Colors, Border) */}
                    {selectedEl.kind !== 'table' && (
                      <div className="space-y-2 bg-white p-2.5 rounded-xl border border-[#c7d0dd]">
                        <div className="text-[11px] font-black text-[#0f1a21]">التنسيق والألوان</div>
                        {(selectedEl.kind === 'text' ||
                          selectedEl.kind === 'field' ||
                          selectedEl.kind === 'signature') && (
                          <>
                            <div className="grid grid-cols-2 gap-1.5">
                              <div>
                                <label className="block text-[10px] font-bold text-slate-500">حجم الخط</label>
                                <input
                                  type="number"
                                  min={8}
                                  max={48}
                                  value={selectedEl.style.fontSize}
                                  onChange={(e) =>
                                    updateElementStyle(selectedEl.id, { fontSize: Number(e.target.value) })
                                  }
                                  className="w-full h-7 px-2 bg-[#f8fafc] border border-[#cbd5e1] rounded font-bold text-[11px]"
                                />
                              </div>
                              <div>
                                <label className="block text-[10px] font-bold text-slate-500">الوزن</label>
                                <select
                                  value={selectedEl.style.fontWeight}
                                  onChange={(e) =>
                                    updateElementStyle(selectedEl.id, {
                                      fontWeight: e.target.value as CanvasElement['style']['fontWeight'],
                                    })
                                  }
                                  className="w-full h-7 px-1 bg-[#f8fafc] border border-[#cbd5e1] rounded font-bold text-[11px]"
                                >
                                  <option value="400">عادي</option>
                                  <option value="600">متوسط</option>
                                  <option value="700">عريض</option>
                                  <option value="800">سميك</option>
                                  <option value="900">ثقيل جداً</option>
                                </select>
                              </div>
                            </div>

                            <div className="grid grid-cols-3 gap-1">
                              {(
                                [
                                  { val: 'right', icon: AlignRight },
                                  { val: 'center', icon: AlignCenter },
                                  { val: 'left', icon: AlignLeft },
                                ] as const
                              ).map((a) => (
                                <button
                                  key={a.val}
                                  type="button"
                                  onClick={() => updateElementStyle(selectedEl.id, { textAlign: a.val })}
                                  className={`h-7 rounded border flex items-center justify-center cursor-pointer ${
                                    selectedEl.style.textAlign === a.val
                                      ? 'bg-[#0f1a21] text-[#2ee6d5] border-[#0f1a21]'
                                      : 'bg-[#f8fafc] border-[#cbd5e1]'
                                  }`}
                                >
                                  <a.icon className="w-3.5 h-3.5" />
                                </button>
                              ))}
                            </div>
                          </>
                        )}

                        <div className="grid grid-cols-2 gap-1.5 text-[10px] font-bold">
                          <label className="flex items-center justify-between px-1.5 py-1 bg-[#f8fafc] border border-[#e2e8f0] rounded">
                            <span>لون النص</span>
                            <input
                              type="color"
                              value={selectedEl.style.color}
                              onChange={(e) =>
                                updateElementStyle(selectedEl.id, { color: e.target.value })
                              }
                              className="w-5 h-4 cursor-pointer"
                            />
                          </label>
                          <label className="flex items-center justify-between px-1.5 py-1 bg-[#f8fafc] border border-[#e2e8f0] rounded">
                            <span>الخلفية</span>
                            <input
                              type="color"
                              value={
                                selectedEl.style.backgroundColor === 'transparent'
                                  ? '#ffffff'
                                  : selectedEl.style.backgroundColor
                              }
                              onChange={(e) =>
                                updateElementStyle(selectedEl.id, { backgroundColor: e.target.value })
                              }
                              className="w-5 h-4 cursor-pointer"
                            />
                          </label>
                        </div>

                        <button
                          type="button"
                          onClick={() => updateElementStyle(selectedEl.id, { backgroundColor: 'transparent' })}
                          className="w-full h-6 rounded bg-[#f1f5f9] hover:bg-slate-200 text-[10px] font-bold cursor-pointer"
                        >
                          جعل الخلفية شفافة
                        </button>

                        <div className="grid grid-cols-3 gap-1.5">
                          <div>
                            <label className="block text-[10px] font-bold text-slate-500">سمك الحد</label>
                            <input
                              type="number"
                              min={0}
                              max={8}
                              value={selectedEl.style.borderWidth}
                              onChange={(e) =>
                                updateElementStyle(selectedEl.id, { borderWidth: Number(e.target.value) })
                              }
                              className="w-full h-7 px-1 text-center bg-[#f8fafc] border border-[#cbd5e1] rounded font-bold text-[11px]"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold text-slate-500">الاستدارة</label>
                            <input
                              type="number"
                              min={0}
                              max={32}
                              value={selectedEl.style.borderRadius}
                              onChange={(e) =>
                                updateElementStyle(selectedEl.id, { borderRadius: Number(e.target.value) })
                              }
                              className="w-full h-7 px-1 text-center bg-[#f8fafc] border border-[#cbd5e1] rounded font-bold text-[11px]"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold text-slate-500">لون الحد</label>
                            <input
                              type="color"
                              value={selectedEl.style.borderColor}
                              onChange={(e) =>
                                updateElementStyle(selectedEl.id, { borderColor: e.target.value })
                              }
                              className="w-full h-7 bg-[#f8fafc] border border-[#cbd5e1] rounded cursor-pointer"
                            />
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={handleDeleteSelected}
                          className="w-full h-8 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-black flex items-center justify-center gap-1 cursor-pointer mt-2"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>حذف العنصر</span>
                        </button>
                      </div>
                    )}
                  </>
                )}
              </div>
            </aside>
          )}
        </div>
      </div>

      {/* Save Modal */}
      {isSaveModalOpen && (
        <div
          className="fixed inset-0 z-[120] bg-black/55 flex items-center justify-center p-4"
          onClick={() => setIsSaveModalOpen(false)}
        >
          <div className="fin-window w-full max-w-md overflow-hidden" onClick={(e) => e.stopPropagation()}>
            <div className="fin-window-header px-4 py-3 flex items-center justify-between">
              <div className="flex items-center gap-2 font-black text-sm text-white">
                <Save className="w-4 h-4 text-[#2ee6d5]" />
                <span>حفظ التصميم</span>
              </div>
              <button type="button" onClick={() => setIsSaveModalOpen(false)} className="text-white/80 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 bg-[#e5ebef] space-y-3 text-xs">
              <div>
                <label className="block font-black mb-1">اسم القالب</label>
                <input
                  type="text"
                  value={saveName}
                  onChange={(e) => setSaveName(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-[#b0bcc6] rounded-xl font-bold"
                />
              </div>
              <div>
                <label className="block font-black mb-1">التصنيف</label>
                <input
                  type="text"
                  value={saveCategory}
                  onChange={(e) => setSaveCategory(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-[#b0bcc6] rounded-xl font-bold"
                />
              </div>
              <div className="p-3 bg-[#e6faf7] border border-[#00b8a9]/50 rounded-xl space-y-1.5">
                <label className="flex items-center gap-1.5 font-black text-[#071115]">
                  <Pin className="w-3.5 h-3.5 text-[#007673]" />
                  <span>تثبيت هذا التصميم كـ إيصال رسمي لـ:</span>
                </label>
                <select
                  value={saveBoundOption}
                  onChange={(e) => setSaveBoundOption(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-[#00a89d] rounded-xl font-bold text-[#071115]"
                >
                  <option value="">بدون ربط (حفظ كقالب فقط)</option>
                  {TEMPLATE_OPTION_LIST.map((opt) => (
                    <option key={opt.key} value={opt.key}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <p className="text-[10.5px] font-bold text-[#17343b]">
                  عند اختيار أوبشن هنا، سيُستخدم هذا التصميم تلقائياً كلما طبعت إيصالاً من داخل ذلك القسم.
                </p>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsSaveModalOpen(false)}
                  className="fin-btn-silver h-9 px-4 rounded-xl font-black cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="button"
                  disabled={isSaving || !saveName.trim()}
                  onClick={() =>
                    void handleSaveTemplate(
                      activeTemplateId && saveName.trim() === activeTemplateName ? activeTemplateId : null,
                      saveName.trim()
                    )
                  }
                  className="fin-btn-gold h-9 px-5 rounded-xl font-black cursor-pointer disabled:opacity-50"
                >
                  {isSaving ? 'جاري الحفظ...' : 'حفظ القالب'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Saved Templates Modal */}
      {isTemplatesModalOpen && (
        <div
          className="fixed inset-0 z-[120] bg-black/55 flex items-center justify-center p-4"
          onClick={() => setIsTemplatesModalOpen(false)}
        >
          <div className="fin-window w-full max-w-2xl overflow-hidden" onClick={(e) => e.stopPropagation()}>
            <div className="fin-window-header px-4 py-3 flex items-center justify-between">
              <div className="flex items-center gap-2 font-black text-sm text-white">
                <FolderOpen className="w-4 h-4 text-[#2ee6d5]" />
                <span>القوالب المحفوظة ({savedTemplates.length})</span>
              </div>
              <button type="button" onClick={() => setIsTemplatesModalOpen(false)} className="text-white/80 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 bg-[#e5ebef] max-h-[65vh] overflow-y-auto space-y-2 text-xs">
              {savedTemplates.length === 0 ? (
                <div className="bg-white rounded-xl border border-[#b0bcc6] p-8 text-center text-slate-500 font-bold flex flex-col items-center gap-2">
                  <FileJson className="w-8 h-8 text-slate-400" />
                  <span>لا توجد قوالب محفوظة بعد.</span>
                </div>
              ) : (
                savedTemplates.map((tpl) => (
                  <div
                    key={tpl.id}
                    className="bg-white rounded-xl border border-[#b0bcc6] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-black text-[#071115] truncate">{tpl.name}</span>
                        {tpl.boundOption && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#e6faf7] border border-[#00a89d] text-[#006863] text-[10px] font-black">
                            <Pin className="w-3 h-3" />
                            <span>مثبت على: {getTemplateOptionLabel(tpl.boundOption)}</span>
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500 font-medium mt-0.5">
                        {tpl.category} • {tpl.updatedBy} •{' '}
                        {tpl.updatedAt ? tpl.updatedAt.slice(0, 16).replace('T', ' ') : ''}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <select
                        value={tpl.boundOption || ''}
                        onChange={(e) => void handleBindSavedTemplate(tpl, e.target.value)}
                        title="ربط أو فك ربط هذا القالب بأوبشن الطباعة"
                        className="h-8 px-2 bg-[#f1f5f9] border border-[#b0bcc6] rounded-lg text-[11px] font-bold text-[#071115] cursor-pointer"
                      >
                        <option value="">غير مثبت</option>
                        {TEMPLATE_OPTION_LIST.map((opt) => (
                          <option key={opt.key} value={opt.key}>
                            تثبيت: {opt.label}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => void handleOpenTemplate(tpl)}
                        className="fin-btn-gold h-8 px-3 rounded-lg font-black cursor-pointer"
                      >
                        فتح
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteTemplate(tpl)}
                        className="fin-btn-danger h-8 px-2.5 rounded-lg font-black flex items-center cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
