import React, { useState, useEffect } from 'react';
import { 
  ShieldCheck, 
  Clock, 
  Key, 
  AlertTriangle, 
  CheckCircle2, 
  X, 
  Lock, 
  Loader2, 
  Sparkles,
  Building2,
  Copy
} from 'lucide-react';
import { formatProductKeyMask } from '../utils/licenseEngine';
import { getActiveApiBaseUrl } from '../utils/api';

export interface LicenseStatus {
  success: boolean;
  companyName: string;
  edition: 'client' | 'master_admin';
  isAdminMaster: boolean;
  isActivated: boolean;
  firstRunDate?: string;
  trialDays?: number;
  remainingDays: number;
  isExpired: boolean;
  licenseKey?: string;
}

interface ClientActivationBannerProps {
  onStatusChange?: (status: LicenseStatus) => void;
}

export const ClientActivationBanner: React.FC<ClientActivationBannerProps> = ({ onStatusChange }) => {
  const [licenseStatus, setLicenseStatus] = useState<LicenseStatus | null>(null);
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [inputKey, setInputKey] = useState<string>('');
  const [isActivating, setIsActivating] = useState<boolean>(false);
  const [activationError, setActivationError] = useState<string | null>(null);
  const [activationSuccess, setActivationSuccess] = useState<string | null>(null);

  const fetchLicenseStatus = async () => {
    try {
      const baseUrl = getActiveApiBaseUrl();
      const res = await fetch(`${baseUrl}/api/system/license/status`);
      if (res.ok) {
        const data: LicenseStatus = await res.json();
        setLicenseStatus(data);
        if (onStatusChange) onStatusChange(data);
      }
    } catch (e) {
      console.warn('Could not fetch license status:', e);
    }
  };

  useEffect(() => {
    fetchLicenseStatus();
  }, []);

  const handleKeyInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const formatted = formatProductKeyMask(e.target.value);
    setInputKey(formatted);
  };

  const handleActivateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputKey.trim()) return;

    setIsActivating(true);
    setActivationError(null);
    setActivationSuccess(null);

    try {
      const baseUrl = getActiveApiBaseUrl();
      const res = await fetch(`${baseUrl}/api/system/license/activate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ licenseKey: inputKey.trim() })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'كود التفعيل غير صالح لاسم هذه الشركة.');
      }

      setActivationSuccess(data.message || 'تم تفعيل البرنامج بنجاح مدى الحياة! 🎉');
      fetchLicenseStatus();
      setTimeout(() => {
        setIsModalOpen(false);
        setActivationSuccess(null);
      }, 2500);
    } catch (err: any) {
      setActivationError(err.message || 'فشل التفعيل. تأكد من إدخال الكود الصحيح.');
    } finally {
      setIsActivating(false);
    }
  };

  // If Master Admin or Platform -> never locked, no trial warning needed
  if (!licenseStatus || licenseStatus.isAdminMaster) {
    return null;
  }

  return (
    <>
      {/* 1. If Activated: Subtle reassurance badge */}
      {licenseStatus.isActivated && (
        <div className="bg-emerald-50/70 border border-emerald-200/80 rounded-xl px-4 py-2 flex items-center justify-between text-xs text-emerald-950 font-bold mb-3 shadow-2xs">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>نسخة رسمية مرخصة لـ: <strong>{licenseStatus.companyName}</strong></span>
          </div>
          <span className="text-[11px] text-emerald-700 bg-emerald-100/70 px-2 py-0.5 rounded-md font-mono">
            مفعلة مدى الحياة ✔️
          </span>
        </div>
      )}

      {/* 2. If in 30-day Trial: Clean Warning Banner */}
      {!licenseStatus.isActivated && !licenseStatus.isExpired && (
        <div className="bg-gradient-to-r from-amber-50 to-orange-50 border border-amber-200 rounded-xl p-3 sm:px-4 sm:py-2.5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs mb-4 shadow-xs">
          <div className="flex items-center gap-2.5">
            <Clock className="w-4 h-4 text-amber-600 shrink-0 animate-pulse" />
            <div>
              <span className="font-black text-amber-950">
                فترة تجريبية مجانية (متبقي {licenseStatus.remainingDays} يوماً)
              </span>
              <span className="text-amber-800 font-medium mr-2 text-[11px]">
                • النسخة مسجلة لـ: <strong>{licenseStatus.companyName}</strong>
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsModalOpen(true)}
            className="px-3.5 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg font-black text-xs transition flex items-center gap-1.5 shadow-2xs cursor-pointer active:scale-95 self-end sm:self-auto"
          >
            <Key className="w-3.5 h-3.5" />
            <span>تفعيل البرنامج الآن</span>
          </button>
        </div>
      )}

      {/* 3. If Expired: FULL SCREEN LOCK MODAL (Unavoidable until activated) */}
      {!licenseStatus.isActivated && licenseStatus.isExpired && (
        <div className="fixed inset-0 z-999 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 sm:p-8 text-right dir-rtl shadow-2xl border border-slate-200 space-y-5 animate-in fade-in">
            <div className="w-14 h-14 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto border border-rose-100 shadow-inner">
              <Lock className="w-7 h-7" />
            </div>

            <div className="text-center space-y-1.5">
              <h2 className="text-lg font-black text-slate-900">انتهت الفترة التجريبية (30 يوماً)</h2>
              <p className="text-xs text-slate-500 font-medium">
                برنامج شاشة أسعار الصرف مسجل باسم شركة:
              </p>
              <div className="bg-slate-100 text-slate-900 font-black text-sm px-4 py-1.5 rounded-xl w-fit mx-auto border border-slate-200">
                {licenseStatus.companyName}
              </div>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed font-medium text-center bg-amber-50 border border-amber-200 rounded-xl p-3">
              لاستئناف استخدام لوحة التحكم وشاشة الأسعار، يرجى إدخال <strong>كود التفعيل (Product Key)</strong> المعتمد الخاص بشركتكم والمزود لكم من قبل إدارة البرنامج.
            </p>

            <form onSubmit={handleActivateSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-black text-slate-800 mb-1">
                  أدخل كود التفعيل (XXXXX-XXXXX-XXXXX-XXXXX-XXXXX):
                </label>
                <input
                  type="text"
                  required
                  dir="ltr"
                  placeholder="23467-89BCD-FGHJK-MNPQR-TVWXY"
                  value={inputKey}
                  onChange={handleKeyInputChange}
                  maxLength={29}
                  className="w-full text-center font-mono font-black text-sm px-4 py-3 bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600 tracking-wider text-slate-900 uppercase"
                />
              </div>

              {activationError && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-xs font-bold flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
                  <span>{activationError}</span>
                </div>
              )}

              {activationSuccess && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs font-bold flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
                  <span>{activationSuccess}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={isActivating || inputKey.replace(/[^A-Z0-9]/g, '').length < 25}
                className="w-full py-3 bg-[#004d2e] hover:bg-[#003822] text-white rounded-xl font-black text-xs transition shadow-md flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer active:scale-95"
              >
                {isActivating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-white" />
                    <span>جاري التحقق من كود التفعيل...</span>
                  </>
                ) : (
                  <>
                    <Key className="w-4 h-4" />
                    <span>تأكيد وتفعيل البرنامج مدى الحياة ⚡</span>
                  </>
                )}
              </button>
            </form>

            <div className="text-center text-[11px] text-slate-400 font-medium pt-1">
              للحصول على كود التفعيل أو المساعدة، يرجى التواصل مع الدعم الفني لعطاء الغري.
            </div>
          </div>
        </div>
      )}

      {/* 4. Optional Dialog when clicking "تفعيل البرنامج الآن" during trial */}
      {isModalOpen && !licenseStatus.isExpired && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl p-6 text-slate-900 max-w-md w-full shadow-2xl space-y-4 dir-rtl text-right animate-in fade-in">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-emerald-50 rounded-xl text-emerald-800">
                  <Key className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-black text-sm text-slate-900">تفعيل البرنامج برقم الترخيص</h3>
                  <p className="text-[11px] text-slate-500">
                    النسخة مسجلة لـ: <strong>{licenseStatus.companyName}</strong>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="text-slate-400 hover:text-slate-700 p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleActivateSubmit} className="space-y-4 text-xs">
              <div>
                <label className="block font-black text-slate-800 mb-1">
                  أدخل كود التفعيل (Product Key):
                </label>
                <input
                  type="text"
                  required
                  dir="ltr"
                  placeholder="XXXXX-XXXXX-XXXXX-XXXXX-XXXXX"
                  value={inputKey}
                  onChange={handleKeyInputChange}
                  maxLength={29}
                  className="w-full text-center font-mono font-black text-sm px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 tracking-wider uppercase"
                />
              </div>

              {activationError && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl font-bold flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
                  <span>{activationError}</span>
                </div>
              )}

              {activationSuccess && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl font-bold flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
                  <span>{activationSuccess}</span>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-bold transition cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={isActivating || inputKey.replace(/[^A-Z0-9]/g, '').length < 25}
                  className="px-5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl font-black transition flex items-center gap-2 shadow-xs cursor-pointer disabled:opacity-50"
                >
                  {isActivating ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>جاري التفعيل...</span>
                    </>
                  ) : (
                    <span>تأكيد التفعيل</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
};
