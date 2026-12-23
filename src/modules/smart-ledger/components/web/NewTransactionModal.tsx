import React, { useState, useEffect } from 'react';
import { 
  X, 
  Send, 
  ArrowRightLeft, 
  DollarSign, 
  User, 
  Phone, 
  Building2, 
  ShieldCheck, 
  Save,
  FilePlus2,
  Receipt,
  Landmark,
  KeyRound,
  AlertCircle
} from 'lucide-react';
import { TransactionRecord, CurrencyCode, TransactionType, AccountItem, P2PAgent, CommissionType } from '../../types';
import { INITIAL_PROGRAM_CITIES } from '../../data/initialData';
import { SearchableSelect } from '../common/SearchableSelect';
import { formatAmountWithCommas, parseFormattedNumber } from '../../../../utils/numberFormat';
import { getLocalTodayIso, buildEntryTimestamp } from '../../utils/entryDate';

interface NewTransactionModalProps {
  isOpen: boolean;
  onClose: () => void;
  accounts: AccountItem[];
  agents: P2PAgent[];
  onTransactionCreated: (tx: TransactionRecord) => void;
}

export const NewTransactionModal: React.FC<NewTransactionModalProps> = ({
  isOpen,
  onClose,
  accounts,
  agents,
  onTransactionCreated,
}) => {
  const [txType, setTxType] = useState<TransactionType>('transfer_outgoing');
  const [amountStr, setAmountStr] = useState<string>('');
  const [currency, setCurrency] = useState<CurrencyCode>('IQD');
  
  // Recipient / Parties
  const [senderName, setSenderName] = useState('');
  const [senderPhone, setSenderPhone] = useState('');
  const [receiverName, setReceiverName] = useState('');
  const [receiverPhone, setReceiverPhone] = useState('');
  const [destinationCity, setDestinationCity] = useState(INITIAL_PROGRAM_CITIES[1] || 'البصرة');
  const [selectedAccount, setSelectedAccount] = useState<string>(accounts[0]?.id || '');
  const [selectedAgent, setSelectedAgent] = useState<string>(agents[0]?.peerId || '');
  
  // Commission
  const [commissionType, setCommissionType] = useState<CommissionType>('collected');
  const [feeStr, setFeeStr] = useState<string>('');
  const [entryDate, setEntryDate] = useState<string>(() => getLocalTodayIso());
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const amount = parseFormattedNumber(amountStr);
  const fee = parseFormattedNumber(feeStr);

  const resetForm = () => {
    setTxType('transfer_outgoing');
    setAmountStr('');
    setCurrency('IQD');
    setSenderName('');
    setSenderPhone('');
    setReceiverName('');
    setReceiverPhone('');
    setDestinationCity(INITIAL_PROGRAM_CITIES[1] || 'البصرة');
    setSelectedAccount(accounts[0]?.id || '');
    setSelectedAgent(agents[0]?.peerId || '');
    setCommissionType('collected');
    setFeeStr('');
    setEntryDate(getLocalTodayIso());
    setNotes('');
    setFormError(null);
  };

  useEffect(() => {
    if (!isOpen) {
      resetForm();
    }
  }, [isOpen]);

  const handleCloseModal = () => {
    resetForm();
    onClose();
  };

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (amount <= 0) {
      setFormError('يرجى إدخال مبلغ صحيح أكبر من الصفر');
      return;
    }

    if ((txType === 'transfer_outgoing' || txType === 'transfer_incoming') && !receiverName.trim()) {
      setFormError('يرجى إدخال اسم المستلم');
      return;
    }

    // Pure numeric remittance code (e.g. 849201)
    const generatedCode = Math.floor(100000 + Math.random() * 900000).toString();
    const generatedOTP = Math.floor(1000 + Math.random() * 9000).toString();

    let titleAr = 'حوالة مالية صادرة';
    if (txType === 'transfer_incoming') titleAr = 'حوالة مالية واردة';
    if (txType === 'exchange') titleAr = 'صرف وتداول عملة';
    if (txType === 'cash_in') titleAr = 'سند قبض نقدي';
    if (txType === 'cash_out') titleAr = 'سند صرف نقدي';
    if (txType === 'bank_deposit') titleAr = 'إيداع بنكي';

    const newTx: TransactionRecord = {
      id: `tx-${Date.now()}`,
      code: generatedCode,
      type: txType,
      titleAr,
      senderName: senderName || 'العميل النقدي',
      senderPhone,
      receiverName: receiverName || accounts.find(a => a.id === selectedAccount)?.name || 'الفرع الرئيسي',
      receiverPhone,
      destinationCity,
      originCity: 'بغداد',
      createdBy: 'أمين الصندوق',
      accountId: selectedAccount,
      amount,
      currency,
      targetAmount: currency === 'IQD' ? Math.round(amount / 1520) : Math.round(amount * 1515),
      targetCurrency: currency === 'IQD' ? 'USD' : 'IQD',
      exchangeRate: 1520,
      fee,
      commissionType,
      status: txType.startsWith('transfer') ? 'ready_for_pickup' : 'completed',
      otpCode: generatedOTP,
      agentPeerId: selectedAgent,
      notes,
      createdAt: buildEntryTimestamp(entryDate),
      completedAt: txType.startsWith('transfer') ? undefined : buildEntryTimestamp(entryDate),
    };

    onTransactionCreated(newTx);
    resetForm();
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs overflow-y-auto" dir="rtl" onClick={handleCloseModal}>
      <div className="fin-window max-w-2xl w-full my-6 flex flex-col" onClick={(e) => e.stopPropagation()}>
        
        {/* Modal Header */}
        <div className="fin-window-header px-5 py-3.5 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="fin-header-badge w-9 h-9 rounded-xl flex items-center justify-center shrink-0">
              <Receipt className="w-4.5 h-4.5" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-black text-white">معاملة مالية جديدة</h3>
            </div>
          </div>
          <button
            type="button"
            onClick={handleCloseModal}
            className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 sm:p-5 space-y-4 text-xs bg-[#e8ecf2]">
          {formError && (
            <div className="p-2.5 bg-rose-50 border border-rose-300 text-rose-800 rounded-xl flex items-center justify-between gap-2 font-bold">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{formError}</span>
              </div>
              <button type="button" onClick={() => setFormError(null)} className="text-rose-600 hover:text-rose-900 cursor-pointer">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
          
          {/* Transaction Type Selector & Entry Date */}
          <div className="fin-panel p-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="block text-[#071115] font-black text-xs">نوع المعاملة</label>
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-bold text-[#263c4b]">تاريخ القيد:</span>
                <input
                  type="date"
                  value={entryDate}
                  onChange={(e) => setEntryDate(e.target.value)}
                  className="px-2.5 py-1 bg-white border border-[#b0bcc6] focus:border-[#00b8a9] rounded-lg text-[11px] font-mono font-bold text-[#071115] focus:outline-none"
                />
              </div>
            </div>
            <div className="grid grid-cols-4 gap-1.5 bg-[#dde2eb] p-1 rounded-xl text-center font-extrabold border border-[#c0c7d4]">
              <button
                type="button"
                onClick={() => setTxType('transfer_outgoing')}
                className={`py-2 px-1 rounded-lg transition-all cursor-pointer ${
                  txType === 'transfer_outgoing' ? 'bg-gradient-to-b from-[#5ef7e8] to-[#00d2be] text-[#071115] shadow-sm border border-[#007673]' : 'text-[#263c4b] hover:bg-white/60'
                }`}
              >
                حوالة صادرة
              </button>
              <button
                type="button"
                onClick={() => setTxType('transfer_incoming')}
                className={`py-2 px-1 rounded-lg transition-all cursor-pointer ${
                  txType === 'transfer_incoming' ? 'bg-gradient-to-b from-[#5ef7e8] to-[#00d2be] text-[#071115] shadow-sm border border-[#007673]' : 'text-[#263c4b] hover:bg-white/60'
                }`}
              >
                حوالة واردة
              </button>
              <button
                type="button"
                onClick={() => setTxType('exchange')}
                className={`py-2 px-1 rounded-lg transition-all cursor-pointer ${
                  txType === 'exchange' ? 'bg-gradient-to-b from-[#5ef7e8] to-[#00d2be] text-[#071115] shadow-sm border border-[#007673]' : 'text-[#263c4b] hover:bg-white/60'
                }`}
              >
                صرف عملة
              </button>
              <button
                type="button"
                onClick={() => setTxType('cash_in')}
                className={`py-2 px-1 rounded-lg transition-all cursor-pointer ${
                  txType === 'cash_in' ? 'bg-gradient-to-b from-[#5ef7e8] to-[#00d2be] text-[#071115] shadow-sm border border-[#007673]' : 'text-[#263c4b] hover:bg-white/60'
                }`}
              >
                سند قبض
              </button>
            </div>
          </div>

          {/* Highlighted Financial Amount Box */}
          <div className="fin-total-dark p-4 text-center space-y-2.5">
            <span className="text-[11px] text-[#2ee6d5] font-black block">مبلغ المعاملة الأساسي</span>
            <div className="flex items-center justify-center gap-3">
              <input
                type="text"
                inputMode="decimal"
                required
                placeholder="0"
                value={amountStr}
                onChange={(e) => setAmountStr(formatAmountWithCommas(e.target.value))}
                className="w-48 text-center text-2xl font-mono tabular-nums font-black text-[#071115] bg-white border border-[#00d2be] rounded-xl py-1.5"
              />
              <div className="w-40 shrink-0">
                <SearchableSelect
                  value={currency}
                  onChange={(val) => setCurrency(val as CurrencyCode)}
                  options={[
                    { value: 'IQD', label: 'IQD د.ع' },
                    { value: 'USD', label: 'USD $' },
                    { value: 'EUR', label: 'EUR €' },
                    { value: 'TRY', label: 'TRY ₺' },
                    { value: 'AED', label: 'AED د.إ' },
                  ]}
                  triggerClassName="py-2.5 bg-white rounded-xl font-bold text-sm"
                  searchPlaceholder="بحث في العملات..."
                />
              </div>
            </div>

            <div className="text-[11px] text-slate-200 font-mono tabular-nums">
              المعادل التقديري بالعملة المقابلة: ~
              <span className="text-[#2ee6d5] font-black mr-1">
                {currency === 'IQD' 
                  ? `${(amount / 1520).toFixed(2)} $ (سعر 1,520)` 
                  : `${(amount * 1515).toLocaleString()} د.ع (سعر 1,515)`
                }
              </span>
            </div>
          </div>

          {/* Parties Fields (Side-by-side labels next to white inputs) */}
          <div className="fin-panel p-3.5 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="flex items-center gap-2">
              <label className="w-24 shrink-0 text-[#071115] font-extrabold">المرسل</label>
              <input
                type="text"
                required
                value={senderName}
                onChange={(e) => setSenderName(e.target.value)}
                className="flex-1 h-9 px-3 rounded-lg bg-white"
                placeholder="اسم المرسل"
              />
            </div>

            <div className="flex items-center gap-2">
              <label className="w-24 shrink-0 text-[#071115] font-extrabold">المستلم *</label>
              <input
                type="text"
                required
                value={receiverName}
                onChange={(e) => setReceiverName(e.target.value)}
                className="flex-1 h-9 px-3 rounded-lg bg-white"
                placeholder="اسم المستلم الثلاثي"
              />
            </div>

            <div className="flex items-center gap-2">
              <label className="w-24 shrink-0 text-[#071115] font-extrabold">هاتف المستلم</label>
              <input
                type="tel"
                value={receiverPhone}
                onChange={(e) => setReceiverPhone(e.target.value)}
                className="flex-1 h-9 px-3 rounded-lg bg-white dir-ltr text-right font-mono"
                placeholder="0780xxxxxxx"
              />
            </div>

            <div className="flex items-center gap-2">
              <label className="w-24 shrink-0 text-[#071115] font-extrabold">المدينة</label>
              <div className="flex-1 min-w-0">
                <SearchableSelect
                  value={destinationCity}
                  onChange={(val) => setDestinationCity(val)}
                  options={INITIAL_PROGRAM_CITIES.map(city => ({ value: city, label: city }))}
                  triggerClassName="h-9 bg-white rounded-lg"
                  searchPlaceholder="بحث في المدن..."
                />
              </div>
            </div>

            <div className="sm:col-span-2 flex items-center gap-2">
              <label className="w-24 shrink-0 text-[#071115] font-extrabold">الوكيل المعتمد</label>
              <div className="flex-1 min-w-0">
                <SearchableSelect
                  value={selectedAgent}
                  onChange={(val) => setSelectedAgent(val)}
                  options={agents.map(ag => ({
                    value: ag.peerId,
                    label: `${ag.officeName} (${ag.city})`
                  }))}
                  triggerClassName="h-9 bg-white rounded-lg"
                  searchPlaceholder="بحث في الوكلاء..."
                />
              </div>
            </div>
          </div>

          {/* Commission Selector */}
          <div className="fin-total-gold p-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="flex items-center gap-2">
              <label className="w-24 shrink-0 text-[#071115] font-black">نوع العمولة</label>
              <div className="flex-1 min-w-0">
                <SearchableSelect
                  value={commissionType}
                  onChange={(val) => setCommissionType(val as CommissionType)}
                  options={[
                    { value: 'collected', label: 'محصلة من الزبون (+)' },
                    { value: 'on_us', label: 'علينا (تتحملها الشركة)' },
                    { value: 'none', label: 'بدون عمولة (0)' },
                  ]}
                  triggerClassName="h-9 bg-white border-[#009e94]"
                  searchPlaceholder="بحث في نوع العمولة..."
                />
              </div>
            </div>

            <div className="flex items-center gap-2">
              <label className="w-28 shrink-0 text-[#071115] font-black">العمولة ({currency})</label>
              <input
                type="text"
                inputMode="decimal"
                placeholder="0"
                value={feeStr}
                onChange={(e) => setFeeStr(formatAmountWithCommas(e.target.value))}
                className="flex-1 h-9 px-3 rounded-lg bg-white font-mono tabular-nums font-black"
              />
            </div>
          </div>

          {/* Notes */}
          <div className="fin-panel p-3 flex items-start gap-2">
            <label className="w-24 shrink-0 text-[#071115] font-extrabold pt-1.5">الملاحظات</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="تسليم نقدي، قيد حساب، أو أي شروط تسليم..."
              className="flex-1 px-3 py-2 rounded-lg bg-white"
            />
          </div>

          {/* شريط الأزرار السفلية: حفظ، جديد، إلغاء فقط */}
          <div className="fin-footer-bar -mx-4 sm:-mx-5 -mb-4 sm:-mb-5 px-4 py-2.5 flex flex-wrap items-center justify-start gap-2.5 shrink-0">
            <button
              type="submit"
              data-enter-submit="true"
              className="fin-btn-gold h-9 px-5 rounded-lg text-xs font-black flex items-center gap-1.5 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5 text-[#071115]" />
              <span>حفظ</span>
            </button>

            <button
              type="button"
              onClick={resetForm}
              className="fin-btn-silver h-9 px-5 rounded-lg text-xs font-black flex items-center gap-1.5 cursor-pointer"
            >
              <FilePlus2 className="w-3.5 h-3.5 text-[#102027]" />
              <span>جديد</span>
            </button>

            <button
              type="button"
              onClick={handleCloseModal}
              className="fin-btn-danger h-9 px-5 rounded-lg text-xs font-black flex items-center gap-1.5 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>إلغاء</span>
            </button>
          </div>

        </form>

      </div>
    </div>
  );
};
