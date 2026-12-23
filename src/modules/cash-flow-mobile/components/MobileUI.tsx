import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  ArrowRight,
  Banknote,
  BookOpen,
  Check,
  ChevronDown,
  ClipboardList,
  Globe,
  Inbox,
  Printer,
  RefreshCw,
  Send,
  Share2,
  X,
} from 'lucide-react';
import { CFThemePalette } from '../theme';
import {
  CURRENCIES,
  Transaction,
  TransactionStatus,
  formatCurrency,
  formatShortDate,
  getCurrencyCountryCode,
  getFlagUrl,
  getTransactionStatusName,
  getTransactionTypeName,
} from '../types';
import { CFAppSettings } from '../store';

export const CountryFlag: React.FC<{ code: string; size?: number }> = ({ code, size = 20 }) => {
  const cc = getCurrencyCountryCode(code);
  if (!cc) {
    return (
      <span className="inline-flex items-center justify-center rounded-sm bg-black/20 text-[10px] font-bold px-1">
        {code.slice(0, 2)}
      </span>
    );
  }
  return (
    <img
      src={getFlagUrl(cc, 40)}
      alt={code}
      width={size}
      height={Math.round(size * 0.72)}
      className="inline-block rounded-[3px] object-cover shrink-0 shadow-sm"
      loading="lazy"
    />
  );
};

export const StatusBadge: React.FC<{ status: TransactionStatus; theme: CFThemePalette }> = ({
  status,
  theme,
}) => {
  const color =
    status === 'completed'
      ? theme.success
      : status === 'cancelled'
        ? theme.error
        : theme.warning;
  return (
    <span
      className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap"
      style={{
        color,
        backgroundColor: `${color}22`,
        border: `1px solid ${color}44`,
      }}
    >
      {getTransactionStatusName(status)}
    </span>
  );
};

export const CFHeaderBar: React.FC<{
  title: string;
  subtitle?: string;
  theme: CFThemePalette;
  onBack?: () => void;
  rightSlot?: React.ReactNode;
}> = ({ title, subtitle, theme, onBack, rightSlot }) => (
  <div
    className="sticky top-0 z-20 px-4 py-3 flex items-center justify-between gap-2 backdrop-blur-md border-b shrink-0"
    style={{
      background: theme.isDark ? 'rgba(0, 38, 32, 0.85)' : 'rgba(255, 255, 255, 0.88)',
      borderColor: theme.border,
    }}
  >
    <div className="flex items-center gap-2.5 min-w-0">
      {onBack && (
        <button
          type="button"
          onClick={onBack}
          className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 active:scale-95 transition"
          style={{ backgroundColor: `${theme.primary}20`, color: theme.primary }}
          aria-label="رجوع"
        >
          <ArrowRight className="w-5 h-5" />
        </button>
      )}
      <div className="min-w-0">
        <div className="text-[15px] font-extrabold truncate leading-tight" style={{ color: theme.text }}>
          {title}
        </div>
        {subtitle && (
          <div className="text-[11px] truncate" style={{ color: theme.textSecondary }}>
            {subtitle}
          </div>
        )}
      </div>
    </div>
    {rightSlot && <div className="flex items-center gap-1.5 shrink-0">{rightSlot}</div>}
  </div>
);

export const CFCard: React.FC<{
  theme: CFThemePalette;
  className?: string;
  onClick?: () => void;
  gradient?: boolean;
  children: React.ReactNode;
}> = ({ theme, className = '', onClick, gradient = false, children }) => (
  <div
    onClick={onClick}
    className={`rounded-2xl border p-3.5 transition ${onClick ? 'cursor-pointer active:scale-[0.99]' : ''} ${className}`}
    style={{
      background: gradient ? theme.cardGradient : theme.surface,
      borderColor: theme.border,
    }}
  >
    {children}
  </div>
);

