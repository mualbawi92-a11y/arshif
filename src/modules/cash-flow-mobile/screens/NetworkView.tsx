import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Globe,
  Inbox,
  Link2,
  RefreshCw,
  Send,
  Trash2,
  XCircle,
} from 'lucide-react';
import { CFThemePalette } from '../theme';
import {
  Agent,
  PeerPairRequest,
  PeerTransfer,
  Transaction,
  formatAmountInput,
  formatCurrency,
  parseAmountInput,
} from '../types';
import {
  CFAppSettings,
  cancelPartnership,
  deleteAgent,
  fetchAppConfig,
  fetchIncomingNetworkTransfers,
  fetchIncomingPairRequests,
  fetchOutgoingNetworkTransfers,
  fetchSentPairRequests,
  generateId,
  getAgents,
  getMyPeerId,
  networkTransferAction,
  registerPeerOnServer,
  respondPairRequest,
  saveAgent,
  saveTransaction,
  sendNetworkTransfer,
  sendPairRequest,
} from '../store';
import { CFCard, CFEmptyState, CFHeaderBar, CurrencyPickerBar } from '../components/MobileUI';
import type { CFRoute } from './DashboardView';

export const NetworkAgentsView: React.FC<{
  theme: CFThemePalette;
  onBack?: () => void;
  onNavigate: (route: CFRoute) => void;
  onRefreshBadge: () => void;
}> = ({ theme, onBack, onNavigate, onRefreshBadge }) => {
  const [myPeerId] = useState(() => getMyPeerId());
  const [officePeerId, setOfficePeerId] = useState('');
  const [targetPeerId, setTargetPeerId] = useState('');
  const [agents, setAgents] = useState<Agent[]>(() => getAgents());
  const [incomingReqs, setIncomingReqs] = useState<PeerPairRequest[]>([]);
  const [sentReqs, setSentReqs] = useState<PeerPairRequest[]>([]);
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    await registerPeerOnServer();
    const [cfg, inc, sent] = await Promise.all([
      fetchAppConfig(),
      fetchIncomingPairRequests(),
      fetchSentPairRequests(),
    ]);
    if (cfg?.officePeerId) {
      setOfficePeerId(cfg.officePeerId);
      setTargetPeerId((prev) => prev || cfg.officePeerId || '');
    }
    setIncomingReqs(inc);
    setSentReqs(sent);
    setAgents(getAgents());
    setLoading(false);
    onRefreshBadge();
  }, [onRefreshBadge]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const flash = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(''), 3000);
  };

  const handleSendPair = async () => {
    if (!targetPeerId.trim()) return;
    const res = await sendPairRequest(targetPeerId);
    if (res.ok) {
      flash('تم إرسال طلب الربط بنجاح');
      void loadAll();
    } else {
      flash(res.error || 'تعذر إرسال الطلب');
    }
  };

  return (
    <div className="flex flex-col min-h-full pb-28">
      <CFHeaderBar
        title="شبكة الوكلاء (P2P)"
        subtitle={`Peer ID: ${myPeerId}`}
        theme={theme}
        onBack={onBack}
        rightSlot={
          <button
            type="button"
            onClick={() => void loadAll()}
            className="w-9 h-9 rounded-xl flex items-center justify-center border"
            style={{ borderColor: theme.border, color: theme.primary }}
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        }
      />

      <div className="p-4 space-y-3">
        {notice && (
          <div className="p-2.5 rounded-xl text-xs font-bold text-center text-white" style={{ background: theme.headerGradient }}>
            {notice}
          </div>
        )}

        {/* Quick Actions */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => onNavigate('network_incoming')}
            className="flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-bold text-white"
            style={{ background: theme.headerGradient }}
          >
            <Inbox className="w-4 h-4" />
            الحوالات الواردة
          </button>
          <button
            type="button"
            onClick={() => onNavigate('network_new_transfer')}
            className="flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-bold border"
            style={{ color: theme.primary, borderColor: theme.primary, backgroundColor: `${theme.primary}15` }}
          >
            <Send className="w-4 h-4" />
            إرسال حوالة شبكة
          </button>
        </div>

        {/* My Peer ID Card */}
        <CFCard theme={theme} gradient className="text-white">
          <div className="text-[11px] opacity-85 mb-1">معرّف الموبايل الخاص بك (Peer ID)</div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-base font-extrabold font-mono tracking-wider" dir="ltr">
              {myPeerId}
            </span>
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard.writeText(myPeerId);
                flash('تم نسخ Peer ID');
              }}
              className="p-2 rounded-xl bg-white/20"
            >
              <Copy className="w-4 h-4" />
            </button>
          </div>
          {officePeerId && (
            <div className="mt-2 pt-2 border-t border-white/15 text-[11px] flex items-center justify-between">
              <span className="opacity-80">المركز الرئيسي:</span>
              <span className="font-mono font-bold" dir="ltr">{officePeerId}</span>
            </div>
          )}
        </CFCard>

        {/* Send Pair Request */}
        <CFCard theme={theme} className="space-y-2.5">
          <div className="flex items-center gap-1.5 text-xs font-extrabold" style={{ color: theme.text }}>
            <Link2 className="w-4 h-4" style={{ color: theme.primary }} />
            طلب ربط مع مكتب / وكيل
          </div>
          <div className="flex gap-2">
            <input
              value={targetPeerId}
              onChange={(e) => setTargetPeerId(e.target.value.toUpperCase())}
              placeholder="PEER-XXXXXXXX"
              dir="ltr"
              className="flex-1 rounded-xl border px-3 py-2 text-xs font-mono outline-none"
              style={{ backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }}
            />
            <button
              type="button"
              onClick={() => void handleSendPair()}
              className="px-4 py-2 rounded-xl text-xs font-bold text-white shrink-0"
              style={{ background: theme.headerGradient }}
            >
              إرسال
            </button>
          </div>
        </CFCard>

        {/* Incoming Pair Requests */}
        {incomingReqs.length > 0 && (
          <CFCard theme={theme} className="space-y-2">
            <div className="text-xs font-extrabold" style={{ color: theme.warning }}>
              طلبات ربط واردة ({incomingReqs.length})
            </div>
            {incomingReqs.map((r) => (
              <div key={r.id} className="flex items-center justify-between gap-2 p-2 rounded-xl border" style={{ borderColor: theme.border }}>
                <div className="min-w-0">
                  <div className="text-xs font-bold truncate" style={{ color: theme.text }}>{r.fromOfficeName}</div>
                  <div className="text-[10px] font-mono" style={{ color: theme.textSecondary }}>{r.fromPeerId}</div>
                </div>
                <div className="flex gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={async () => {
                      if (await respondPairRequest(r.id, 'accepted')) {
                        saveAgent({
                          id: generateId('agt'),
                          name: r.fromOfficeName,
                          peerId: r.fromPeerId,
                          commissionTiers: [],
                          createdAt: new Date().toISOString(),
                        });
                        flash('تم قبول الربط');
                        void loadAll();
                      }
                    }}
                    className="p-2 rounded-xl bg-emerald-500/20 text-emerald-400"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      if (await respondPairRequest(r.id, 'rejected')) {
                        flash('تم رفض الطلب');
                        void loadAll();
                      }
                    }}
                    className="p-2 rounded-xl bg-rose-500/20 text-rose-400"
                  >
                    <XCircle className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </CFCard>
        )}

        {/* Linked Agents */}
        <div className="text-xs font-extrabold px-1" style={{ color: theme.text }}>
          الوكلاء المرتبطون ({agents.length})
        </div>
        {agents.length === 0 ? (
          <CFEmptyState theme={theme} title="لا يوجد وكلاء مرتبطون بعد" subtitle="أرسل طلب ربط لمعرّف المركز الرئيسي أعلاه." />
        ) : (
          <div className="space-y-2">
            {agents.map((ag) => (
              <CFCard key={ag.id} theme={theme} className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-extrabold truncate" style={{ color: theme.text }}>{ag.name}</div>
                  <div className="text-[10px] font-mono" style={{ color: theme.textSecondary }}>{ag.peerId}</div>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await cancelPartnership(ag.peerId);
                    deleteAgent(ag.id);
                    void loadAll();
                  }}
                  className="p-2 rounded-xl bg-rose-500/15 text-rose-400"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </CFCard>
            ))}
          </div>
        )}

        {/* Sent Requests Status */}
        {sentReqs.length > 0 && (
          <CFCard theme={theme} className="space-y-1.5">
            <div className="text-[11px] font-bold" style={{ color: theme.textSecondary }}>
              الطلبات المرسلة
            </div>
            {sentReqs.map((r) => (
              <div key={r.id} className="flex items-center justify-between text-[11px]">
                <span className="font-mono" style={{ color: theme.text }}>{r.toPeerId}</span>
                <span style={{ color: r.status === 'accepted' ? theme.success : theme.warning }}>
                  {r.status === 'accepted' ? 'مقبول' : r.status === 'rejected' ? 'مرفوض' : 'بانتظار الموافقة'}
                </span>
              </div>
            ))}
          </CFCard>
        )}
      </div>
    </div>
  );
};

