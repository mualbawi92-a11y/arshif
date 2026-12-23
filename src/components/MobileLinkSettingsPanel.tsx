import React, { useCallback, useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  CheckCircle2,
  Copy,
  KeyRound,
  Link2,
  Megaphone,
  Plus,
  RefreshCw,
  Send,
  Smartphone,
  Trash2,
  XCircle,
} from 'lucide-react';
import { AuthArchiveService } from '../services/authArchive';

interface MobileOverview {
  serverUrl: string;
  officePeerId: string;
  officeName: string;
  peers: Array<{ peerId: string; officeName: string; lastSeen: string }>;
  pairRequests: Array<{
    id: string;
    fromPeerId: string;
    fromOfficeName: string;
    toPeerId: string;
    status: string;
    createdAt: string;
  }>;
  transfers: Array<{
    id: string;
    fromPeerId: string;
    toPeerId: string;
    fromOfficeName: string;
    senderName: string;
    beneficiaryName: string;
    amount: number;
    currency: string;
    transferNumber: string;
    otp: string | null;
    status: string;
    createdAt: string;
  }>;
  devices: Array<{
    id: string;
    device_id: string;
    label?: string;
    status: 'pending' | 'activated';
    subscription_type: 'monthly' | 'annual' | 'lifetime';
    transaction_limit: number;
    activated_at: string | null;
    last_seen: string;
  }>;
  activationCodes: Array<{
    id: string;
    code: string;
    device_id: string | null;
    is_used: boolean;
    subscription_type: 'monthly' | 'annual' | 'lifetime';
    created_at: string;
  }>;
  announcements: Array<{
    id: string;
    title: string;
    body: string;
    is_active: boolean;
    created_at: string;
  }>;
  config: {
    reviewMode: boolean;
    whatsapp: string;
    phone: string;
    facebook: string;
    website: string;
  };
}

