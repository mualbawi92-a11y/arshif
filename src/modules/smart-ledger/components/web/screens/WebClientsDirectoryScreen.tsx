import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Building2,
  CheckCircle2,
  ContactRound,
  FileText,
  FolderOpen,
  IdCard,
  MapPin,
  Phone,
  Plus,
  Search,
  UserCheck,
  Save,
  FilePlus2,
  X,
} from 'lucide-react';
import { AccountItem, TransactionRecord } from '../../../types';
import { IdArchiveDocument, StagedTransferDocument } from '../../../../../types';
import { AuthArchiveService } from '../../../../../services/authArchive';
import { TransferDocumentsPanel } from '../../../../../components/TransferDocumentsPanel';
import { WindowActionBar } from '../../common/WindowActionBar';
import { canUserDoAction } from '../../../utils/permissions';

interface WebClientsDirectoryScreenProps {
  accounts: AccountItem[];
  transactions: TransactionRecord[];
  onAddAccount: (acc: AccountItem) => void;
  onUpdateAccount: (acc: AccountItem) => void;
  onNavigateToStatement?: (accountId: string) => void;
  onClose?: () => void;
  canAddDocs?: boolean;
  canViewSensitiveDocs?: boolean;
  canDeleteSensitiveDocs?: boolean;
}