export const IncomingNetworkTransfersView: React.FC<{
  theme: CFThemePalette;
  onBack: () => void;
  onRefresh: () => void;
}> = ({ theme, onBack, onRefresh }) => {
  const [incoming, setIncoming] = useState<PeerTransfer[]>([]);
  const [outgoing, setOutgoing] = useState<PeerTransfer[]>([]);
  const [tab, setTab] = useState<'in' | 'out'>('in');
  const [otpMap, setOtpMap] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const [inc, out] = await Promise.all([
      fetchIncomingNetworkTransfers(),
      fetchOutgoingNetworkTransfers(),
    ]);
    setIncoming(inc);
    setOutgoing(out);
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const list = tab === 'in' ? incoming : outgoing;

  const doAction = async (t: PeerTransfer, action: 'approve' | 'reject' | 'cancel' | 'deliver') => {
    const res = await networkTransferAction(t.id, action, otpMap[t.id]);
    if (!res.ok) {
      setNotice(res.error || 'فشل تنفيذ العملية');
      return;
    }
    if (action === 'deliver') {
      const localTx: Transaction = {
        id: generateId('net_in'),
        type: 'network_incoming',
        amount: t.amount,
        currency: t.currency,
        senderName: t.senderName,
        beneficiaryName: t.beneficiaryName,
        receivingCity: t.receivingCity,
        transferNumber: t.transferNumber,
        notes: `تسليم حوالة شبكة من ${t.fromOfficeName}`,
        status: 'completed',
        createdAt: new Date().toISOString(),
      };
      saveTransaction(localTx);
      onRefresh();
    }
    setNotice(action === 'deliver' ? 'تم تسليم الحوالة وقيدها محلياً' : 'تم تحديث حالة الحوالة');
    void load();
  };

  return (
    <div className="flex flex-col min-h-full pb-28">
      <CFHeaderBar
        title="حوالات الشبكة"
        theme={theme}
        onBack={onBack}
        rightSlot={
          <button
            type="button"
            onClick={() => void load()}
            className="w-9 h-9 rounded-xl flex items-center justify-center border"
            style={{ borderColor: theme.border, color: theme.primary }}
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        }
      />
      <div className="p-4 space-y-3">
        {notice && (
          <div className="p-2.5 rounded-xl text-xs font-bold text-center text-white" style={{ background: theme.headerGradient }}>
            {notice}
          </div>
        )}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setTab('in')}
            className="py-2 rounded-xl text-xs font-bold border"
            style={{
              background: tab === 'in' ? theme.headerGradient : theme.surface,
              color: tab === 'in' ? '#fff' : theme.textSecondary,
              borderColor: tab === 'in' ? 'transparent' : theme.border,
            }}
          >
            واردة ({incoming.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('out')}
            className="py-2 rounded-xl text-xs font-bold border"
            style={{
              background: tab === 'out' ? theme.headerGradient : theme.surface,
              color: tab === 'out' ? '#fff' : theme.textSecondary,
              borderColor: tab === 'out' ? 'transparent' : theme.border,
            }}
          >
            صادرة ({outgoing.length})
          </button>
        </div>

        {list.length === 0 ? (
          <CFEmptyState theme={theme} title="لا توجد حوالات شبكة حالياً" />
        ) : (
          list.map((t) => (
            <CFCard key={t.id} theme={theme} className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-extrabold" style={{ color: theme.text }}>
                  {t.beneficiaryName || 'مستفيد'}
                </div>
                <div className="text-xs font-extrabold tabular-nums" style={{ color: theme.primary }}>
                  {formatCurrency(t.amount, t.currency)}
                </div>
              </div>
              <div className="text-[11px]" style={{ color: theme.textSecondary }}>
                المرسل: {t.senderName} • رقم: {t.transferNumber} • الحالة: {t.status}
              </div>
              {tab === 'in' && t.status !== 'delivered' && t.status !== 'cancelled' && t.status !== 'rejected' && (
                <div className="space-y-2 pt-1">
                  <div className="flex gap-2">
                    <input
                      value={otpMap[t.id] || ''}
                      onChange={(e) => setOtpMap((prev) => ({ ...prev, [t.id]: e.target.value }))}
                      placeholder="رمز OTP للتسليم"
                      className="flex-1 rounded-xl border px-3 py-1.5 text-xs outline-none font-mono"
                      style={{ backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }}
                    />
                    <button
                      type="button"
                      onClick={() => void doAction(t, 'deliver')}
                      className="px-3 py-1.5 rounded-xl text-xs font-bold text-white bg-emerald-600"
                    >
                      تسليم
                    </button>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => void doAction(t, 'approve')}
                      className="flex-1 py-1.5 rounded-xl text-xs font-bold bg-teal-500/20 text-teal-300"
                    >
                      موافقة
                    </button>
                    <button
                      type="button"
                      onClick={() => void doAction(t, 'reject')}
                      className="flex-1 py-1.5 rounded-xl text-xs font-bold bg-rose-500/20 text-rose-400"
                    >
                      رفض
                    </button>
                  </div>
                </div>
              )}
              {tab === 'out' && t.status === 'pending' && (
                <button
                  type="button"
                  onClick={() => void doAction(t, 'cancel')}
                  className="w-full py-1.5 rounded-xl text-xs font-bold bg-rose-500/20 text-rose-400"
                >
                  إلغاء الحوالة
                </button>
              )}
            </CFCard>
          ))
        )}
      </div>
    </div>
  );
};

