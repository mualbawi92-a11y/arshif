import React, { useState, useMemo, useEffect } from 'react';
import { 
  Building2, 
  Search, 
  Plus, 
  Pencil, 
  Trash2, 
  Phone, 
  MapPin, 
  FileText, 
  Printer, 
  RotateCcw, 
  X, 
  Check, 
  CheckCircle2, 
  Lock, 
  Unlock, 
  SendHorizontal, 
  Wallet,
  ArrowRightLeft,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  AlertCircle,
  Save,
  FilePlus2,
  KeyRound,
  ShieldCheck,
  UserPlus,
  UserCheck
} from 'lucide-react';
import { AccountItem, CurrencyCode, CurrencyRate, TransactionRecord } from '../../../types';
import { INITIAL_PROGRAM_CITIES } from '../../../data/initialData';
import { ALL_WORLD_CURRENCIES, SystemCurrencyItem } from '../../../data/allCurrenciesData';
import { WindowActionBar } from '../../common/WindowActionBar';
import { canUserDoAction } from '../../../utils/permissions';
import { AuthArchiveService } from '../../../../../services/authArchive';
import { hasUnifiedPermission } from '../../../../../services/unifiedPermissions';
import { SectionActionPerms, SystemUser } from '../../../../../types';

export interface WebBankAccountsScreenProps {
  accounts: AccountItem[];
  transactions?: TransactionRecord[];
  currencies?: CurrencyRate[];
  onAddAccount: (acc: AccountItem) => void;
  onUpdateAccount?: (acc: AccountItem) => void;
  onDeleteAccount?: (id: string) => void;
  onToggleLockAccount?: (id: string) => void;
  onPayoutTransfer?: (id: string, notes?: string, onAgentAccount?: boolean, targetAccountId?: string) => void;
  onClose?: () => void;
  onNavigateToStatement?: (accountId: string) => void;
  onNavigateToPayout?: () => void;
  onOpenIssueTransferWithBank?: (bankName: string, bankContact: string) => void;
  companyName?: string;
  systemUser?: string;
}

