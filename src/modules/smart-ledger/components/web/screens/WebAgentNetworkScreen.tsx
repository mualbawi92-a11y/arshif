import React, { useState } from 'react';
import { 
  Network, 
  Search, 
  Send, 
  KeyRound, 
  CheckCircle2, 
  ShieldCheck, 
  Building2, 
  Phone, 
  MapPin, 
  Clock, 
  AlertCircle,
  Plus,
  X
} from 'lucide-react';
import { P2PAgent, TransactionRecord } from '../../../types';
import { WindowActionBar } from '../../common/WindowActionBar';

interface WebAgentNetworkScreenProps {
  agents: P2PAgent[];
  transactions: TransactionRecord[];
  onOpenNewTransaction: () => void;
  onRedeemOTP: (otp: string, pin: string) => boolean;
  onClose?: () => void;
}

export const WebAgentNetworkScreen: React.FC<WebAgentNetworkScreenProps> = ({
  agents,
  transactions,
  onOpenNewTransaction,
  onRedeemOTP,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<'agents' | 'otp_payout' | 'history'>('agents');
  const [enteredOTP, setEnteredOTP] = useState('');
  const [recipientPin, setRecipientPin] = useState('');
  const [otpSuccessMsg, setOtpSuccessMsg] = useState<string | null>(null);
  const [otpErrorMsg, setOtpErrorMsg] = useState<string | null>(null);

  const networkTransfers = transactions.filter(t => t.agentPeerId || t.otpCode);

  const handleVerifyOTP = (e: React.FormEvent) => {
    e.preventDefault();
    setOtpSuccessMsg(null);
    setOtpErrorMsg(null);

    const cleanOtp = enteredOTP.trim();
    const matched = transactions.find(t => t.otpCode === cleanOtp && t.status === 'ready_for_pickup');

    if (matched) {
      onRedeemOTP(cleanOtp, recipientPin);
      setOtpSuccessMsg(`تم التحقق بنجاح! تم صرف حوالة الـ P2P برقم ${matched.code} بمبلغ ${matched.amount.toLocaleString()} ${matched.currency} للمستلم (${matched.receiverName}).`);
      setEnteredOTP('');
      setRecipientPin('');
    } else {
      setOtpErrorMsg('رمز الـ OTP غير مطابق أو تم صرف الحوالة مسبقاً! يرجى التأكد من الرمز المكون من 4 أرقام.');
    }
  };

  return (
    <div className="w-full flex-1 flex flex-col items-center justify-center min-h-0 text-[#071115]" dir="rtl">
      <div className="fin-window w-full max-w-[1160px] max-h-[calc(100dvh-76px)] mx-auto my-auto flex flex-col overflow-hidden">

      {/* Header Banner 3D */}
      <div className="fin-window-header px-5 py-3 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3">
          <div className="fin-header-badge w-9 h-9 rounded-xl flex items-center justify-center shrink-0">
            <Network className="w-5 h-5 stroke-[2.4]" />
          </div>
          <div>
            <h2 className="text-base font-black tracking-tight text-white flex items-center gap-2">
              <span>نظام الربط المالي المباشر (شبكة الوكلاء P2P)</span>
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenNewTransaction}
            className="fin-btn-gold h-8 px-3.5 rounded-lg text-xs flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <Send className="w-3.5 h-3.5" />
            <span>إرسال حوالة P2P</span>
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer border border-white/15"
              title="إغلاق (ESC)"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* شريط التبويبات المدمج */}
      <div className="bg-[#192a34] px-4 pt-2.5 border-b border-[#c2c9d6] shrink-0">
        <div className="flex items-end gap-1.5 overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveTab('agents')}
            className={`px-5 py-2 text-xs font-extrabold rounded-t-xl transition-all cursor-pointer border-t-2 border-x whitespace-nowrap ${
              activeTab === 'agents'
                ? 'bg-[#edf0f5] text-[#071115] border-[#c2c9d6] border-t-[#00d2be] relative z-10 -mb-[1px] pb-2.5 shadow-sm'
                : 'bg-[#0f1a21] text-slate-300 hover:text-white border-[#343a46] hover:bg-[#2a2f3a]'
            }`}
          >
            شبكة المكاتب والوكلاء المعتمدين ({agents.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('otp_payout')}
            className={`px-5 py-2 text-xs font-extrabold rounded-t-xl transition-all cursor-pointer border-t-2 border-x whitespace-nowrap ${
              activeTab === 'otp_payout'
                ? 'bg-[#edf0f5] text-[#071115] border-[#c2c9d6] border-t-[#00d2be] relative z-10 -mb-[1px] pb-2.5 shadow-sm'
                : 'bg-[#0f1a21] text-slate-300 hover:text-white border-[#343a46] hover:bg-[#2a2f3a]'
            }`}
          >
            تسليم حوالة واردة برمز الأمان (OTP)
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('history')}
            className={`px-5 py-2 text-xs font-extrabold rounded-t-xl transition-all cursor-pointer border-t-2 border-x whitespace-nowrap ${
              activeTab === 'history'
                ? 'bg-[#edf0f5] text-[#071115] border-[#c2c9d6] border-t-[#00d2be] relative z-10 -mb-[1px] pb-2.5 shadow-sm'
                : 'bg-[#0f1a21] text-slate-300 hover:text-white border-[#343a46] hover:bg-[#2a2f3a]'
            }`}
          >
            سجل حركات الشبكة ({networkTransfers.length})
          </button>
        </div>
      </div>

      {/* جسم النافذة الفضي القابل للتمرير */}
      <div className="p-3.5 sm:p-4 space-y-3.5 bg-[#e5ebef] flex-1 min-h-0 overflow-y-auto">

      {/* TAB 1: AGENTS DIRECTORY */}
      {activeTab === 'agents' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {agents.map((agent) => (
            <div
              key={agent.id}
              className="fin-panel p-4 hover:shadow-md transition-all space-y-3"
            >
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="font-bold text-sm text-slate-900">{agent.officeName}</h3>
                  <span className="text-xs text-slate-500 block font-medium mt-0.5">
                    المدير: {agent.name}
                  </span>
                </div>
                <span className="bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] px-2 py-0.5 rounded-full font-mono font-bold">
                  {agent.peerId}
                </span>
              </div>

              <div className="p-3 bg-slate-50 rounded-xl border border-slate-100 space-y-1.5 text-xs">
                <div className="flex items-center gap-1.5 text-slate-600">
                  <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span>{agent.city}</span>
                </div>
                <div className="flex items-center gap-1.5 text-slate-600">
                  <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span className="font-mono dir-ltr">{agent.phone}</span>
                </div>
                <div className="flex items-center justify-between pt-1 border-t border-slate-200 text-[11px]">
                  <span className="text-slate-400">شريحة العمولة:</span>
                  <span className="font-bold text-emerald-800">{agent.commissionTier}</span>
                </div>
              </div>

              <button
                onClick={onOpenNewTransaction}
                className="w-full py-2 bg-slate-100 hover:bg-[#1b3a4b] hover:text-white text-slate-800 rounded-xl text-xs font-bold transition-all text-center cursor-pointer"
              >
                إرسال حوالة لهذا الوكيل
              </button>
            </div>
          ))}
        </div>
      )}

      {/* TAB 2: OTP PAYOUT VALIDATOR */}
      {activeTab === 'otp_payout' && (
        <div className="max-w-md mx-auto bg-white rounded-3xl border border-slate-200 p-6 shadow-md space-y-4">
          <div className="text-center space-y-1 pb-3 border-b border-slate-100">
            <div className="w-12 h-12 rounded-2xl bg-amber-50 text-[#142238] flex items-center justify-center mx-auto mb-2 border border-amber-200">
              <KeyRound className="w-6 h-6 text-[#1b3a4b]" />
            </div>
            <h3 className="font-bold text-base text-slate-900">تسليم حوالة شبكة عبر رمز الـ OTP</h3>
            <p className="text-xs text-slate-500">
              أدخل الرمز السري المكون من 4 أرقام المزود من العميل المستلم لتسليم المبلغ من الصندوق
            </p>
          </div>

          <form onSubmit={handleVerifyOTP} className="space-y-4 text-xs">
            <div>
              <label className="block text-slate-700 font-semibold mb-1">رمز التحقق الأمني (OTP) *</label>
              <input
                type="text"
                maxLength={4}
                required
                placeholder="مثال: 8492"
                value={enteredOTP}
                onChange={(e) => setEnteredOTP(e.target.value)}
                className="w-full px-4 py-3 border border-slate-300 rounded-xl text-center font-mono text-2xl font-black tracking-widest focus:outline-none focus:ring-2 focus:ring-[#1b3a4b]"
              />
              <span className="text-[11px] text-slate-400 block text-center mt-1">
                تلميح للتجربة: استخدم 8492 أو 6190 من الحوالات الجاهزة
              </span>
            </div>

            {otpSuccessMsg && (
              <div className="p-3 bg-emerald-50 border border-emerald-300 rounded-xl text-xs text-emerald-900 space-y-1">
                <div className="flex items-center gap-1.5 font-bold">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span>تم التسليم بنجاح!</span>
                </div>
                <p className="text-[11px]">{otpSuccessMsg}</p>
              </div>
            )}

            {otpErrorMsg && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{otpErrorMsg}</span>
              </div>
            )}

            <button
              type="submit"
              className="w-full py-3 bg-[#1b3a4b] hover:bg-[#142238] border border-amber-400/30 text-white rounded-xl font-bold text-xs shadow-md transition-all cursor-pointer"
            >
              مطابقة الرمز وتأكيد التسليم
            </button>
          </form>
        </div>
      )}

      {/* TAB 3: HISTORY */}
      {activeTab === 'history' && (
        <div className="fin-panel overflow-hidden">
          <div className="overflow-x-auto">
            <table className="fin-table w-full text-right text-xs">
              <thead>
                <tr>
                  <th className="py-3 px-4">رقم الحوالة</th>
                  <th className="py-3 px-4">المرسل</th>
                  <th className="py-3 px-4">المستلم</th>
                  <th className="py-3 px-4">المبلغ</th>
                  <th className="py-3 px-4">وكيل الشبكة (Peer ID)</th>
                  <th className="py-3 px-4">رمز الـ OTP</th>
                  <th className="py-3 px-4">الحالة</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {networkTransfers.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-mono font-bold text-slate-900">{t.code}</td>
                    <td className="py-3 px-4">{t.senderName}</td>
                    <td className="py-3 px-4">{t.receiverName}</td>
                    <td className="py-3 px-4 font-mono font-bold text-emerald-700">
                      {t.amount.toLocaleString()} {t.currency}
                    </td>
                    <td className="py-3 px-4 font-mono">{t.agentPeerId || 'مكتب محلي'}</td>
                    <td className="py-3 px-4 font-mono font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded">
                      {t.otpCode || '-'}
                    </td>
                    <td className="py-3 px-4">
                      {t.status === 'completed' ? (
                        <span className="text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full font-bold">تم التسليم</span>
                      ) : (
                        <span className="text-blue-700 bg-blue-50 px-2 py-0.5 rounded-full font-bold">بانتظار التسليم</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      </div>

      </div>
    </div>
  );
};