export const NewNetworkTransferView: React.FC<{
  theme: CFThemePalette;
  settings: CFAppSettings;
  onBack: () => void;
  onSaved: (tx: Transaction) => void;
}> = ({ theme, settings, onBack, onSaved }) => {
  const [toPeerId, setToPeerId] = useState('');
  const [currency, setCurrency] = useState(settings.defaultCurrency || 'USD');
  const [amountText, setAmountText] = useState('');
  const [senderName, setSenderName] = useState('');
  const [beneficiaryName, setBeneficiaryName] = useState('');
  const [beneficiaryPhone, setBeneficiaryPhone] = useState('');
  const [receivingCity, setReceivingCity] = useState(settings.cities[0] || 'بغداد');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    void fetchAppConfig().then((cfg) => {
      if (cfg?.officePeerId) setToPeerId((p) => p || cfg.officePeerId || '');
    });
  }, []);

  const submit = async () => {
    const amount = parseAmountInput(amountText);
    if (!toPeerId.trim()) return setError('أدخل معرّف المكتب المستلم (Peer ID)');
    if (amount <= 0) return setError('أدخل مبلغاً صحيحاً');
    if (!beneficiaryName.trim()) return setError('أدخل اسم المستفيد');
    setSending(true);
    setError('');
    const res = await sendNetworkTransfer({
      toPeerId: toPeerId.trim().toUpperCase(),
      senderName: senderName.trim() || 'مرسل',
      beneficiaryName: beneficiaryName.trim(),
      beneficiaryPhone: beneficiaryPhone.trim(),
      receivingCity: receivingCity.trim(),
      amount,
      currency,
      notes: notes.trim(),
    });
    setSending(false);
    if (!res.ok) {
      setError(res.error || 'تعذر إرسال الحوالة');
      return;
    }
    const tx: Transaction = {
      id: generateId('net_out'),
      type: 'network_outgoing',
      amount,
      currency,
      senderName: senderName.trim() || 'مرسل',
      beneficiaryName: beneficiaryName.trim(),
      receivingCity: receivingCity.trim(),
      transferNumber: res.transfer?.transferNumber,
      notes: `حوالة شبكة إلى ${toPeerId.trim().toUpperCase()}`,
      status: 'pending',
      createdAt: new Date().toISOString(),
    };
    saveTransaction(tx);
    onSaved(tx);
  };

  return (
    <div className="flex flex-col min-h-full pb-28">
      <CFHeaderBar title="إرسال حوالة عبر الشبكة" theme={theme} onBack={onBack} />
      <div className="p-4">
        <CFCard theme={theme} className="space-y-3">
          <input
            value={toPeerId}
            onChange={(e) => setToPeerId(e.target.value.toUpperCase())}
            placeholder="معرّف المكتب المستلم (PEER-...)"
            dir="ltr"
            className="w-full rounded-xl border px-3 py-2.5 text-xs font-mono outline-none"
            style={{ backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }}
          />
          <CurrencyPickerBar value={currency} activeCurrencies={settings.activeCurrencies} theme={theme} onChange={setCurrency} />
          <input
            value={amountText}
            onChange={(e) => setAmountText(formatAmountInput(e.target.value))}
            placeholder={`المبلغ (${currency}) *`}
            inputMode="decimal"
            className="w-full rounded-xl border px-3 py-3 text-base font-extrabold text-center outline-none tabular-nums"
            style={{ backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.primary }}
          />
          <input
            value={senderName}
            onChange={(e) => setSenderName(e.target.value)}
            placeholder="اسم المرسل"
            className="w-full rounded-xl border px-3 py-2.5 text-xs outline-none"
            style={{ backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }}
          />
          <input
            value={beneficiaryName}
            onChange={(e) => setBeneficiaryName(e.target.value)}
            placeholder="اسم المستفيد *"
            className="w-full rounded-xl border px-3 py-2.5 text-xs outline-none"
            style={{ backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }}
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              value={beneficiaryPhone}
              onChange={(e) => setBeneficiaryPhone(e.target.value)}
              placeholder="هاتف المستفيد"
              className="w-full rounded-xl border px-3 py-2.5 text-xs outline-none"
              style={{ backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }}
            />
            <input
              value={receivingCity}
              onChange={(e) => setReceivingCity(e.target.value)}
              placeholder="المدينة"
              className="w-full rounded-xl border px-3 py-2.5 text-xs outline-none"
              style={{ backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }}
            />
          </div>
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={2}
            placeholder="ملاحظات..."
            className="w-full rounded-xl border px-3 py-2 text-xs outline-none resize-none"
            style={{ backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }}
          />
          {error && <div className="text-xs font-bold text-rose-400">{error}</div>}
          <button
            type="button"
            disabled={sending}
            onClick={() => void submit()}
            className="w-full py-3 rounded-xl text-sm font-extrabold text-white disabled:opacity-60"
            style={{ background: theme.headerGradient }}
          >
            <Globe className="w-4 h-4 inline ml-1" />
            {sending ? 'جاري الإرسال...' : 'إرسال الحوالة الآن'}
          </button>
        </CFCard>
      </div>
    </div>
  );
};
