import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  ArrowLeftRight,
  BarChart3,
  Bell,
  BookOpen,
  CheckCircle2,
  CreditCard,
  Download,
  Globe,
  KeyRound,
  LayoutGrid,
  Megaphone,
  Palette,
  RefreshCw,
  Send,
  Smartphone,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import { useMobilePwaInstall } from '../hooks/useMobilePwaInstall';
import { CFThemeName, CFThemePalette, CF_THEMES_LIST } from '../theme';
import { AppNotification, CURRENCIES } from '../types';
import {
  CFAppSettings,
  activateMobileDevice,
  clearAllMobileData,
  exportMobileBackupJson,
  fetchContactInfo,
  getMyDeviceId,
  getMyPeerId,
  importMobileBackupJson,
  recalculateAllBalances,
  registerMobileDevice,
  saveSettings,
  setMyPeerId,
} from '../store';
import { CFCard, CFConfirmDialog, CFEmptyState, CFHeaderBar, CountryFlag } from '../components/MobileUI';

export const NotificationsView: React.FC<{
  theme: CFThemePalette;
  announcements: AppNotification[];
  localNotifications: AppNotification[];
  onBack: () => void;
  onRefresh: () => void;
}> = ({ theme, announcements, localNotifications, onBack, onRefresh }) => {
  const combined = [...announcements, ...localNotifications].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );

  return (
    <div className="flex flex-col min-h-full pb-28">
      <CFHeaderBar
        title="الإشعارات والمستجدات"
        subtitle={`${combined.length} إشعار`}
        theme={theme}
        onBack={onBack}
        rightSlot={
          <button
            type="button"
            onClick={onRefresh}
            className="w-9 h-9 rounded-xl flex items-center justify-center border"
            style={{ borderColor: theme.border, color: theme.primary }}
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        }
      />
      <div className="p-4 space-y-2.5">
        {combined.length === 0 ? (
          <CFEmptyState theme={theme} title="لا توجد إشعارات حالياً" />
        ) : (
          combined.map((n) => (
            <CFCard key={n.id} theme={theme} className="flex items-start gap-2.5">
              <div
                className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                style={{
                  backgroundColor: n.source === 'server' ? `${theme.warning}22` : `${theme.primary}22`,
                  color: n.source === 'server' ? theme.warning : theme.primary,
                }}
              >
                {n.source === 'server' ? <Megaphone className="w-4 h-4" /> : <Bell className="w-4 h-4" />}
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-extrabold" style={{ color: theme.text }}>{n.title}</div>
                <div className="text-[11px] mt-0.5 leading-relaxed" style={{ color: theme.textSecondary }}>
                  {n.body}
                </div>
              </div>
            </CFCard>
          ))
        )}
      </div>
    </div>
  );
};