export const MobileLinkSettingsPanel: React.FC = () => {
  const [overview, setOverview] = useState<MobileOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [copiedKey, setCopiedKey] = useState('');
  const [qrDataUrl, setQrDataUrl] = useState('');

  const [officeNameDraft, setOfficeNameDraft] = useState('');
  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [contactDraft, setContactDraft] = useState({ whatsapp: '', phone: '', facebook: '', website: '' });
  const [otpInputs, setOtpInputs] = useState<Record<string, string>>({});

  const flashNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(''), 3500);
  };

  const fetchOverview = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/mobile-link/overview', {
        headers: AuthArchiveService.getAuthHeaders(),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) throw new Error(data?.error || 'تعذر تحميل بيانات ربط الموبايل');
      setOverview(data);
      setOfficeNameDraft(data.officeName || '');
      setContactDraft({
        whatsapp: data.config?.whatsapp || '',
        phone: data.config?.phone || '',
        facebook: data.config?.facebook || '',
        website: data.config?.website || '',
      });
    } catch (e: any) {
      setError(e?.message || 'تعذر الاتصال بالخادم');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchOverview();
  }, [fetchOverview]);

  useEffect(() => {
    if (!overview?.officePeerId) return;
    const payload = JSON.stringify({
      type: 'cash_flow_office_link',
      serverUrl: overview.serverUrl,
      peerId: overview.officePeerId,
      officeName: overview.officeName,
    });
    QRCode.toDataURL(payload, { width: 168, margin: 1 })
      .then((url) => setQrDataUrl(url))
      .catch(() => setQrDataUrl(''));
  }, [overview?.officePeerId, overview?.officeName, overview?.serverUrl]);

  const copyText = (key: string, value: string) => {
    navigator.clipboard?.writeText(value).catch(() => {});
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(''), 1800);
  };

  const handleSaveOffice = async (regeneratePeerId = false) => {
    const res = await fetch('/api/mobile-link/office', {
      method: 'PUT',
      headers: AuthArchiveService.getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ officeName: officeNameDraft, regeneratePeerId }),
    });
    if (res.ok) {
      flashNotice(regeneratePeerId ? 'تم توليد معرف مكتب جديد بنجاح' : 'تم حفظ اسم المكتب لشبكة الموبايل');
      await fetchOverview();
    }
  };

  const handlePairDecision = async (id: string, status: 'accepted' | 'rejected') => {
    const res = await fetch(`/api/network/pair-requests/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      flashNotice(status === 'accepted' ? 'تم قبول طلب الربط مع تطبيق الموبايل' : 'تم رفض طلب الربط');
      await fetchOverview();
    }
  };

  const handleTransferAction = async (id: string, action: 'approve' | 'reject' | 'cancel' | 'deliver') => {
    const body = action === 'deliver' ? { otp: (otpInputs[id] || '').trim() } : undefined;
    const res = await fetch(`/api/network/transfers/${encodeURIComponent(id)}/${action}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(data?.error || 'تعذر تنفيذ الإجراء');
      return;
    }
    flashNotice(
      action === 'deliver'
        ? 'تم تأكيد تسليم الحوالة عبر OTP'
        : action === 'approve'
        ? 'تمت الموافقة على الحوالة'
        : 'تم تحديث حالة الحوالة'
    );
    await fetchOverview();
  };

  const handleDeviceAction = async (id: string, action: 'activate' | 'deactivate' | 'delete', limit?: number) => {
    if (action === 'delete') {
      await fetch(`/api/mobile-link/devices/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: AuthArchiveService.getAuthHeaders(),
      });
    } else if (typeof limit === 'number') {
      await fetch(`/api/mobile-link/devices/${encodeURIComponent(id)}/limit`, {
        method: 'PUT',
        headers: AuthArchiveService.getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ transaction_limit: limit }),
      });
    } else {
      await fetch(`/api/mobile-link/devices/${encodeURIComponent(id)}/${action}`, {
        method: 'POST',
        headers: AuthArchiveService.getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ subscription_type: 'lifetime' }),
      });
    }
    flashNotice('تم تحديث حالة الجهاز');
    await fetchOverview();
  };

  const handleGenerateCode = async () => {
    const res = await fetch('/api/mobile-link/codes', {
      method: 'POST',
      headers: AuthArchiveService.getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ subscription_type: 'annual' }),
    });
    if (res.ok) {
      flashNotice('تم توليد كود تفعيل جديد لتطبيق الموبايل');
      await fetchOverview();
    }
  };

  const handleDeleteCode = async (id: string) => {
    await fetch(`/api/mobile-link/codes/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: AuthArchiveService.getAuthHeaders(),
    });
    await fetchOverview();
  };

  const handleAddAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!annTitle.trim() || !annBody.trim()) return;
    const res = await fetch('/api/mobile-link/announcements', {
      method: 'POST',
      headers: AuthArchiveService.getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ title: annTitle.trim(), body: annBody.trim() }),
    });
    if (res.ok) {
      setAnnTitle('');
      setAnnBody('');
      flashNotice('تم نشر الإعلان ويظهر الآن في تطبيق الموبايل');
      await fetchOverview();
    }
  };

  const handleSaveContact = async () => {
    const res = await fetch('/api/mobile-link/config', {
      method: 'PUT',
      headers: AuthArchiveService.getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(contactDraft),
    });
    if (res.ok) {
      flashNotice('تم حفظ معلومات التواصل الخاصة بتطبيق الموبايل');
      await fetchOverview();
    }
  };

  if (loading && !overview) {
    return (
      <div className="fin-window p-8 text-center text-sm font-bold text-[#102027]">
        جاري تحميل إعدادات ربط تطبيق الموبايل (Cash-Flow)...
      </div>
    );
  }

  return (
    <div className="space-y-4 text-[#071115]" dir="rtl">
      {notice && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-900 text-xs font-bold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-300 text-rose-900 text-xs font-bold flex items-center justify-between gap-2">
          <span>{error}</span>
          <button type="button" onClick={() => setError('')} className="underline cursor-pointer">إغلاق</button>
        </div>
      )}

      {/* 1. Connection Info & QR */}
      <div className="fin-window overflow-hidden">
        <div className="fin-window-header px-5 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="fin-header-badge w-8 h-8 rounded-lg flex items-center justify-center">
              <Smartphone className="w-4 h-4 text-[#071115]" />
            </div>
            <div>
              <h3 className="text-sm font-black text-white">ربط تطبيق الموبايل (Cash-Flow / Smart Ledger)</h3>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void fetchOverview()}
            className="fin-btn-silver h-8 px-3 rounded-lg text-xs font-black flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>تحديث</span>
          </button>
        </div>

        <div className="p-4 sm:p-5 bg-[#e5ebef] grid grid-cols-1 lg:grid-cols-[1fr_190px] gap-4 items-center">
          <div className="space-y-3 text-xs">
            <p className="text-slate-700 font-bold leading-relaxed">
              هذا الخادم يدعم مباشرةً جميع واجهات تطبيق الموبايل <strong>Cash-Flow</strong> (شبكة الوكلاء P2P، الحوالات، رمز OTP، طلبات الربط، الأجهزة، أكواد التفعيل، والإعلانات) مع بقاء جميع أوبشنات وبيانات هذا البرنامج كما هي بدون أي تغيير.
            </p>
            <div className="flex flex-wrap gap-2">
              <a
                href="/mobile"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-l from-[#00a68a] to-[#007a65] text-white text-xs font-black shadow hover:brightness-110 transition"
              >
                <Smartphone className="w-4 h-4" />
                <span>فتح تطبيق الموبايل الكامل (/mobile)</span>
              </a>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="fin-panel p-3 space-y-1.5">
                <span className="text-[11px] font-black text-slate-600 flex items-center gap-1">
                  <Link2 className="w-3.5 h-3.5 text-[#007673]" />
                  عنوان الربط (EXPO_PUBLIC_DOMAIN):
                </span>
                <div className="flex items-center gap-2">
                  <code className="flex-1 px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-mono text-[11px] font-bold truncate" dir="ltr">
                    {overview?.serverUrl}
                  </code>
                  <button
                    type="button"
                    onClick={() => copyText('url', overview?.serverUrl || '')}
                    className="fin-btn-gold h-8 px-2.5 rounded-lg cursor-pointer shrink-0"
                    title="نسخ الرابط"
                  >
                    {copiedKey === 'url' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              <div className="fin-panel p-3 space-y-1.5">
                <span className="text-[11px] font-black text-slate-600 flex items-center gap-1">
                  <KeyRound className="w-3.5 h-3.5 text-[#007673]" />
                  معرّف المكتب الرئيسي (Peer ID):
                </span>
                <div className="flex items-center gap-2">
                  <code className="flex-1 px-2.5 py-1.5 bg-[#0b1418] text-[#2ee6d5] rounded-lg font-mono text-xs font-black text-center tracking-wider" dir="ltr">
                    {overview?.officePeerId}
                  </code>
                  <button
                    type="button"
                    onClick={() => copyText('peer', overview?.officePeerId || '')}
                    className="fin-btn-gold h-8 px-2.5 rounded-lg cursor-pointer shrink-0"
                    title="نسخ Peer ID"
                  >
                    {copiedKey === 'peer' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <input
                type="text"
                value={officeNameDraft}
                onChange={(e) => setOfficeNameDraft(e.target.value)}
                placeholder="اسم المكتب في شبكة الموبايل..."
                className="flex-1 min-w-[200px] px-3 py-2 bg-white border border-slate-300 rounded-xl font-bold text-xs"
              />
              <button
                type="button"
                onClick={() => void handleSaveOffice(false)}
                className="fin-btn-emerald h-9 px-4 rounded-xl text-xs font-black cursor-pointer"
              >
                حفظ الاسم
              </button>
              <button
                type="button"
                onClick={() => void handleSaveOffice(true)}
                className="fin-btn-silver h-9 px-3 rounded-xl text-xs font-black cursor-pointer"
              >
                توليد معرف جديد
              </button>
            </div>
          </div>

          <div className="bg-white border border-slate-300 rounded-2xl p-3 flex flex-col items-center justify-center gap-1.5 shadow-xs">
            {qrDataUrl ? (
              <img src={qrDataUrl} alt="QR للربط" className="w-36 h-36 object-contain" />
            ) : (
              <div className="w-36 h-36 bg-slate-100 rounded-xl flex items-center justify-center text-xs text-slate-400">QR</div>
            )}
            <span className="text-[10px] font-black text-slate-600 text-center">امسح الرمز للربط السريع</span>
          </div>
        </div>
      </div>

      {/* 2. Pair Requests & P2P Transfers */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="fin-window overflow-hidden">
          <div className="fin-window-header px-4 py-2.5 flex items-center justify-between text-xs font-black text-white">
            <span>طلبات الربط الواردة ({overview?.pairRequests?.length || 0})</span>
          </div>
          <div className="p-3 bg-[#e5ebef] space-y-2 max-h-64 overflow-y-auto text-xs">
            {!overview?.pairRequests?.length ? (
              <div className="bg-white rounded-xl border border-slate-200 p-5 text-center text-slate-500 font-bold">
                لا توجد طلبات ربط من تطبيق الموبايل حالياً.
              </div>
            ) : (
              overview.pairRequests.map((r) => (
                <div key={r.id} className="bg-white rounded-xl border border-slate-200 p-3 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-black text-slate-900 truncate">{r.fromOfficeName}</div>
                    <div className="font-mono text-[10.5px] text-slate-500" dir="ltr">
                      {r.fromPeerId} → {r.toPeerId}
                    </div>
                  </div>
                  {r.status === 'pending' ? (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handlePairDecision(r.id, 'accepted')}
                        className="fin-btn-emerald h-7 px-2.5 rounded-lg font-black cursor-pointer"
                      >
                        قبول
                      </button>
                      <button
                        type="button"
                        onClick={() => void handlePairDecision(r.id, 'rejected')}
                        className="fin-btn-danger h-7 px-2.5 rounded-lg font-black cursor-pointer"
                      >
                        رفض
                      </button>
                    </div>
                  ) : (
                    <span className="px-2 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-[10px] font-black text-slate-700">
                      {r.status === 'accepted' ? 'مقبول' : r.status === 'rejected' ? 'مرفوض' : 'ملغاة'}
                    </span>
                  )}
                </div>
              ))
            )}
          </div>
        </div>

        <div className="fin-window overflow-hidden">
          <div className="fin-window-header px-4 py-2.5 flex items-center justify-between text-xs font-black text-white">
            <span className="flex items-center gap-1.5">
              <Send className="w-3.5 h-3.5 text-[#2ee6d5]" />
              حوالات شبكة الموبايل ({overview?.transfers?.length || 0})
            </span>
          </div>
          <div className="p-3 bg-[#e5ebef] space-y-2 max-h-64 overflow-y-auto text-xs">
            {!overview?.transfers?.length ? (
              <div className="bg-white rounded-xl border border-slate-200 p-5 text-center text-slate-500 font-bold">
                لا توجد حوالات مرسلة أو مستلمة عبر شبكة الموبايل بعد.
              </div>
            ) : (
              overview.transfers.map((t) => (
                <div key={t.id} className="bg-white rounded-xl border border-slate-200 p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-black text-slate-900">
                      #{t.transferNumber} — {t.senderName} ← {t.beneficiaryName}
                    </span>
                    <span className="font-mono font-black text-emerald-700" dir="ltr">
                      {t.amount.toLocaleString('en-US')} {t.currency}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                    <span>
                      الحالة: <strong>{t.status}</strong> {t.otp ? `• OTP: ${t.otp}` : ''}
                    </span>
                    {t.status !== 'delivered' && t.status !== 'cancelled' && t.status !== 'rejected' && (
                      <div className="flex items-center gap-1.5">
                        {t.status === 'awaiting_approval' && (
                          <button
                            type="button"
                            onClick={() => void handleTransferAction(t.id, 'approve')}
                            className="fin-btn-emerald h-7 px-2 rounded-lg font-black cursor-pointer"
                          >
                            موافقة
                          </button>
                        )}
                        <input
                          type="text"
                          placeholder="OTP"
                          value={otpInputs[t.id] || ''}
                          onChange={(e) => setOtpInputs((p) => ({ ...p, [t.id]: e.target.value }))}
                          className="w-16 h-7 px-2 border border-slate-300 rounded-lg font-mono text-center text-[11px]"
                        />
                        <button
                          type="button"
                          onClick={() => void handleTransferAction(t.id, 'deliver')}
                          className="fin-btn-gold h-7 px-2.5 rounded-lg font-black cursor-pointer"
                        >
                          تسليم
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleTransferAction(t.id, 'cancel')}
                          className="fin-btn-danger h-7 px-2 rounded-lg font-black cursor-pointer"
                          title="إلغاء"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* 3. Devices & Activation Codes */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="fin-window overflow-hidden">
          <div className="fin-window-header px-4 py-2.5 flex items-center justify-between text-xs font-black text-white">
            <span>أجهزة الموبايل المسجلة ({overview?.devices?.length || 0})</span>
          </div>
          <div className="p-3 bg-[#e5ebef] space-y-2 max-h-64 overflow-y-auto text-xs">
            {!overview?.devices?.length ? (
              <div className="bg-white rounded-xl border border-slate-200 p-5 text-center text-slate-500 font-bold">
                لم يتصل أي جهاز موبايل بعد. بمجرد فتح تطبيق Cash-Flow سيظهر هنا تلقائياً.
              </div>
            ) : (
              overview.devices.map((d) => (
                <div key={d.id} className="bg-white rounded-xl border border-slate-200 p-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-mono font-black text-slate-900 truncate" dir="ltr">
                      {d.label || d.device_id}
                    </div>
                    <div className="text-[10.5px] text-slate-500">
                      {d.status === 'activated' ? 'مفعّل' : 'تجريبي / معلق'} • الحد:{' '}
                      {d.transaction_limit === -1 ? 'غير محدود' : d.transaction_limit}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {d.status === 'activated' ? (
                      <button
                        type="button"
                        onClick={() => void handleDeviceAction(d.id, 'deactivate')}
                        className="fin-btn-silver h-7 px-2.5 rounded-lg font-black cursor-pointer"
                      >
                        إيقاف
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void handleDeviceAction(d.id, 'activate')}
                        className="fin-btn-emerald h-7 px-2.5 rounded-lg font-black cursor-pointer"
                      >
                        تفعيل
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleDeviceAction(d.id, 'activate', d.transaction_limit === -1 ? 100 : -1)}
                      className="h-7 px-2 rounded-lg bg-slate-100 border border-slate-300 font-bold text-[10px] cursor-pointer"
                    >
                      {d.transaction_limit === -1 ? 'تحديد 100' : 'بلا حد'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeviceAction(d.id, 'delete')}
                      className="fin-btn-danger h-7 px-2 rounded-lg cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="fin-window overflow-hidden">
          <div className="fin-window-header px-4 py-2.5 flex items-center justify-between text-xs font-black text-white">
            <span>أكواد تفعيل الموبايل ({overview?.activationCodes?.length || 0})</span>
            <button
              type="button"
              onClick={() => void handleGenerateCode()}
              className="fin-btn-gold h-7 px-2.5 rounded-lg text-[11px] font-black flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>توليد كود</span>
            </button>
          </div>
          <div className="p-3 bg-[#e5ebef] space-y-2 max-h-64 overflow-y-auto text-xs">
            {!overview?.activationCodes?.length ? (
              <div className="bg-white rounded-xl border border-slate-200 p-5 text-center text-slate-500 font-bold">
                لا توجد أكواد تفعيل مولّدة بعد.
              </div>
            ) : (
              overview.activationCodes.map((c) => (
                <div key={c.id} className="bg-white rounded-xl border border-slate-200 px-3 py-2 flex items-center justify-between gap-2">
                  <div>
                    <code className="font-mono font-black text-slate-900" dir="ltr">{c.code}</code>
                    <span className="mr-2 text-[10px] font-bold text-slate-500">
                      {c.is_used ? 'مستخدم' : 'جاهز'}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => copyText(c.id, c.code)}
                      className="h-7 px-2 rounded-lg bg-slate-100 border border-slate-300 cursor-pointer"
                    >
                      {copiedKey === c.id ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteCode(c.id)}
                      className="fin-btn-danger h-7 px-2 rounded-lg cursor-pointer"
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

      {/* 4. Announcements & Contact Info */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="fin-window overflow-hidden">
          <div className="fin-window-header px-4 py-2.5 flex items-center gap-2 text-xs font-black text-white">
            <Megaphone className="w-3.5 h-3.5 text-[#2ee6d5]" />
            <span>إعلانات وإشعارات الموبايل</span>
          </div>
          <div className="p-3 bg-[#e5ebef] space-y-2.5 text-xs">
            <form onSubmit={handleAddAnnouncement} className="space-y-2">
              <input
                type="text"
                value={annTitle}
                onChange={(e) => setAnnTitle(e.target.value)}
                placeholder="عنوان الإعلان..."
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl font-bold"
              />
              <textarea
                rows={2}
                value={annBody}
                onChange={(e) => setAnnBody(e.target.value)}
                placeholder="نص الإعلان الذي سيظهر داخل تطبيق الموبايل..."
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl font-medium"
              />
              <button type="submit" className="fin-btn-gold h-8 px-4 rounded-lg font-black cursor-pointer">
                نشر الإعلان للموبايل
              </button>
            </form>
            <div className="space-y-1.5 max-h-40 overflow-y-auto">
              {overview?.announcements?.map((a) => (
                <div key={a.id} className="bg-white rounded-xl border border-slate-200 px-3 py-2 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-black text-slate-900 truncate">{a.title}</div>
                    <div className="text-[11px] text-slate-600 truncate">{a.body}</div>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await fetch(`/api/mobile-link/announcements/${encodeURIComponent(a.id)}`, {
                        method: 'DELETE',
                        headers: AuthArchiveService.getAuthHeaders(),
                      });
                      await fetchOverview();
                    }}
                    className="fin-btn-danger h-7 px-2 rounded-lg cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="fin-window overflow-hidden">
          <div className="fin-window-header px-4 py-2.5 text-xs font-black text-white">
            معلومات التواصل في تطبيق الموبايل
          </div>
          <div className="p-3 bg-[#e5ebef] space-y-2 text-xs">
            <input
              type="text"
              value={contactDraft.whatsapp}
              onChange={(e) => setContactDraft((p) => ({ ...p, whatsapp: e.target.value }))}
              placeholder="رقم الواتساب..."
              className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl font-mono font-bold"
            />
            <input
              type="text"
              value={contactDraft.phone}
              onChange={(e) => setContactDraft((p) => ({ ...p, phone: e.target.value }))}
              placeholder="رقم الهاتف..."
              className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl font-mono font-bold"
            />
            <input
              type="text"
              value={contactDraft.facebook}
              onChange={(e) => setContactDraft((p) => ({ ...p, facebook: e.target.value }))}
              placeholder="رابط صفحة الفيسبوك..."
              className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl font-medium"
            />
            <input
              type="text"
              value={contactDraft.website}
              onChange={(e) => setContactDraft((p) => ({ ...p, website: e.target.value }))}
              placeholder="الموقع الإلكتروني..."
              className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl font-medium"
            />
            <button
              type="button"
              onClick={() => void handleSaveContact()}
              className="fin-btn-emerald h-8 px-4 rounded-lg font-black cursor-pointer"
            >
              حفظ معلومات التواصل
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
