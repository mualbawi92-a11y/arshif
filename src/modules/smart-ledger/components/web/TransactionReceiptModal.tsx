import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Printer,
  Share2,
  QrCode,
  KeyRound,
  Copy,
  LayoutTemplate,
} from 'lucide-react';
import { TransactionRecord } from '../../types';
import {
  PAPER_DIMENSIONS_PX,
  buildTokenMap,
} from './screens/designerCanvasTypes';
import { DesignerCanvasElement } from './screens/DesignerCanvasElement';
import {
  BoundTemplateEntry,
  fetchActiveTemplateForOption,
  getCachedBoundTemplate,
  getTemplateOptionLabel,
  resolveOptionKeyForTransaction,
} from '../../utils/templateBindings';

interface TransactionReceiptModalProps {
  transaction: TransactionRecord | null;
  onClose: () => void;
  companyName?: string;
  companyPhone?: string;
  companyAddress?: string;
  companyLogo?: string;
}

const getCurrencyNameAr = (code?: string): string => {
  switch (code) {
    case 'USD': return 'دولار أمريكي (USD)';
    case 'IQD': return 'دينار عراقي (IQD)';
    case 'EUR': return 'يورو (EUR)';
    case 'AED': return 'درهم إماراتي (AED)';
    case 'TRY': return 'ليرة تركية (TRY)';
    case 'GBP': return 'باوند إسترليني (GBP)';
    default: return code || '';
  }
};

function escapeHtml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const noop = () => {};