export const CFEmptyState: React.FC<{
  theme: CFThemePalette;
  title: string;
  subtitle?: string;
  actionLabel?: string;
  onAction?: () => void;
}> = ({ theme, title, subtitle, actionLabel, onAction }) => (
  <div className="flex flex-col items-center justify-center text-center py-10 px-6">
    <div
      className="w-14 h-14 rounded-2xl flex items-center justify-center mb-3"
      style={{ backgroundColor: `${theme.primary}20`, color: theme.primary }}
    >
      <Inbox className="w-7 h-7" />
    </div>
    <div className="text-sm font-bold mb-1" style={{ color: theme.text }}>
      {title}
    </div>
    {subtitle && (
      <div className="text-xs mb-4 max-w-[240px]" style={{ color: theme.textSecondary }}>
        {subtitle}
      </div>
    )}
    {actionLabel && onAction && (
      <button
        type="button"
        onClick={onAction}
        className="px-4 py-2 rounded-xl text-xs font-bold text-white active:scale-95 transition"
        style={{ background: theme.headerGradient }}
      >
        {actionLabel}
      </button>
    )}
  </div>
);

export const CFDropdownSelect: React.FC<{
  label?: string;
  value: string;
  options: Array<{ value: string; label: string }>;
  theme: CFThemePalette;
  onChange: (value: string) => void;
}> = ({ label, value, options, theme, onChange }) => {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [open]);

  const selected = options.find((o) => o.value === value) || options[0];

  return (
    <div className={`relative ${open ? 'z-40' : 'z-10'}`} ref={ref}>
      {label && (
        <div className="text-[11px] font-bold mb-1" style={{ color: theme.textSecondary }}>
          {label}
        </div>
      )}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        className="w-full rounded-xl border px-3 py-2.5 text-xs font-extrabold flex items-center justify-between gap-2 transition active:scale-[0.99]"
        style={{ backgroundColor: theme.inputBg, borderColor: open ? theme.primary : theme.border, color: theme.text }}
      >
        <span className="truncate">{selected?.label || 'اختر'}</span>
        <ChevronDown
          className={`w-4 h-4 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`}
          style={{ color: theme.primary }}
        />
      </button>
      {open && (
        <div
          role="listbox"
          className="absolute inset-x-0 mt-1.5 rounded-2xl border shadow-2xl p-1.5 space-y-0.5 max-h-56 overflow-y-auto z-50"
          style={{ backgroundColor: theme.surfaceElevated, borderColor: theme.border }}
        >
          {options.map((opt) => {
            const active = opt.value === value;
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={active}
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-bold transition"
                style={{
                  backgroundColor: active ? `${theme.primary}22` : 'transparent',
                  color: active ? theme.primary : theme.text,
                }}
              >
                <span className="truncate">{opt.label}</span>
                {active && <Check className="w-3.5 h-3.5 shrink-0" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

export const CurrencyPickerBar: React.FC<{
  label?: string;
  value: string;
  activeCurrencies: string[];
  theme: CFThemePalette;
  onChange: (code: string) => void;
}> = ({ label, value, activeCurrencies, theme, onChange }) => {
  const list = activeCurrencies.length > 0 ? activeCurrencies : ['IQD', 'USD', 'EUR'];
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [open]);

  const currentMeta = CURRENCIES.find((c) => c.code === value);

  return (
    <div className={`relative ${open ? 'z-40' : 'z-10'}`} ref={ref}>
      {label && (
        <div className="text-[11px] font-bold mb-1" style={{ color: theme.textSecondary }}>
          {label}
        </div>
      )}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        className="w-full rounded-xl border px-2.5 py-2.5 text-xs font-extrabold flex items-center justify-between gap-1.5 transition active:scale-[0.99]"
        style={{ backgroundColor: theme.inputBg, borderColor: open ? theme.primary : theme.border, color: theme.text }}
      >
        <span className="flex items-center gap-1.5 min-w-0">
          <CountryFlag code={value} size={18} />
          <span className="whitespace-nowrap">{currentMeta?.name || value}</span>
          <span className="text-[10px] font-mono opacity-75 shrink-0">{value}</span>
        </span>
        <ChevronDown
          className={`w-4 h-4 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`}
          style={{ color: theme.primary }}
        />
      </button>
      {open && (
        <div
          role="listbox"
          className="absolute inset-x-0 mt-1.5 rounded-2xl border shadow-2xl p-1.5 space-y-0.5 max-h-56 overflow-y-auto z-50"
          style={{ backgroundColor: theme.surfaceElevated, borderColor: theme.border }}
        >
          {list.map((code) => {
            const meta = CURRENCIES.find((c) => c.code === code);
            const active = value === code;
            return (
              <button
                key={code}
                type="button"
                role="option"
                aria-selected={active}
                onClick={() => {
                  onChange(code);
                  setOpen(false);
                }}
                className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-bold transition"
                style={{
                  backgroundColor: active ? `${theme.primary}22` : 'transparent',
                  color: active ? theme.primary : theme.text,
                }}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <CountryFlag code={code} size={16} />
                  <span className="truncate">{meta?.name || code}</span>
                </span>
                <span className="flex items-center gap-1.5 shrink-0">
                  <span className="text-[10px] font-mono opacity-75">{code}</span>
                  {active && <Check className="w-3.5 h-3.5" />}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

export const CFTransactionCard: React.FC<{
  tx: Transaction;
  theme: CFThemePalette;
  onClick?: () => void;
}> = ({ tx, theme, onClick }) => {
  const Icon =
    tx.type === 'transfer' || tx.type === 'outgoing_transfer'
      ? Send
      : tx.type === 'bank_deposit'
        ? Banknote
        : tx.type === 'currency_exchange' || tx.type === 'exchange'
          ? RefreshCw
          : tx.type === 'journal_entry'
            ? BookOpen
            : tx.type === 'accounting_entry'
              ? ClipboardList
              : tx.type === 'network_incoming' || tx.type === 'network_outgoing'
                ? Globe
                : ArrowLeftRight;

  const isPositive = tx.type === 'receipt' || tx.type === 'transfer' || tx.type === 'network_incoming';
  const amountColor = isPositive ? theme.success : tx.type === 'payment' ? theme.error : theme.primary;
  const title =
    tx.beneficiaryName || tx.senderName || tx.accountName || tx.toAccountName || tx.recipient || getTransactionTypeName(tx.type);

  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full text-right rounded-2xl border p-3 flex items-center gap-3 active:scale-[0.99] transition"
      style={{ backgroundColor: theme.surface, borderColor: theme.border }}
    >
      <div
        className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
        style={{ backgroundColor: `${amountColor}22`, color: amountColor }}
      >
        <Icon className="w-5 h-5" />
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between gap-2">
          <div className="text-xs font-extrabold truncate" style={{ color: theme.text }}>
            {title}
          </div>
          <div className="text-xs font-extrabold whitespace-nowrap tabular-nums" style={{ color: amountColor }}>
            {formatCurrency(tx.amount, tx.currency)}
          </div>
        </div>
        <div className="flex items-center justify-between gap-2 mt-1">
          <div className="text-[10px] truncate" style={{ color: theme.textSecondary }}>
            {getTransactionTypeName(tx.type)} • {formatShortDate(tx.createdAt)}
          </div>
          <StatusBadge status={tx.status} theme={theme} />
        </div>
      </div>
    </button>
  );
};

export const CFConfirmDialog: React.FC<{
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  theme: CFThemePalette;
  onConfirm: () => void;
  onCancel: () => void;
}> = ({ open, title, message, confirmLabel = 'تأكيد', danger = false, theme, onConfirm, onCancel }) => {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[100] bg-black/65 backdrop-blur-sm flex items-center justify-center p-4">
      <div
        className="w-full max-w-xs rounded-2xl border p-5 shadow-2xl"
        style={{ backgroundColor: theme.surfaceElevated, borderColor: theme.border }}
      >
        <h3 className="text-sm font-extrabold mb-2" style={{ color: theme.text }}>
          {title}
        </h3>
        <p className="text-xs leading-relaxed mb-5" style={{ color: theme.textSecondary }}>
          {message}
        </p>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="flex-1 py-2.5 rounded-xl text-xs font-bold border"
            style={{ color: theme.text, borderColor: theme.border, backgroundColor: theme.inputBg }}
          >
            إلغاء
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="flex-1 py-2.5 rounded-xl text-xs font-bold text-white"
            style={{ backgroundColor: danger ? theme.error : theme.primary }}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};

export const CFReceiptModal: React.FC<{
  tx: Transaction | null;
  settings: CFAppSettings;
  theme: CFThemePalette;
  onClose: () => void;
}> = ({ tx, settings, theme, onClose }) => {
  if (!tx) return null;

  const printReceipt = () => {
    const html = `
      <!doctype html>
      <html lang="ar" dir="rtl">
        <head>
          <meta charset="utf-8" />
          <title>إيصال - ${getTransactionTypeName(tx.type)}</title>
          <style>
            body { font-family: 'Cairo', Tahoma, Arial, sans-serif; padding: 24px; color: #0f172a; }
            .box { max-width: 380px; margin: 0 auto; border: 2px solid #00896F; border-radius: 14px; padding: 18px; }
            .hdr { text-align: center; border-bottom: 1px dashed #94a3b8; padding-bottom: 12px; margin-bottom: 12px; }
            .hdr h2 { margin: 0; color: #007A65; font-size: 18px; }
            .hdr p { margin: 3px 0; font-size: 12px; color: #475569; }
            .amt { text-align: center; font-size: 22px; font-weight: 800; color: #007A65; background: #ecfdf5; padding: 10px; border-radius: 10px; margin: 12px 0; }
            .row { display: flex; justify-content: space-between; font-size: 13px; padding: 6px 0; border-bottom: 1px solid #e2e8f0; }
            .row b { color: #334155; }
            .ftr { text-align: center; font-size: 11px; color: #64748b; margin-top: 14px; }
          </style>
        </head>
        <body>
          <div class="box">
            <div class="hdr">
              <h2>${settings.company.name || 'مكتب الصيرفة والحوالات'}</h2>
              ${settings.company.address ? `<p>${settings.company.address}</p>` : ''}
              ${settings.company.phone ? `<p>${settings.company.phone}</p>` : ''}
              <p><b>${getTransactionTypeName(tx.type)}</b></p>
            </div>
            <div class="amt">${formatCurrency(tx.amount, tx.currency)}</div>
            ${tx.transferNumber ? `<div class="row"><b>رقم الحوالة:</b><span>${tx.transferNumber}</span></div>` : ''}
            ${tx.senderName ? `<div class="row"><b>المرسل:</b><span>${tx.senderName}</span></div>` : ''}
            ${tx.beneficiaryName ? `<div class="row"><b>المستفيد:</b><span>${tx.beneficiaryName}</span></div>` : ''}
            ${tx.accountName ? `<div class="row"><b>الحساب:</b><span>${tx.accountName}</span></div>` : ''}
            ${tx.toAccountName ? `<div class="row"><b>إلى حساب:</b><span>${tx.toAccountName}</span></div>` : ''}
            ${tx.receivingCity ? `<div class="row"><b>المدينة:</b><span>${tx.receivingCity}</span></div>` : ''}
            ${tx.toAmount && tx.toCurrency ? `<div class="row"><b>المقابل:</b><span>${formatCurrency(tx.toAmount, tx.toCurrency)}</span></div>` : ''}
            ${tx.exchangeRate ? `<div class="row"><b>سعر الصرف:</b><span>${tx.exchangeRate}</span></div>` : ''}
            ${tx.commissionAmount ? `<div class="row"><b>العمولة:</b><span>${formatCurrency(tx.commissionAmount, tx.currency)}</span></div>` : ''}
            <div class="row"><b>الحالة:</b><span>${getTransactionStatusName(tx.status)}</span></div>
            <div class="row"><b>التاريخ:</b><span>${formatShortDate(tx.createdAt)}</span></div>
            ${tx.notes ? `<div class="row"><b>ملاحظات:</b><span>${tx.notes}</span></div>` : ''}
            <div class="ftr">تم الإصدار من تطبيق الموبايل (Cash-Flow)</div>
          </div>
          <script>window.onload = () => { window.print(); };</script>
        </body>
      </html>`;
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);
    iframe.contentDocument?.open();
    iframe.contentDocument?.write(html);
    iframe.contentDocument?.close();
    setTimeout(() => iframe.remove(), 4000);
  };

  const shareText = async () => {
    const lines = [
      settings.company.name || 'مكتب الصيرفة والحوالات',
      settings.company.phone ? `هاتف: ${settings.company.phone}` : '',
      `العملية: ${getTransactionTypeName(tx.type)}`,
      `المبلغ: ${formatCurrency(tx.amount, tx.currency)}`,
      tx.transferNumber ? `رقم الحوالة: ${tx.transferNumber}` : '',
      tx.senderName ? `المرسل: ${tx.senderName}` : '',
      tx.beneficiaryName ? `المستفيد: ${tx.beneficiaryName}` : '',
      tx.receivingCity ? `المدينة: ${tx.receivingCity}` : '',
      tx.notes ? `ملاحظات: ${tx.notes}` : '',
      `التاريخ: ${formatShortDate(tx.createdAt)}`,
    ]
      .filter(Boolean)
      .join('\n');
    try {
      if (navigator.share) await navigator.share({ title: 'إيصال معاملة', text: lines });
      else await navigator.clipboard.writeText(lines);
    } catch {
      // cancelled
    }
  };

  return (
    <div className="fixed inset-0 z-[100] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div
        className="w-full max-w-sm rounded-3xl border overflow-hidden shadow-2xl"
        style={{ backgroundColor: theme.surfaceElevated, borderColor: theme.border }}
      >
        <div
          className="px-4 py-3 flex items-center justify-between text-white"
          style={{ background: theme.headerGradient }}
        >
          <span className="text-sm font-extrabold">إيصال {getTransactionTypeName(tx.type)}</span>
          <button type="button" onClick={onClose} className="p-1 rounded-lg bg-white/15">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-4 space-y-2 text-xs">
          <div className="text-center pb-2 border-b" style={{ borderColor: theme.border }}>
            <div className="text-base font-extrabold" style={{ color: theme.text }}>
              {settings.company.name || 'مكتب الصيرفة والحوالات'}
            </div>
            {settings.company.address && (
              <div style={{ color: theme.textSecondary }}>{settings.company.address}</div>
            )}
            {settings.company.phone && (
              <div dir="ltr" style={{ color: theme.textSecondary }}>
                {settings.company.phone}
              </div>
            )}
          </div>
          <div
            className="text-center py-3 rounded-2xl font-extrabold text-xl"
            style={{ backgroundColor: `${theme.primary}20`, color: theme.primary }}
          >
            {formatCurrency(tx.amount, tx.currency)}
          </div>
          {[
            ['رقم الحوالة', tx.transferNumber],
            ['المرسل', tx.senderName],
            ['المستفيد', tx.beneficiaryName],
            ['الحساب', tx.accountName],
            ['إلى حساب', tx.toAccountName],
            ['المدينة', tx.receivingCity],
            ['المقابل', tx.toAmount && tx.toCurrency ? formatCurrency(tx.toAmount, tx.toCurrency) : undefined],
            ['سعر الصرف', tx.exchangeRate ? String(tx.exchangeRate) : undefined],
            ['العمولة', tx.commissionAmount ? formatCurrency(tx.commissionAmount, tx.currency) : undefined],
            ['الحالة', getTransactionStatusName(tx.status)],
            ['التاريخ', formatShortDate(tx.createdAt)],
            ['ملاحظات', tx.notes],
          ]
            .filter(([, v]) => Boolean(v))
            .map(([k, v]) => (
              <div
                key={String(k)}
                className="flex items-center justify-between py-1.5 border-b"
                style={{ borderColor: `${theme.border}80` }}
              >
                <span style={{ color: theme.textSecondary }}>{k}</span>
                <span className="font-bold text-left max-w-[65%] truncate" style={{ color: theme.text }}>
                  {v}
                </span>
              </div>
            ))}
          <div className="flex gap-2 pt-3">
            <button
              type="button"
              onClick={printReceipt}
              className="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-xl font-bold text-white"
              style={{ background: theme.headerGradient }}
            >
              <Printer className="w-4 h-4" />
              طباعة
            </button>
            <button
              type="button"
              onClick={() => void shareText()}
              className="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-xl font-bold border"
              style={{ color: theme.text, borderColor: theme.border, backgroundColor: theme.inputBg }}
            >
              <Share2 className="w-4 h-4" />
              مشاركة / نسخ
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
