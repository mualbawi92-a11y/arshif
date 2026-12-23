import React, { useState, useMemo, useEffect } from 'react';
import { 
  X, 
  CheckCircle2, 
  Printer, 
  Building2, 
  Calendar, 
  Search, 
  Scale, 
  FileText, 
  Coins, 
  Wallet,
  Vault,
  Save,
  FilePlus2,
  AlertCircle
} from 'lucide-react';
import { 
  TransactionRecord, 
  AccountItem, 
  CurrencyCode 
} from '../../../types';
import { SearchableSelect } from '../../common/SearchableSelect';
import { canUserDoAction } from '../../../utils/permissions';
import { getLocalTodayIso, buildEntryTimestamp } from '../../../utils/entryDate';

interface WebDoubleEntryScreenProps {
  isOpen?: boolean;
  isEmbedded?: boolean;
  onClose?: () => void;
  accounts: AccountItem[];
  transactions: TransactionRecord[];
  onCreateTransaction: (newTx: TransactionRecord) => void;
  onViewReceipt: (tx: TransactionRecord) => void;
  companyName?: string;
  systemUser?: string;
}

export type EntryNature = 'debit' | 'credit';

export const WebDoubleEntryScreen: React.FC<WebDoubleEntryScreenProps> = ({
  isOpen = true,
  isEmbedded = false,
  onClose,
  accounts,
  transactions: _transactions,
  onCreateTransaction,
  onViewReceipt,
  companyName: initialCompanyName = 'شركة الصرافة والتحويل المالي',
  systemUser: initialSystemUser = 'محمد علي الباوي',
}) => {
  // دالة مساعدة لتنسيق الأرقام مع الفواصل
  const formatWithCommas = (val: string | number | undefined | null): string => {
    if (val === undefined || val === null || val === '') return '';
    const str = String(val);
    const clean = str.replace(/,/g, '').replace(/[^0-9.]/g, '');
    if (!clean) return '';
    const parts = clean.split('.');
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return parts.join('.');
  };

  const getCurrencyNameAr = (code: CurrencyCode): string => {
    switch (code) {
      case 'IQD': return 'دينار عراقي';
      case 'USD': return 'دولار أمريكي';
      case 'EUR': return 'يورو';
      case 'AED': return 'درهم إماراتي';
      case 'TRY': return 'ليرة تركية';
      case 'GBP': return 'باون استرليني';
      default: return code;
    }
  };

  // الحقول الأساسية للنافذة
  const [company, setCompany] = useState(initialCompanyName);
  const [date, setDate] = useState(() => getLocalTodayIso());
  const [currency, setCurrency] = useState<CurrencyCode>('IQD');
  const [amountStr, setAmountStr] = useState<string>('');
  const [details, setDetails] = useState<string>('');

  // خيار طبيعة قيد الحساب الأيمن (واحد فقط مشترك في السطر: نوع العملة | خيار دائن مدين | المبلغ)
  // إذا اختار "مدين": يكون الطرف الأيمن مديناً والأيسر دائناً.
  // إذا اختار "دائن": يكون الطرف الأيمن دائناً والأيسر مديناً.
  const [rightSideNature, setRightSideNature] = useState<EntryNature>('debit');

  const handleToggleNature = (nature: EntryNature) => {
    setRightSideNature(nature);
  };

  // الحسابات المختارة
  const [rightAccountId, setRightAccountId] = useState<string>('');
  const [leftAccountId, setLeftAccountId] = useState<string>('');
  const [rightSearch, setRightSearch] = useState<string>('');
  const [leftSearch, setLeftSearch] = useState<string>('');

  // إشعار النجاح والأخطاء
  const [actionSuccessNotice, setActionSuccessNotice] = useState<string | null>(null);
  const [actionErrorNotice, setActionErrorNotice] = useState<string | null>(null);
  const [lastCreatedTx, setLastCreatedTx] = useState<TransactionRecord | null>(null);

  const canCreateJournal = canUserDoAction(null, 'double_entry', 'create');
  const canPrintJournal = canUserDoAction(null, 'double_entry', 'print');

  const handleReset = () => {
    setAmountStr('');
    setDetails('');
    setRightSearch('');
    setLeftSearch('');
    setRightAccountId('');
    setLeftAccountId('');
    setActionErrorNotice(null);
    setActionSuccessNotice(null);
  };

  const handleCloseWindow = () => {
    handleReset();
    if (onClose) onClose();
  };

  useEffect(() => {
    if (!isOpen && !isEmbedded) {
      handleReset();
    }
  }, [isOpen, isEmbedded]);

  // استماع لاختصارات لوحة المفاتيح: F9 للموافقة و ESC للإنهاء
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'F9') {
        e.preventDefault();
        handleSubmit();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        handleCloseWindow();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, amountStr, rightAccountId, leftAccountId, currency, details, company, date, rightSideNature]);

  // الحساب المحدد في الطرف الأيمن والأيسر
  const selectedRightAccount = useMemo(() => {
    return accounts.find(a => a.id === rightAccountId);
  }, [accounts, rightAccountId]);

  const selectedLeftAccount = useMemo(() => {
    return accounts.find(a => a.id === leftAccountId);
  }, [accounts, leftAccountId]);

  // فلترة قائمة الحساب الأيمن
  const filteredRightAccounts = useMemo(() => {
    return accounts.filter(acc => {
      if (rightSearch.trim()) {
        const q = rightSearch.trim().toLowerCase();
        return acc.name.toLowerCase().includes(q) || (acc.phone || '').includes(q) || (acc.city && acc.city.toLowerCase().includes(q));
      }
      return true;
    });
  }, [accounts, rightSearch]);

  // فلترة قائمة الحساب الأيسر
  const filteredLeftAccounts = useMemo(() => {
    return accounts.filter(acc => {
      if (leftSearch.trim()) {
        const q = leftSearch.trim().toLowerCase();
        return acc.name.toLowerCase().includes(q) || (acc.phone || '').includes(q) || (acc.city && acc.city.toLowerCase().includes(q));
      }
      return true;
    });
  }, [accounts, leftSearch]);

  // معالجة تغيير المبلغ
  const handleAmountChange = (val: string) => {
    const numeric = val.replace(/,/g, '').replace(/[^0-9.]/g, '');
    setAmountStr(numeric);
  };

  const parsedAmount = parseFloat(amountStr) || 0;

  // إرسال وحفظ القيد اليومي المزدوج
  const handleSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setActionErrorNotice(null);

    if (!canCreateJournal) {
      setActionErrorNotice('ليس لديك صلاحية إنشاء قيد يومية مزدوج');
      return;
    }

    if (!parsedAmount || parsedAmount <= 0) {
      setActionErrorNotice('يرجى إدخال مبلغ صحيح للقيد اليومي');
      return;
    }

    if (!rightAccountId || !leftAccountId) {
      setActionErrorNotice('يرجى تحديد كلا الحسابين في القيد المزدوج');
      return;
    }

    if (rightAccountId === leftAccountId) {
      setActionErrorNotice('لا يمكن اختيار نفس الحساب لطرفي القيد المزدوج');
      return;
    }

    // تحديد الحساب المدين والدائن بناءً على طبيعة القيد المختارة
    const debitAccount = rightSideNature === 'debit' ? selectedRightAccount : selectedLeftAccount;
    const creditAccount = rightSideNature === 'credit' ? selectedRightAccount : selectedLeftAccount;

    if (!debitAccount || !creditAccount) {
      setActionErrorNotice('خطأ في استرجاع بيانات الحسابين');
      return;
    }

    const entrySeq = Math.floor(100000 + Math.random() * 900000);
    const code = `JV-${entrySeq}`;
    const entryTimestamp = buildEntryTimestamp(date);

    const finalDetails = details.trim() || `قيد يومية مزدوج من حساب (${creditAccount.name}) إلى حساب (${debitAccount.name})`;

    const newTx: TransactionRecord = {
      id: `tx-jv-${Date.now()}`,
      code: code,
      type: 'journal',
      titleAr: 'قيد يومية مزدوج',
      senderName: creditAccount.name, // الطرف الدائن
      senderPhone: creditAccount.phone,
      receiverName: debitAccount.name, // الطرف المدين
      receiverPhone: debitAccount.phone,
      accountId: debitAccount.id,
      accountName: debitAccount.name,
      amount: parsedAmount,
      currency: currency,
      fee: 0,
      commissionType: 'none',
      transferSettlementType: 'credit',
      settlementCurrency: currency,
      settlementAmount: parsedAmount,
      status: 'completed',
      createdBy: initialSystemUser,
      notes: `${finalDetails} [التاريخ: ${date}] [الشركة: ${company}]`,
      createdAt: entryTimestamp,
      completedAt: entryTimestamp,
    };

    onCreateTransaction(newTx);
    setLastCreatedTx(newTx);
    setActionSuccessNotice(`تم تثبيت وترحيل القيد اليومي رقم #${code} بنجاح!`);

    // تفريغ الحقول لقيد جديد
    setAmountStr('');
    setDetails('');
    setRightSearch('');
    setLeftSearch('');
    setRightAccountId('');
    setLeftAccountId('');
  };


  if (!isOpen && !isEmbedded) return null;

  const cardContent = (
    <div 
      className={`fin-window relative w-full flex flex-col ${
        isEmbedded 
          ? 'w-full max-w-[1040px] max-h-[calc(100dvh-76px)] mx-auto my-auto overflow-hidden flex flex-col' 
          : 'w-full max-w-[96vw] lg:max-w-[1040px] max-h-[92dvh] overflow-hidden my-auto flex flex-col animate-in zoom-in-95 duration-150'
      }`}
      onClick={(e) => e.stopPropagation()}
    >
      
      {/* =========================================================================
          شريط رأس النافذة الموحد
          ========================================================================= */}
      <div className="fin-window-header px-5 py-3 flex items-center justify-between shrink-0 w-full">
        <div className="flex items-center gap-2.5">
          <div className="fin-header-badge w-8 h-8 rounded-xl flex items-center justify-center">
            <Scale className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm font-black tracking-wide text-[#2ee6d5]">
              إضافة قيد يومية مزدوج
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          {onClose && (
            <button
              onClick={handleCloseWindow}
              className="w-8 h-8 rounded-lg bg-white/10 hover:bg-rose-500/80 text-white flex items-center justify-center transition-colors cursor-pointer"
              title="إغلاق النافذة (ESC)"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* =========================================================================
          جسم النافذة الرئيسي
          ========================================================================= */}
      <div className="p-3.5 bg-[#e5ebef] flex flex-col space-y-2.5 flex-1 overflow-y-auto">
        
        {actionErrorNotice && (
          <div className="p-2.5 bg-rose-50 border border-rose-300 rounded-xl flex items-center justify-between text-xs text-rose-900 shadow-2xs animate-in fade-in shrink-0">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span className="font-bold">{actionErrorNotice}</span>
            </div>
            <button
              type="button"
              onClick={() => setActionErrorNotice(null)}
              className="text-rose-700 hover:text-rose-950 cursor-pointer p-0.5"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* إشعار نجاح الحركة إن وجد */}
        {actionSuccessNotice && (
          <div className="p-2.5 bg-emerald-50 border border-emerald-300 rounded-xl flex items-center justify-between text-xs text-emerald-950 shadow-2xs animate-in fade-in shrink-0">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span className="font-bold">{actionSuccessNotice}</span>
            </div>
            <div className="flex items-center gap-2">
              {lastCreatedTx && canPrintJournal && (
                <button
                  onClick={() => onViewReceipt(lastCreatedTx)}
                  className="fin-btn-dark px-3 py-1 rounded-lg text-[11px] flex items-center gap-1 cursor-pointer"
                >
                  <Printer className="w-3 h-3 text-[#2ee6d5]" />
                  <span>طباعة سند القيد</span>
                </button>
              )}
              <button 
                onClick={() => setActionSuccessNotice(null)}
                className="text-emerald-700 hover:text-emerald-950 cursor-pointer p-0.5"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* =========================================================================
            السطر الأول: التاريخ + اسم الشركة
            ========================================================================= */}
        <div className="fin-panel px-3.5 py-2.5 shrink-0">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
            {/* التاريخ */}
            <div className="flex items-center gap-2">
              <label className="text-xs font-bold text-[#071115] min-w-[70px] text-right flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-[#008f83]" />
                <span>التاريخ:</span>
              </label>
              <div className="relative flex-1">
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full h-8 px-3 text-xs font-bold font-mono text-[#071115] bg-white border border-[#b0bcc6] rounded-lg focus:border-[#00b8a9] focus:outline-none text-center cursor-pointer"
                  title="يمكنك اختيار تاريخ سابق لتسجيل القيد"
                />
              </div>
            </div>

            {/* اسم الشركة */}
            <div className="flex items-center gap-2">
              <label className="text-xs font-bold text-[#071115] min-w-[80px] text-right flex items-center gap-1">
                <Building2 className="w-3.5 h-3.5 text-[#008f83]" />
                <span>اسم الشركة:</span>
              </label>
              <div className="relative flex-1">
                <input
                  type="text"
                  value={company}
                  onChange={(e) => setCompany(e.target.value)}
                  placeholder="اسم الشركة"
                  className="w-full h-8 px-3 text-xs font-bold text-[#071115] bg-white border border-[#b0bcc6] rounded-lg focus:border-[#00b8a9] focus:outline-none"
                />
              </div>
            </div>
          </div>
        </div>

        {/* =========================================================================
            السطر الثاني: نوع العملة | دائن مدين | المبلغ
            ========================================================================= */}
        <div className="fin-panel px-3.5 py-2.5 shrink-0">
          <div className="flex flex-col md:flex-row items-center justify-between gap-3">
            
            {/* 1. نوع العملة */}
            <div className="flex items-center gap-2 w-full md:w-auto md:flex-1">
              <label className="text-xs font-bold text-[#071115] min-w-[70px] text-right flex items-center gap-1 shrink-0">
                <Coins className="w-3.5 h-3.5 text-[#008f83]" />
                <span>نوع العملة:</span>
              </label>
              <div className="relative flex-1">
                <SearchableSelect
                  value={currency}
                  onChange={(val) => setCurrency(val as CurrencyCode)}
                  options={[
                    { value: 'IQD', label: 'دينار عراقي' },
                    { value: 'USD', label: 'دولار أمريكي' },
                    { value: 'EUR', label: 'يورو' },
                    { value: 'AED', label: 'درهم إماراتي' },
                    { value: 'TRY', label: 'ليرة تركية' },
                    { value: 'GBP', label: 'باون استرليني' },
                  ]}
                  triggerClassName="h-8 py-1"
                  searchPlaceholder="بحث في العملات..."
                />
              </div>
            </div>

            {/* 2. خيار دائن / مدين */}
            <div className="flex items-center justify-center shrink-0">
              <div className="inline-flex items-center gap-3 px-3.5 py-1 bg-[#102027] border border-[#3a414d] rounded-lg select-none shadow-2xs">
                {/* خيار دائن (أخضر) */}
                <label 
                  onClick={() => handleToggleNature('credit')}
                  className={`flex items-center gap-1.5 cursor-pointer text-xs font-black transition-colors ${
                    rightSideNature === 'credit' ? 'text-[#2ee6d5]' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <span>دائن</span>
                  <span className="w-3.5 h-3.5 rounded-full border border-emerald-400 flex items-center justify-center bg-white">
                    {rightSideNature === 'credit' && (
                      <span className="w-2 h-2 rounded-full bg-emerald-600" />
                    )}
                  </span>
                </label>

                <span className="h-3.5 w-px bg-white/15" />

                {/* خيار مدين (أحمر) */}
                <label 
                  onClick={() => handleToggleNature('debit')}
                  className={`flex items-center gap-1.5 cursor-pointer text-xs font-black transition-colors ${
                    rightSideNature === 'debit' ? 'text-[#2ee6d5]' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <span>مدين</span>
                  <span className="w-3.5 h-3.5 rounded-full border border-rose-400 flex items-center justify-center bg-white">
                    {rightSideNature === 'debit' && (
                      <span className="w-2 h-2 rounded-full bg-rose-600" />
                    )}
                  </span>
                </label>
              </div>
            </div>

            {/* 3. المبلغ */}
            <div className="flex items-center gap-2 w-full md:w-auto md:flex-1">
              <label className="text-xs font-bold text-[#071115] min-w-[50px] text-right flex items-center gap-1 shrink-0">
                <Wallet className="w-3.5 h-3.5 text-[#008f83]" />
                <span>المبلغ:</span>
              </label>
              <div className="relative flex-1 flex items-center">
                <input
                  type="text"
                  value={amountStr ? formatWithCommas(amountStr) : ''}
                  onChange={(e) => handleAmountChange(e.target.value)}
                  placeholder="0.000"
                  className="w-full h-8 pl-3 pr-20 text-sm font-black font-mono text-[#071115] bg-white border border-[#b0bcc6] rounded-lg focus:border-[#00b8a9] focus:outline-none text-left"
                  dir="ltr"
                />
                <span className="absolute right-2 text-[10px] font-bold text-slate-500 pointer-events-none">
                  {getCurrencyNameAr(currency)}
                </span>
              </div>
            </div>

          </div>
        </div>

        {/* =========================================================================
            السطر الثالث: عامودا الحسابات
            ========================================================================= */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 shrink-0">
          
          {/* العمود الأيمن */}
          <div className="fin-panel p-3 flex flex-col space-y-2">
            <div className="fin-section-head flex items-center justify-between pb-1.5">
              <label className={`text-xs font-black ${rightSideNature === 'debit' ? 'text-rose-700' : 'text-emerald-700'}`}>
                {rightSideNature === 'debit' ? 'الحساب المدين (منه / عليه):' : 'الحساب الدائن (إليه / له):'}
              </label>
              <span className={`text-[10px] font-bold px-2 py-0.5 rounded border ${
                rightSideNature === 'debit' 
                  ? 'text-rose-700 bg-rose-50 border-rose-200' 
                  : 'text-emerald-700 bg-emerald-50 border-emerald-200'
              }`}>
                {rightSideNature === 'debit' ? 'الطرف المدين' : 'الطرف الدائن'}
              </span>
            </div>

            {/* مربع البحث عن الحساب */}
            <div className="relative">
              <input
                type="text"
                value={rightSearch}
                onChange={(e) => setRightSearch(e.target.value)}
                placeholder="بحث عن الحساب..."
                className="w-full h-7 pl-8 pr-2.5 text-xs font-bold text-[#071115] bg-white border border-[#b0bcc6] rounded-lg focus:border-[#00b8a9] focus:outline-none"
              />
              <Search className="w-3 h-3 text-slate-400 absolute left-2.5 top-2" />
            </div>

            {/* قائمة الحسابات */}
            <div className="h-[155px] overflow-y-auto border border-[#b0bcc6] rounded-lg bg-white divide-y divide-slate-200">
              {filteredRightAccounts.length === 0 ? (
                <div className="p-3 text-center text-xs text-slate-400">
                  لا يوجد حساب مطابق للبحث
                </div>
              ) : (
                filteredRightAccounts.map(acc => {
                  const isSelected = acc.id === rightAccountId;
                  return (
                    <div
                      key={acc.id}
                      onClick={() => setRightAccountId(acc.id)}
                      className={`px-2.5 py-1.5 text-xs font-bold cursor-pointer transition-colors flex items-center justify-between ${
                        isSelected 
                          ? 'bg-[#102027] text-[#2ee6d5]' 
                          : 'text-[#071115] hover:bg-[#e6faf7]'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 truncate">
                        {isSelected && <span className="font-mono text-[11px] text-[#2ee6d5]">✔</span>}
                        <span className="truncate">{acc.name}</span>
                      </div>
                      {acc.type === 'vault' && (
                        <span className={`text-[10px] px-1.5 py-0.5 rounded font-bold ${isSelected ? 'bg-white/15 text-white' : 'bg-purple-100 text-purple-800'}`}>
                          خزنة
                        </span>
                      )}
                      {acc.type === 'cash_box' && (
                        <span className={`text-[10px] px-1.5 py-0.5 rounded font-bold ${isSelected ? 'bg-white/15 text-white' : 'bg-amber-100 text-amber-800'}`}>
                          صندوق
                        </span>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* العمود الأيسر */}
          <div className="fin-panel p-3 flex flex-col space-y-2">
            <div className="fin-section-head flex items-center justify-between pb-1.5">
              <label className={`text-xs font-black ${rightSideNature === 'debit' ? 'text-emerald-700' : 'text-rose-700'}`}>
                {rightSideNature === 'debit' ? 'الحساب الدائن (إليه / له):' : 'الحساب المدين (منه / عليه):'}
              </label>
              <span className={`text-[10px] font-bold px-2 py-0.5 rounded border ${
                rightSideNature === 'debit' 
                  ? 'text-emerald-700 bg-emerald-50 border-emerald-200' 
                  : 'text-rose-700 bg-rose-50 border-rose-200'
              }`}>
                {rightSideNature === 'debit' ? 'الطرف الدائن' : 'الطرف المدين'}
              </span>
            </div>

            {/* مربع البحث عن الحساب */}
            <div className="relative">
              <input
                type="text"
                value={leftSearch}
                onChange={(e) => setLeftSearch(e.target.value)}
                placeholder="بحث عن الحساب..."
                className="w-full h-7 pl-8 pr-2.5 text-xs font-bold text-[#071115] bg-white border border-[#b0bcc6] rounded-lg focus:border-[#00b8a9] focus:outline-none"
              />
              <Search className="w-3 h-3 text-slate-400 absolute left-2.5 top-2" />
            </div>

            {/* قائمة الحسابات */}
            <div className="h-[155px] overflow-y-auto border border-[#b0bcc6] rounded-lg bg-white divide-y divide-slate-200">
              {filteredLeftAccounts.length === 0 ? (
                <div className="p-3 text-center text-xs text-slate-400">
                  لا يوجد حساب مطابق للبحث
                </div>
              ) : (
                filteredLeftAccounts.map(acc => {
                  const isSelected = acc.id === leftAccountId;
                  return (
                    <div
                      key={acc.id}
                      onClick={() => setLeftAccountId(acc.id)}
                      className={`px-2.5 py-1.5 text-xs font-bold cursor-pointer transition-colors flex items-center justify-between ${
                        isSelected 
                          ? 'bg-[#102027] text-[#2ee6d5]' 
                          : 'text-[#071115] hover:bg-[#e6faf7]'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 truncate">
                        {isSelected && <span className="font-mono text-[11px] text-[#2ee6d5]">✔</span>}
                        <span className="truncate">{acc.name}</span>
                      </div>
                      {acc.type === 'vault' && (
                        <span className={`text-[10px] px-1.5 py-0.5 rounded font-bold ${isSelected ? 'bg-white/15 text-white' : 'bg-purple-100 text-purple-800'}`}>
                          خزنة
                        </span>
                      )}
                      {acc.type === 'cash_box' && (
                        <span className={`text-[10px] px-1.5 py-0.5 rounded font-bold ${isSelected ? 'bg-white/15 text-white' : 'bg-amber-100 text-amber-800'}`}>
                          صندوق
                        </span>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>

        </div>

        {/* =========================================================================
            السطر الرابع: حقل التفاصيل
            ========================================================================= */}
        <div className="fin-panel px-3.5 py-2.5 flex flex-col sm:flex-row items-start sm:items-center gap-2.5 shrink-0">
          <label className="text-xs font-bold text-[#071115] min-w-[70px] text-right flex items-center gap-1 shrink-0">
            <FileText className="w-3.5 h-3.5 text-[#008f83]" />
            <span>التفاصيل:</span>
          </label>
          <input
            type="text"
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            placeholder="تفاصيل القيد اليومي المزدوج..."
            className="w-full h-8 px-3 text-xs font-medium text-[#071115] bg-white border border-[#b0bcc6] rounded-lg focus:border-[#00b8a9] focus:outline-none"
          />
        </div>

      </div>

      {/* شريط الأزرار السفلية: حفظ، جديد، إلغاء فقط */}
      <div className="fin-footer-bar no-print px-4 py-2.5 flex flex-wrap items-center justify-start gap-2.5 shrink-0">
        <button
          type="button"
          data-enter-submit="true"
          disabled={!canCreateJournal}
          onClick={() => handleSubmit()}
          className="fin-btn-gold h-9 px-5 rounded-lg text-xs font-black flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
        >
          <Save className="w-3.5 h-3.5 text-[#071115]" />
          <span>حفظ</span>
        </button>

        <button
          type="button"
          onClick={handleReset}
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

    </div>
  );

  if (isEmbedded) {
    return (
      <div className="w-full flex-1 flex flex-col items-center justify-center min-h-0 text-slate-800" dir="rtl">
        {cardContent}
      </div>
    );
  }

  return (
    <div 
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/70 backdrop-blur-xs overflow-y-auto animate-in fade-in duration-150"
      onClick={handleCloseWindow}
    >
      {cardContent}
    </div>
  );
};