export const TransactionReceiptModal: React.FC<TransactionReceiptModalProps> = ({
  transaction,
  onClose,
  companyName,
  companyPhone,
  companyAddress,
  companyLogo,
}) => {
  const [shareNotice, setShareNotice] = useState<string | null>(null);
  const [boundTemplate, setBoundTemplate] = useState<BoundTemplateEntry | null>(null);
  const [useDefaultLayout, setUseDefaultLayout] = useState(false);
  const customPaperRef = useRef<HTMLDivElement | null>(null);
  const previewContainerRef = useRef<HTMLDivElement | null>(null);
  const [previewScale, setPreviewScale] = useState(0.75);

  const resolvedCompanyName =
    (companyName && companyName.trim()) ||
    (typeof window !== 'undefined' ? (localStorage.getItem('smart_ledger_company_name') || '').trim() : '') ||
    'شركة الصرافة والتحويل المالي';
  const resolvedPhone = (companyPhone || '').trim();
  const resolvedAddress = (companyAddress || '').trim();
  const resolvedLogo = (companyLogo || '').trim();

  const optionKey = useMemo(
    () => (transaction ? resolveOptionKeyForTransaction(transaction) : null),
    [transaction]
  );

  // Load bound custom designer template immediately from cache, then refresh from server
  useEffect(() => {
    if (!optionKey) {
      setBoundTemplate(null);
      return;
    }
    setUseDefaultLayout(false);
    let cancelled = false;
    const cached = getCachedBoundTemplate(optionKey);
    if (cached) {
      setBoundTemplate(cached);
    } else {
      setBoundTemplate(null);
    }

    fetchActiveTemplateForOption(optionKey).then((remote) => {
      if (!cancelled) {
        setBoundTemplate(remote);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [optionKey, transaction?.id]);

  // Compute responsive preview scale for custom Studio layout inside the modal
  useEffect(() => {
    if (!boundTemplate || useDefaultLayout) return;
    const updateScale = () => {
      const dims = PAPER_DIMENSIONS_PX[boundTemplate.doc.page.paperSize][boundTemplate.doc.page.orientation];
      const availW = previewContainerRef.current
        ? Math.max(260, previewContainerRef.current.clientWidth - 24)
        : Math.min(window.innerWidth - 48, 860);
      const scale = Math.min(1, availW / dims.w);
      setPreviewScale(Math.max(0.32, Number(scale.toFixed(3))));
    };
    updateScale();
    const raf = requestAnimationFrame(updateScale);
    window.addEventListener('resize', updateScale);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', updateScale);
    };
  }, [boundTemplate, useDefaultLayout]);

  useEffect(() => {
    if (!transaction) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose, transaction]);

  useEffect(() => {
    return () => {
      document.body.classList.remove('printing-receipt-only');
    };
  }, []);

  if (!transaction) return null;

  const isExchange = transaction.type === 'exchange';
  const isJournal = transaction.type === 'journal';
  const isBuyExchange =
    isExchange && (transaction.exchangeOperationType === 'buy' || transaction.titleAr?.includes('شراء'));
  const isCreditSettlement =
    transaction.exchangeSettlementType === 'credit' || transaction.transferSettlementType === 'credit';

  const showingCustomDesign = Boolean(boundTemplate && !useDefaultLayout);

  const tokenMap = buildTokenMap({
    companyName: resolvedCompanyName,
    companyPhone: resolvedPhone,
    companyAddress: resolvedAddress,
    systemUser: transaction.createdBy || '',
    tx: transaction,
    account: null,
  });

  const printCustomDesignIframe = () => {
    if (!boundTemplate || !customPaperRef.current) return false;
    const doc = boundTemplate.doc;
    const dims = PAPER_DIMENSIONS_PX[doc.page.paperSize][doc.page.orientation];

    // Clone rendered paper node and ensure printing at native 1:1 size (no preview scale)
    const cloned = customPaperRef.current.cloneNode(true) as HTMLElement;
    cloned.style.transform = 'none';
    cloned.style.margin = '0 auto';
    cloned.style.boxShadow = 'none';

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
<title>${escapeHtml(boundTemplate.name || doc.name)} - ${escapeHtml(transaction.code)}</title>
<style>
  @page { size: ${sizeCss}; margin: 0; }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
  html, body {
    margin: 0;
    padding: 0;
    background: #fff;
    font-family: 'Cairo', 'Tajawal', 'Segoe UI', Tahoma, Arial, sans-serif;
    direction: rtl;
    width: ${dims.w}px;
  }
</style>
</head>
<body>${cloned.outerHTML}</body>
</html>`;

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
      return false;
    }
    idoc.open();
    idoc.write(html);
    idoc.close();
    window.setTimeout(() => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } finally {
        window.setTimeout(() => iframe.remove(), 1800);
      }
    }, 280);
    return true;
  };

  const handlePrint = () => {
    if (showingCustomDesign && printCustomDesignIframe()) {
      return;
    }

    document.body.classList.add('printing-receipt-only');
    const cleanup = () => {
      document.body.classList.remove('printing-receipt-only');
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        try {
          window.focus();
          window.print();
        } finally {
          setTimeout(cleanup, 1200);
        }
      });
    });
  };

  const handleWhatsAppShare = async () => {
    const text = isExchange
      ? `*إيصال صيرفة وتبديل عملات - ${resolvedCompanyName}*
رقم السند: ${transaction.code}
نوع العملية: ${isBuyExchange ? 'شراء عملة' : 'بيع عملة'} (${isCreditSettlement ? 'آجل' : 'نقدي'})
المبلغ: ${transaction.amount.toLocaleString('en-US')} ${transaction.currency}
سعر الصرف: ${(transaction.exchangeRate || 0).toLocaleString('en-US')} د.ع
المقابل بالدينار: ${(transaction.targetAmount || 0).toLocaleString('en-US')} د.ع
التاريخ: ${transaction.createdAt}`
      : `*إشعار معاملة مالية - ${resolvedCompanyName}*
رقم الحوالة: ${transaction.code}
المرسل: ${transaction.senderName}
المستلم: ${transaction.receiverName}
المبلغ: ${transaction.amount.toLocaleString('en-US')} ${transaction.currency}
${transaction.otpCode ? `رمز التحقق السري (OTP): ${transaction.otpCode}` : ''}
الحالة: ${transaction.status === 'completed' ? 'تم التسليم' : 'جاهزة للاستلام'}
التاريخ: ${transaction.createdAt}`;

    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        setShareNotice('تم نسخ نص الإيصال بنجاح للمشاركة عبر واتساب.');
      } else {
        setShareNotice('تم تجهيز نص الإيصال للنسخ.');
      }
    } catch {
      setShareNotice('يرجى استخدام زر الطباعة أو مشاركة تفاصيل الإيصال يدوياً.');
    }
    setTimeout(() => setShareNotice(null), 3500);
  };

  const headerTitle = showingCustomDesign && boundTemplate
    ? `${boundTemplate.name} (التصميم المعتمد)`
    : isExchange
    ? `إيصال صيرفة معتمد (${isBuyExchange ? 'شراء عملة' : 'بيع عملة'})`
    : 'إيصال معاملة مالية معتمدة (Voucher)';

  const customDims = boundTemplate
    ? PAPER_DIMENSIONS_PX[boundTemplate.doc.page.paperSize][boundTemplate.doc.page.orientation]
    : null;

  const modalContent = (
    <div
      className="receipt-print-overlay fixed inset-0 z-[9999] flex items-center justify-center p-2 sm:p-4 bg-black/75 backdrop-blur-xs overflow-y-auto animate-in fade-in duration-150"
      dir="rtl"
      onClick={onClose}
    >
      <div
        className={`receipt-print-card fin-window relative w-full ${
          showingCustomDesign ? 'max-w-4xl' : 'max-w-md sm:max-w-lg'
        } overflow-hidden flex flex-col max-h-[92vh] sm:max-h-[90vh] my-auto animate-in zoom-in-95 duration-150 text-[#071115]`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Control Bar (Hidden on print) */}
        <div className="fin-window-header no-print shrink-0 px-4 sm:px-5 py-2.5 sm:py-3 flex flex-wrap items-center justify-between gap-2 text-xs print:hidden z-10">
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-black text-white truncate">{headerTitle}</span>
            {optionKey && boundTemplate && (
              <span className="hidden md:inline-block px-2 py-0.5 rounded-full bg-[#00d2be]/20 border border-[#00d2be]/40 text-[#2ee6d5] text-[10px] font-bold shrink-0">
                مثبت على: {getTemplateOptionLabel(optionKey)}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {boundTemplate && (
              <button
                type="button"
                onClick={() => setUseDefaultLayout((v) => !v)}
                className="h-7 px-2.5 rounded-lg bg-white/10 hover:bg-white/20 text-white border border-white/20 flex items-center gap-1 cursor-pointer text-[11px] font-bold"
                title="التبديل بين تصميمك المخصص والتصميم الافتراضي"
              >
                <LayoutTemplate className="w-3.5 h-3.5 text-[#2ee6d5]" />
                <span>{useDefaultLayout ? 'عرض تصميمي' : 'الافتراضي'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleWhatsAppShare}
              className="fin-btn-emerald flex items-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-lg cursor-pointer text-[11px] sm:text-xs"
              title="مشاركة عبر واتساب"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">مشاركة واتساب</span>
              <span className="sm:hidden">واتساب</span>
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="fin-btn-gold flex items-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-lg cursor-pointer text-[11px] sm:text-xs"
              title="طباعة الإيصال فقط"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>طباعة</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1 sm:p-1.5 rounded-lg text-white/80 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              title="إغلاق (ESC)"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Printable Voucher Body */}
        {showingCustomDesign && boundTemplate && customDims ? (
          <div
            ref={previewContainerRef}
            className="paper-sheet bg-[#cbd5e1] flex-1 overflow-auto p-3 sm:p-4 flex justify-center items-start"
          >
            {shareNotice && (
              <div className="no-print fixed bottom-6 left-1/2 -translate-x-1/2 z-[10000] px-4 py-2 bg-emerald-600 text-white rounded-xl text-xs font-bold shadow-lg flex items-center gap-2 print:hidden">
                <Copy className="w-4 h-4 shrink-0" />
                <span>{shareNotice}</span>
              </div>
            )}
            <div
              style={{
                width: `${Math.round(customDims.w * previewScale)}px`,
                height: `${Math.round(customDims.h * previewScale)}px`,
                position: 'relative',
                flexShrink: 0,
              }}
            >
              <div
                ref={customPaperRef}
                dir="rtl"
                style={{
                  position: 'relative',
                  width: `${customDims.w}px`,
                  height: `${customDims.h}px`,
                  backgroundColor: boundTemplate.doc.page.backgroundColor || '#ffffff',
                  border: boundTemplate.doc.page.showBorderFrame
                    ? `2px solid ${boundTemplate.doc.page.borderFrameColor || '#0f1a21'}`
                    : 'none',
                  boxShadow: '0 8px 28px rgba(15,23,42,0.22)',
                  overflow: 'hidden',
                  transform: `scale(${previewScale})`,
                  transformOrigin: 'top right',
                  fontFamily: "'Cairo', 'Tajawal', 'Segoe UI', Tahoma, Arial, sans-serif",
                }}
              >
                {boundTemplate.doc.elements.map((el) => (
                  <DesignerCanvasElement
                    key={el.id}
                    element={el}
                    mode="preview"
                    isSelected={false}
                    tokenMap={tokenMap}
                    companyLogo={resolvedLogo}
                    onSelect={noop}
                    onStartResize={noop}
                    onCommitInlineText={noop}
                  />
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="paper-sheet bg-white text-slate-900 flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
            {shareNotice && (
              <div className="no-print p-2.5 bg-emerald-50 border border-emerald-300 text-emerald-900 rounded-xl text-xs font-bold flex items-center gap-2 print:hidden">
                <Copy className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{shareNotice}</span>
              </div>
            )}

            {/* Company Seal & Title */}
            <div className="text-center space-y-1.5 pb-3 border-b-2 border-dashed border-slate-300">
              <div className="inline-flex items-center justify-center gap-2.5">
                {resolvedLogo ? (
                  <img
                    src={resolvedLogo}
                    alt={resolvedCompanyName}
                    className="w-10 h-10 rounded-xl object-contain border border-slate-200 bg-white p-0.5 shrink-0"
                  />
                ) : (
                  <div className="w-9 h-9 rounded-xl bg-[#0b1418] border border-[#00d2be] text-[#2ee6d5] flex items-center justify-center font-black text-xs shrink-0">
                    {resolvedCompanyName.slice(0, 2)}
                  </div>
                )}
                <div className="text-right">
                  <h2 className="text-base sm:text-lg font-black text-slate-900 leading-tight">
                    {resolvedCompanyName}
                  </h2>
                  <p className="text-[11px] font-bold text-slate-600">
                    {isExchange
                      ? 'إيصال صيرفة وتبديل عملات'
                      : isJournal
                        ? 'سند قيد يومية مزدوج'
                        : 'إيصال معاملة مالية'}
                  </p>
                </div>
              </div>
              {(resolvedAddress || resolvedPhone) && (
                <p className="text-[11px] text-slate-500 font-medium">
                  {[resolvedAddress, resolvedPhone].filter(Boolean).join(' • ')}
                </p>
              )}
              <div className="pt-1 flex items-center justify-center gap-2 flex-wrap">
                <span className="inline-block px-3 py-0.5 bg-slate-100 text-slate-900 rounded-full font-mono font-black text-xs sm:text-sm border border-slate-300">
                  {isExchange ? `رقم السند: ${transaction.code}` : `MTCN: ${transaction.code}`}
                </span>
                <span className="inline-block px-3 py-0.5 bg-slate-50 text-slate-700 rounded-full font-mono font-bold text-[11px] border border-slate-200">
                  {transaction.createdAt}
                </span>
              </div>
            </div>

            {isExchange ? (
              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-3 bg-slate-50 p-3.5 rounded-xl border border-slate-200">
                  <div>
                    <span className="block text-[10px] font-bold text-slate-500 mb-0.5">نوع العملية:</span>
                    <span className="font-black text-sm text-slate-900">
                      {isBuyExchange ? 'شراء عملة' : 'بيع عملة'} ({isCreditSettlement ? 'آجل' : 'نقدي'})
                    </span>
                  </div>
                  <div>
                    <span className="block text-[10px] font-bold text-slate-500 mb-0.5">
                      {isCreditSettlement ? 'حساب العميل:' : 'الصندوق / الزبون:'}
                    </span>
                    <span className="font-black text-sm text-slate-900">
                      {isCreditSettlement
                        ? transaction.accountName || (isBuyExchange ? transaction.senderName : transaction.receiverName)
                        : transaction.cashBoxName || 'الصندوق الرئيسي'}
                    </span>
                  </div>
                  {!isCreditSettlement && (
                    <div className="col-span-2 pt-2 border-t border-slate-200 flex items-center justify-between">
                      <span className="text-[11px] font-bold text-slate-500">اسم الزبون:</span>
                      <span className="font-black text-slate-900">
                        {isBuyExchange ? transaction.senderName : transaction.receiverName}
                      </span>
                    </div>
                  )}
                </div>

                <div className="border border-slate-300 rounded-xl overflow-hidden">
                  <div className="flex justify-between items-center px-3.5 py-2.5 border-b border-slate-200 bg-white">
                    <span className="font-bold text-slate-600">العملة والمبلغ:</span>
                    <span className="font-mono font-black text-base text-slate-900">
                      {transaction.amount.toLocaleString('en-US')} {getCurrencyNameAr(transaction.currency)}
                    </span>
                  </div>
                  <div className="flex justify-between items-center px-3.5 py-2.5 border-b border-slate-200 bg-slate-50">
                    <span className="font-bold text-slate-600">سعر الصرف المعتمد:</span>
                    <span className="font-mono font-black text-sm text-slate-900">
                      {(transaction.exchangeRate || 0).toLocaleString('en-US')} د.ع / 1 {transaction.currency}
                    </span>
                  </div>
                  <div className="flex justify-between items-center px-3.5 py-3 bg-emerald-50 border-t border-emerald-200">
                    <span className="font-black text-emerald-950 text-xs sm:text-sm">المبلغ المعادل (الإجمالي):</span>
                    <span className="font-mono font-black text-base sm:text-lg text-emerald-900">
                      {(transaction.targetAmount || 0).toLocaleString('en-US')} د.ع
                    </span>
                  </div>
                </div>

                {transaction.notes && (
                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
                    <span className="block text-[10px] font-bold text-slate-500 mb-0.5">التفاصيل والبيان:</span>
                    <p className="text-xs font-bold text-slate-800">{transaction.notes}</p>
                  </div>
                )}

                <div className="flex items-center justify-between text-[11px] text-slate-500 px-1 pt-1">
                  <span>الحالة: <strong className={transaction.status === 'canceled' ? 'text-rose-700' : 'text-emerald-700'}>{transaction.status === 'canceled' ? 'ملغاة' : 'مثبتة ومرحّلة'}</strong></span>
                  <span>المنظم: <strong className="text-slate-800">{transaction.createdBy || '-'}</strong></span>
                </div>

                <div className="grid grid-cols-2 gap-6 pt-6 mt-2 border-t border-dashed border-slate-300 text-center text-[11px] font-bold text-slate-600">
                  <div>
                    <div className="h-8" />
                    <div className="border-t border-slate-400 pt-1">توقيع أمين الصندوق / الشركة</div>
                  </div>
                  <div>
                    <div className="h-8" />
                    <div className="border-t border-slate-400 pt-1">توقيع المستلم / الزبون</div>
                  </div>
                </div>
              </div>
            ) : (
              <>
                {transaction.otpCode && (
                  <div className="bg-slate-50 border-2 border-slate-300 rounded-2xl p-2.5 sm:p-3 text-center space-y-1">
                    <span className="text-[10px] sm:text-[11px] font-bold text-slate-700 flex items-center justify-center gap-1">
                      <KeyRound className="w-3.5 h-3.5" />
                      رمز الاستلام السري الخاص بالمستلم (OTP)
                    </span>
                    <div className="font-mono text-xl sm:text-2xl font-black text-slate-950 tracking-widest">
                      {transaction.otpCode}
                    </div>
                    <span className="text-[9px] sm:text-[10px] text-slate-500 block">
                      صالح لمدة 30 دقيقة • لا تشارك هذا الرمز إلا مع المستلم الشرعي
                    </span>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2.5 sm:gap-3 text-xs bg-slate-50 p-3 sm:p-4 rounded-2xl border border-slate-200">
                  <div className="space-y-1">
                    <span className={`block text-[10px] font-bold ${isJournal ? 'text-emerald-700' : 'text-slate-500'}`}>
                      {isJournal ? 'الطرف الدائن (إليه / له):' : 'بيانات المرسل:'}
                    </span>
                    <div className={`font-black ${isJournal ? 'text-emerald-900' : 'text-slate-900'}`}>
                      {transaction.senderName}
                    </div>
                    <div className="font-mono text-[11px] text-slate-500">{transaction.senderPhone || '-'}</div>
                  </div>

                  <div className="space-y-1">
                    <span className={`block text-[10px] font-bold ${isJournal ? 'text-rose-700' : 'text-slate-500'}`}>
                      {isJournal ? 'الطرف المدين (منه / عليه):' : 'بيانات المستلم:'}
                    </span>
                    <div className={`font-black ${isJournal ? 'text-rose-900' : 'text-slate-900'}`}>
                      {transaction.receiverName}
                    </div>
                    <div className="font-mono text-[11px] text-slate-500">{transaction.receiverPhone || '-'}</div>
                    {transaction.destinationCity && (
                      <div className="text-[10px] font-medium text-slate-600">مدينة الاستلام: {transaction.destinationCity}</div>
                    )}
                    {transaction.agentName && (
                      <div className="text-[10px] font-medium text-slate-800 mt-1 pt-1 border-t border-slate-200">
                        <div className="font-bold">الوكيل المسلم: {transaction.agentName}</div>
                        {(transaction.agentAddress || transaction.agentPhone) && (
                          <div className="text-[9px] text-slate-500">
                            {[transaction.agentAddress, transaction.agentPhone].filter(Boolean).join(' • ')}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                <div className="space-y-1.5 sm:space-y-2 text-xs">
                  <div className="flex justify-between py-1 sm:py-1.5 border-b border-slate-100">
                    <span className="text-slate-500">نوع الحركة:</span>
                    <span className="font-bold text-slate-800">{transaction.titleAr}</span>
                  </div>

                  {transaction.transferSettlementType && (
                    <div className="flex justify-between py-1 sm:py-1.5 border-b border-slate-100 items-center">
                      <span className="text-slate-500">طريقة التسوية والقيد:</span>
                      <span className={`px-2 py-0.5 rounded-md font-bold text-[10px] sm:text-[11px] ${
                        transaction.transferSettlementType === 'cash'
                          ? 'bg-emerald-100 text-emerald-900'
                          : 'bg-slate-200 text-slate-900'
                      }`}>
                        {isJournal
                          ? 'قيد يومية مزدوج متزن ومرحل للحسابات'
                          : transaction.transferSettlementType === 'cash'
                            ? `نقدية • مسجلة على ${transaction.cashBoxName || 'الصندوق الرئيسي'}`
                            : `آجلة • مقيدة على حساب العميل (${transaction.accountName || transaction.senderName})`}
                      </span>
                    </div>
                  )}

                  <div className="flex justify-between py-1 sm:py-1.5 border-b border-slate-100">
                    <span className="text-slate-500">
                      {isJournal ? 'مبلغ القيد المزدوج:' : 'مبلغ الحركة:'}
                    </span>
                    <span className="font-mono font-bold text-xs sm:text-sm text-slate-900">
                      {transaction.amount.toLocaleString('en-US')} {transaction.currency}
                    </span>
                  </div>

                  {transaction.exchangeRate && transaction.currency === 'USD' && transaction.settlementCurrency === 'IQD' && (
                    <div className="flex justify-between py-1 sm:py-1.5 border-b border-slate-100 text-slate-800">
                      <span className="font-medium">السعر الفعلي المعتمد:</span>
                      <span className="font-mono font-bold text-xs">
                        {transaction.exchangeRate.toLocaleString('en-US')} د.ع / $
                      </span>
                    </div>
                  )}

                  {transaction.targetAmount && transaction.targetCurrency !== transaction.currency && (
                    <div className="flex justify-between py-1 sm:py-1.5 border-b border-slate-100 text-emerald-800">
                      <span>المعادل المستلم:</span>
                      <span className="font-mono font-bold text-xs sm:text-sm">
                        {transaction.targetAmount.toLocaleString('en-US')} {transaction.targetCurrency}
                      </span>
                    </div>
                  )}

                  <div className="flex justify-between py-1 sm:py-1.5 border-b border-slate-100">
                    <span className="text-slate-500">رسوم العمولة:</span>
                    <span className="font-mono text-slate-700">
                      {transaction.fee.toLocaleString('en-US')} {transaction.currency}
                      {transaction.commissionType === 'on_us' && ' (علينا - مخصومة)'}
                      {transaction.commissionType === 'collected' && ' (محصلة من الزبون)'}
                      {transaction.commissionType === 'none' && ' (بدون عمولة)'}
                    </span>
                  </div>

                  <div className="flex justify-between py-1.5 sm:py-2 border-b-2 border-slate-300 font-bold text-xs sm:text-sm bg-emerald-50/60 px-2 rounded-lg">
                    <span className="text-emerald-950">
                      {transaction.settlementCurrency === 'IQD' && transaction.currency === 'USD'
                        ? 'المطلوب قبضه / قيده بالدينار:'
                        : 'الإجمالي الصافي:'}
                    </span>
                    <span className="font-mono text-emerald-900">
                      {transaction.settlementAmount
                        ? `${transaction.settlementAmount.toLocaleString('en-US')} ${transaction.settlementCurrency === 'IQD' ? 'د.ع' : transaction.currency}`
                        : `${(transaction.amount + (transaction.commissionType === 'collected' ? transaction.fee : transaction.commissionType === 'on_us' ? -transaction.fee : 0)).toLocaleString('en-US')} ${transaction.currency}`}
                    </span>
                  </div>

                  {transaction.status === 'completed' && transaction.type === 'transfer_outgoing' && (
                    <div className="flex justify-between py-1 sm:py-1.5 border-b border-slate-100 text-slate-800 bg-slate-100 px-2 rounded-lg text-[11px] sm:text-xs">
                      <span className="font-bold">حالة التسليم والصرف:</span>
                      <span className="font-bold">
                        {transaction.payoutMethod === 'agent_account'
                          ? `مسلمة • مقيدة على (${transaction.payoutAccountName || 'حساب الوكيل'})`
                          : 'مسلمة • نقداً من الصندوق'}
                      </span>
                    </div>
                  )}

                  {transaction.completedAt && transaction.completedAt !== transaction.createdAt && (
                    <div className="flex justify-between py-1 text-slate-500 text-[10px] sm:text-[11px]">
                      <span>تاريخ التسليم / الإتمام:</span>
                      <span className="font-mono font-bold">{transaction.completedAt}</span>
                    </div>
                  )}

                  <div className="flex justify-between py-1 text-slate-500 text-[10px] sm:text-[11px]">
                    <span>تاريخ القيد والتوثيق:</span>
                    <span className="font-mono font-bold">{transaction.createdAt}</span>
                  </div>
                </div>
              </>
            )}

            {/* Footer Barcode & Terms */}
            <div className="pt-2.5 border-t border-dashed border-slate-300 flex items-center justify-between text-[10px] text-slate-500">
              <div className="space-y-0.5">
                <div>إيصال إلكتروني صادر عبر {resolvedCompanyName}</div>
                <div>{isExchange ? 'يرجى التأكد من المبلغ وسعر الصرف قبل المغادرة' : 'يجب إبراز الهوية الشخصية الأصلية عند الاستلام'}</div>
              </div>
              <div className="flex flex-col items-center gap-1 font-mono font-bold text-slate-700">
                <QrCode className="w-7 h-7 sm:w-8 sm:h-8 text-slate-900" />
                <span>VERIFIED</span>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
};