export const WebBankAccountsScreen: React.FC<WebBankAccountsScreenProps> = ({
  accounts,
  transactions = [],
  currencies = [],
  onAddAccount,
  onUpdateAccount,
  onDeleteAccount,
  onToggleLockAccount,
  onPayoutTransfer,
  onClose,
  onNavigateToStatement,
  onNavigateToPayout,
  companyName = '',
  systemUser = 'المدير المالي',
}) => {
  // تصفية حسابات البنوك فقط من دليل الحسابات
  const bankAccounts = useMemo(() => {
    return accounts.filter(a => a.type === 'bank');
  }, [accounts]);

  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCityFilter, setSelectedCityFilter] = useState('all');

  // نوافذ الإضافة والتعديل
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingBankId, setEditingBankId] = useState<string | null>(null);

  // اختيار حساب الوكيل من فئة البنوك في دليل الحسابات
  const [selectedBankAccountId, setSelectedBankAccountId] = useState<string>('');

  // حقول نموذج الوكيل (العنوان ورقم الموبايل الخاص به)
  const [bankCode, setBankCode] = useState('');
  const [bankName, setBankName] = useState('');
  const [bankAddress, setBankAddress] = useState('');
  const [bankPhone, setBankPhone] = useState('');
  const [bankCity, setBankCity] = useState('بغداد');
  const [bankCurrencies, setBankCurrencies] = useState<CurrencyCode[]>(['IQD', 'USD']);
  const [bankNotes, setBankNotes] = useState('');

  // جلب العملات المفعلة فعلياً في البرنامج
  const activeProgramCurrencies = useMemo(() => {
    const savedSystem = localStorage.getItem('smart_ledger_system_currencies');
    if (savedSystem) {
      try {
        const parsed: SystemCurrencyItem[] = JSON.parse(savedSystem);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const active = parsed.filter((c) => c.isActive);
          if (active.length > 0) {
            return active.map((c) => ({
              code: c.code as CurrencyCode,
              nameAr: c.nameAr,
              symbol: c.symbol || c.code,
              flag: c.flag || '🌐',
            }));
          }
        }
      } catch {}
    }
    if (currencies && currencies.length > 0) {
      return currencies.map((c) => ({
        code: c.code,
        nameAr: c.nameAr,
        symbol: c.code === 'IQD' ? 'د.ع' : c.code === 'USD' ? '$' : c.code,
        flag: c.flag || '🌐',
      }));
    }
    return ALL_WORLD_CURRENCIES.filter((c) => c.isActive).map((c) => ({
      code: c.code as CurrencyCode,
      nameAr: c.nameAr,
      symbol: c.symbol || c.code,
      flag: c.flag || '🌐',
    }));
  }, [currencies, isModalOpen]);

  const toggleBankCurrency = (code: CurrencyCode) => {
    setBankCurrencies((prev) => {
      if (prev.includes(code)) {
        if (prev.length <= 1) return prev;
        return prev.filter((c) => c !== code);
      }
      return [...prev, code];
    });
  };

  // تأكيد الحذف
  const [bankToDelete, setBankToDelete] = useState<AccountItem | null>(null);
  const [payableModalBank, setPayableModalBank] = useState<AccountItem | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const getAgentPayableTransfers = (bank: AccountItem) => {
    const cleanName = bank.name.trim();
    return transactions.filter((t) => {
      const isPayable =
        t.status === 'ready_for_pickup' ||
        t.status === 'pending' ||
        t.status === 'processing';
      if (!isPayable) return false;
      if (t.originAgentId === bank.id) return false;
      return (
        t.agentBankId === bank.id ||
        (Boolean(cleanName) && String(t.agentName || '').trim() === cleanName)
      );
    });
  };

  // إدارة حسابات دخول الوكلاء (يوزر + كلمة مرور + صلاحيات الوكيل)
  const [agentLoginUsers, setAgentLoginUsers] = useState<SystemUser[]>([]);
  const [loginModalBank, setLoginModalBank] = useState<AccountItem | null>(null);
  const [loginModalError, setLoginModalError] = useState('');
  const [loginModalSuccess, setLoginModalSuccess] = useState('');
  const [newAgentUsername, setNewAgentUsername] = useState('');
  const [newAgentDisplayName, setNewAgentDisplayName] = useState('');
  const [newAgentPassword, setNewAgentPassword] = useState('');
  const [newAgentCanIssue, setNewAgentCanIssue] = useState(true);
  const [newAgentCanPayout, setNewAgentCanPayout] = useState(true);
  const [newAgentCanTransfers, setNewAgentCanTransfers] = useState(true);
  const [newAgentCanStatement, setNewAgentCanStatement] = useState(true);
  const [isSavingAgentUser, setIsSavingAgentUser] = useState(false);
  const [resetAgentPassUserId, setResetAgentPassUserId] = useState<string | null>(null);
  const [resetAgentPassValue, setResetAgentPassValue] = useState('');
  const [confirmDeleteAgentUserId, setConfirmDeleteAgentUserId] = useState<string | null>(null);

  const archiveActor = AuthArchiveService.getCurrentUser();
  const canCreateAgentUsers =
    archiveActor?.role === 'admin' || hasUnifiedPermission(archiveActor, 'users', 'create');
  const canEditAgentUsers =
    archiveActor?.role === 'admin' || hasUnifiedPermission(archiveActor, 'users', 'edit');
  const canDeleteAgentUsers =
    archiveActor?.role === 'admin' || hasUnifiedPermission(archiveActor, 'users', 'delete');

  const canCreateBank = canUserDoAction(null, 'bank_accounts', 'create');
  const canEditBank = canUserDoAction(null, 'bank_accounts', 'edit');
  const canDeleteBank = canUserDoAction(null, 'bank_accounts', 'delete');
  const canPrintBank = canUserDoAction(null, 'bank_accounts', 'print');

  const loadAgentLoginUsers = async () => {
    try {
      const list = await AuthArchiveService.getUsers('agents');
      setAgentLoginUsers(list);
    } catch {
      setAgentLoginUsers([]);
    }
  };

  useEffect(() => {
    void loadAgentLoginUsers();
  }, []);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const showError = (msg: string) => {
    setErrorBanner(msg);
    setTimeout(() => setErrorBanner(null), 4000);
  };

  const openAgentLoginModal = (bank: AccountItem) => {
    setLoginModalBank(bank);
    setLoginModalError('');
    setLoginModalSuccess('');
    setNewAgentUsername('');
    setNewAgentDisplayName(bank.name || '');
    setNewAgentPassword('');
    setNewAgentCanIssue(true);
    setNewAgentCanPayout(true);
    setNewAgentCanTransfers(true);
    setNewAgentCanStatement(true);
    setResetAgentPassUserId(null);
    setResetAgentPassValue('');
    setConfirmDeleteAgentUserId(null);
    void loadAgentLoginUsers();
  };

  const handleCreateAgentLoginUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!loginModalBank || !canCreateAgentUsers) return;
    setLoginModalError('');
    setLoginModalSuccess('');
    const cleanUser = newAgentUsername.trim();
    if (!cleanUser || newAgentPassword.length < 4) {
      setLoginModalError('يرجى إدخال اسم المستخدم وكلمة مرور لا تقل عن 4 أحرف.');
      return;
    }
    setIsSavingAgentUser(true);
    try {
      const emptyRow: SectionActionPerms = { view: false, create: false, edit: false, delete: false, print: false };
      const sectionPermissions: Record<string, SectionActionPerms> = {
        issue_transfer: newAgentCanIssue
          ? { view: true, create: true, edit: false, delete: false, print: true }
          : { ...emptyRow },
        payout_transfer: newAgentCanPayout
          ? { view: true, create: true, edit: false, delete: false, print: true }
          : { ...emptyRow },
        transfers: newAgentCanTransfers
          ? { view: true, create: false, edit: false, delete: false, print: true }
          : { ...emptyRow },
        statement: newAgentCanStatement
          ? { view: true, create: false, edit: false, delete: false, print: true }
          : { ...emptyRow },
      };

      const ledgerScreens = Object.entries(sectionPermissions)
        .filter(([, p]) => p.view)
        .map(([k]) => k);

      await AuthArchiveService.createUser({
        username: cleanUser,
        displayName: newAgentDisplayName.trim() || loginModalBank.name,
        password: newAgentPassword,
        role: 'employee',
        accountKind: 'agent',
        linkedAgentId: loginModalBank.id,
        linkedAgentName: loginModalBank.name,
        permissions: {
          canAccessTransfers: false,
          canAccessTravelers: false,
          allowedFolderIds: [],
          canArchiveBooks: false,
          canArchiveDocuments: false,
          canScan: false,
          canSearchSharedArchive: false,
          canAccessSmartLedger: true,
          canViewSensitiveDocs: false,
          canAddTransferDocs: Boolean(newAgentCanIssue || newAgentCanPayout),
          canDeleteSensitiveDocs: false,
          canManageArchiveFolders: false,
          canViewAuditLogs: false,
          ledgerScreens,
          sectionPermissions,
        },
      });
      setNewAgentUsername('');
      setNewAgentPassword('');
      setLoginModalSuccess(`تم إنشاء حساب الدخول (${cleanUser}) للوكيل بنجاح.`);
      await loadAgentLoginUsers();
    } catch (err: any) {
      setLoginModalError(err?.message || 'تعذر إنشاء حساب الوكيل');
    } finally {
      setIsSavingAgentUser(false);
    }
  };

  const handleToggleAgentUserPerm = async (
    target: SystemUser,
    sectionKey: 'issue_transfer' | 'payout_transfer' | 'transfers' | 'statement'
  ) => {
    if (!canEditAgentUsers) return;
    setLoginModalError('');
    const currentSp = target.permissions?.sectionPermissions || {};
    const nextEnabled = !Boolean(currentSp[sectionKey]?.view);
    const updatedSp: Record<string, SectionActionPerms> = {
      ...currentSp,
      [sectionKey]: nextEnabled
        ? {
            view: true,
            create: sectionKey === 'issue_transfer' || sectionKey === 'payout_transfer',
            edit: false,
            delete: false,
            print: true,
          }
        : { view: false, create: false, edit: false, delete: false, print: false },
    };
    const ledgerScreens = ['issue_transfer', 'payout_transfer', 'transfers', 'statement'].filter((k) =>
      Boolean(updatedSp[k]?.view)
    );
    try {
      const updated = await AuthArchiveService.updateUser(target.id, {
        permissions: {
          ...target.permissions,
          ledgerScreens,
          canAddTransferDocs: Boolean(updatedSp.issue_transfer?.view || updatedSp.payout_transfer?.view),
          sectionPermissions: updatedSp,
        },
      });
      setAgentLoginUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
      setLoginModalSuccess(`تم تحديث صلاحيات الحساب (${updated.username}).`);
    } catch (err: any) {
      setLoginModalError(err?.message || 'تعذر تحديث صلاحيات الوكيل');
    }
  };

  const handleToggleAgentUserActive = async (target: SystemUser) => {
    if (!canEditAgentUsers) return;
    setLoginModalError('');
    try {
      const updated = await AuthArchiveService.updateUser(target.id, { active: !target.active });
      setAgentLoginUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
      setLoginModalSuccess(updated.active ? `تم تفعيل (${updated.username}).` : `تم قفل (${updated.username}).`);
    } catch (err: any) {
      setLoginModalError(err?.message || 'تعذر تغيير حالة الحساب');
    }
  };

  const handleSaveAgentUserPassword = async (userId: string) => {
    if (!canEditAgentUsers) return;
    if (resetAgentPassValue.length < 4) {
      setLoginModalError('كلمة المرور يجب أن تكون 4 أحرف على الأقل.');
      return;
    }
    setLoginModalError('');
    try {
      await AuthArchiveService.updateUser(userId, { password: resetAgentPassValue });
      setResetAgentPassUserId(null);
      setResetAgentPassValue('');
      setLoginModalSuccess('تم تحديث كلمة مرور الوكيل بنجاح.');
    } catch (err: any) {
      setLoginModalError(err?.message || 'تعذر تحديث كلمة المرور');
    }
  };

  const handleDeleteAgentLoginUser = async (userId: string) => {
    if (!canDeleteAgentUsers) return;
    setLoginModalError('');
    try {
      await AuthArchiveService.deleteUser(userId);
      setConfirmDeleteAgentUserId(null);
      setAgentLoginUsers((prev) => prev.filter((u) => u.id !== userId));
      setLoginModalSuccess('تم حذف حساب دخول الوكيل بنجاح.');
    } catch (err: any) {
      setLoginModalError(err?.message || 'تعذر حذف حساب الوكيل');
    }
  };

  // توليد كود تلقائي للبنوك (يبدأ بـ 200)
  const getNextBankCode = () => {
    const existingCodes = bankAccounts
      .map(b => parseInt(b.code || '0', 10))
      .filter(n => !isNaN(n) && n >= 200);
    if (existingCodes.length === 0) return '201';
    return String(Math.max(...existingCodes) + 1);
  };

  // عند اختيار حساب بنك من القائمة المنسدلة لدليل الحسابات
  const handleSelectBankAccountOption = (accId: string) => {
    setSelectedBankAccountId(accId);
    if (accId === '__NEW__') {
      setBankCode(getNextBankCode());
      setBankName('');
      setBankAddress('');
      setBankPhone('');
      setBankCity('بغداد');
      setBankNotes('');
      setBankCurrencies(['IQD', 'USD']);
    } else {
      const selected = bankAccounts.find(b => b.id === accId);
      if (selected) {
        setBankCode(selected.code || '');
        setBankName(selected.name);
        setBankAddress(selected.address || selected.notes || '');
        setBankPhone(selected.phone || '');
        setBankCity(selected.city || 'بغداد');
        setBankCurrencies(selected.currencies && selected.currencies.length > 0 ? selected.currencies : ['IQD', 'USD']);
        setBankNotes(selected.notes || '');
      }
    }
  };

  const handleOpenAddModal = () => {
    setEditingBankId(null);
    if (bankAccounts.length > 0) {
      // اختيار أول حساب بنك تلقائياً لراحة المستخدم
      const firstBank = bankAccounts[0];
      setSelectedBankAccountId(firstBank.id);
      setBankCode(firstBank.code || '');
      setBankName(firstBank.name);
      setBankAddress(firstBank.address || firstBank.notes || '');
      setBankPhone(firstBank.phone || '');
      setBankCity(firstBank.city || 'بغداد');
      setBankCurrencies(firstBank.currencies && firstBank.currencies.length > 0 ? firstBank.currencies : ['IQD', 'USD']);
      setBankNotes(firstBank.notes || '');
    } else {
      setSelectedBankAccountId('__NEW__');
      setBankCode(getNextBankCode());
      setBankName('');
      setBankAddress('');
      setBankPhone('');
      setBankCity('بغداد');
      setBankCurrencies(['IQD', 'USD']);
      setBankNotes('');
    }
    setIsModalOpen(true);
  };

  const resetBankModalFields = () => {
    setEditingBankId(null);
    setSelectedBankAccountId('__NEW__');
    setBankCode(getNextBankCode());
    setBankName('');
    setBankAddress('');
    setBankPhone('');
    setBankCity('بغداد');
    const defaults = activeProgramCurrencies.slice(0, 2).map((c) => c.code);
    setBankCurrencies(defaults.length > 0 ? defaults : ['IQD']);
    setBankNotes('');
  };

  const closeBankModal = () => {
    setIsModalOpen(false);
    setEditingBankId(null);
    setSelectedBankAccountId('');
    setBankCode('');
    setBankName('');
    setBankAddress('');
    setBankPhone('');
    setBankCity('بغداد');
    setBankCurrencies(['IQD', 'USD']);
    setBankNotes('');
  };

  const handleOpenEditModal = (bank: AccountItem) => {
    setEditingBankId(bank.id);
    setSelectedBankAccountId(bank.id);
    setBankCode(bank.code || '');
    setBankName(bank.name);
    setBankAddress(bank.address || bank.notes || '');
    setBankPhone(bank.phone || '');
    setBankCity(bank.city || 'بغداد');
    setBankCurrencies(bank.currencies && bank.currencies.length > 0 ? bank.currencies : ['IQD', 'USD']);
    setBankNotes(bank.notes || '');
    setIsModalOpen(true);
  };

  const handleSaveBank = (e: React.FormEvent) => {
    e.preventDefault();
    if (editingBankId ? !canEditBank : !canCreateBank) {
      showError('ليس لديك صلاحية تنفيذ هذا الإجراء في إدارة الوكلاء');
      return;
    }
    if (!bankName.trim()) {
      showError('يرجى اختيار أو إدخال اسم الوكيل');
      return;
    }

    if (editingBankId) {
      // تعديل بيانات الوكيل الموجود
      const target = bankAccounts.find(b => b.id === editingBankId);
      if (!target) return;

      const updatedBank: AccountItem = {
        ...target,
        code: bankCode.trim() || target.code,
        name: bankName.trim(),
        address: bankAddress.trim(),
        phone: bankPhone.trim(),
        city: bankCity.trim(),
        currencies: bankCurrencies,
        notes: bankNotes.trim(),
      };

      if (onUpdateAccount) {
        onUpdateAccount(updatedBank);
      }
      showToast('✔ تم تحديث بيانات وتفاصيل الوكيل بنجاح!');
    } else if (selectedBankAccountId && selectedBankAccountId !== '__NEW__') {
      // تحديث وتعيين بيانات الوكيل على حساب البنك المختار من دليل الحسابات
      const target = bankAccounts.find(b => b.id === selectedBankAccountId);
      if (target) {
        const updatedBank: AccountItem = {
          ...target,
          code: bankCode.trim() || target.code,
          name: bankName.trim() || target.name,
          address: bankAddress.trim(),
          phone: bankPhone.trim(),
          city: bankCity.trim(),
          currencies: bankCurrencies,
          notes: bankNotes.trim(),
        };

        if (onUpdateAccount) {
          onUpdateAccount(updatedBank);
        }
        showToast('✔ تم حفظ وتعيين تفاصيل الوكيل في دليل الحسابات بنجاح!');
      }
    } else {
      // إضافة حساب بنك جديد كوكيل إلى دليل الحسابات
      const newBank: AccountItem = {
        id: `acc-bank-${Date.now()}`,
        code: bankCode.trim() || getNextBankCode(),
        name: bankName.trim(),
        type: 'bank',
        address: bankAddress.trim(),
        phone: bankPhone.trim(),
        city: bankCity.trim(),
        currencies: bankCurrencies,
        balanceIQD: 0,
        balanceUSD: 0,
        notes: bankNotes.trim(),
      };

      onAddAccount(newBank);
      showToast('✔ تم إضافة حساب الوكيل الجديد إلى دليل الحسابات بنجاح!');
    }

    closeBankModal();
  };

  const handleDeleteConfirm = () => {
    if (!bankToDelete) return;
    if (onDeleteAccount) {
      onDeleteAccount(bankToDelete.id);
      showToast('تم حذف حساب البنك');
    }
    setBankToDelete(null);
  };

  // فلترة قائمة البنوك
  const filteredBanks = useMemo(() => {
    return bankAccounts.filter(bank => {
      const q = searchTerm.trim().toLowerCase();
      const matchesSearch = 
        !q ||
        bank.name.toLowerCase().includes(q) ||
        (bank.code && bank.code.toLowerCase().includes(q)) ||
        (bank.phone && bank.phone.includes(q)) ||
        (bank.address && bank.address.toLowerCase().includes(q)) ||
        (bank.city && bank.city.toLowerCase().includes(q));

      const matchesCity = selectedCityFilter === 'all' || bank.city === selectedCityFilter;

      return matchesSearch && matchesCity;
    });
  }, [bankAccounts, searchTerm, selectedCityFilter]);

  // دعم اختصارات الكيبورد
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const isInput = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT');

      if (e.key === 'Escape' && !isInput) {
        if (loginModalBank) setLoginModalBank(null);
        else if (isModalOpen) closeBankModal();
        else if (bankToDelete) setBankToDelete(null);
        else if (onClose) onClose();
      }

      if (e.key === 'F2' && !isInput && !isModalOpen && canCreateBank) {
        e.preventDefault();
        handleOpenAddModal();
      }

      if (e.key === 'F6' && !isInput && canPrintBank) {
        e.preventDefault();
        window.print();
      }

      if (e.key === 'F3' && !isInput) {
        e.preventDefault();
        setSearchTerm('');
        setSelectedCityFilter('all');
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isModalOpen, bankToDelete, onClose, canCreateBank, canPrintBank]);

  const formatNum = (val: number) => {
    if (val === 0) return '0';
    return val.toLocaleString('en-US', { maximumFractionDigits: 2 });
  };

  return (
    <div className="w-full flex-1 flex flex-col items-center justify-center min-h-0 text-[#071115]" dir="rtl">
      <div className="fin-window w-full max-w-[1220px] max-h-[calc(100dvh-76px)] mx-auto my-auto flex flex-col overflow-hidden">

      {/* 1. الترويسة العلوية 3D */}
      <div className="fin-window-header px-5 py-3 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3">
          <div className="fin-header-badge w-9 h-9 rounded-xl flex items-center justify-center shrink-0">
            <Building2 className="w-5 h-5 stroke-[2.4]" />
          </div>
          <div>
            <h1 className="text-base font-black tracking-tight text-white flex items-center gap-2">
              <span>إدارة الوكلاء</span>
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {canCreateBank && (
            <button
              type="button"
              onClick={handleOpenAddModal}
              className="fin-btn-gold h-8 px-3.5 rounded-lg text-xs flex items-center gap-1.5 shrink-0 cursor-pointer"
              title="إضافة وتحديد تفاصيل وكيل جديد (F2)"
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
              <span>إضافة وكيل .F2</span>
            </button>
          )}

          {canPrintBank && (
            <button
              type="button"
              onClick={() => window.print()}
              className="fin-btn-silver h-8 px-3 rounded-lg text-xs flex items-center gap-1.5 shrink-0 cursor-pointer"
              title="طباعة قائمة الوكلاء (F6)"
            >
              <Printer className="w-3.5 h-3.5 text-[#102027]" />
              <span>طباعة .F6</span>
            </button>
          )}

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors shrink-0 cursor-pointer border border-white/15"
              title="إغلاق والعودة (ESC)"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* جسم النافذة الفضي القابل للتمرير */}
      <div className="p-3.5 sm:p-4 space-y-3 bg-[#e5ebef] flex-1 min-h-0 overflow-y-auto">

      {/* تنبيه الخطأ غير الحاجب */}
      {errorBanner && (
        <div className="p-3 bg-rose-50 border border-rose-300 text-rose-900 rounded-xl text-xs font-bold flex items-center justify-between shadow-xs animate-in fade-in">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{errorBanner}</span>
          </div>
          <button onClick={() => setErrorBanner(null)} className="text-rose-700 hover:text-rose-950">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* توست التنبيه */}
      {toastMessage && (
        <div className="p-3 bg-emerald-50 border border-emerald-300 text-emerald-900 rounded-xl text-xs font-bold flex items-center justify-between shadow-xs animate-in fade-in">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{toastMessage}</span>
          </div>
          <button onClick={() => setToastMessage(null)} className="text-emerald-700 hover:text-emerald-950">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* 2. شريط الفلاتر والبحث */}
      <div className="fin-panel p-3">
        <div className="flex items-end gap-2 text-xs flex-wrap sm:flex-nowrap">
          
          {/* حقل البحث السريع */}
          <div className="flex-1 min-w-[200px]">
            <label className="block text-[10px] font-bold text-slate-700 mb-0.5 whitespace-nowrap">بحث سريع بالوكلاء:</label>
            <div className="relative">
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="اسم الوكيل، العنوان، رقم الموبايل، أو الكود..."
                className="w-full h-8 pl-7 pr-2.5 py-1 bg-[#fffef0] border border-slate-300 focus:border-[#1b3a4b] rounded-lg text-xs font-bold text-slate-900 focus:outline-none shadow-inner"
              />
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2 top-2.5 pointer-events-none" />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  className="absolute left-6 top-2 text-slate-400 hover:text-slate-600 text-xs font-bold cursor-pointer"
                >
                  ×
                </button>
              )}
            </div>
          </div>

          {/* فلتر المدينة */}
          <div className="w-44 shrink-0">
            <label className="block text-[10px] font-bold text-slate-700 mb-0.5 whitespace-nowrap">المدينة / المحافظة:</label>
            <select
              value={selectedCityFilter}
              onChange={(e) => setSelectedCityFilter(e.target.value)}
              className="w-full h-8 px-2.5 py-1 bg-[#fffef0] border border-slate-300 focus:border-[#1b3a4b] rounded-lg text-xs font-bold text-slate-900 focus:outline-none shadow-inner cursor-pointer"
            >
              <option value="all">كافة المدن (الكل)</option>
              {INITIAL_PROGRAM_CITIES.map(c => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>

          {/* زر تفريغ الفلاتر */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={() => {
                setSearchTerm('');
                setSelectedCityFilter('all');
              }}
              className="h-8 px-3 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer"
              title="إفراغ الفلاتر (F3)"
            >
              <RotateCcw className="w-3.5 h-3.5 text-slate-500" />
              <span>تفريغ .F3</span>
            </button>
          </div>

        </div>
      </div>

      {/* 3. جدول الوكلاء المعتمدين وتفاصيل العناوين وأرقام الموبايل */}
      <div className="fin-panel overflow-hidden flex flex-col">
        <div className="overflow-x-auto h-[clamp(220px,44dvh,500px)] overflow-y-auto">
          <table className="fin-table w-full text-right text-xs border-collapse">
            
            {/* الترويسة 3D */}
            <thead className="font-bold sticky top-0 z-10">
              <tr>
                <th className="py-2.5 px-3 border-l border-slate-700/70 w-12 text-center whitespace-nowrap">ت</th>
                <th className="py-2.5 px-3 border-l border-slate-700/70 w-24 text-center whitespace-nowrap">رقم الحساب</th>
                <th className="py-2.5 px-3 border-l border-slate-700/70 min-w-[220px] text-right whitespace-nowrap">اسم الوكيل (حساب البنك)</th>
                <th className="py-2.5 px-3 border-l border-slate-700/70 min-w-[240px] text-right whitespace-nowrap">عنوان الوكيل والفرع المعتمد</th>
                <th className="py-2.5 px-3 border-l border-slate-700/70 min-w-[150px] text-right whitespace-nowrap">رقم موبايل الوكيل</th>
                <th className="py-2.5 px-3 border-l border-slate-700/70 w-28 text-center whitespace-nowrap">المدينة</th>
                <th className="py-2.5 px-3.5 border-l border-slate-700/70 min-w-[130px] text-left font-mono font-bold text-amber-300 whitespace-nowrap">
                  الرصيد دينار
                </th>
                <th className="py-2.5 px-3.5 border-l border-slate-700/70 min-w-[130px] text-left font-mono font-bold text-amber-300 whitespace-nowrap">
                  الرصيد دولار
                </th>
                <th className="py-2.5 px-3 w-36 text-center whitespace-nowrap">الإجراءات</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100 font-medium text-slate-800">
              {filteredBanks.length === 0 ? (
                <tr>
                  <td colSpan={9} className="text-center py-20 text-slate-400 bg-slate-50/40">
                    <Building2 className="w-12 h-12 mx-auto text-slate-300 mb-2 stroke-1" />
                    <p className="font-bold text-slate-700 text-sm">لا يوجد وكلاء مطابقون للبحث</p>
                    <p className="text-xs text-slate-400 mt-1">انقر على زر «إضافة تفاصيل وكيل .F2» لتعيين تفاصيل أول وكيل من حسابات البنوك</p>
                    <button
                      type="button"
                      onClick={handleOpenAddModal}
                      className="mt-3 px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>إضافة تفاصيل وكيل الآن</span>
                    </button>
                  </td>
                </tr>
              ) : (
                filteredBanks.map((bank, index) => {
                  return (
                    <tr
                      key={bank.id}
                      className="hover:bg-slate-50/90 transition-colors h-11"
                    >
                      {/* تسلسل */}
                      <td className="py-2 px-3 border-l border-slate-200/50 text-center font-mono text-slate-400 font-bold">
                        {index + 1}
                      </td>

                      {/* رقم الحساب / الكود */}
                      <td className="py-2 px-3 border-l border-slate-200/50 text-center">
                        <span className="bg-[#f0fcfa] border border-[#e5dfc5] text-slate-800 font-bold text-xs font-mono px-2 py-0.5 rounded shadow-2xs">
                          {bank.code || '-'}
                        </span>
                      </td>

                      {/* اسم البنك */}
                      <td className="py-2 px-3 border-l border-slate-200/50">
                        {(() => {
                          const linkedLogins = agentLoginUsers.filter(
                            (u) => u.linkedAgentId === bank.id
                          );
                          const payableTxs = getAgentPayableTransfers(bank);
                          return (
                            <div className="flex items-center gap-2">
                              <div className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center justify-center shrink-0">
                                <Building2 className="w-3.5 h-3.5" />
                              </div>
                              <div>
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="font-bold text-slate-900 text-sm">
                                    {bank.name}
                                  </span>
                                  {bank.isLocked && (
                                    <span className="text-[10px] bg-amber-100 text-amber-800 px-1.5 py-0.2 rounded font-bold">
                                      مقفل
                                    </span>
                                  )}
                                  {payableTxs.length > 0 && (
                                    <button
                                      type="button"
                                      onClick={() => setPayableModalBank(bank)}
                                      className="text-[10px] bg-amber-100 hover:bg-amber-200 text-amber-950 border border-amber-300 px-1.5 py-0.2 rounded font-black cursor-pointer transition-colors"
                                      title="عرض الحوالات الواردة المعنونة على هذا الوكيل والقابلة للدفع"
                                    >
                                      {payableTxs.length} قابلة للدفع
                                    </button>
                                  )}
                                </div>
                                {linkedLogins.length > 0 && (
                                  <div className="text-[10px] font-bold text-sky-700 mt-0.5 flex items-center gap-1">
                                    <UserCheck className="w-3 h-3 shrink-0" />
                                    <span>
                                      يوزر: {linkedLogins.map((u) => u.username).join('، ')}
                                    </span>
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })()}
                      </td>

                      {/* العنوان المربوط */}
                      <td className="py-2 px-3 border-l border-slate-200/50">
                        {bank.address ? (
                          <div className="flex items-center gap-1.5 text-slate-800 font-medium">
                            <MapPin className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                            <span>{bank.address}</span>
                          </div>
                        ) : (
                          <span className="text-slate-400 italic text-[11px]">لم يتم تحديد العنوان</span>
                        )}
                      </td>

                      {/* رقم الموبايل الخاص به */}
                      <td className="py-2 px-3 border-l border-slate-200/50">
                        {bank.phone ? (
                          <div className="flex items-center gap-1.5 text-slate-900 font-mono font-bold" dir="ltr">
                            <Phone className="w-3.5 h-3.5 text-[#1b3a4b] shrink-0" />
                            <span>{bank.phone}</span>
                          </div>
                        ) : (
                          <span className="text-slate-400 italic text-[11px]">لا يوجد رقم هاتف</span>
                        )}
                      </td>

                      {/* المدينة */}
                      <td className="py-2 px-3 border-l border-slate-200/50 text-center">
                        <span className="inline-block px-2 py-0.5 bg-slate-100 text-slate-700 rounded-full font-bold text-[11px] border border-slate-200">
                          {bank.city || 'بغداد'}
                        </span>
                      </td>

                      {/* الرصيد دينار (دائن 🟢 أخضر / مدين 🔴 أحمر) */}
                      <td className={`py-2 px-3.5 border-l border-slate-200/50 text-left font-mono font-black text-xs whitespace-nowrap ${
                        bank.balanceIQD > 0 ? 'text-emerald-700 bg-emerald-50/30' : bank.balanceIQD < 0 ? 'text-rose-700 bg-rose-50/30' : 'text-slate-500'
                      }`}>
                        {formatNum(bank.balanceIQD)} د.ع
                      </td>

                      {/* الرصيد دولار */}
                      <td className={`py-2 px-3.5 border-l border-slate-200/50 text-left font-mono font-black text-xs whitespace-nowrap ${
                        bank.balanceUSD > 0 ? 'text-emerald-700 bg-emerald-50/30' : bank.balanceUSD < 0 ? 'text-rose-700 bg-rose-50/30' : 'text-slate-500'
                      }`}>
                        {formatNum(bank.balanceUSD)} $
                      </td>

                      {/* أزرار الإجراءات */}
                      <td className="py-2 px-3 text-center whitespace-nowrap">
                        <div className="flex items-center justify-center gap-1">
                          
                          {/* زر الحوالات القابلة للدفع المعنونة على هذا الوكيل */}
                          {(() => {
                            const cnt = getAgentPayableTransfers(bank).length;
                            return (
                              <button
                                type="button"
                                onClick={() => setPayableModalBank(bank)}
                                className={`px-2 py-1 rounded-lg border text-[11px] font-black transition-colors cursor-pointer shadow-2xs flex items-center gap-1 ${
                                  cnt > 0
                                    ? 'bg-amber-50 hover:bg-amber-100 text-amber-900 border-amber-300'
                                    : 'bg-slate-50 hover:bg-slate-100 text-slate-600 border-slate-200'
                                }`}
                                title="الحوالات المعنونة على هذا الوكيل والقابلة للدفع"
                              >
                                <SendHorizontal className="w-3 h-3" />
                                <span>{cnt > 0 ? `للدفع (${cnt})` : 'الحوالات'}</span>
                              </button>
                            );
                          })()}

                          {/* زر إنشاء وإدارة حساب دخول الوكيل (يوزر وكلمة مرور) */}
                          <button
                            type="button"
                            onClick={() => openAgentLoginModal(bank)}
                            className="p-1.5 bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-200 rounded-lg transition-colors cursor-pointer shadow-2xs"
                            title="حساب دخول الوكيل (يوزر وباسورد لإصدار وتسليم الحوالات)"
                          >
                            <KeyRound className="w-3.5 h-3.5" />
                          </button>

                          {/* زر التعديل والربط */}
                          {canEditBank && (
                            <button
                              type="button"
                              onClick={() => handleOpenEditModal(bank)}
                              className="p-1.5 bg-[#ebfbee] hover:bg-[#d3f9d8] text-[#2b8a3e] border border-[#b2f2bb] rounded-lg transition-colors cursor-pointer shadow-2xs"
                              title="تعديل العنوان ورقم الموبايل وبيانات البنك"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                          )}

                          {/* زر كشف الحساب */}
                          {onNavigateToStatement && (
                            <button
                              type="button"
                              onClick={() => onNavigateToStatement(bank.id)}
                              className="p-1.5 bg-amber-50 hover:bg-amber-100 text-[#142238] border border-amber-200 rounded-lg transition-colors cursor-pointer shadow-2xs"
                              title="عرض كشف حساب الوكيل"
                            >
                              <FileText className="w-3.5 h-3.5 text-[#1b3a4b]" />
                            </button>
                          )}

                          {/* زر القفل */}
                          {onToggleLockAccount && canEditBank && (
                            <button
                              type="button"
                              onClick={() => onToggleLockAccount(bank.id)}
                              className={`p-1.5 rounded-lg border transition-colors cursor-pointer shadow-2xs ${
                                bank.isLocked
                                  ? 'bg-[#fff8e6] hover:bg-[#ffecb3] text-[#b78103] border-[#ffe082]'
                                  : 'bg-slate-50 hover:bg-slate-100 text-slate-600 border-slate-300'
                              }`}
                              title={bank.isLocked ? 'فك قفل الحساب' : 'قفل الحساب'}
                            >
                              {bank.isLocked ? <Lock className="w-3.5 h-3.5 text-amber-700" /> : <Unlock className="w-3.5 h-3.5" />}
                            </button>
                          )}

                          {/* زر الحذف */}
                          {canDeleteBank && (
                            <button
                              type="button"
                              onClick={() => setBankToDelete(bank)}
                              className="p-1.5 bg-[#fdf2f2] hover:bg-[#fae1e3] text-[#b02a37] border border-[#f5c6cb] rounded-lg transition-colors cursor-pointer shadow-2xs"
                              title="حذف حساب الوكيل"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}

                        </div>
                      </td>

                    </tr>
                  );
                })
              )}
            </tbody>

          </table>
        </div>

        {/* شريط التحكم السفلي */}
        <div className="bg-slate-50 border-t border-slate-200 px-4 py-2.5 flex items-center justify-between text-xs text-slate-600">
          <div>
            <span>إجمالي الوكلاء المسجلين: </span>
            <span className="font-bold font-mono text-slate-900">{filteredBanks.length}</span>
            <span> من أصل </span>
            <span className="font-bold font-mono text-slate-900">{bankAccounts.length}</span>
          </div>
        </div>

      </div>

      </div>

      </div>

      {/* =========================================================================
          4. نافذة تحديد تفاصيل الوكيل بالعنوان ورقم الموبايل (إضافة / تعديل)
          ========================================================================= */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/70 backdrop-blur-xs animate-in fade-in">
          <div className="fin-window w-full max-w-lg overflow-hidden animate-in zoom-in-95">
            
            {/* ترويسة النافذة */}
            <div className="fin-window-header px-5 py-3.5 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="fin-header-badge w-8 h-8 rounded-xl flex items-center justify-center">
                  <Building2 className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-sm">
                    {editingBankId ? 'تعديل تفاصيل وبيانات الوكيل' : 'إضافة وتحديد تفاصيل الوكيل'}
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={closeBankModal}
                className="w-7 h-7 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* جسم النموذج */}
            <form onSubmit={handleSaveBank} className="flex flex-col">
              <div className="p-4 space-y-3 bg-[#fbfdfc] text-xs max-h-[75vh] overflow-y-auto">
              
              {/* اختيار الحساب من دليل الحسابات عند الإضافة */}
              {!editingBankId && (
                <div className="bg-amber-50/70 border border-amber-200 p-3 rounded-xl space-y-1.5 shadow-2xs">
                  <label className="block text-[11px] font-bold text-[#142238]">
                    اختيار الوكيل:
                  </label>
                  <select
                    value={selectedBankAccountId}
                    onChange={(e) => handleSelectBankAccountOption(e.target.value)}
                    className="w-full px-2.5 py-2 bg-[#fffef0] border border-amber-300 focus:border-[#1b3a4b] rounded-lg text-xs font-bold text-slate-900 focus:outline-none shadow-inner cursor-pointer"
                  >
                    <option value="">-- اختر الوكيل --</option>
                    {bankAccounts.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.code ? `[#${b.code}] ` : ''}{b.name} - ({b.city || 'بغداد'})
                      </option>
                    ))}
                    <option value="__NEW__">+ إضافة وكيل جديد...</option>
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {/* كود الحساب */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">رقم الحساب:</label>
                  <input
                    type="text"
                    required
                    value={bankCode}
                    onChange={(e) => setBankCode(e.target.value)}
                    className="w-full px-2.5 py-1.5 bg-[#fffef0] border border-slate-300 focus:border-[#1b3a4b] rounded-lg text-xs font-mono font-bold text-center text-slate-900 focus:outline-none shadow-inner"
                  />
                </div>

                {/* اسم الوكيل */}
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">اسم الوكيل *:</label>
                  <input
                    type="text"
                    required
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    className="w-full px-2.5 py-1.5 bg-[#fffef0] border border-slate-300 focus:border-[#1b3a4b] rounded-lg text-xs font-bold text-slate-900 focus:outline-none shadow-inner"
                  />
                </div>
              </div>

              {/* عنوان الوكيل */}
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  عنوان الوكيل *:
                </label>
                <div className="relative">
                  <input
                    type="text"
                    required
                    value={bankAddress}
                    onChange={(e) => setBankAddress(e.target.value)}
                    className="w-full px-2.5 py-1.5 pl-8 bg-[#fffef0] border border-slate-300 focus:border-[#1b3a4b] rounded-lg text-xs font-bold text-slate-900 focus:outline-none shadow-inner"
                  />
                  <MapPin className="w-3.5 h-3.5 text-rose-500 absolute left-2.5 top-2.5 pointer-events-none" />
                </div>
              </div>

              {/* رقم الهاتف + المدينة */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    رقم الهاتف *:
                  </label>
                  <div className="relative">
                    <input
                      type="tel"
                      required
                      value={bankPhone}
                      onChange={(e) => setBankPhone(e.target.value)}
                      dir="ltr"
                      className="w-full px-2.5 py-1.5 pl-8 bg-[#fffef0] border border-slate-300 focus:border-[#1b3a4b] rounded-lg text-xs font-mono font-bold text-right text-slate-900 focus:outline-none shadow-inner"
                    />
                    <Phone className="w-3.5 h-3.5 text-[#1b3a4b] absolute left-2.5 top-2.5 pointer-events-none" />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">المدينة:</label>
                  <select
                    value={bankCity}
                    onChange={(e) => setBankCity(e.target.value)}
                    className="w-full px-2.5 py-1.5 bg-[#fffef0] border border-slate-300 focus:border-[#1b3a4b] rounded-lg text-xs font-bold text-slate-900 focus:outline-none shadow-inner cursor-pointer"
                  >
                    {INITIAL_PROGRAM_CITIES.map(c => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* جدول العملات حسب العملات المفعلة بالبرنامج */}
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">العملات:</label>
                <div className="fin-panel overflow-hidden border border-slate-300 rounded-xl max-h-44 overflow-y-auto">
                  <table className="fin-table w-full text-xs text-right border-collapse">
                    <thead className="sticky top-0 h-8 bg-[#102027] text-white">
                      <tr>
                        <th className="px-3 py-1.5 text-center w-12">تحديد</th>
                        <th className="px-3 py-1.5">العملة</th>
                        <th className="px-3 py-1.5 text-center">الرمز</th>
                        <th className="px-3 py-1.5 text-center">الحالة</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 bg-white">
                      {activeProgramCurrencies.map((curr) => {
                        const isChecked = bankCurrencies.includes(curr.code);
                        return (
                          <tr
                            key={curr.code}
                            onClick={() => toggleBankCurrency(curr.code)}
                            className={`cursor-pointer transition-colors ${
                              isChecked ? 'bg-emerald-50/70' : 'hover:bg-slate-50'
                            }`}
                          >
                            <td className="px-3 py-1.5 text-center" onClick={(e) => e.stopPropagation()}>
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => toggleBankCurrency(curr.code)}
                                className="w-4 h-4 accent-emerald-600 rounded cursor-pointer"
                              />
                            </td>
                            <td className="px-3 py-1.5 font-bold text-[#071115]">
                              <span className="inline-flex items-center gap-1.5">
                                <span>{curr.flag}</span>
                                <span>{curr.nameAr}</span>
                              </span>
                            </td>
                            <td className="px-3 py-1.5 text-center font-mono font-bold text-slate-700">
                              {curr.code}
                            </td>
                            <td className="px-3 py-1.5 text-center">
                              <span
                                className={`inline-block px-2 py-0.5 rounded text-[10px] font-black ${
                                  isChecked
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : 'bg-slate-100 text-slate-500'
                                }`}
                              >
                                {isChecked ? 'مفعل' : 'غير محدد'}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* ملاحظات */}
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">ملاحظات:</label>
                <input
                  type="text"
                  value={bankNotes}
                  onChange={(e) => setBankNotes(e.target.value)}
                  className="w-full px-2.5 py-1.5 bg-[#fffef0] border border-slate-300 focus:border-[#1b3a4b] rounded-lg text-xs font-medium text-slate-800 focus:outline-none shadow-inner"
                />
              </div>
              </div>

              {/* أزرار حفظ، جديد، إلغاء فقط */}
              <div className="fin-footer-bar no-print px-4 py-2.5 flex flex-wrap items-center justify-start gap-2.5 shrink-0">
                <button
                  type="submit"
                  data-enter-submit="true"
                  className="fin-btn-gold h-9 px-5 rounded-lg text-xs font-black flex items-center gap-1.5 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5 text-[#071115]" />
                  <span>{editingBankId ? 'حفظ التعديل' : 'حفظ'}</span>
                </button>

                <button
                  type="button"
                  onClick={resetBankModalFields}
                  className="fin-btn-silver h-9 px-5 rounded-lg text-xs font-black flex items-center gap-1.5 cursor-pointer"
                >
                  <FilePlus2 className="w-3.5 h-3.5 text-[#102027]" />
                  <span>جديد</span>
                </button>

                <button
                  type="button"
                  onClick={closeBankModal}
                  className="fin-btn-danger h-9 px-5 rounded-lg text-xs font-black flex items-center gap-1.5 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>إلغاء</span>
                </button>
              </div>

            </form>

          </div>
        </div>
      )}

      {/* =========================================================================
          5. نافذة إدارة حسابات دخول الوكيل (إنشاء يوزر وباسورد + صلاحيات الوكيل)
          ========================================================================= */}
      {loginModalBank && (() => {
        const bankLogins = agentLoginUsers.filter((u) => u.linkedAgentId === loginModalBank.id);
        return (
          <div
            onClick={() => setLoginModalBank(null)}
            className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/70 backdrop-blur-xs animate-in fade-in"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="fin-window w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden animate-in zoom-in-95"
            >
              <div className="fin-window-header px-5 py-3.5 flex items-center justify-between shrink-0">
                <div className="flex items-center gap-2.5">
                  <div className="fin-header-badge w-8 h-8 rounded-xl flex items-center justify-center">
                    <KeyRound className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="font-bold text-sm text-white">
                      حسابات دخول الوكيل: {loginModalBank.name}
                    </h3>
                    <p className="text-[11px] text-slate-300">
                      {loginModalBank.city || '—'} · رقم الحساب #{loginModalBank.code || '-'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setLoginModalBank(null)}
                  className="w-7 h-7 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-4 space-y-4 bg-[#e5ebef] flex-1 min-h-0 overflow-y-auto text-xs">
                {loginModalError && (
                  <div className="p-2.5 bg-rose-50 border border-rose-300 text-rose-900 rounded-xl font-bold flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                    <span>{loginModalError}</span>
                  </div>
                )}

                {loginModalSuccess && (
                  <div className="p-2.5 bg-emerald-50 border border-emerald-300 text-emerald-900 rounded-xl font-bold flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>{loginModalSuccess}</span>
                  </div>
                )}

                {/* جدول اليوزرات المرتبطة بالوكيل */}
                <div className="fin-panel overflow-hidden">
                  <div className="px-3.5 py-2.5 bg-slate-100 border-b border-slate-200 flex items-center justify-between">
                    <span className="font-black text-[#071115] flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-[#1b3a4b]" />
                      <span>الحسابات المسجلة لهذا الوكيل ({bankLogins.length})</span>
                    </span>
                  </div>

                  {bankLogins.length === 0 ? (
                    <div className="p-5 text-center text-slate-500 font-medium bg-white">
                      لا يوجد حساب دخول مرتبط بهذا الوكيل بعد. أضف يوزر جديد بالأسفل ليتمكن الوكيل من تسجيل الدخول وإصدار وتسليم الحوالات.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-200 bg-white">
                      {bankLogins.map((u) => {
                        const sp = u.permissions?.sectionPermissions || {};
                        return (
                          <div key={u.id} className="p-3 space-y-2.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div>
                                <div className="flex items-center gap-2">
                                  <span className="font-black text-sm text-[#071115] font-mono">
                                    {u.username}
                                  </span>
                                  <span
                                    className={`px-2 py-0.5 rounded text-[10px] font-black ${
                                      u.active
                                        ? 'bg-emerald-100 text-emerald-800'
                                        : 'bg-rose-100 text-rose-800'
                                    }`}
                                  >
                                    {u.active ? 'مفعّل' : 'مقفل'}
                                  </span>
                                </div>
                                <div className="text-[11px] text-slate-500 font-medium">
                                  {u.displayName}
                                </div>
                              </div>

                              <div className="flex items-center gap-1.5 flex-wrap">
                                {canEditAgentUsers && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => void handleToggleAgentUserActive(u)}
                                      className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold flex items-center gap-1 cursor-pointer ${
                                        u.active
                                          ? 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-200'
                                          : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-200'
                                      }`}
                                    >
                                      {u.active ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                                      <span>{u.active ? 'قفل' : 'تفعيل'}</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setResetAgentPassUserId(resetAgentPassUserId === u.id ? null : u.id);
                                        setResetAgentPassValue('');
                                        setConfirmDeleteAgentUserId(null);
                                      }}
                                      className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                                    >
                                      <KeyRound className="w-3 h-3" />
                                      <span>تغيير كلمة المرور</span>
                                    </button>
                                  </>
                                )}
                                {canDeleteAgentUsers &&
                                  (confirmDeleteAgentUserId === u.id ? (
                                    <div className="inline-flex items-center gap-1">
                                      <button
                                        type="button"
                                        onClick={() => void handleDeleteAgentLoginUser(u.id)}
                                        className="px-2 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-bold cursor-pointer"
                                      >
                                        تأكيد الحذف
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setConfirmDeleteAgentUserId(null)}
                                        className="px-2 py-1 rounded-lg bg-slate-200 text-slate-700 text-[11px] font-bold cursor-pointer"
                                      >
                                        إلغاء
                                      </button>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteAgentUserId(u.id)}
                                      className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 cursor-pointer"
                                      title="حذف حساب الوكيل"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  ))}
                              </div>
                            </div>

                            {/* صلاحيات الحساب الـ 4 */}
                            <div className="flex flex-wrap items-center gap-2 pt-1">
                              {[
                                { key: 'issue_transfer' as const, label: 'إصدار الحوالات' },
                                { key: 'payout_transfer' as const, label: 'تسليم الحوالات' },
                                { key: 'transfers' as const, label: 'سجل الحوالات' },
                                { key: 'statement' as const, label: 'كشف الحساب' },
                              ].map((perm) => {
                                const enabled = Boolean(sp[perm.key]?.view);
                                return (
                                  <label
                                    key={perm.key}
                                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-bold ${
                                      enabled
                                        ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                                        : 'bg-slate-50 border-slate-200 text-slate-500'
                                    } ${canEditAgentUsers ? 'cursor-pointer' : 'opacity-75'}`}
                                  >
                                    <input
                                      type="checkbox"
                                      disabled={!canEditAgentUsers}
                                      checked={enabled}
                                      onChange={() => void handleToggleAgentUserPerm(u, perm.key)}
                                      className="w-3.5 h-3.5 accent-emerald-600 cursor-pointer"
                                    />
                                    <span>{perm.label}</span>
                                  </label>
                                );
                              })}
                            </div>

                            {resetAgentPassUserId === u.id && (
                              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center gap-2">
                                <input
                                  type="password"
                                  value={resetAgentPassValue}
                                  onChange={(e) => setResetAgentPassValue(e.target.value)}
                                  placeholder="كلمة المرور الجديدة (4 أحرف على الأقل)"
                                  className="flex-1 min-w-[180px] px-2.5 py-1.5 bg-[#fffef0] border border-slate-300 rounded-lg text-xs font-bold text-slate-900 focus:outline-none"
                                />
                                <button
                                  type="button"
                                  onClick={() => void handleSaveAgentUserPassword(u.id)}
                                  className="fin-btn-gold h-8 px-3 rounded-lg text-xs font-black cursor-pointer"
                                >
                                  حفظ
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setResetAgentPassUserId(null);
                                    setResetAgentPassValue('');
                                  }}
                                  className="fin-btn-silver h-8 px-3 rounded-lg text-xs font-bold cursor-pointer"
                                >
                                  إلغاء
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* نموذج إنشاء حساب دخول جديد للوكيل */}
                {canCreateAgentUsers && (
                  <form onSubmit={handleCreateAgentLoginUser} className="fin-panel p-3.5 space-y-3 bg-white">
                    <div className="font-black text-[#071115] flex items-center gap-1.5 border-b border-slate-200 pb-2">
                      <UserPlus className="w-4 h-4 text-emerald-700" />
                      <span>إضافة يوزر دخول جديد للوكيل</span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
                          اسم المستخدم (اليوزر) *
                        </label>
                        <input
                          type="text"
                          required
                          value={newAgentUsername}
                          onChange={(e) => setNewAgentUsername(e.target.value)}
                          placeholder="مثال: agent_baghdad"
                          className="w-full px-2.5 py-1.5 bg-[#fffef0] border border-slate-300 rounded-lg text-xs font-bold text-slate-900 focus:outline-none focus:border-[#1b3a4b]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
                          الاسم الظاهر
                        </label>
                        <input
                          type="text"
                          value={newAgentDisplayName}
                          onChange={(e) => setNewAgentDisplayName(e.target.value)}
                          placeholder={loginModalBank.name}
                          className="w-full px-2.5 py-1.5 bg-[#fffef0] border border-slate-300 rounded-lg text-xs font-bold text-slate-900 focus:outline-none focus:border-[#1b3a4b]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
                          كلمة المرور *
                        </label>
                        <input
                          type="password"
                          required
                          value={newAgentPassword}
                          onChange={(e) => setNewAgentPassword(e.target.value)}
                          placeholder="4 أحرف على الأقل"
                          className="w-full px-2.5 py-1.5 bg-[#fffef0] border border-slate-300 rounded-lg text-xs font-bold text-slate-900 focus:outline-none focus:border-[#1b3a4b]"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5 pt-1">
                      {[
                        { label: 'إصدار الحوالات', val: newAgentCanIssue, set: setNewAgentCanIssue },
                        { label: 'تسليم الحوالات', val: newAgentCanPayout, set: setNewAgentCanPayout },
                        { label: 'سجل الحوالات', val: newAgentCanTransfers, set: setNewAgentCanTransfers },
                        { label: 'كشف الحساب', val: newAgentCanStatement, set: setNewAgentCanStatement },
                      ].map((item) => (
                        <label
                          key={item.label}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 text-[11px] font-bold text-slate-800 cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={item.val}
                            onChange={(e) => item.set(e.target.checked)}
                            className="w-3.5 h-3.5 accent-emerald-600 cursor-pointer"
                          />
                          <span>{item.label}</span>
                        </label>
                      ))}
                    </div>

                    <div className="flex justify-end pt-1">
                      <button
                        type="submit"
                        disabled={isSavingAgentUser}
                        className="fin-btn-gold h-9 px-4 rounded-lg text-xs font-black flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        <span>{isSavingAgentUser ? 'جاري الإنشاء...' : 'إنشاء يوزر الوكيل'}</span>
                      </button>
                    </div>
                  </form>
                )}
              </div>

              <div className="fin-footer-bar px-4 py-2.5 flex justify-end shrink-0">
                <button
                  type="button"
                  onClick={() => setLoginModalBank(null)}
                  className="fin-btn-silver h-8 px-4 rounded-lg text-xs font-black cursor-pointer"
                >
                  إغلاق
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* نافذة الحوالات القابلة للدفع المعنونة على الوكيل */}
      {payableModalBank && (() => {
        const liveBank = accounts.find(a => a.id === payableModalBank.id) || payableModalBank;
        const payableList = getAgentPayableTransfers(liveBank);
        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/70 backdrop-blur-xs"
            onClick={() => setPayableModalBank(null)}
          >
            <div
              className="fin-window w-full max-w-4xl max-h-[88vh] overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-150"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="fin-window-header px-4 py-3 flex items-center justify-between shrink-0">
                <div className="flex items-center gap-2.5">
                  <div className="fin-header-badge w-8 h-8 rounded-lg flex items-center justify-center">
                    <SendHorizontal className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="font-black text-sm text-[#2ee6d5]">
                      الحوالات المعنونة على الوكيل والقابلة للدفع: {liveBank.name}
                    </h3>
                    <p className="text-[11px] text-slate-300">
                      مقيدة مؤقتاً في حساب «حوالات واردة لم تسلم» — عند التسليم يُعكس القيد وتُضاف دائن (له) للوكيل
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setPayableModalBank(null)}
                  className="w-7 h-7 rounded-lg bg-white/10 hover:bg-rose-500/80 text-white flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-4 bg-[#e5ebef] space-y-3 overflow-y-auto flex-1">
                <div className="fin-panel p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-3">
                    <span className="font-bold text-slate-600">الرصيد الحالي للوكيل:</span>
                    <span className={`font-mono font-black ${liveBank.balanceUSD > 0 ? 'text-emerald-700' : liveBank.balanceUSD < 0 ? 'text-rose-700' : 'text-slate-700'}`}>
                      {formatNum(liveBank.balanceUSD)} $ {liveBank.balanceUSD > 0 ? '(له)' : liveBank.balanceUSD < 0 ? '(عليه)' : ''}
                    </span>
                    <span className="text-slate-300">|</span>
                    <span className={`font-mono font-black ${liveBank.balanceIQD > 0 ? 'text-emerald-700' : liveBank.balanceIQD < 0 ? 'text-rose-700' : 'text-slate-700'}`}>
                      {formatNum(liveBank.balanceIQD)} د.ع {liveBank.balanceIQD > 0 ? '(له)' : liveBank.balanceIQD < 0 ? '(عليه)' : ''}
                    </span>
                  </div>
                  <span className="bg-amber-100 text-amber-900 border border-amber-300 px-2.5 py-0.5 rounded-lg font-black">
                    العدد القابل للدفع: {payableList.length}
                  </span>
                </div>

                <div className="fin-panel overflow-hidden">
                  <div className="overflow-x-auto max-h-[45vh] overflow-y-auto">
                    <table className="fin-table w-full text-right text-xs border-collapse">
                      <thead className="sticky top-0 z-10">
                        <tr>
                          <th className="py-2.5 px-3">رقم الحوالة</th>
                          <th className="py-2.5 px-3">التاريخ</th>
                          <th className="py-2.5 px-3">المستلم</th>
                          <th className="py-2.5 px-3">المرسل</th>
                          <th className="py-2.5 px-3">المدينة</th>
                          <th className="py-2.5 px-3 text-left">المبلغ</th>
                          <th className="py-2.5 px-3 text-center">OTP</th>
                          <th className="py-2.5 px-3 text-center">تسليم</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 bg-white">
                        {payableList.length === 0 ? (
                          <tr>
                            <td colSpan={8} className="py-10 text-center text-slate-500 font-bold">
                              لا توجد حوالات غير مسلمة معنونة على هذا الوكيل حالياً
                            </td>
                          </tr>
                        ) : (
                          payableList.map((tx) => (
                            <tr key={tx.id} className="hover:bg-amber-50/50">
                              <td className="py-2 px-3 font-mono font-black text-[#071115]">#{tx.code}</td>
                              <td className="py-2 px-3 font-mono text-[11px] text-slate-500">{tx.createdAt}</td>
                              <td className="py-2 px-3 font-bold text-slate-900">
                                {tx.receiverName}
                                {tx.receiverPhone && <span className="block text-[10px] font-mono text-slate-500" dir="ltr">{tx.receiverPhone}</span>}
                              </td>
                              <td className="py-2 px-3 text-slate-700">{tx.senderName}</td>
                              <td className="py-2 px-3 text-slate-700">{tx.destinationCity || '—'}</td>
                              <td className="py-2 px-3 text-left font-mono font-black text-rose-700 whitespace-nowrap">
                                {Number(tx.amount || 0).toLocaleString('en-US')} {tx.currency}
                              </td>
                              <td className="py-2 px-3 text-center font-mono font-bold text-amber-800">{tx.otpCode || '—'}</td>
                              <td className="py-2 px-3 text-center">
                                {onPayoutTransfer && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      onPayoutTransfer(
                                        tx.id,
                                        `تسليم مباشر عبر حساب الوكيل (${liveBank.name})`,
                                        true,
                                        liveBank.id
                                      );
                                      setToastMessage(`تم تسليم الحوالة #${tx.code} وقيدها دائن (له) على حساب ${liveBank.name}`);
                                      window.setTimeout(() => setToastMessage(null), 4000);
                                    }}
                                    className="fin-btn-gold px-2.5 py-1 rounded-lg text-[11px] font-black cursor-pointer"
                                  >
                                    تسليم (دائن له)
                                  </button>
                                )}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>

              <div className="fin-footer-bar px-4 py-2.5 flex items-center justify-between shrink-0">
                {onNavigateToPayout ? (
                  <button
                    type="button"
                    onClick={() => {
                      setPayableModalBank(null);
                      onNavigateToPayout();
                    }}
                    className="fin-btn-silver h-8 px-4 rounded-lg text-xs font-black cursor-pointer"
                  >
                    الانتقال لشاشة تسليم الحوالات
                  </button>
                ) : <span />}
                <button
                  type="button"
                  onClick={() => setPayableModalBank(null)}
                  className="fin-btn-silver h-8 px-5 rounded-lg text-xs font-black cursor-pointer"
                >
                  إغلاق
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* تأكيد الحذف */}
      {bankToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/60 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white rounded-2xl border border-slate-300 shadow-2xl w-full max-w-sm overflow-hidden p-4 space-y-3">
            <h3 className="font-bold text-sm text-rose-800">تأكيد حذف بيانات الوكيل</h3>
            <p className="text-xs text-slate-600">
              هل أنت متأكد من حذف بيانات الوكيل: <span className="font-bold text-slate-900">{bankToDelete.name}</span>؟
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setBankToDelete(null)}
                className="px-3.5 py-1.5 bg-slate-100 text-slate-700 rounded-xl font-bold text-xs"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={handleDeleteConfirm}
                className="px-4 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-bold text-xs shadow-xs"
              >
                نعم، حذف
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
