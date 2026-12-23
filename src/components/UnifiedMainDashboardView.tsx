import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  Clock,
  Coins,
  FolderArchive,
  RefreshCw,
  Search,
  SendHorizontal,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import { ArchivedBook, SystemUser } from '../types';
import { AccountItem, TransactionRecord } from '../modules/smart-ledger/types';
import { AuthArchiveService } from '../services/authArchive';
import { hasAnyArchivePermission, hasAnyExchangePermission } from '../services/unifiedPermissions';

interface UnifiedMainDashboardViewProps {
  currentUser: SystemUser;
  archivedBooksCount: number;
  departmentsCount: number;
  archivedBooks: ArchivedBook[];
  onNavigateSection: (target: string) => void;
}

export const UnifiedMainDashboardView: React.FC<UnifiedMainDashboardViewProps> = ({
  currentUser,
  archivedBooksCount,
  departmentsCount,
  onNavigateSection,
}) => {
  const [accounts, setAccounts] = useState<AccountItem[]>([]);
  const [transactions, setTransactions] = useState<TransactionRecord[]>([]);
  const [docsCount, setDocsCount] = useState<number>(0);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const loadSummary = async () => {
    setIsLoading(true);
    try {
      const [dbRes, docsRes] = await Promise.all([
        fetch('/api/database', { headers: AuthArchiveService.getAuthHeaders() })
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null),
        AuthArchiveService.searchSharedArchive({ limit: 500 }).catch(() => []),
      ]);

      if (dbRes?.success && dbRes?.data) {
        if (Array.isArray(dbRes.data.accounts)) setAccounts(dbRes.data.accounts);
        if (Array.isArray(dbRes.data.transactions)) setTransactions(dbRes.data.transactions);
      }
      setDocsCount(Array.isArray(docsRes) ? docsRes.length : 0);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void loadSummary();
  }, [currentUser.id]);

  const metrics = useMemo(() => {
    const cashBoxes = accounts.filter((a) => a.type === 'cash_box' || a.systemType === 'cash_box');
    const totalBoxUSD = cashBoxes.reduce((s, a) => s + (Number(a.balanceUSD) || 0), 0);
    const totalBoxIQD = cashBoxes.reduce((s, a) => s + (Number(a.balanceIQD) || 0), 0);
    const clientsCount = accounts.filter((a) => a.type === 'client').length;
    const tempAccountsCount = accounts.filter((a) => a.type === 'temporary' || a.isTemporary).length;

    const todayStr = new Date().toISOString().slice(0, 10);
    const transfersList = transactions.filter(
      (t) =>
        t.type === 'transfer_outgoing' ||
        t.type === 'transfer_incoming' ||
        t.type === 'issue_transfer' ||
        t.type === 'payout_transfer' ||
        t.type === 'transfer'
    );
    const pendingTransfers = transfersList.filter(
      (t) => t.status === 'pending' || t.status === 'ready_for_pickup' || t.status === 'processing'
    );
    const todayTransfers = transfersList.filter((t) => (t.createdAt || '').startsWith(todayStr));
    const recentTransfers = [...transfersList]
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
      .slice(0, 7);

    return {
      cashBoxes,
      totalBoxUSD,
      totalBoxIQD,
      clientsCount,
      tempAccountsCount,
      pendingTransfersCount: pendingTransfers.length,
      todayTransfersCount: todayTransfers.length,
      totalTransfersCount: transfersList.length,
      recentTransfers,
    };
  }, [accounts, transactions]);

  const isAdmin = currentUser.role === 'admin' || currentUser.username === 'admin';
  const canLedger = isAdmin || hasAnyExchangePermission(currentUser);
  const canArchive = isAdmin || hasAnyArchivePermission(currentUser);

  return (
    <div className="space-y-5 w-full mx-auto text-right" dir="rtl">
      {/* Executive Header */}
      <div className="bg-gradient-to-l from-[#142238] via-[#1b3a4b] to-[#234b60] rounded-2xl p-5 sm:p-6 text-white shadow-xl border border-white/15 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-amber-300 text-xs font-black mb-1">
            <span>النظام الموحد للصيرفة والحوالات والأرشفة الذكية</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-black">
            أهلاً بك، {currentUser.displayName || currentUser.username}
          </h2>
          <p className="text-xs text-slate-200/85 mt-1">
            {currentUser.branchName ? `الفرع: ${currentUser.branchName}` : 'الفرع الرئيسي'}
            {currentUser.linkedCashBoxName ? ` · الصندوق المرتبط: ${currentUser.linkedCashBoxName}` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canLedger && (
            <>
              <button
                type="button"
                onClick={() => onNavigateSection('smart_ledger:issue_transfer')}
                className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#142238] font-black text-xs flex items-center gap-1.5 shadow cursor-pointer"
              >
                <SendHorizontal className="w-4 h-4" />
                <span>إصدار حوالة</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigateSection('smart_ledger:payout_transfer')}
                className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#142238] font-black text-xs flex items-center gap-1.5 shadow cursor-pointer"
              >
                <ArrowDownLeft className="w-4 h-4" />
                <span>تسليم حوالة</span>
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => void loadSummary()}
            disabled={isLoading}
            className="px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
            <span>تحديث</span>
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-md">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500">
            <span>أرصدة الصناديق (USD)</span>
            <Wallet className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-black text-[#142238] mt-1 font-mono">
            ${metrics.totalBoxUSD.toLocaleString()}
          </div>
          <div className="text-[11px] font-bold text-slate-500 mt-1 font-mono">
            {metrics.totalBoxIQD.toLocaleString()} د.ع
          </div>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-md">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500">
            <span>حوالات بانتظار التسليم</span>
            <ArrowLeftRight className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-2xl font-black text-amber-600 mt-1 font-mono">
            {metrics.pendingTransfersCount}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            حوالات اليوم: {metrics.todayTransfersCount} · الإجمالي: {metrics.totalTransfersCount}
          </div>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-md">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500">
            <span>الأرشيف والمستندات</span>
            <FolderArchive className="w-4 h-4 text-[#1b3a4b]" />
          </div>
          <div className="text-2xl font-black text-[#142238] mt-1 font-mono">
            {archivedBooksCount + docsCount}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            {docsCount} هوية ومستند حوالة · {archivedBooksCount} كتاب · {departmentsCount} مجلد
          </div>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-md">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500">
            <span>العملاء والحسابات المؤقتة</span>
            <Users className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="text-2xl font-black text-[#142238] mt-1 font-mono">
            {metrics.clientsCount} عميل
          </div>
          <div className="text-[11px] text-orange-600 font-bold mt-1">
            {metrics.tempAccountsCount} حساب مؤقت
          </div>
        </div>
      </div>

      {/* Quick Actions + Live Panels */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Recent Transfers */}
        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 shadow-md overflow-hidden">
          <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-sm font-black text-[#142238] flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-amber-500" />
              <span>أحدث الحوالات في النظام</span>
            </h3>
            {canLedger && (
              <button
                type="button"
                onClick={() => onNavigateSection('smart_ledger:transfers')}
                className="text-xs font-bold text-[#1b3a4b] hover:underline cursor-pointer"
              >
                عرض الكل ←
              </button>
            )}
          </div>
          {metrics.recentTransfers.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500 font-bold">
              لا توجد حوالات مسجلة حتى الآن.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-right border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50/70 border-b border-slate-200 text-slate-500 font-black">
                    <th className="py-2.5 px-3">رقم الحوالة</th>
                    <th className="py-2.5 px-3">المرسل ← المستلم</th>
                    <th className="py-2.5 px-3">المبلغ</th>
                    <th className="py-2.5 px-3">الحالة</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {metrics.recentTransfers.map((tx) => (
                    <tr key={tx.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-3 font-mono font-black text-[#1b3a4b]">{tx.code}</td>
                      <td className="py-2.5 px-3 font-bold text-slate-800">
                        {tx.senderName} ← {tx.receiverName}
                      </td>
                      <td className="py-2.5 px-3 font-mono font-black text-emerald-700">
                        {Number(tx.amount || 0).toLocaleString()} {tx.currency}
                      </td>
                      <td className="py-2.5 px-3">
                        <span
                          className={`px-2 py-0.5 rounded-lg text-[10px] font-black ${
                            tx.status === 'completed'
                              ? 'bg-emerald-50 text-emerald-700'
                              : tx.status === 'canceled'
                              ? 'bg-rose-50 text-rose-700'
                              : 'bg-amber-50 text-amber-800'
                          }`}
                        >
                          {tx.status === 'completed'
                            ? 'مُسلّمة'
                            : tx.status === 'canceled'
                            ? 'ملغاة'
                            : 'قيد التسليم'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Cash Boxes & Quick Links */}
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-md p-4 space-y-3">
            <h3 className="text-sm font-black text-[#142238] flex items-center gap-2 border-b border-slate-100 pb-2.5">
              <Coins className="w-4 h-4 text-amber-500" />
              <span>أرصدة الصناديق الحالية</span>
            </h3>
            {metrics.cashBoxes.length === 0 ? (
              <p className="text-xs text-slate-500">لا توجد صناديق نقدية معرفة.</p>
            ) : (
              <div className="space-y-2">
                {metrics.cashBoxes.map((box) => (
                  <div
                    key={box.id}
                    className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/70 flex items-center justify-between gap-2 text-xs"
                  >
                    <span className="font-black text-[#142238] truncate">{box.name}</span>
                    <div className="text-left font-mono shrink-0">
                      <div className="font-black text-emerald-700">
                        ${Number(box.balanceUSD || 0).toLocaleString()}
                      </div>
                      <div className="text-[10px] font-bold text-slate-500">
                        {Number(box.balanceIQD || 0).toLocaleString()} د.ع
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-md p-4 space-y-2">
            <h3 className="text-xs font-black text-slate-500 mb-2">وصول سريع</h3>
            {canLedger && (
              <button
                type="button"
                onClick={() => onNavigateSection('smart_ledger:temporary_accounts')}
                className="w-full py-2 px-3 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-xs font-black text-[#142238] flex items-center justify-between cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-orange-500" /> الحسابات المؤقتة
                </span>
                <span>←</span>
              </button>
            )}
            {canArchive && (
              <>
                <button
                  type="button"
                  onClick={() => onNavigateSection('archive')}
                  className="w-full py-2 px-3 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-xs font-black text-[#142238] flex items-center justify-between cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <FolderArchive className="w-4 h-4 text-amber-500" /> نظام الأرشفة والمستندات
                  </span>
                  <span>←</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateSection('explorer')}
                  className="w-full py-2 px-3 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-xs font-black text-[#142238] flex items-center justify-between cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <Search className="w-4 h-4 text-[#1b3a4b]" /> البحث في الأرشيف
                  </span>
                  <span>←</span>
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
