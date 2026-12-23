import React, { useState, useMemo, useEffect } from 'react';
import { 
  X, 
  Calendar, 
  ChevronDown, 
  Printer, 
  Search, 
  ArrowRightLeft,
  CheckCircle2,
  AlertCircle,
  Building2,
  Save,
  FilePlus2,
  FileDown,
  ArrowLeftRight,
  Wallet,
  Landmark,
  ShieldCheck,
  Check
} from 'lucide-react';
import { AccountItem, TransactionRecord, CurrencyRate } from '../../../types';
import { exportElementToPdf } from '../../../utils/pdfExport';
import { formatAmountWithCommas, parseFormattedNumber } from '../../../../../utils/numberFormat';
import { getLocalTodayIso, buildEntryTimestamp } from '../../../utils/entryDate';

export interface WebFundTransferScreenProps {
  isOpen?: boolean;
  isEmbedded?: boolean;
  onClose?: () => void;
  accounts: AccountItem[];
  transactions: TransactionRecord[];
  currencies: CurrencyRate[];
  onCreateTransaction: (tx: TransactionRecord) => void;
  systemUser?: string;
  companyName?: string;
  onOpenReceipt?: (tx: TransactionRecord) => void;
}

export const WebFundTransferScreen: React.FC<WebFundTransferScreenProps> = ({
  isOpen = true,
  isEmbedded = false,
  onClose,
  accounts,
  transactions,
  currencies,
  onCreateTransaction,
  systemUser = 'المدير العام',
  companyName = '',
  onOpenReceipt,
}) => {
  // تصفية كافة الصناديق والخزائن والبنوك
  const availableAccounts = useMemo(() => {
    const list = accounts.filter(a => {
      const isBox = a.type === 'cash_box' || (a as any).systemType === 'cash_box' || a.name.includes('صندوق') || a.id === 'sys_cash_box';
      const isVault = a.type === 'vault' || (a as any).systemType === 'vault' || a.name.includes('خزنة') || a.id === 'sys_vault';
      const isBank = a.type === 'bank' || a.name.includes('مصرف') || a.name.includes('بنك');
      return isBox || isVault || isBank;
    });
    if (list.length === 0) return accounts;
    return list;
  }, [accounts]);

  // التبويب النشط: "مناقلة جديدة" أو "الحركات المرسلة"
  const [activeTab, setActiveTab] = useState<'new_transfer' | 'history'>('new_transfer');

  // حقول رأس المناقلة (الصف الأول)
  const [fromBranch, setFromBranch] = useState<string>(companyName || 'الفرع الرئيسي');
  const [fromAccountId, setFromAccountId] = useState<string>('');

  const [toBranch, setToBranch] = useState<string>(companyName || 'الفرع الرئيسي');
  const [toAccountId, setToAccountId] = useState<string>('');

  // حقول الصف الثاني
  const [transferNumber, setTransferNumber] = useState<string>(() => `${Date.now().toString().slice(-4)}`);
  const [transferDate, setTransferDate] = useState<string>(() => getLocalTodayIso());
  const [currencyNumber] = useState<string>('0');
  const [transferStatus] = useState<string>('جاهزة');

  // حقل البيان (الصف الثالث)
  const [notes, setNotes] = useState<string>('');

  // جدول المبالغ المنقولة
  const [iqdTransferAmount, setIqdTransferAmount] = useState<string>('');
  const [usdTransferAmount, setUsdTransferAmount] = useState<string>('');

  // حالة الرسائل والتنبيهات
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastCreatedTx, setLastCreatedTx] = useState<TransactionRecord | null>(null);
  const [isVoucherModalOpen, setIsVoucherModalOpen] = useState<boolean>(false);
  const [voucherTx, setVoucherTx] = useState<TransactionRecord | null>(null);
  const [isExportingPdf, setIsExportingPdf] = useState<boolean>(false);

  // تصفية سجل الحركات السابقة
  const [historySearch, setHistorySearch] = useState<string>('');

  // تعيين القيم الابتدائية للصناديق بموجب القواعد المحاسبية في AGENTS.md:
  // الطرف الدائن 🟢 (المرسل / خروج النقدية): الصندوق النقدي (Cash Box)
  // الطرف المدين 🔴 (المستلم / استلام النقدية): الخزنة المركزية (Vault)
  useEffect(() => {
    if (availableAccounts.length === 0) return;

    if (!fromAccountId) {
      // تفضيل الصندوق كمرسل دائن 🟢
      const box = availableAccounts.find(a => 
        a.type === 'cash_box' || (a as any).systemType === 'cash_box' || a.name.includes('صندوق') || a.id === 'sys_cash_box'
      );
      setFromAccountId(box ? box.id : availableAccounts[0].id);
    }
  }, [availableAccounts, fromAccountId]);

  useEffect(() => {
    if (availableAccounts.length === 0) return;

    if (!toAccountId || toAccountId === fromAccountId) {
      // تفضيل الخزنة كمستلم مدين 🔴
      const vault = availableAccounts.find(a => 
        a.id !== fromAccountId && (a.type === 'vault' || (a as any).systemType === 'vault' || a.name.includes('خزنة') || a.id === 'sys_vault')
      );
      if (vault) {
        setToAccountId(vault.id);
      } else {
        const other = availableAccounts.find(a => a.id !== fromAccountId);
        if (other) setToAccountId(other.id);
      }
    }
  }, [availableAccounts, toAccountId, fromAccountId]);

  // الحساب المسلّم (منه - دائن 🟢)
  const fromAccount = useMemo(() => {
    return accounts.find(a => a.id === fromAccountId);
  }, [accounts, fromAccountId]);

  // الحساب المستلم (إليه - مدين 🔴)
  const toAccount = useMemo(() => {
    return accounts.find(a => a.id === toAccountId);
  }, [accounts, toAccountId]);

  // الأرصدة الحالية للصندوق المرسل منه
  const currentIqdBalance = Number(fromAccount?.balanceIQD) || 0;
  const currentUsdBalance = Number(fromAccount?.balanceUSD) || 0;

  // الأرصدة الحالية للصندوق/الخزنة المستلمة
  const toIqdBalance = Number(toAccount?.balanceIQD) || 0;
  const toUsdBalance = Number(toAccount?.balanceUSD) || 0;

  // تبديل طرفي المناقلة بنقرة واحدة
  const handleSwapAccounts = () => {
    if (!fromAccountId || !toAccountId) return;
    const prevFrom = fromAccountId;
    const prevTo = toAccountId;
    setFromAccountId(prevTo);
    setToAccountId(prevFrom);
  };

  // تنظيف وتحويل الأرقام العربية إلى إنجليزية
  const cleanNumberInput = (val: string) => {
    const englishDigits = val.replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d).toString());
    return englishDigits.replace(/[^0-9.]/g, '');
  };

  // التحقق من الحفظ والترحيل
  const handleSaveTransfer = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setErrorMsg(null);

    if (!fromAccount) {
      setErrorMsg('يرجى اختيار الصندوق المرسل منه (دائن 🟢)');
      return;
    }
    if (!toAccount) {
      setErrorMsg('يرجى اختيار الصندوق أو الخزنة المستلمة (مدين 🔴)');
      return;
    }
    if (fromAccount.id === toAccount.id) {
      setErrorMsg('لا يمكن التحويل لنفس الصندوق! يرجى اختيار صندوق مستلم مختلف.');
      return;
    }

    const numIQD = parseFormattedNumber(iqdTransferAmount);
    const numUSD = parseFormattedNumber(usdTransferAmount);

    if (numIQD <= 0 && numUSD <= 0) {
      setErrorMsg('يرجى كتابة مبلغ أكبر من الصفر في حقل المبلغ المنقول للدينار أو الدولار');
      return;
    }

    const createdTxs: TransactionRecord[] = [];
    const cleanDate = buildEntryTimestamp(transferDate, undefined, true);

    // قاعدة النظام المحاسبية المعتمدة في AGENTS.md:
    // الطرف الدائن 🟢 (Credit - خروج نقدية): الصندوق المرسل منه (fromAccount)
    // الطرف المدين 🔴 (Debit - استلام نقدية): الصندوق/الخزنة المستلمة (toAccount)
    if (numIQD > 0) {
      const txIqd: TransactionRecord = {
        id: `tx-fund-iqd-${Date.now()}`,
        code: `TR-${transferNumber}-IQD`,
        type: 'journal',
        titleAr: `قيد مناقلة نقدية بالدينار (${fromAccount.name} ◄ ${toAccount.name})`,
        senderName: fromAccount.name, // دائن 🟢
        receiverName: toAccount.name, // مدين 🔴
        cashBoxId: fromAccount.id,    // الطرف الدائن (المرسل)
        accountId: toAccount.id,      // الطرف المدين (المستلم)
        accountName: toAccount.name,
        amount: numIQD,
        currency: 'IQD',
        fee: 0,
        commissionType: 'none',
        transferSettlementType: 'credit',
        settlementCurrency: 'IQD',
        settlementAmount: numIQD,
        status: 'completed',
        createdBy: systemUser,
        notes: notes.trim() || `مناقلة نقدية بالدينار من ${fromAccount.name} إلى ${toAccount.name}`,
        createdAt: cleanDate,
        completedAt: cleanDate,
      };
      onCreateTransaction(txIqd);
      createdTxs.push(txIqd);
    }

    if (numUSD > 0) {
      const txUsd: TransactionRecord = {
        id: `tx-fund-usd-${Date.now() + 1}`,
        code: `TR-${transferNumber}-USD`,
        type: 'journal',
        titleAr: `قيد مناقلة نقدية بالدولار (${fromAccount.name} ◄ ${toAccount.name})`,
        senderName: fromAccount.name, // دائن 🟢
        receiverName: toAccount.name, // مدين 🔴
        cashBoxId: fromAccount.id,    // الطرف الدائن (المرسل)
        accountId: toAccount.id,      // الطرف المدين (المستلم)
        accountName: toAccount.name,
        amount: numUSD,
        currency: 'USD',
        fee: 0,
        commissionType: 'none',
        transferSettlementType: 'credit',
        settlementCurrency: 'USD',
        settlementAmount: numUSD,
        status: 'completed',
        createdBy: systemUser,
        notes: notes.trim() || `مناقلة نقدية بالدولار من ${fromAccount.name} إلى ${toAccount.name}`,
        createdAt: cleanDate,
        completedAt: cleanDate,
      };
      onCreateTransaction(txUsd);
      createdTxs.push(txUsd);
    }

    if (createdTxs.length > 0) {
      const mainTx = createdTxs[0];
      setLastCreatedTx(mainTx);
      setVoucherTx(mainTx);
      setSuccessMsg(`تم حفظ وترحيل سند المناقلة رقم (${transferNumber}) بنجاح! تم تحديث رصيد (${fromAccount.name}) ورصيد (${toAccount.name}) فورياً.`);
      setIqdTransferAmount('');
      setUsdTransferAmount('');
      setNotes('');
      setTransferNumber(`${Date.now().toString().slice(-4)}`);

      setTimeout(() => {
        setSuccessMsg(null);
      }, 7000);
    }
  };

  const handleResetForm = () => {
    setIqdTransferAmount('');
    setUsdTransferAmount('');
    setNotes('');
    setHistorySearch('');
    setErrorMsg(null);
    setSuccessMsg(null);
  };

  const handleCloseWindow = () => {
    handleResetForm();
    if (onClose) onClose();
  };

  useEffect(() => {
    if (!isOpen && !isEmbedded) {
      handleResetForm();
    }
  }, [isOpen, isEmbedded]);

  // اختصارات لوحة المفاتيح: F9 للحفظ، ESC للإغلاق
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'F9') {
        e.preventDefault();
        handleSaveTransfer();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        if (isVoucherModalOpen) {
          setIsVoucherModalOpen(false);
        } else {
          handleCloseWindow();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isVoucherModalOpen, fromAccount, toAccount, iqdTransferAmount, usdTransferAmount, notes, onClose]);

  // سجل المناقلات السابقة
  const filteredHistory = useMemo(() => {
    return transactions.filter(t => {
      const isTransfer = t.type === 'journal' || t.titleAr.includes('مناقلة') || t.titleAr.includes('توريد');
      if (!isTransfer) return false;
      if (!historySearch.trim()) return true;
      const q = historySearch.toLowerCase();
      return (
        t.code?.toLowerCase().includes(q) ||
        t.senderName?.toLowerCase().includes(q) ||
        t.receiverName?.toLowerCase().includes(q) ||
        t.notes?.toLowerCase().includes(q)
      );
    });
  }, [transactions, historySearch]);

  // تصدير سند المناقلة كـ PDF
  const handleExportVoucherPdf = async () => {
    setIsExportingPdf(true);
    try {
      await exportElementToPdf('printable-fund-transfer-voucher', {
        filename: `سند_مناقلة_${voucherTx?.code || transferNumber}.pdf`,
        orientation: 'portrait',
      });
    } catch (err) {
      console.error('PDF export error:', err);
    } finally {
      setIsExportingPdf(false);
    }
  };

  if (!isOpen && !isEmbedded) return null;

  const cardContent = (
    <div 
      className={`fin-window relative w-full flex flex-col ${
        isEmbedded 
          ? 'w-full max-w-[1080px] max-h-[calc(100dvh-76px)] mx-auto my-auto overflow-hidden' 
          : 'w-full max-w-[96vw] lg:max-w-[1080px] max-h-[92dvh] overflow-hidden my-auto animate-in zoom-in-95 duration-150'
      }`}
      onClick={(e) => e.stopPropagation()}
    >
      
      {/* =========================================================================
          شريط رأس النافذة الموحد
          ========================================================================= */}
      <div className="fin-window-header px-5 py-3 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2.5">
          <div className="fin-header-badge w-8 h-8 rounded-xl flex items-center justify-center">
            <ArrowRightLeft className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-black tracking-tight text-[#2ee6d5]">
              مناقلة بين الصناديق وتوريد الخزنة
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          {/* تبويبات التبديل داخل الترويسة الموحدة */}
          <div className="flex items-center bg-[#14161a]/90 p-0.5 rounded-xl border border-white/15">
            <button
              type="button"
              onClick={() => setActiveTab('new_transfer')}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                activeTab === 'new_transfer' 
                  ? 'bg-[#2ee6d5] text-[#071115] shadow-sm' 
                  : 'text-slate-200 hover:text-white'
              }`}
            >
              مناقلة جديدة
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('history')}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'history' 
                  ? 'bg-[#2ee6d5] text-[#071115] shadow-sm' 
                  : 'text-slate-200 hover:text-white'
              }`}
            >
              <span>الحركات المرسلة</span>
              {filteredHistory.length > 0 && (
                <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${
                  activeTab === 'history' ? 'bg-[#071115]/15 text-[#071115]' : 'bg-white/20 text-white'
                }`}>
                  {filteredHistory.length}
                </span>
              )}
            </button>
          </div>

          <div className="hidden sm:flex items-center gap-2 text-xs text-slate-100/90 font-medium bg-[#14161a]/80 px-3 py-1 rounded-xl border border-white/15">
            <Building2 className="w-3.5 h-3.5 text-[#2ee6d5]" />
            <span>{companyName}</span>
            <span>•</span>
            <span className="font-bold text-white">{systemUser}</span>
          </div>

          {/* زر إنهاء / إغلاق النافذة */}
          {onClose && (
            <button
              type="button"
              onClick={handleCloseWindow}
              className="w-8 h-8 rounded-lg bg-white/10 hover:bg-rose-500/80 text-white flex items-center justify-center transition-colors cursor-pointer"
              title="إنهاء وإغلاق (ESC)"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* جسم النافذة الرئيسي */}
      <div className="p-3.5 sm:p-4 bg-[#e5ebef] space-y-3 flex-1 min-h-0 overflow-y-auto">
          
          {/* رسائل التنبيه والنجاح */}
          {successMsg && (
            <div className="p-3 bg-emerald-50 border border-emerald-400 rounded-xl flex items-center justify-between text-xs text-emerald-950 shadow-sm animate-in fade-in shrink-0">
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                <span className="font-bold">{successMsg}</span>
              </div>
              {lastCreatedTx && (
                <button
                  type="button"
                  onClick={() => {
                    setVoucherTx(lastCreatedTx);
                    setIsVoucherModalOpen(true);
                  }}
                  className="fin-btn-dark flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5 text-[#2ee6d5]" />
                  <span>طباعة سند المناقلة</span>
                </button>
              )}
            </div>
          )}

          {errorMsg && (
            <div className="p-3 bg-rose-50 border border-rose-300 rounded-xl flex items-center gap-2 text-rose-800 text-xs font-bold shadow-xs">
              <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {activeTab === 'new_transfer' ? (
            <form onSubmit={handleSaveTransfer} className="space-y-3">
              
              {/* الصندوق المحيط بالحقول العلوية */}
              <div className="fin-panel p-3.5 space-y-3">
                
                {/* الصف الأول: الفرع المرسل - اسم الصندوق | زر التبديل السريع | الفرع المستلم - اسم الصندوق */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-9 gap-3 text-right items-end">
                  
                  {/* 1. الفرع المرسل (عمودين) */}
                  <div className="lg:col-span-2">
                    <label className="block text-[11px] font-bold text-[#071115] mb-1">الفرع المرسل</label>
                    <input
                      type="text"
                      value={fromBranch}
                      onChange={(e) => setFromBranch(e.target.value)}
                      className="w-full h-8 px-2.5 text-xs border border-[#b0bcc6] rounded-lg bg-white text-[#071115] font-semibold focus:outline-none focus:border-[#00b8a9]"
                    />
                  </div>

                  {/* 2. الصندوق المرسل (دائن 🟢) (عمودين) */}
                  <div className="lg:col-span-2">
                    <label className="block text-[11px] font-extrabold text-emerald-800 mb-1 flex items-center gap-1">
                      <span>الصندوق المرسل منه</span>
                      <span className="px-1.5 py-0.2 bg-emerald-100 text-emerald-800 rounded text-[10px]">دائن 🟢</span>
                    </label>
                    <div className="relative">
                      <select
                        value={fromAccountId}
                        onChange={(e) => setFromAccountId(e.target.value)}
                        className="w-full h-8 px-2.5 text-xs border-2 border-emerald-500 rounded-lg bg-white text-emerald-950 font-bold focus:outline-none focus:border-emerald-600 appearance-none pr-2.5 pl-6 cursor-pointer"
                      >
                        {availableAccounts.map(acc => (
                          <option key={acc.id} value={acc.id}>
                            {acc.name}
                          </option>
                        ))}
                      </select>
                      <ChevronDown className="w-4 h-4 text-emerald-700 absolute left-1.5 top-2 pointer-events-none stroke-[2.5]" />
                    </div>
                  </div>

                  {/* زر التبديل السريع بين الطرفين (عمود واحد) */}
                  <div className="lg:col-span-1 flex justify-center pb-0.5">
                    <button
                      type="button"
                      onClick={handleSwapAccounts}
                      title="تبديل طرفي المناقلة (عكس الصندوقين)"
                      className="fin-btn-silver w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer"
                    >
                      <ArrowLeftRight className="w-4 h-4" />
                    </button>
                  </div>

                  {/* 3. الفرع المستلم (عمودين) */}
                  <div className="lg:col-span-2">
                    <label className="block text-[11px] font-bold text-[#071115] mb-1">الفرع المستلم</label>
                    <input
                      type="text"
                      value={toBranch}
                      onChange={(e) => setToBranch(e.target.value)}
                      className="w-full h-8 px-2.5 text-xs border border-[#b0bcc6] rounded-lg bg-white text-[#071115] font-semibold focus:outline-none focus:border-[#00b8a9]"
                    />
                  </div>

                  {/* 4. الصندوق/الخزنة المستلمة (مدين 🔴) (عمودين) */}
                  <div className="lg:col-span-2">
                    <label className="block text-[11px] font-extrabold text-rose-800 mb-1 flex items-center gap-1">
                      <span>الصندوق/الخزنة المستلمة</span>
                      <span className="px-1.5 py-0.2 bg-rose-100 text-rose-800 rounded text-[10px]">مدين 🔴</span>
                    </label>
                    <div className="relative">
                      <select
                        value={toAccountId}
                        onChange={(e) => setToAccountId(e.target.value)}
                        className="w-full h-8 px-2.5 text-xs border-2 border-rose-400 rounded-lg bg-white text-rose-950 focus:outline-none focus:border-rose-600 appearance-none pr-2.5 pl-6 font-bold cursor-pointer"
                      >
                        {availableAccounts.map(acc => (
                          <option 
                            key={acc.id} 
                            value={acc.id}
                            disabled={acc.id === fromAccountId}
                          >
                            {acc.name} {acc.id === fromAccountId ? '(نفس الصندوق)' : ''}
                          </option>
                        ))}
                      </select>
                      <ChevronDown className="w-4 h-4 text-rose-700 absolute left-1.5 top-2 pointer-events-none stroke-[2.5]" />
                    </div>
                  </div>

                </div>

                {/* الصف الثاني: رقم المناقلة | التاريخ | رقم العملة | حالة المناقلة */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-right">
                  
                  {/* رقم المناقلة */}
                  <div>
                    <label className="block text-[11px] font-bold text-[#071115] mb-1">رقم المناقلة</label>
                    <input
                      type="text"
                      value={transferNumber}
                      readOnly
                      className="w-full h-8 px-2 text-xs border border-[#b0bcc6] rounded-lg bg-slate-100 text-[#071115] font-mono text-center font-bold"
                    />
                  </div>

                  {/* التاريخ مع أيقونة الرزنامة */}
                  <div>
                    <label className="block text-[11px] font-bold text-[#071115] mb-1">التاريخ</label>
                    <div className="relative flex items-center">
                      <input
                        type="date"
                        value={transferDate}
                        onChange={(e) => setTransferDate(e.target.value)}
                        className="w-full h-8 px-2.5 text-xs border border-[#b0bcc6] rounded-lg bg-white text-[#071115] focus:outline-none focus:border-[#00b8a9] font-mono text-center cursor-pointer"
                        title="يمكنك اختيار تاريخ سابق لتسجيل المناقلة"
                      />
                    </div>
                  </div>

                  {/* رقم العملة */}
                  <div>
                    <label className="block text-[11px] font-bold text-[#071115] mb-1">رقم العملة</label>
                    <input
                      type="text"
                      value={currencyNumber}
                      readOnly
                      className="w-full h-8 px-2 text-xs border border-[#b0bcc6] rounded-lg bg-slate-100 text-[#071115] font-mono text-center"
                    />
                  </div>

                  {/* حالة المناقلة */}
                  <div>
                    <label className="block text-[11px] font-bold text-[#071115] mb-1">حالة المناقلة</label>
                    <input
                      type="text"
                      value={transferStatus}
                      readOnly
                      className="w-full h-8 px-2 text-xs border border-emerald-300 rounded-lg bg-emerald-50 text-emerald-800 text-center font-bold"
                    />
                  </div>

                </div>

                {/* الصف الثالث: البيان عريض بعرض النافذة بالكامل */}
                <div className="text-right">
                  <label className="block text-[11px] font-bold text-[#071115] mb-1">البيان / سبب المناقلة</label>
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="ملاحظات أو سبب المناقلة (مثال: توريد وتصفير رصيد الصندوق إلى الخزنة المركزية)..."
                    className="w-full h-8 px-3 text-xs border border-[#b0bcc6] rounded-lg bg-white text-[#071115] focus:outline-none focus:border-[#00b8a9]"
                  />
                </div>

              </div>

              {/* الجدول السفلي للعملات والرصيد الحالي والمبلغ المنقول */}
              <div className="fin-panel overflow-hidden">
                <div className="flex items-center justify-between px-4 py-2 bg-[#f2f5f7] border-b border-slate-200">
                  <span className="text-xs font-black text-[#071115]">تفاصيل المبالغ المنقولة</span>
                  <button
                    type="button"
                    onClick={() => {
                      if (currentIqdBalance > 0) setIqdTransferAmount(formatAmountWithCommas(currentIqdBalance));
                      if (currentUsdBalance > 0) setUsdTransferAmount(formatAmountWithCommas(currentUsdBalance));
                    }}
                    className="fin-btn-emerald h-7 px-3 rounded-lg text-[11px] font-bold flex items-center gap-1.5 cursor-pointer"
                    title="تصفير كامل رصيد الصندوق المتوفر وتوريده للخزنة"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>تصفير الصندوق بالكامل</span>
                  </button>
                </div>
                <table className="fin-table w-full text-xs text-right border-collapse">
                  <thead>
                    <tr className="h-9">
                      <th className="px-4 py-2 text-right w-1/5">
                        العملة
                      </th>
                      <th className="px-4 py-2 text-center w-1/4">
                        رصيد المرسل منه (دائن 🟢)
                      </th>
                      <th className="px-4 py-2 text-center w-1/4">
                        رصيد المستلم (مدين 🔴)
                      </th>
                      <th className="px-4 py-2 text-center w-1/3">
                        المبلغ المطلوب نقله
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 bg-white">
                    
                    {/* صف الدينار العراقي (Iraqi Dinar) */}
                    <tr className="h-11">
                      <td className="px-4 py-2 font-bold text-[#071115]">
                        <div className="flex items-center gap-1.5">
                          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500"></span>
                          <span>دينار عراقي (IQD)</span>
                        </div>
                      </td>
                      <td className="px-4 py-2 text-center">
                        <div className="font-mono font-bold text-[#071115] text-sm">
                          {currentIqdBalance.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </div>
                        <span className={`inline-block px-1.5 py-0.2 rounded text-[10px] font-bold ${
                          currentIqdBalance >= 0 ? 'text-emerald-700' : 'text-rose-700'
                        }`}>
                          {currentIqdBalance >= 0 ? 'دائن 🟢' : 'مدين 🔴'}
                        </span>
                      </td>
                      <td className="px-4 py-2 text-center">
                        <div className="font-mono font-bold text-[#071115] text-sm">
                          {toIqdBalance.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </div>
                        <span className={`inline-block px-1.5 py-0.2 rounded text-[10px] font-bold ${
                          toIqdBalance >= 0 ? 'text-emerald-700' : 'text-rose-700'
                        }`}>
                          {toIqdBalance >= 0 ? 'دائن 🟢' : 'مدين 🔴'}
                        </span>
                      </td>
                      <td className="px-3 py-1.5 text-center">
                        <div className="flex items-center justify-center gap-2">
                          <input
                            type="text"
                            inputMode="decimal"
                            value={iqdTransferAmount}
                            onChange={(e) => setIqdTransferAmount(formatAmountWithCommas(e.target.value))}
                            onFocus={(e) => {
                              if (e.target.value === '0') e.target.select();
                            }}
                            placeholder="0"
                            className="w-full max-w-[200px] h-8 px-2 text-center font-mono font-black text-[#071115] border border-[#b0bcc6] rounded-lg bg-white focus:border-[#00b8a9] focus:outline-none text-sm"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              if (currentIqdBalance > 0) {
                                setIqdTransferAmount(formatAmountWithCommas(currentIqdBalance));
                              } else {
                                setIqdTransferAmount('1,000,000');
                              }
                            }}
                            className="fin-btn-emerald px-2.5 py-1 text-[11px] rounded-md cursor-pointer shrink-0"
                            title="تصفير كامل الدينار"
                          >
                            تصفير الدينار
                          </button>
                        </div>
                      </td>
                    </tr>

                    {/* صف الدولار الأمريكي (US Dollar) */}
                    <tr className="h-11">
                      <td className="px-4 py-2 font-bold text-[#071115]">
                        <div className="flex items-center gap-1.5">
                          <span className="w-2.5 h-2.5 rounded-full bg-blue-500"></span>
                          <span>دولار أمريكي (USD)</span>
                        </div>
                      </td>
                      <td className="px-4 py-2 text-center">
                        <div className="font-mono font-bold text-[#071115] text-sm">
                          {currentUsdBalance.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </div>
                        <span className={`inline-block px-1.5 py-0.2 rounded text-[10px] font-bold ${
                          currentUsdBalance >= 0 ? 'text-emerald-700' : 'text-rose-700'
                        }`}>
                          {currentUsdBalance >= 0 ? 'دائن 🟢' : 'مدين 🔴'}
                        </span>
                      </td>
                      <td className="px-4 py-2 text-center">
                        <div className="font-mono font-bold text-[#071115] text-sm">
                          {toUsdBalance.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </div>
                        <span className={`inline-block px-1.5 py-0.2 rounded text-[10px] font-bold ${
                          toUsdBalance >= 0 ? 'text-emerald-700' : 'text-rose-700'
                        }`}>
                          {toUsdBalance >= 0 ? 'دائن 🟢' : 'مدين 🔴'}
                        </span>
                      </td>
                      <td className="px-3 py-1.5 text-center">
                        <div className="flex items-center justify-center gap-2">
                          <input
                            type="text"
                            inputMode="decimal"
                            value={usdTransferAmount}
                            onChange={(e) => setUsdTransferAmount(formatAmountWithCommas(e.target.value))}
                            onFocus={(e) => {
                              if (e.target.value === '0') e.target.select();
                            }}
                            placeholder="0"
                            className="w-full max-w-[200px] h-8 px-2 text-center font-mono font-black text-[#071115] border border-[#b0bcc6] rounded-lg bg-white focus:border-[#00b8a9] focus:outline-none text-sm"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              if (currentUsdBalance > 0) {
                                setUsdTransferAmount(formatAmountWithCommas(currentUsdBalance));
                              } else {
                                setUsdTransferAmount('1,000');
                              }
                            }}
                            className="fin-btn-gold px-2.5 py-1 text-[11px] rounded-md cursor-pointer shrink-0"
                            title="تصفير كامل الدولار"
                          >
                            تصفير الدولار
                          </button>
                        </div>
                      </td>
                    </tr>

                  </tbody>
                </table>
              </div>

            </form>
          ) : (
            /* تبويب الحركات المرسلة السابقة */
            <div className="space-y-3">
              <div className="fin-panel p-2.5 flex items-center justify-between gap-3">
                <div className="relative w-72">
                  <input
                    type="text"
                    value={historySearch}
                    onChange={(e) => setHistorySearch(e.target.value)}
                    placeholder="بحث في سجل المناقلات..."
                    className="w-full h-8 pr-8 pl-3 text-xs border border-[#b0bcc6] rounded-lg bg-white focus:outline-none focus:border-[#00b8a9]"
                  />
                  <Search className="w-4 h-4 text-slate-400 absolute right-2.5 top-2" />
                </div>
                <div className="text-xs text-[#071115] font-bold">
                  إجمالي الحركات: {filteredHistory.length} حركة
                </div>
              </div>

              <div className="fin-panel overflow-hidden max-h-[360px] overflow-y-auto">
                <table className="fin-table w-full text-xs text-right border-collapse">
                  <thead className="sticky top-0 h-9">
                    <tr>
                      <th className="py-2 px-3">رقم السند</th>
                      <th className="py-2 px-3">التاريخ</th>
                      <th className="py-2 px-3">المرسل (دائن 🟢)</th>
                      <th className="py-2 px-3">المستلم (مدين 🔴)</th>
                      <th className="py-2 px-3 text-center">المبلغ</th>
                      <th className="py-2 px-3 text-center">العملة</th>
                      <th className="py-2 px-3">البيان</th>
                      <th className="py-2 px-3 text-center">طباعة</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredHistory.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-8 text-center text-slate-400 font-bold">
                          لا توجد حركات مناقلة مسجلة بعد
                        </td>
                      </tr>
                    ) : (
                      filteredHistory.map((tx) => (
                        <tr key={tx.id}>
                          <td className="py-2 px-3 font-mono font-bold text-[#071115]">{tx.code}</td>
                          <td className="py-2 px-3 text-slate-500 font-mono text-[11px]">{tx.createdAt}</td>
                          <td className="py-2 px-3 font-bold text-emerald-800">{tx.senderName}</td>
                          <td className="py-2 px-3 font-bold text-rose-800">{tx.receiverName}</td>
                          <td className="py-2 px-3 font-mono font-black text-[#071115] text-center">
                            {tx.amount.toLocaleString()}
                          </td>
                          <td className="py-2 px-3 text-center">
                            <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded font-mono ${
                              tx.currency === 'USD' ? 'bg-blue-100 text-blue-800' : 'bg-emerald-100 text-emerald-800'
                            }`}>
                              {tx.currency}
                            </span>
                          </td>
                          <td className="py-2 px-3 text-slate-600 max-w-xs truncate text-[11px]">{tx.notes || '-'}</td>
                          <td className="py-2 px-3 text-center">
                            <button
                              type="button"
                              onClick={() => {
                                setVoucherTx(tx);
                                setIsVoucherModalOpen(true);
                              }}
                              title="طباعة سند المناقلة"
                              className="fin-btn-silver p-1.5 rounded-lg cursor-pointer inline-flex items-center justify-center"
                            >
                              <Printer className="w-3.5 h-3.5 text-[#102027]" />
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

        </div>

        {/* شريط الأزرار السفلية: حفظ، جديد، إلغاء فقط */}
        {activeTab === 'new_transfer' && (
          <div className="fin-footer-bar no-print px-4 py-2.5 flex flex-wrap items-center justify-start gap-2.5 shrink-0">
            <button
              type="button"
              data-enter-submit="true"
              onClick={() => handleSaveTransfer()}
              className="fin-btn-gold h-9 px-5 rounded-lg text-xs font-black flex items-center gap-1.5 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5 text-[#071115]" />
              <span>حفظ</span>
            </button>

            <button
              type="button"
              onClick={handleResetForm}
              className="fin-btn-silver h-9 px-5 rounded-lg text-xs font-black flex items-center gap-1.5 cursor-pointer"
            >
              <FilePlus2 className="w-3.5 h-3.5 text-[#102027]" />
              <span>جديد</span>
            </button>

            <button
              type="button"
              onClick={handleCloseWindow}
              className="fin-btn-danger h-9 px-5 rounded-lg text-xs font-black flex items-center gap-1.5 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>إلغاء</span>
            </button>
          </div>
        )}

      </div>
  );

  return (
    <>
      {isEmbedded ? (
        <div className="w-full flex-1 flex flex-col items-center justify-center min-h-0 text-slate-800" dir="rtl">
          {cardContent}
        </div>
      ) : (
        <div 
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto"
          onClick={handleCloseWindow}
          dir="rtl"
        >
          {cardContent}
        </div>
      )}

      {/* نافذة معاينة وطباعة سند المناقلة الرسمي */}
      {isVoucherModalOpen && voucherTx && (
        <div 
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 overflow-y-auto"
          onClick={() => setIsVoucherModalOpen(false)}
          dir="rtl"
        >
          <div 
            className="fin-window max-w-[650px] w-full overflow-hidden animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            {/* أزرار التحكم العلوية */}
            <div className="fin-window-header px-4 py-3 flex items-center justify-between">
              <span className="font-black text-xs text-[#2ee6d5]">معاينة سند المناقلة والتوريد</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleExportVoucherPdf}
                  disabled={isExportingPdf}
                  className="fin-btn-emerald px-3 py-1.5 rounded-lg text-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <FileDown className="w-3.5 h-3.5" />
                  <span>{isExportingPdf ? 'جاري التحميل...' : 'حفظ كـ PDF'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="fin-btn-gold px-3 py-1.5 rounded-lg text-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>طباعة الآن</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsVoucherModalOpen(false)}
                  className="w-7 h-7 rounded-lg bg-white/10 hover:bg-rose-500/80 text-white flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* ورقة السند القابلة للطباعة والتصدير */}
            <div id="printable-fund-transfer-voucher" className="p-6 bg-white space-y-4">
              
              {/* ترويسة السند */}
              <div className="border-b-2 border-slate-900 pb-3 text-center space-y-1">
                <h1 className="text-base font-black text-slate-900">{companyName}</h1>
                <h2 className="text-sm font-bold text-[#142238] bg-amber-50 inline-block px-4 py-1 rounded-lg border border-amber-200">
                  سند مناقلة وتوريد نقدية بين الصناديق
                </h2>
                <div className="flex justify-between items-center text-[11px] text-slate-600 pt-1 font-mono">
                  <span>رقم السند: <b>{voucherTx.code}</b></span>
                  <span>التاريخ: <b>{voucherTx.createdAt}</b></span>
                </div>
              </div>

              {/* أطراف القيد المحاسبي */}
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-xl border-2 border-emerald-400 bg-emerald-50/60">
                  <span className="text-[10px] font-black text-emerald-800 block mb-1">الطرف الدائن 🟢 (المرسل / خروج النقدية):</span>
                  <div className="font-black text-sm text-emerald-950">{voucherTx.senderName}</div>
                </div>
                <div className="p-3 rounded-xl border-2 border-rose-400 bg-rose-50/60">
                  <span className="text-[10px] font-black text-rose-800 block mb-1">الطرف المدين 🔴 (المستلم / استلام النقدية):</span>
                  <div className="font-black text-sm text-rose-950">{voucherTx.receiverName}</div>
                </div>
              </div>

              {/* تفاصيل المبلغ والبيان */}
              <div className="border border-slate-200 rounded-xl p-3 bg-slate-50 space-y-2 text-xs">
                <div className="flex justify-between items-center border-b border-slate-200 pb-2">
                  <span className="text-slate-600 font-bold">المبلغ المحول:</span>
                  <span className="font-mono font-black text-lg text-slate-900">
                    {voucherTx.amount.toLocaleString()} {voucherTx.currency === 'USD' ? 'دولار أمريكي ($)' : 'دينار عراقي (د.ع)'}
                  </span>
                </div>
                <div className="text-[11px] text-slate-700">
                  <span className="font-bold text-slate-900">البيان: </span>
                  <span>{voucherTx.notes || 'مناقلة وتوريد نقدية بين الصناديق والخزنة'}</span>
                </div>
                <div className="text-[11px] text-slate-600">
                  <span className="font-bold text-slate-900">منظم السند: </span>
                  <span>{voucherTx.createdBy || systemUser}</span>
                </div>
              </div>

              {/* التواقيع الرسمية */}
              <div className="grid grid-cols-3 gap-2 pt-4 border-t border-dashed border-slate-300 text-center text-[10px]">
                <div>
                  <span className="font-bold block text-slate-700">أمين الصندوق (المرسل)</span>
                  <div className="h-10 border-b border-dotted border-slate-400 mt-1"></div>
                  <span className="text-slate-400">التوقيع</span>
                </div>
                <div>
                  <span className="font-bold block text-slate-700">أمين الخزنة (المستلم)</span>
                  <div className="h-10 border-b border-dotted border-slate-400 mt-1"></div>
                  <span className="text-slate-400">التوقيع</span>
                </div>
                <div>
                  <span className="font-bold block text-slate-700">المدير المالي / الختم</span>
                  <div className="h-10 border-b border-dotted border-slate-400 mt-1"></div>
                  <span className="text-slate-400">التوقيع والختم</span>
                </div>
              </div>

            </div>
          </div>
        </div>
      )}
    </>
  );
};