export const CFSettingsView: React.FC<{
  theme: CFThemePalette;
  themeName: CFThemeName;
  onChangeTheme: (t: CFThemeName) => void;
  settings: CFAppSettings;
  onSettingsChanged: () => void;
  onRefreshData: () => void;
  onBack?: () => void;
}> = ({ theme, themeName, onChangeTheme, settings, onSettingsChanged, onRefreshData, onBack }) => {
  const [companyName, setCompanyName] = useState(settings.company.name);
  const [companyAddress, setCompanyAddress] = useState(settings.company.address);
  const [companyPhone, setCompanyPhone] = useState(settings.company.phone);
  const [officeName, setOfficeName] = useState(settings.officeName);
  const [peerIdDraft, setPeerIdDraft] = useState(() => getMyPeerId());
  const [serverUrlDraft, setServerUrlDraft] = useState(settings.customServerUrl || '');
  const [deviceId] = useState(() => getMyDeviceId());
  const [activationCode, setActivationCode] = useState('');
  const [deviceStatus, setDeviceStatus] = useState('جاري التحقق...');
  const [newCity, setNewCity] = useState('');
  const [contact, setContact] = useState({ whatsapp: '', phone: '', facebook: '', website: '' });
  const [notice, setNotice] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);
  const [showInstallGuide, setShowInstallGuide] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const { isInstallable, isInstalled, isIOS, install } = useMobilePwaInstall();

  useEffect(() => {
    void fetchContactInfo().then(setContact);
    void registerMobileDevice().then((info) => {
      if (!info) setDeviceStatus('وضع محلي');
      else if (info.status === 'activated') setDeviceStatus(`مفعّل (${info.subscription_type || 'active'})`);
      else setDeviceStatus(`تجريبي (الحد: ${info.transaction_limit ?? 100})`);
    });
  }, []);

  const flash = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(''), 3000);
  };

  const saveCompany = () => {
    saveSettings({
      officeName: officeName.trim() || companyName.trim() || 'تطبيق الموبايل',
      customServerUrl: serverUrlDraft.trim().replace(/\/+$/, ''),
      company: {
        ...settings.company,
        name: companyName.trim(),
        address: companyAddress.trim(),
        phone: companyPhone.trim(),
      },
    });
    setMyPeerId(peerIdDraft);
    onSettingsChanged();
    flash('تم حفظ بيانات الشركة والربط');
  };

  const toggleCurrency = (code: string) => {
    const exists = settings.activeCurrencies.includes(code);
    const next = exists
      ? settings.activeCurrencies.filter((c) => c !== code)
      : [...settings.activeCurrencies, code];
    if (next.length === 0) return;
    saveSettings({ activeCurrencies: next });
    onSettingsChanged();
  };

  const handleExport = () => {
    const json = exportMobileBackupJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cashflow_mobile_backup_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    flash('تم تنزيل النسخة الاحتياطية');
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const res = importMobileBackupJson(text);
    if (res.ok) {
      onSettingsChanged();
      onRefreshData();
      flash('تم استيراد النسخة الاحتياطية بنجاح');
    } else {
      flash(res.error || 'فشل الاستيراد');
    }
    e.target.value = '';
  };

  const handleExportMobilePlatform = async (platform: 'android' | 'ios') => {
    try {
      const origin = typeof window !== 'undefined' ? window.location.origin : '';
      const params = new URLSearchParams({
        appName: settings.company.name || settings.officeName || 'Cash-Flow Mobile',
        serverUrl: origin,
      });
      const token =
        typeof window !== 'undefined'
          ? localStorage.getItem('archive_auth_token') ||
            sessionStorage.getItem('archive_auth_token') ||
            ''
          : '';
      const res = await fetch(`/api/mobile-link/export/${platform}?${params.toString()}`, {
        credentials: 'include',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error('يرجى تسجيل الدخول من سطح المكتب لتنزيل الحزمة');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = platform === 'android' ? 'CashFlow-Mobile-Android.zip' : 'CashFlow-Mobile-iOS.zip';
      a.click();
      URL.revokeObjectURL(url);
      flash(platform === 'android' ? 'تم تصدير حزمة Android' : 'تم تصدير حزمة iOS');
    } catch (e: any) {
      flash(e?.message || 'تعذر التصدير');
    }
  };

  return (
    <div className="flex flex-col min-h-full pb-28">
      <CFHeaderBar title="إعدادات تطبيق الموبايل" subtitle="Cash-Flow" theme={theme} onBack={onBack} />
      <div className="p-4 space-y-3">
        {notice && (
          <div className="p-2.5 rounded-xl text-xs font-bold text-center text-white" style={{ background: theme.headerGradient }}>
            {notice}
          </div>
        )}

        {/* Bottom Bar Shortcuts Selector */}
        <CFCard theme={theme} className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-extrabold" style={{ color: theme.text }}>
              <LayoutGrid className="w-4 h-4" style={{ color: theme.primary }} />
              اختصارات الشريط السفلي
            </div>
            {(settings.bottomBarShortcuts || []).length > 0 && (
              <button
                type="button"
                onClick={() => {
                  saveSettings({ bottomBarShortcuts: [] });
                  onSettingsChanged();
                  flash('تم إرجاع الشريط إلى الرئيسية والإعدادات فقط');
                }}
                className="text-[10px] font-bold underline"
                style={{ color: theme.primary }}
              >
                الافتراضي
              </button>
            )}
          </div>
          <p className="text-[11px] leading-relaxed" style={{ color: theme.textSecondary }}>
            تظهر <strong>الرئيسية</strong> و<strong>الإعدادات</strong> دائماً في الشريط السفلي، ويمكنك إضافة أو إزالة أي نافذة أخرى هنا:
          </p>
          <div className="grid grid-cols-2 gap-2">
            {[
              { id: 'accounts', label: 'الحسابات', icon: Users },
              { id: 'transactions', label: 'المعاملات', icon: Activity },
              { id: 'transfers', label: 'الحوالات', icon: Send },
              { id: 'bank_deposits', label: 'الإيداعات', icon: CreditCard },
              { id: 'cash', label: 'إيداع وسحب', icon: ArrowLeftRight },
              { id: 'exchange_list', label: 'الصيرفة', icon: RefreshCw },
              { id: 'journal_entries', label: 'القيود', icon: BookOpen },
              { id: 'trial_balance', label: 'ميزان المراجعة', icon: BarChart3 },
              { id: 'network_agents', label: 'الشبكة', icon: Globe },
              { id: 'notifications', label: 'الإشعارات', icon: Bell },
            ].map((item) => {
              const Icon = item.icon;
              const currentList = settings.bottomBarShortcuts || [];
              const active = currentList.includes(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    const next = active
                      ? currentList.filter((x) => x !== item.id)
                      : [...currentList, item.id];
                    saveSettings({ bottomBarShortcuts: next });
                    onSettingsChanged();
                    flash(active ? `تمت إزالة "${item.label}" من الشريط` : `تمت إضافة "${item.label}" إلى الشريط`);
                  }}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-right transition active:scale-[0.98]"
                  style={{
                    background: active ? theme.headerGradient : theme.inputBg,
                    color: active ? '#fff' : theme.text,
                    borderColor: active ? 'transparent' : theme.border,
                  }}
                >
                  <span className="flex items-center gap-1.5 min-w-0">
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span className="text-[11px] font-bold truncate">{item.label}</span>
                  </span>
                  <span className="text-[10px] font-extrabold shrink-0">{active ? '✓' : '+'}</span>
                </button>
              );
            })}
          </div>
        </CFCard>

        {/* Theme Selector (5 Cash-Flow Themes) */}
        <CFCard theme={theme} className="space-y-2.5">
          <div className="flex items-center gap-1.5 text-xs font-extrabold" style={{ color: theme.text }}>
            <Palette className="w-4 h-4" style={{ color: theme.primary }} />
            المظهر والألوان (5 ثيمات)
          </div>
          <div className="grid grid-cols-2 gap-2">
            {CF_THEMES_LIST.map((t) => {
              const active = themeName === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onChangeTheme(t.id)}
                  className="flex items-center gap-2 p-2.5 rounded-xl border text-right transition"
                  style={{
                    backgroundColor: active ? `${theme.primary}20` : theme.inputBg,
                    borderColor: active ? theme.primary : theme.border,
                    color: theme.text,
                  }}
                >
                  <span className="w-5 h-5 rounded-full border border-white/25 shrink-0" style={{ background: `linear-gradient(135deg, ${t.bg}, ${t.accent})` }} />
                  <span className="text-[11px] font-bold truncate">{t.name}</span>
                </button>
              );
            })}
          </div>
        </CFCard>

        {/* Company & Identity */}
        <CFCard theme={theme} className="space-y-2.5">
          <div className="text-xs font-extrabold" style={{ color: theme.text }}>بيانات الشركة وهوية الشبكة</div>
          <input
            value={companyName}
            onChange={(e) => setCompanyName(e.target.value)}
            placeholder="اسم الشركة / المكتب"
            className="w-full rounded-xl border px-3 py-2 text-xs outline-none"
            style={{ backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }}
          />
          <input
            value={companyAddress}
            onChange={(e) => setCompanyAddress(e.target.value)}
            placeholder="العنوان"
            className="w-full rounded-xl border px-3 py-2 text-xs outline-none"
            style={{ backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }}
          />
          <input
            value={companyPhone}
            onChange={(e) => setCompanyPhone(e.target.value)}
            placeholder="رقم الهاتف"
            dir="ltr"
            className="w-full rounded-xl border px-3 py-2 text-xs outline-none"
            style={{ backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }}
          />
          <input
            value={officeName}
            onChange={(e) => setOfficeName(e.target.value)}
            placeholder="اسم المكتب في شبكة الوكلاء"
            className="w-full rounded-xl border px-3 py-2 text-xs outline-none"
            style={{ backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }}
          />
          <input
            value={peerIdDraft}
            onChange={(e) => setPeerIdDraft(e.target.value.toUpperCase())}
            placeholder="Peer ID"
            dir="ltr"
            className="w-full rounded-xl border px-3 py-2 text-xs font-mono outline-none"
            style={{ backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.primary }}
          />
          <input
            value={serverUrlDraft}
            onChange={(e) => setServerUrlDraft(e.target.value)}
            placeholder="رابط الخادم للمزامنة (اختياري): https://your-domain.com"
            dir="ltr"
            className="w-full rounded-xl border px-3 py-2 text-xs font-mono outline-none"
            style={{ backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }}
          />
          <button
            type="button"
            onClick={saveCompany}
            className="w-full py-2.5 rounded-xl text-xs font-bold text-white"
            style={{ background: theme.headerGradient }}
          >
            حفظ البيانات
          </button>
        </CFCard>

        {/* Active Currencies */}
        <CFCard theme={theme} className="space-y-2">
          <div className="text-xs font-extrabold" style={{ color: theme.text }}>العملات المفعّلة</div>
          <div className="flex flex-wrap gap-1.5">
            {CURRENCIES.slice(0, 14).map((c) => {
              const active = settings.activeCurrencies.includes(c.code);
              return (
                <button
                  key={c.code}
                  type="button"
                  onClick={() => toggleCurrency(c.code)}
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-bold border"
                  style={{
                    background: active ? theme.headerGradient : theme.inputBg,
                    color: active ? '#fff' : theme.textSecondary,
                    borderColor: active ? 'transparent' : theme.border,
                  }}
                >
                  <CountryFlag code={c.code} size={13} />
                  {c.code}
                </button>
              );
            })}
          </div>
        </CFCard>

        {/* Cities */}
        <CFCard theme={theme} className="space-y-2">
          <div className="text-xs font-extrabold" style={{ color: theme.text }}>المدن والمحافظات</div>
          <div className="flex gap-2">
            <input
              value={newCity}
              onChange={(e) => setNewCity(e.target.value)}
              placeholder="إضافة مدينة..."
              className="flex-1 rounded-xl border px-3 py-2 text-xs outline-none"
              style={{ backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }}
            />
            <button
              type="button"
              onClick={() => {
                const c = newCity.trim();
                if (!c || settings.cities.includes(c)) return;
                saveSettings({ cities: [...settings.cities, c] });
                setNewCity('');
                onSettingsChanged();
              }}
              className="px-3 py-2 rounded-xl text-xs font-bold text-white"
              style={{ background: theme.headerGradient }}
            >
              إضافة
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {settings.cities.map((c) => (
              <span
                key={c}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold border"
                style={{ borderColor: theme.border, color: theme.text, backgroundColor: theme.inputBg }}
              >
                {c}
                <button
                  type="button"
                  onClick={() => {
                    saveSettings({ cities: settings.cities.filter((x) => x !== c) });
                    onSettingsChanged();
                  }}
                  className="text-rose-400 mr-0.5"
                >
                  ×
                </button>
              </span>
            ))}
          </div>
        </CFCard>

        {/* Activation & Device */}
        <CFCard theme={theme} className="space-y-2.5">
          <div className="flex items-center gap-1.5 text-xs font-extrabold" style={{ color: theme.text }}>
            <KeyRound className="w-4 h-4" style={{ color: theme.primary }} />
            تفعيل الجهاز والاشتراك
          </div>
          <div className="text-[11px] flex items-center justify-between">
            <span style={{ color: theme.textSecondary }}>معرّف الجهاز:</span>
            <span className="font-mono font-bold" style={{ color: theme.text }}>{deviceId}</span>
          </div>
          <div className="text-[11px] flex items-center justify-between">
            <span style={{ color: theme.textSecondary }}>الحالة:</span>
            <span className="font-bold" style={{ color: theme.primary }}>{deviceStatus}</span>
          </div>
          <div className="flex gap-2">
            <input
              value={activationCode}
              onChange={(e) => setActivationCode(e.target.value.toUpperCase())}
              placeholder="أدخل كود التفعيل"
              dir="ltr"
              className="flex-1 rounded-xl border px-3 py-2 text-xs font-mono outline-none"
              style={{ backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }}
            />
            <button
              type="button"
              onClick={async () => {
                const res = await activateMobileDevice(activationCode);
                flash(res.message);
                if (res.ok) setDeviceStatus('مفعّل');
              }}
              className="px-3 py-2 rounded-xl text-xs font-bold text-white"
              style={{ background: theme.headerGradient }}
            >
              تفعيل
            </button>
          </div>
        </CFCard>

        {/* Install & Export Mobile App (Android & iOS) */}
        <CFCard theme={theme} className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-extrabold" style={{ color: theme.text }}>
              <Smartphone className="w-4 h-4" style={{ color: theme.primary }} />
              تثبيت وتصدير تطبيق الموبايل
            </div>
            {isInstalled && (
              <span className="flex items-center gap-1 text-[10px] font-bold text-emerald-400">
                <CheckCircle2 className="w-3.5 h-3.5" />
                مثبّت
              </span>
            )}
          </div>

          {!isInstalled && (
            <button
              type="button"
              onClick={async () => {
                if (isInstallable) {
                  const ok = await install();
                  if (ok) flash('تم تثبيت التطبيق على شاشة هاتفك الرئيسية');
                } else {
                  setShowInstallGuide((v) => !v);
                }
              }}
              className="w-full flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-extrabold text-white"
              style={{ background: theme.headerGradient }}
            >
              <Smartphone className="w-4 h-4" />
              {isInstallable ? 'تثبيت التطبيق الآن على الجوال' : 'تثبيت مباشر على الهاتف (بدون APK)'}
            </button>
          )}

          {showInstallGuide && !isInstalled && (
            <div
              className="p-2.5 rounded-xl border text-[11px] leading-relaxed space-y-1"
              style={{ backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.textSecondary }}
            >
              {isIOS ? (
                <>
                  <div className="font-bold" style={{ color: theme.text }}>طريقة التثبيت على iPhone / iPad:</div>
                  <div>1. افتح رابط <strong>/mobile</strong> في متصفح <strong>Safari</strong>.</div>
                  <div>2. اضغط زر <strong>المشاركة (Share)</strong> ثم <strong>إضافة إلى الشاشة الرئيسية</strong>.</div>
                </>
              ) : (
                <>
                  <div className="font-bold" style={{ color: theme.text }}>طريقة التثبيت الفوري على Android:</div>
                  <div>1. افتح رابط <strong>/mobile</strong> في متصفح <strong>Chrome</strong>.</div>
                  <div>2. اضغط قائمة <strong>⋮</strong> أعلى المتصفح ثم اختر <strong>تثبيت التطبيق</strong> أو <strong>إضافة إلى الشاشة الرئيسية</strong>.</div>
                  <div>سيعمل التطبيق بملء الشاشة مع أيقونته الخاصة تماماً مثل ملف APK.</div>
                </>
              )}
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            <a
              href={`/CashFlow-Mobile.apk?${new URLSearchParams({
                v: '6',
                appName: settings.company.name || settings.officeName || 'Cash-Flow',
                serverUrl: typeof window !== 'undefined' ? window.location.origin : '',
              }).toString()}`}
              download="CashFlow-Mobile-v6.apk"
              onClick={() => flash('بدأ تنزيل CashFlow-Mobile-v6.apk')}
              className="flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-bold border"
              style={{ color: theme.text, borderColor: theme.primary, backgroundColor: `${theme.primary}15` }}
            >
              <Download className="w-3.5 h-3.5" style={{ color: theme.primary }} />
              تنزيل APK v6
            </a>
            <button
              type="button"
              onClick={() => void handleExportMobilePlatform('ios')}
              className="flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-bold border"
              style={{ color: theme.text, borderColor: theme.border, backgroundColor: theme.inputBg }}
            >
              <Download className="w-3.5 h-3.5" />
              حزمة iOS (.zip)
            </button>
          </div>
        </CFCard>

        {/* Backup & Maintenance */}
        <CFCard theme={theme} className="space-y-2">
          <div className="text-xs font-extrabold" style={{ color: theme.text }}>النسخ الاحتياطي والصيانة</div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleExport}
              className="flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-bold border"
              style={{ color: theme.text, borderColor: theme.border, backgroundColor: theme.inputBg }}
            >
              <Download className="w-3.5 h-3.5" />
              تصدير JSON
            </button>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-bold border"
              style={{ color: theme.text, borderColor: theme.border, backgroundColor: theme.inputBg }}
            >
              <Upload className="w-3.5 h-3.5" />
              استيراد JSON
            </button>
            <input ref={fileRef} type="file" accept="application/json" className="hidden" onChange={(e) => void handleImportFile(e)} />
          </div>
          <button
            type="button"
            onClick={() => {
              recalculateAllBalances();
              onRefreshData();
              flash('تمت إعادة احتساب جميع الأرصدة');
            }}
            className="w-full flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-bold border"
            style={{ color: theme.primary, borderColor: theme.primary, backgroundColor: `${theme.primary}15` }}
          >
            <RefreshCw className="w-3.5 h-3.5" />
            إعادة احتساب الأرصدة
          </button>
          <button
            type="button"
            onClick={() => setConfirmClear(true)}
            className="w-full flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-bold bg-rose-500/15 text-rose-400 border border-rose-500/30"
          >
            <Trash2 className="w-3.5 h-3.5" />
            مسح بيانات تطبيق الموبايل فقط
          </button>
        </CFCard>

        {(contact.whatsapp || contact.phone || contact.website) && (
          <CFCard theme={theme} className="space-y-1 text-xs">
            <div className="font-extrabold mb-1" style={{ color: theme.text }}>معلومات التواصل والدعم</div>
            {contact.phone && <div style={{ color: theme.textSecondary }}>هاتف: {contact.phone}</div>}
            {contact.whatsapp && <div style={{ color: theme.textSecondary }}>واتساب: {contact.whatsapp}</div>}
            {contact.website && <div style={{ color: theme.textSecondary }}>الموقع: {contact.website}</div>}
          </CFCard>
        )}
      </div>

      <CFConfirmDialog
        open={confirmClear}
        title="مسح بيانات الموبايل"
        message="سيتم مسح بيانات نسخة الموبايل المحلية فقط، ولن تتأثر بيانات برنامج سطح المكتب أو الأرشيف أبداً."
        confirmLabel="مسح"
        danger
        theme={theme}
        onCancel={() => setConfirmClear(false)}
        onConfirm={() => {
          clearAllMobileData();
          onSettingsChanged();
          onRefreshData();
          setConfirmClear(false);
          flash('تم مسح بيانات الموبايل فقط');
        }}
      />
    </div>
  );
};