export const WebClientsDirectoryScreen: React.FC<WebClientsDirectoryScreenProps> = ({
  accounts,
  transactions,
  onAddAccount,
  onUpdateAccount,
  onNavigateToStatement,
  onClose,
  canAddDocs = true,
  canViewSensitiveDocs = true,
  canDeleteSensitiveDocs = false,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [showAddModal, setShowAddModal] = useState(false);
  const [selectedClient, setSelectedClient] = useState<AccountItem | null>(null);
  const [profileTab, setProfileTab] = useState<'transfers' | 'documents'>('transfers');

  // New Client form
  const [clientName, setClientName] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [clientCity, setClientCity] = useState('');
  const [clientAddress, setClientAddress] = useState('');
  const [clientNotes, setClientNotes] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  // Archived documents for selected client
  const [clientArchivedDocs, setClientArchivedDocs] = useState<IdArchiveDocument[]>([]);
  const [loadingClientDocs, setLoadingClientDocs] = useState(false);
  const [stagedClientDocs, setStagedClientDocs] = useState<StagedTransferDocument[]>([]);
  const [savingClientDocs, setSavingClientDocs] = useState(false);
  const canCreateClient = canUserDoAction(null, 'clients_directory', 'create');

  const clients = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return accounts
      .filter((a) => a.type === 'client')
      .filter(
        (a) =>
          !q ||
          a.name.toLowerCase().includes(q) ||
          (a.phone || '').toLowerCase().includes(q) ||
          (a.city || '').toLowerCase().includes(q) ||
          (a.code || '').toLowerCase().includes(q)
      );
  }, [accounts, searchQuery]);

  const loadClientDocuments = async (client: AccountItem) => {
    setLoadingClientDocs(true);
    try {
      const docs = await AuthArchiveService.getDocumentsByClient({
        clientId: client.id,
        name: client.name,
        phone: client.phone,
      });
      setClientArchivedDocs(docs || []);
    } catch {
      setClientArchivedDocs([]);
    } finally {
      setLoadingClientDocs(false);
    }
  };

  useEffect(() => {
    if (selectedClient) {
      setStagedClientDocs([]);
      loadClientDocuments(selectedClient);
    }
  }, [selectedClient?.id]);

  const selectedClientTransfers = useMemo(() => {
    if (!selectedClient) return [];
    const nameLower = selectedClient.name.trim().toLowerCase();
    return transactions
      .filter(
        (t) =>
          t.accountId === selectedClient.id ||
          (t.senderName || '').trim().toLowerCase() === nameLower ||
          (t.receiverName || '').trim().toLowerCase() === nameLower ||
          (t.accountName || '').trim().toLowerCase() === nameLower
      )
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  }, [selectedClient, transactions]);

  const resetAddClientFields = () => {
    setClientName('');
    setClientPhone('');
    setClientCity('');
    setClientAddress('');
    setClientNotes('');
  };

  const closeAddClientModal = () => {
    setShowAddModal(false);
    resetAddClientFields();
  };

  const closeClientProfile = () => {
    setSelectedClient(null);
    setStagedClientDocs([]);
    setClientArchivedDocs([]);
  };

  const handleSaveClient = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canCreateClient) return;
    if (!clientName.trim()) return;
    const newClient: AccountItem = {
      id: `cli-${Date.now()}`,
      code: `C-${Math.floor(1000 + Math.random() * 8999)}`,
      name: clientName.trim(),
      phone: clientPhone.trim(),
      city: clientCity.trim(),
      address: clientAddress.trim(),
      notes: clientNotes.trim(),
      type: 'client',
      balanceIQD: 0,
      balanceUSD: 0,
      currencies: ['IQD', 'USD'],
    };
    onAddAccount(newClient);
    closeAddClientModal();
    setFeedback(`تمت إضافة العميل "${newClient.name}" بنجاح`);
    setTimeout(() => setFeedback(null), 3500);
  };

  const handleSaveDirectClientDocs = async () => {
    if (!selectedClient || stagedClientDocs.length === 0) return;
    setSavingClientDocs(true);
    try {
      const res = await AuthArchiveService.attachTransferDocuments({
        clientAccountId: selectedClient.id,
        clientName: selectedClient.name,
        clientPhone: selectedClient.phone || '',
        documents: stagedClientDocs.map((d) => ({
          dataUrl: d.dataUrl,
          docStage: d.docStage || 'client_personal',
          documentLabel: d.documentLabel || 'وثيقة عميل',
          documentType: d.documentType || 'هوية / وثيقة عميل',
          fullName: d.fullName || selectedClient.name,
          idNumber: d.idNumber || '',
          nationality: d.nationality || '',
          dateOfBirth: d.dateOfBirth || '',
          expiryDate: d.expiryDate || '',
          scanSource: d.scanSource,
          pageCount: d.pageCount || 1,
          notes: 'أرشفة من ملف العميل الموحد',
        })),
      });
      setStagedClientDocs([]);
      await loadClientDocuments(selectedClient);
      setFeedback(`تم حفظ ${res.documents.length} مستند في مجلد العميل "${selectedClient.name}" بالأرشيف`);
      setTimeout(() => setFeedback(null), 4000);
    } finally {
      setSavingClientDocs(false);
    }
  };

  return (
    <div className="w-full flex-1 flex flex-col items-center justify-center min-h-0 text-[#071115]" dir="rtl">
      <div className="fin-window w-full max-w-[1200px] max-h-[calc(100dvh-76px)] mx-auto my-auto flex flex-col overflow-hidden">

      {/* Header 3D */}
      <div className="fin-window-header px-5 py-3 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3">
          <div className="fin-header-badge w-9 h-9 rounded-xl flex items-center justify-center shrink-0">
            <ContactRound className="w-5 h-5 stroke-[2.4]" />
          </div>
          <div>
            <h2 className="text-base font-black tracking-tight text-white flex items-center gap-2">
              <span>إدارة العملاء وملفاتهم الموحدة</span>
            </h2>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {canCreateClient && (
            <button
              type="button"
              onClick={() => setShowAddModal(true)}
              className="fin-btn-gold h-8 px-3.5 rounded-lg text-xs flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>إضافة عميل جديد</span>
            </button>
          )}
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

      {/* جسم النافذة الفضي القابل للتمرير */}
      <div className="p-3.5 sm:p-4 space-y-3.5 bg-[#e5ebef] flex-1 min-h-0 overflow-y-auto">

      {feedback && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-3 rounded-xl text-sm font-bold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {/* Search */}
      <div className="fin-panel p-3 flex items-center gap-3">
        <Search className="w-5 h-5 text-slate-400 shrink-0 mr-1" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="ابحث باسم العميل، رقم الهاتف، المدينة، أو الرمز المحاسبي..."
          className="flex-1 bg-transparent text-sm font-semibold text-slate-800 placeholder:text-slate-400 focus:outline-none"
        />
        <span className="text-xs font-black text-slate-500 px-2">العدد: {clients.length}</span>
      </div>

      {/* Clients Grid */}
      {clients.length === 0 ? (
        <div className="fin-panel p-10 text-center">
          <ContactRound className="w-12 h-12 text-slate-300 mx-auto mb-3" />
          <p className="text-sm font-bold text-slate-600">لا يوجد عملاء مطابقون للبحث.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {clients.map((client) => {
            const txCount = transactions.filter(
              (t) =>
                t.accountId === client.id ||
                t.senderName === client.name ||
                t.receiverName === client.name
            ).length;
            return (
              <div
                key={client.id}
                className="fin-panel p-4 hover:shadow-md transition-shadow flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-[#1b3a4b]/10 text-[#1b3a4b] flex items-center justify-center font-black text-sm shrink-0">
                        {client.name.slice(0, 2)}
                      </div>
                      <div className="min-w-0">
                        <h3 className="font-black text-[#142238] text-sm truncate">{client.name}</h3>
                        <span className="text-[11px] font-mono text-slate-400">
                          {client.code || client.id}
                        </span>
                      </div>
                    </div>
                    <span className="text-[11px] font-bold bg-amber-50 text-amber-800 px-2 py-0.5 rounded-lg border border-amber-200 shrink-0">
                      {txCount} عملية
                    </span>
                  </div>

                  <div className="mt-3 space-y-1 text-xs text-slate-600">
                    {client.phone && (
                      <div className="flex items-center gap-1.5">
                        <Phone className="w-3.5 h-3.5 text-slate-400" />
                        <span className="font-mono font-bold">{client.phone}</span>
                      </div>
                    )}
                    {(client.city || client.address) && (
                      <div className="flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-slate-400" />
                        <span className="truncate">{[client.city, client.address].filter(Boolean).join(' - ')}</span>
                      </div>
                    )}
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-2 pt-3 border-t border-slate-100 text-xs">
                    <div className="bg-slate-50 rounded-xl p-2">
                      <div className="text-[10px] text-slate-500 font-bold">رصيد الدولار</div>
                      <div
                        className={`font-mono font-black ${
                          client.balanceUSD >= 0 ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        ${client.balanceUSD.toLocaleString()}
                      </div>
                    </div>
                    <div className="bg-slate-50 rounded-xl p-2">
                      <div className="text-[10px] text-slate-500 font-bold">رصيد الدينار</div>
                      <div
                        className={`font-mono font-black ${
                          client.balanceIQD >= 0 ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {client.balanceIQD.toLocaleString()} د.ع
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedClient(client);
                      setProfileTab('documents');
                    }}
                    className="flex-1 py-2 rounded-xl bg-[#1b3a4b] hover:bg-[#142238] text-white text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <FolderOpen className="w-3.5 h-3.5 text-amber-300" />
                    <span>الملف والمستندات</span>
                  </button>
                  {onNavigateToStatement && (
                    <button
                      type="button"
                      onClick={() => onNavigateToStatement(client.id)}
                      className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
                    >
                      كشف حساب
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      </div>

      </div>

      {/* Add Client Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveClient}
            className="fin-window w-full max-w-md overflow-hidden"
          >
            <div className="fin-window-header px-5 py-3.5 flex items-center justify-between">
              <h3 className="font-black text-sm text-white">إضافة عميل جديد</h3>
              <button
                type="button"
                onClick={closeAddClientModal}
                className="text-white/80 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">اسم العميل *</label>
                <input
                  type="text"
                  required
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">رقم الهاتف</label>
                  <input
                    type="text"
                    value={clientPhone}
                    onChange={(e) => setClientPhone(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">المدينة</label>
                  <input
                    type="text"
                    value={clientCity}
                    onChange={(e) => setClientCity(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">العنوان</label>
                <input
                  type="text"
                  value={clientAddress}
                  onChange={(e) => setClientAddress(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">ملاحظات</label>
                <textarea
                  rows={2}
                  value={clientNotes}
                  onChange={(e) => setClientNotes(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
            </div>
            <div className="fin-footer-bar no-print px-4 py-2.5 flex flex-wrap items-center justify-start gap-2.5 shrink-0">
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
                onClick={resetAddClientFields}
                className="fin-btn-silver h-9 px-5 rounded-lg text-xs font-black flex items-center gap-1.5 cursor-pointer"
              >
                <FilePlus2 className="w-3.5 h-3.5 text-[#102027]" />
                <span>جديد</span>
              </button>

              <button
                type="button"
                onClick={closeAddClientModal}
                className="fin-btn-danger h-9 px-5 rounded-lg text-xs font-black flex items-center gap-1.5 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>إلغاء</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Unified Client Profile Modal */}
      {selectedClient && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5">
          <div className="fin-window w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
            {/* Modal Header */}
            <div className="fin-window-header px-5 py-3.5 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-3">
                <div className="fin-header-badge w-10 h-10 rounded-xl flex items-center justify-center">
                  <UserCheck className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-black text-base sm:text-lg">{selectedClient.name}</h3>
                  <div className="text-xs text-slate-200/85 flex flex-wrap items-center gap-3">
                    {selectedClient.phone && <span className="font-mono">{selectedClient.phone}</span>}
                    {selectedClient.city && <span>{selectedClient.city}</span>}
                    <span className="font-mono text-amber-300 font-bold">
                      USD: ${selectedClient.balanceUSD.toLocaleString()} | IQD: {selectedClient.balanceIQD.toLocaleString()}
                    </span>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={closeClientProfile}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Profile Tabs */}
            <div className="bg-slate-50 border-b border-slate-200 px-5 py-2.5 flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setProfileTab('documents')}
                className={`px-4 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 cursor-pointer ${
                  profileTab === 'documents'
                    ? 'bg-[#1b3a4b] text-white shadow-xs'
                    : 'bg-white text-slate-600 border border-slate-200'
                }`}
              >
                <IdCard className="w-4 h-4" />
                <span>المستندات والهويات المؤرشفة ({clientArchivedDocs.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setProfileTab('transfers')}
                className={`px-4 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 cursor-pointer ${
                  profileTab === 'transfers'
                    ? 'bg-[#1b3a4b] text-white shadow-xs'
                    : 'bg-white text-slate-600 border border-slate-200'
                }`}
              >
                <ArrowLeftRight className="w-4 h-4" />
                <span>الحوالات والعمليات ({selectedClientTransfers.length})</span>
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {profileTab === 'documents' ? (
                <TransferDocumentsPanel
                  mode="client"
                  clientName={selectedClient.name}
                  clientPhone={selectedClient.phone}
                  stagedDocs={stagedClientDocs}
                  onChangeStagedDocs={setStagedClientDocs}
                  archivedDocs={clientArchivedDocs}
                  isLoadingArchived={loadingClientDocs}
                  canAddDocs={canAddDocs}
                  canViewSensitiveDocs={canViewSensitiveDocs}
                  canDeleteSensitiveDocs={canDeleteSensitiveDocs}
                  onDeletedArchivedDoc={(docId) =>
                    setClientArchivedDocs((prev) => prev.filter((d) => d.docId !== docId))
                  }
                  onSaveDirectToArchive={handleSaveDirectClientDocs}
                  isSavingDirect={savingClientDocs}
                />
              ) : selectedClientTransfers.length === 0 ? (
                <div className="p-8 text-center text-slate-500 text-sm font-bold">
                  لا توجد حوالات أو حركات مسجلة لهذا العميل حتى الآن.
                </div>
              ) : (
                <div className="overflow-x-auto border border-slate-200 rounded-xl">
                  <table className="w-full text-right border-collapse text-xs sm:text-sm">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 font-black text-slate-600">
                        <th className="py-2.5 px-3">الرمز</th>
                        <th className="py-2.5 px-3">التاريخ</th>
                        <th className="py-2.5 px-3">البيان / العملية</th>
                        <th className="py-2.5 px-3">المرسل / المستلم</th>
                        <th className="py-2.5 px-3">المبلغ</th>
                        <th className="py-2.5 px-3">الحالة</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {selectedClientTransfers.map((tx) => (
                        <tr key={tx.id} className="hover:bg-slate-50">
                          <td className="py-2.5 px-3 font-mono font-bold text-[#1b3a4b]">{tx.code}</td>
                          <td className="py-2.5 px-3 font-mono text-xs text-slate-500">{tx.createdAt}</td>
                          <td className="py-2.5 px-3 font-bold text-[#142238]">{tx.titleAr}</td>
                          <td className="py-2.5 px-3 text-xs text-slate-600">
                            {tx.senderName} ← {tx.receiverName}
                          </td>
                          <td className="py-2.5 px-3 font-mono font-black text-emerald-700">
                            {tx.amount.toLocaleString()} {tx.currency}
                          </td>
                          <td className="py-2.5 px-3 text-xs font-bold">
                            {tx.status === 'completed'
                              ? 'مكتملة'
                              : tx.status === 'canceled'
                              ? 'ملغاة'
                              : 'قيد التسليم'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
