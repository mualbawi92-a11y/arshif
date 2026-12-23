import React, { useState, useRef, useEffect } from 'react';
import { 
  UploadCloud, 
  CheckCircle2, 
  AlertCircle, 
  Download, 
  RefreshCw, 
  Sparkles,
  CloudLightning,
  Loader2,
  Upload,
  FileCheck,
  X,
  FileArchive,
  Database,
  Calendar,
  Wifi,
  WifiOff,
  Crown,
  Users,
  Laptop,
  Layers,
  ArrowDownToLine,
  ExternalLink,
  ShieldCheck,
  Copy,
  FileText,
  QrCode,
  Smartphone,
  Tv
} from 'lucide-react';
import QRCode from 'qrcode';
import { PriceHistoryLog } from '../types';
import { getActiveApiBaseUrl } from '../utils/api';
import { downloadAuthenticatedBlob } from '../utils/fileDownloader';
import { ClientLicensesManager } from './ClientLicensesManager';
import { CustomTvApkExportModal } from './CustomTvApkExportModal';

interface SystemUpdateTabProps {
  onUpdateSuccess?: () => void;
  historyLogs?: PriceHistoryLog[];
}

export type UpdateSubTab = 'licenses' | 'windows_packages' | 'system_update' | 'backup';

export const SystemUpdateTab: React.FC<SystemUpdateTabProps> = ({
  onUpdateSuccess,
  historyLogs = []
}) => {
  const DEFAULT_CLOUD_URL = 'https://ais-pre-o6u3ibeckha3ihj7rkr3vf-543727373284.europe-west2.run.app';

  // Active Sub-Tab Navigation State
  const [activeSubTab, setActiveSubTab] = useState<UpdateSubTab>('licenses');

  // System & Version State
  const [systemInfo, setSystemInfo] = useState<{ 
    version?: number; 
    databaseSize?: number; 
    uptimeSeconds?: number; 
    nodeVersion?: string; 
    lastUpdated?: string;
    isClientEdition?: boolean;
    isPlatform?: boolean;
    isAdminMaster?: boolean;
    edition?: string;
    companyName?: string;
    appRoot?: string;
    capabilities?: {
      restart?: boolean;
      csrReissue?: boolean;
    };
  } | null>(null);
  const [isLoadingInfo, setIsLoadingInfo] = useState<boolean>(false);

  // Target Branch for Custom APK Download
  const [apkTargetBranch, setApkTargetBranch] = useState<string>('all');
  const [availableBranches, setAvailableBranches] = useState<Array<{ slug: string; name: string }>>([
    { slug: 'main', name: 'الفرع الرئيسي' },
    { slug: 'muthanna', name: 'فرع المثنى' },
    { slug: 'kufa', name: 'فرع الكوفة' },
  ]);
  const [isCustomTvApkModalOpen, setIsCustomTvApkModalOpen] = useState<boolean>(false);
  const [exportingMobilePlatform, setExportingMobilePlatform] = useState<'android' | 'ios' | null>(null);
  const [mobileExportAppName, setMobileExportAppName] = useState<string>('Cash-Flow Mobile');
  const [mobileExportMessage, setMobileExportMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [mobileQrDataUrl, setMobileQrDataUrl] = useState<string>('');
  const [copiedMobileUrl, setCopiedMobileUrl] = useState<boolean>(false);

  const mobileInstallUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/mobile` : '/mobile';

  const handleDownloadAndroidApk = () => {
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const params = new URLSearchParams({
      v: '6',
      appName: mobileExportAppName.trim() || 'Cash-Flow',
      serverUrl: origin,
    });
    const url = `/CashFlow-Mobile.apk?${params.toString()}`;
    const a = document.createElement('a');
    a.href = url;
    a.download = 'CashFlow-Mobile-v6.apk';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setMobileExportMessage({
      type: 'ok',
      text: 'بدأ تنزيل ملف CashFlow-Mobile-v6.apk — حزمة مستقلة جديدة بدون تعارض مع النسخ السابقة وتكيّف تلقائي مع أبعاد أي شاشة.',
    });
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;
    QRCode.toDataURL(`${window.location.origin}/CashFlow-Mobile.apk?v=6`, {
      width: 168,
      margin: 1,
      color: { dark: '#003d33', light: '#ffffff' },
    })
      .then((url) => setMobileQrDataUrl(url))
      .catch(() => {});
  }, []);

  const handleCopyMobileUrl = async () => {
    try {
      await navigator.clipboard.writeText(mobileInstallUrl);
      setCopiedMobileUrl(true);
      setTimeout(() => setCopiedMobileUrl(false), 2000);
    } catch {}
  };

  const handleExportMobilePackage = async (platform: 'android' | 'ios') => {
    setExportingMobilePlatform(platform);
    setMobileExportMessage(null);
    try {
      const origin = typeof window !== 'undefined' ? window.location.origin : '';
      const params = new URLSearchParams({
        appName: mobileExportAppName.trim() || 'Cash-Flow Mobile',
        serverUrl: origin,
      });
      const filename = platform === 'android' ? 'CashFlow-Mobile-Android.zip' : 'CashFlow-Mobile-iOS.zip';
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
      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        throw new Error(errText || `فشل التصدير (${res.status})`);
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setMobileExportMessage({
        type: 'ok',
        text:
          platform === 'android'
            ? 'تم تصدير حزمة تطبيق الموبايل Android (CashFlow-Mobile-Android.zip) بنجاح.'
            : 'تم تصدير حزمة تطبيق الموبايل iOS (CashFlow-Mobile-iOS.zip) بنجاح.',
      });
    } catch (e: any) {
      setMobileExportMessage({
        type: 'err',
        text: e?.message || 'تعذر تصدير حزمة الموبايل، تأكد من تسجيل الدخول.',
      });
    } finally {
      setExportingMobilePlatform(null);
    }
  };

  const [localModeOverride, setLocalModeOverride] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('ataarates_edition') || '';
    }
    return '';
  });

  // Detection: Platform (Cloud Run) OR Master Admin Edition on local PC/Server
  const isPlatform = Boolean(
    (typeof window !== 'undefined' && (
      window.location.hostname.includes('run.app') || 
      window.location.hostname.includes('google') ||
      window.location.hostname.includes('aistudio')
    )) ||
    systemInfo?.isPlatform === true ||
    systemInfo?.isAdminMaster === true ||
    systemInfo?.edition === 'master_admin' ||
    localModeOverride === 'master_admin'
  );

  // Never show an empty hidden 'licenses' tab when running on a non-platform client server
  useEffect(() => {
    if (!isPlatform && activeSubTab === 'licenses') {
      setActiveSubTab('system_update');
    }
  }, [isPlatform, activeSubTab]);

  const handleToggleAdminMasterMode = async (targetEdition: 'master_admin' | 'client') => {
    if (typeof window !== 'undefined') {
      localStorage.setItem('ataarates_edition', targetEdition);
      setLocalModeOverride(targetEdition);
    }
    try {
      const baseUrl = getActiveApiBaseUrl();
      const res = await fetch(`${baseUrl}/api/system/license/set-edition`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ edition: targetEdition })
      });
      if (res.ok) {
        setSystemInfo(prev => prev ? { 
          ...prev, 
          isAdminMaster: targetEdition === 'master_admin', 
          isPlatform: targetEdition === 'master_admin', 
          edition: targetEdition 
        } : null);
      }
    } catch (e) {
      console.warn('Failed to set edition:', e);
    }
  };

  // Upload New Version State
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [isUploading, setIsUploading] = useState<boolean>(false);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [statusStep, setStatusStep] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successResult, setSuccessResult] = useState<{ message: string; version?: number; filesCount?: number } | null>(null);
  const [countdown, setCountdown] = useState<number | null>(null);

  // Export Update Package State
  const [isExportingPackage, setIsExportingPackage] = useState<boolean>(false);
  const [downloadProgress, setDownloadProgress] = useState<{ percent: number; loaded: string; total: string; filename: string } | null>(null);

  // Cloud OTA Sync State
  const [isCheckingCloud, setIsCheckingCloud] = useState<boolean>(false);
  const [isCloudUpdating, setIsCloudUpdating] = useState<boolean>(false);
  const [cloudStatus, setCloudStatus] = useState<{
    success?: boolean;
    cloudConnected?: boolean;
    hasUpdate?: boolean;
    cloudVersion?: number;
    localVersion?: number;
    error?: string;
  } | null>(null);

  // Backup & Restore State
  const [isRestoringBackup, setIsRestoringBackup] = useState<boolean>(false);
  const [restoreModalData, setRestoreModalData] = useState<{
    filename: string;
    data: any;
  } | null>(null);
  const [restoreError, setRestoreError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const restoreFileInputRef = useRef<HTMLInputElement>(null);

  // Fetch system info
  const fetchInfo = async () => {
    setIsLoadingInfo(true);
    try {
      const baseUrl = getActiveApiBaseUrl();
      const res = await fetch(`${baseUrl}/api/system/info`);
      if (res.ok) {
        const data = await res.json();
        setSystemInfo(data);
      }
    } catch (e) {
      console.warn('Failed to fetch system info:', e);
    } finally {
      setIsLoadingInfo(false);
    }
  };

  useEffect(() => {
    fetchInfo();
    // Fetch available branches for custom APK generation
    const fetchBranches = async () => {
      try {
        const baseUrl = getActiveApiBaseUrl();
        const res = await fetch(`${baseUrl}/api/branches`);
        if (res.ok) {
          const data = await res.json();
          if (data && Array.isArray(data.branches) && data.branches.length > 0) {
            setAvailableBranches(data.branches);
          }
        }
      } catch (e) {}
    };
    fetchBranches();
  }, []);

  // Check for Cloud Updates
  const handleCheckCloudUpdates = async () => {
    setIsCheckingCloud(true);
    setCloudStatus(null);
    try {
      const baseUrl = getActiveApiBaseUrl();
      const res = await fetch(`${baseUrl}/api/system/cloud-check?cloudUrl=${encodeURIComponent(DEFAULT_CLOUD_URL)}`);
      if (res.ok) {
        const data = await res.json();
        setCloudStatus(data);
      } else {
        setCloudStatus({ success: false, cloudConnected: false, hasUpdate: false });
      }
    } catch (err: any) {
      setCloudStatus({ success: false, cloudConnected: false, hasUpdate: false, error: err?.message });
    } finally {
      setIsCheckingCloud(false);
    }
  };

  // Manual 1-Click Server Engine Restart
  const [isRestartingServer, setIsRestartingServer] = useState<boolean>(false);
  const handleManualRestartServer = async () => {
    setIsRestartingServer(true);
    setErrorMessage(null);
    try {
      const baseUrl = getActiveApiBaseUrl();
      const res = await fetch(`${baseUrl}/api/system/restart`, { method: 'POST' });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.success) {
        handleUpdateCompleted({
          message: data.message || 'جاري إعادة تشغيل محرك السيرفر لتفعيل آخر التحديثات...',
          restarting: data.restarting !== false,
        });
      } else {
        setSuccessResult({
          message: 'تمت مزامنة الإعدادات — جاري تحديث الواجهة...',
        });
        setTimeout(() => window.location.reload(), 900);
      }
    } catch (e: any) {
      setErrorMessage(e?.message || 'تعذر إرسال أمر إعادة التشغيل للسيرفر');
    } finally {
      setIsRestartingServer(false);
    }
  };

  // 1. Export Update Package Handler (.zip)
  const handleExportUpdatePackage = async () => {
    setIsExportingPackage(true);
    setErrorMessage(null);
    const filename = `تحديث_البرنامج_v${systemInfo?.version || 103}.zip`;
    setDownloadProgress({ percent: 0, loaded: '0', total: '2.5', filename });
    try {
      const baseUrl = getActiveApiBaseUrl();
      const downloadUrl = `${baseUrl}/api/system/export-package`;
      await downloadAuthenticatedBlob(downloadUrl, filename, (percent, loadedMb, totalMb) => {
        setDownloadProgress({ percent, loaded: loadedMb, total: totalMb, filename });
      });
    } catch (err: any) {
      console.error('Failed to export package:', err);
      setErrorMessage(err.message || 'فشل تصدير حزمة التحديث');
    } finally {
      setIsExportingPackage(false);
      setTimeout(() => setDownloadProgress(null), 1200);
    }
  };

  // Export Master Admin Setup (.exe)
  const handleExportMasterAdmin = async () => {
    setErrorMessage(null);
    const filename = 'ATAA-Rates-Admin-Master-Setup.exe';
    setDownloadProgress({ percent: 0, loaded: '0', total: '53.0', filename });
    try {
      const baseUrl = getActiveApiBaseUrl();
      const downloadUrl = `${baseUrl}/api/system/licenses/export-master-setup`;
      await downloadAuthenticatedBlob(downloadUrl, filename, (percent, loadedMb, totalMb) => {
        setDownloadProgress({ percent, loaded: loadedMb, total: totalMb, filename });
      });
    } catch (err: any) {
      console.error('Failed to export master admin:', err);
      setErrorMessage(err?.message || 'فشل تحميل مثبت الأدمن المباشر');
    } finally {
      setTimeout(() => setDownloadProgress(null), 1200);
    }
  };

  // Export Master Admin Zip (.zip)
  const handleExportMasterAdminZip = async () => {
    setErrorMessage(null);
    const filename = 'ATAA-Rates-Admin-Master-Setup.zip';
    setDownloadProgress({ percent: 0, loaded: '0', total: '50.5', filename });
    try {
      const baseUrl = getActiveApiBaseUrl();
      const downloadUrl = `${baseUrl}/api/system/licenses/export-master-zip`;
      await downloadAuthenticatedBlob(downloadUrl, filename, (percent, loadedMb, totalMb) => {
        setDownloadProgress({ percent, loaded: loadedMb, total: totalMb, filename });
      });
    } catch (err: any) {
      console.error('Failed to export master admin zip:', err);
      setErrorMessage(err?.message || 'فشل تحميل حزمة الأدمن المضغوطة');
    } finally {
      setTimeout(() => setDownloadProgress(null), 1200);
    }
  };

  // Export Direct Client Setup (.exe)
  const handleExportClientInstaller = async () => {
    setErrorMessage(null);
    const filename = 'ATAA-Rates-Client-Setup.exe';
    setDownloadProgress({ percent: 0, loaded: '0', total: '26.4', filename });
    try {
      const baseUrl = getActiveApiBaseUrl();
      const downloadUrl = `${baseUrl}/api/system/licenses/download-client-setup/generic`;
      await downloadAuthenticatedBlob(downloadUrl, filename, (percent, loadedMb, totalMb) => {
        setDownloadProgress({ percent, loaded: loadedMb, total: totalMb, filename });
      });
    } catch (err: any) {
      console.error('Failed to export client installer:', err);
      setErrorMessage(err?.message || 'فشل تحميل مثبت العميل');
    } finally {
      setTimeout(() => setDownloadProgress(null), 1200);
    }
  };

  // Export Android TV APK Handler (.apk) - Supports generic or branch-specific
  const handleExportAndroidTvApk = async () => {
    setErrorMessage(null);
    const selBranch = availableBranches.find(b => b.slug === apkTargetBranch);
    const isCustom = apkTargetBranch !== 'all' && selBranch;
    const filename = isCustom 
      ? `ATAA-Rates-TV-${selBranch.name.replace(/\s+/g, '_')}.apk`
      : 'ATAA-Rates-TV.apk';
    setDownloadProgress({ percent: 0, loaded: '0', total: '1.4', filename });
    try {
      const baseUrl = getActiveApiBaseUrl();
      const query = isCustom 
        ? `?branch=${encodeURIComponent(selBranch.slug)}&branchName=${encodeURIComponent(selBranch.name)}`
        : '';
      const downloadUrl = `${baseUrl}/api/system/download-android-tv-apk${query}`;
      await downloadAuthenticatedBlob(downloadUrl, filename, (percent, loadedMb, totalMb) => {
        setDownloadProgress({ percent, loaded: loadedMb, total: totalMb, filename });
      });
    } catch (err: any) {
      console.warn('API download failed, falling back to direct public download:', err);
      try {
        const link = document.createElement('a');
        link.href = isCustom 
          ? `/api/system/download-android-tv-apk?branch=${encodeURIComponent(selBranch!.slug)}&branchName=${encodeURIComponent(selBranch!.name)}`
          : '/ATAA-Rates-TV.apk';
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      } catch (e: any) {
        setErrorMessage(err?.message || 'فشل تحميل تطبيق التلفزيون');
      }
    } finally {
      setTimeout(() => setDownloadProgress(null), 1200);
    }
  };

  // 2. Download Database Backup (JSON)
  const handleDownloadBackup = async () => {
    try {
      const baseUrl = getActiveApiBaseUrl();
      const timestamp = new Date().toISOString().slice(0, 10);
      const filename = `نسخة_احتياطية_اسعار_الصرف_${timestamp}.json`;
      await downloadAuthenticatedBlob(`${baseUrl}/api/system/backup`, filename);
    } catch (err: any) {
      setErrorMessage(err.message || 'فشل تنزيل النسخة الاحتياطية');
    }
  };

  // Restore Database Handlers
  const handleRestoreFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.name.toLowerCase().endsWith('.json')) {
      setErrorMessage('يرجى اختيار ملف نسخة احتياطية بصيغة JSON (.json)');
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const parsed = JSON.parse(event.target?.result as string);
        if (!parsed || typeof parsed !== 'object') {
          throw new Error('محتوى الملف غير صالح');
        }
        setRestoreModalData({
          filename: file.name,
          data: parsed
        });
        setRestoreError(null);
      } catch (err: any) {
        setErrorMessage('الملف المختار تالف أو ليس ملف نسخة احتياطية صالحاً');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleConfirmRestoreBackup = async () => {
    if (!restoreModalData) return;
    setIsRestoringBackup(true);
    setRestoreError(null);

    try {
      const baseUrl = getActiveApiBaseUrl();
      const res = await fetch(`${baseUrl}/api/system/restore`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ backupData: restoreModalData.data })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'تعذر استعادة النسخة الاحتياطية');
      }

      setRestoreModalData(null);
      setSuccessResult({
        message: data.message || 'تمت استعادة النسخة الاحتياطية بنجاح!',
        version: data.state?.version
      });

      if (onUpdateSuccess) onUpdateSuccess();
      fetchInfo();
      setTimeout(() => window.location.reload(), 1500);
    } catch (err: any) {
      setRestoreError(err.message || 'فشلت استعادة النسخة الاحتياطية');
    } finally {
      setIsRestoringBackup(false);
    }
  };

  // File Drag & Drop & Upload Handlers
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const files = e.dataTransfer.files;
    if (files && files.length > 0) {
      validateAndSetFile(files[0]);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      validateAndSetFile(files[0]);
    }
  };

  const validateAndSetFile = (file: File) => {
    setErrorMessage(null);
    setSuccessResult(null);
    if (!file.name.toLowerCase().endsWith('.zip')) {
      setErrorMessage('يرجى اختيار حزمة تحديث صالحة بصيغة ZIP (.zip)');
      return;
    }
    setSelectedFile(file);
  };

  // Chunked upload fallback (512 KB parts) for proxies / older servers that reject large single-request bodies
  const uploadPackageInChunks = async (file: File, baseUrl: string) => {
    const chunkSize = 512 * 1024;
    const totalChunks = Math.max(1, Math.ceil(file.size / chunkSize));
    const uploadId = `upd_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

    for (let i = 0; i < totalChunks; i++) {
      const start = i * chunkSize;
      const end = Math.min(file.size, start + chunkSize);
      const slice = file.slice(start, end);
      const pct = Math.min(92, Math.round(((i + 1) / totalChunks) * 90));
      setUploadProgress(pct);
      setStatusStep(`جاري الرفع المجزأ (${i + 1} / ${totalChunks}) لضمان التوافق...`);

      const res = await fetch(`${baseUrl}/api/system/upload-chunk`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/octet-stream',
          'X-Upload-Id': uploadId,
          'X-Chunk-Index': String(i),
          'X-Total-Chunks': String(totalChunks),
          'X-Filename': encodeURIComponent(file.name),
          'X-Update-Type': 'zip',
        },
        body: slice,
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        throw new Error(json?.error || `فشل رفع الجزء ${i + 1} من التحديث (${res.status})`);
      }
      if (i === totalChunks - 1) {
        return json;
      }
    }
    throw new Error('لم تكتمل أجزاء التحديث.');
  };

  // Execute Direct Upload & Installation of New Version (with automatic chunked fallback)
  const handleInstallNewVersion = async () => {
    if (!selectedFile) return;

    setIsUploading(true);
    setUploadProgress(5);
    setStatusStep('جاري قراءة وتجهيز حزمة التحديث...');
    setErrorMessage(null);
    setSuccessResult(null);

    const baseUrl = getActiveApiBaseUrl();

    const tryChunkFallback = async (reason: string) => {
      try {
        setStatusStep('جاري إعادة المحاولة بالرفع المجزأ لضمان النجاح...');
        const chunkResult = await uploadPackageInChunks(selectedFile, baseUrl);
        handleUpdateCompleted(chunkResult);
      } catch (chunkErr: any) {
        setErrorMessage(chunkErr?.message || reason);
        setIsUploading(false);
      }
    };

    try {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', `${baseUrl}/api/system/update`);
      xhr.setRequestHeader('Content-Type', 'application/octet-stream');
      xhr.setRequestHeader('X-Filename', encodeURIComponent(selectedFile.name));
      xhr.setRequestHeader('X-Update-Type', 'zip');

      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable && e.total > 0) {
          const percent = Math.min(90, Math.round((e.loaded / e.total) * 90));
          setUploadProgress(percent);
          const loadedMb = (e.loaded / (1024 * 1024)).toFixed(1);
          const totalMb = (e.total / (1024 * 1024)).toFixed(1);
          setStatusStep(`جاري رفع حزمة التحديث: ${loadedMb} MB من ${totalMb} MB (${percent}%)...`);
        }
      };

      xhr.upload.onload = () => {
        setUploadProgress(95);
        setStatusStep('جاري فك وتطبيق ملفات التحديث مع الحفاظ التام على الأسعار وقاعدة البيانات...');
      };

      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          try {
            const data = JSON.parse(xhr.responseText);
            if (data.success) {
              handleUpdateCompleted(data);
            } else {
              setErrorMessage(data.error || 'فشل تثبيت التحديث');
              setIsUploading(false);
            }
          } catch {
            void tryChunkFallback('استجابة غير صالحة من السيرفر');
          }
        } else if (xhr.status === 413 || xhr.status === 502 || xhr.status === 504 || xhr.status === 0) {
          void tryChunkFallback(`فشل الرفع المباشر (${xhr.status})`);
        } else {
          let errText = '';
          try {
            const errObj = JSON.parse(xhr.responseText);
            errText = errObj.error || xhr.responseText;
          } catch {
            errText = xhr.responseText || `خطأ ${xhr.status}`;
          }
          setErrorMessage(`فشل تثبيت التحديث (${errText.slice(0, 120)})`);
          setIsUploading(false);
        }
      };

      xhr.onerror = () => {
        void tryChunkFallback('تعذر الاتصال بالسيرفر أثناء رفع حزمة التحديث');
      };

      xhr.ontimeout = () => {
        void tryChunkFallback('انتهت مهلة انتظار رفع التحديث');
      };

      xhr.send(selectedFile);
    } catch (err: any) {
      console.error('Update install failed:', err);
      setErrorMessage(err.message || 'حدث خطأ أثناء تثبيت الإصدار الجديد');
      setIsUploading(false);
    }
  };

  // Cloud 1-Click OTA Update Handler
  const handleCloudOTAUpdate = async () => {
    setIsCloudUpdating(true);
    setErrorMessage(null);
    setSuccessResult(null);
    setStatusStep('جاري تنزيل ملفات التحديث من السحابة وتثبيتها فورياً...');

    try {
      const baseUrl = getActiveApiBaseUrl();
      let res = await fetch(`${baseUrl}/api/system/cloud-sync`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cloudUrl: DEFAULT_CLOUD_URL })
      });

      if (res.status === 404) {
        res = await fetch(`${baseUrl}/api/system/cloud-update`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ cloudUrl: DEFAULT_CLOUD_URL })
        });
      }

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'تعذر إتمام التحديث السحابي');
      }

      handleUpdateCompleted(data);
    } catch (err: any) {
      setErrorMessage(err.message || 'تعذر إتمام التحديث السحابي');
    } finally {
      setIsCloudUpdating(false);
    }
  };

  const handleUpdateCompleted = async (data: any) => {
    setUploadProgress(100);
    let isRestarting = Boolean(data?.restarting);
    const baseUrl = getActiveApiBaseUrl();

    if (!isRestarting) {
      try {
        const restartRes = await fetch(`${baseUrl}/api/system/restart`, { method: 'POST' });
        if (restartRes.ok) {
          const rJson = await restartRes.json().catch(() => null);
          if (rJson?.restarting) {
            isRestarting = true;
          }
        }
      } catch {}
    }

    setStatusStep(
      isRestarting
        ? 'تم التحديث وجاري إعادة تشغيل محرك السيرفر تلقائياً... 🔄'
        : 'تم نسخ ملفات التحديث بنجاح! 🚀'
    );
    setSuccessResult({
      message: data.message || 'تم تحديث البرنامج بنجاح مع الحفاظ الكامل على الأسعار والعملات وقاعدة البيانات!',
      version: data.version,
      filesCount: data.filesCount
    });

    if (onUpdateSuccess) {
      onUpdateSuccess();
    }

    let count = isRestarting ? 6 : 4;
    setCountdown(count);
    const timer = setInterval(async () => {
      count -= 1;
      setCountdown(count);
      if (count <= 0) {
        clearInterval(timer);
        const isCloudBrowser =
          typeof window !== 'undefined' &&
          (window.location.hostname.includes('run.app') ||
            window.location.hostname.includes('aistudio') ||
            window.location.hostname.includes('google'));

        if (isRestarting) {
          await new Promise((r) => setTimeout(r, 1500));
          for (let i = 0; i < 10; i++) {
            try {
              const infoRes = await fetch(`${baseUrl}/api/system/info?t=${Date.now()}`);
              if (infoRes.ok) {
                const infoJson = await infoRes.json().catch(() => null);
                if (infoJson?.capabilities?.csrReissue || (typeof infoJson?.uptimeSeconds === 'number' && infoJson.uptimeSeconds < 12)) {
                  window.location.reload();
                  return;
                }
              }
            } catch {}
            await new Promise((r) => setTimeout(r, 900));
          }
        }
        window.location.reload();
      }
    }, 1000);
  };

  const formatBytes = (bytes?: number) => {
    if (!bytes) return '0 بايت';
    const k = 1024;
    const sizes = ['بايت', 'كيلوبايت', 'ميجابايت'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
  };

  return (
    <div className="max-w-6xl mx-auto space-y-5 dir-rtl text-right font-fam-cairo">
      
      {/* Hidden File Input for Backup Restore */}
      <input
        type="file"
        ref={restoreFileInputRef}
        accept=".json"
        onChange={handleRestoreFileSelected}
        className="hidden"
      />

      {/* Hidden File Input for Package Upload */}
      <input
        type="file"
        ref={fileInputRef}
        accept=".zip"
        onChange={handleFileChange}
        className="hidden"
      />

      {/* TOP COMMAND HEADER */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 sm:p-6">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-emerald-50 text-[#004d2e] flex items-center justify-center border border-emerald-100 shrink-0">
              <Layers className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-xl font-black text-slate-900 tracking-tight">
                  مركز التحديثات والتصديرات والنسخ الاحتياطي
                </h2>
                {isPlatform ? (
                  <span className="text-xs font-black text-indigo-700 bg-indigo-50 border border-indigo-200 px-2.5 py-0.5 rounded-md flex items-center gap-1">
                    <Crown className="w-3.5 h-3.5 text-amber-500" />
                    <span>نسخة المدير (Master Admin)</span>
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleToggleAdminMasterMode('master_admin')}
                    className="text-xs font-black text-amber-900 bg-amber-50 hover:bg-amber-100 border border-amber-300 px-2.5 py-0.5 rounded-md flex items-center gap-1 transition cursor-pointer active:scale-95"
                    title="اضغط هنا للتبديل لوضع المدير وتفعيل أدوات التصدير والتراخيص"
                  >
                    <Crown className="w-3.5 h-3.5 text-amber-600" />
                    <span>التبديل لوضع المدير 👑</span>
                  </button>
                )}
              </div>
              <p className="text-xs text-slate-500 font-medium mt-1">
                إدارة شاملة ومنظمة لنسخ العملاء، مثبتات الويندوز، حزم التحديث البرمجية، والنسخ الاحتياطي لقاعدة البيانات.
              </p>
            </div>
          </div>

          {/* Quick Refresh Status & Restart Buttons */}
          <div className="flex items-center gap-2 self-end md:self-auto flex-wrap">
            <button
              type="button"
              onClick={() => { fetchInfo(); handleCheckCloudUpdates(); }}
              disabled={isLoadingInfo || isCheckingCloud}
              className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer active:scale-95"
              title="تحديث البيانات وفحص اتصال السحابة"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoadingInfo || isCheckingCloud ? 'animate-spin' : ''}`} />
              <span>فحص الحالة والتحديثات</span>
            </button>
            {systemInfo?.capabilities?.restart && (
              <button
                type="button"
                onClick={handleManualRestartServer}
                disabled={isRestartingServer}
                className="px-3.5 py-2 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer active:scale-95"
                title="إعادة تشغيل محرك السيرفر بالذاكرة فوراً"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isRestartingServer ? 'animate-spin' : ''}`} />
                <span>{isRestartingServer ? 'جاري إعادة التشغيل...' : 'إعادة تشغيل السيرفر'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Clean System Metadata Row (Zero-Pill Discipline: Unboxed Text with Separators) */}
        <div className="mt-4 pt-4 border-t border-slate-100 flex flex-wrap items-center gap-y-2 gap-x-3 text-xs text-slate-500">
          <div className="flex items-center gap-1.5 font-bold text-slate-800">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            <span>الإصدار المثبت:</span>
            <span className="font-mono text-emerald-800">v{systemInfo?.version || 103}</span>
          </div>

          <span className="text-slate-300" aria-hidden="true">·</span>

          <div className="flex items-center gap-1.5 font-medium">
            <Database className="w-3.5 h-3.5 text-slate-400" />
            <span>قاعدة البيانات:</span>
            <span className="font-mono font-bold text-slate-700">{formatBytes(systemInfo?.databaseSize)}</span>
            <span className="text-emerald-700 font-bold">(نشطة وآمنة)</span>
          </div>

          <span className="text-slate-300" aria-hidden="true">·</span>

          <div className="flex items-center gap-1.5 font-medium text-slate-500">
            <Calendar className="w-3.5 h-3.5 text-slate-400" />
            <span>آخر تحديث:</span>
            <span>{systemInfo?.lastUpdated ? new Date(systemInfo.lastUpdated).toLocaleDateString('ar-IQ') : 'اليوم'}</span>
          </div>

          <span className="text-slate-300" aria-hidden="true">·</span>

          <div className="flex items-center gap-1.5 font-medium text-slate-600">
            {cloudStatus?.cloudConnected ? (
              <span className="text-emerald-700 font-bold flex items-center gap-1">
                <Wifi className="w-3.5 h-3.5" /> سحابة الإدارة متصلة
              </span>
            ) : (
              <span className="text-slate-500 flex items-center gap-1">
                <WifiOff className="w-3.5 h-3.5" /> وضع العمل المحلي (Offline Ready)
              </span>
            )}
          </div>
        </div>
      </div>

      {/* SEGMENTED SUB-TABS NAVIGATION BAR */}
      <div className="bg-slate-100/90 p-1.5 rounded-2xl border border-slate-200/90 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
        {isPlatform && (
          <button
            type="button"
            onClick={() => setActiveSubTab('licenses')}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-black transition cursor-pointer whitespace-nowrap ${
              activeSubTab === 'licenses'
                ? 'bg-white text-indigo-900 shadow-sm border border-slate-200/80'
                : 'text-slate-600 hover:text-slate-900 hover:bg-white/50'
            }`}
          >
            <Users className="w-4 h-4 text-indigo-600" />
            <span>نسخ وتراخيص العملاء</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => setActiveSubTab('windows_packages')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-black transition cursor-pointer whitespace-nowrap ${
            activeSubTab === 'windows_packages'
              ? 'bg-white text-slate-900 shadow-sm border border-slate-200/80'
              : 'text-slate-600 hover:text-slate-900 hover:bg-white/50'
          }`}
        >
          <Crown className="w-4 h-4 text-amber-600" />
          <span>تصدير الحزم والمثبتات (Windows · TV · Android · iOS)</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab('system_update')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-black transition cursor-pointer whitespace-nowrap ${
            activeSubTab === 'system_update'
              ? 'bg-white text-emerald-950 shadow-sm border border-slate-200/80'
              : 'text-slate-600 hover:text-slate-900 hover:bg-white/50'
          }`}
        >
          <UploadCloud className="w-4 h-4 text-[#004d2e]" />
          <span>تحديث وترقية النظام</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab('backup')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-black transition cursor-pointer whitespace-nowrap ${
            activeSubTab === 'backup'
              ? 'bg-white text-slate-900 shadow-sm border border-slate-200/80'
              : 'text-slate-600 hover:text-slate-900 hover:bg-white/50'
          }`}
        >
          <Database className="w-4 h-4 text-slate-700" />
          <span>النسخ الاحتياطي والاستعادة</span>
        </button>
      </div>

      {/* GLOBAL DOWNLOAD PROGRESS BAR (Shown when any file is downloading) */}
      {downloadProgress && (
        <div className="bg-indigo-50 border border-indigo-200 rounded-2xl p-4 text-xs space-y-2 animate-in fade-in shadow-xs">
          <div className="flex items-center justify-between text-indigo-950 font-black">
            <div className="flex items-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-indigo-600 shrink-0" />
              <span>جاري تنزيل الملف بأمان إلى جهازك ({downloadProgress.filename})...</span>
            </div>
            <span className="font-mono text-indigo-700 bg-white px-2.5 py-0.5 rounded-lg border border-indigo-100 font-bold">
              {downloadProgress.percent}% ({downloadProgress.loaded} MB / {downloadProgress.total} MB)
            </span>
          </div>
          <div className="w-full bg-indigo-200/70 h-2.5 rounded-full overflow-hidden">
            <div 
              className="bg-indigo-600 h-full rounded-full transition-all duration-200 ease-out" 
              style={{ width: `${downloadProgress.percent}%` }}
            />
          </div>
          <p className="text-[11px] text-indigo-700 font-medium">
            💡 يتم استلام الملف كاملاً من السيرفر كحزمة بيانات ثنائية لضمان سلامته التامة ومنع تلف التحميل في المتصفحات.
          </p>
        </div>
      )}

      {/* GLOBAL SUCCESS NOTIFICATION */}
      {successResult && (
        <div className="bg-emerald-50 border border-emerald-300 text-emerald-950 p-4 rounded-2xl flex items-center justify-between gap-3 text-xs font-bold shadow-xs animate-in fade-in">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            <div>
              <p className="font-black text-sm text-emerald-900">{successResult.message}</p>
              {countdown !== null && (
                <p className="text-emerald-700 text-[11px] mt-0.5">
                  سيتم إعادة تحميل الصفحة تلقائياً لتطبيق الواجهة الجديدة خلال {countdown} ثوانٍ...
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-bold transition cursor-pointer"
          >
            إعادة التحميل الآن ↻
          </button>
        </div>
      )}

      {/* ENGINE VERSION DESYNC WARNING (Only if new UI is loaded against an older server process in RAM) */}
      {systemInfo !== null && !systemInfo.capabilities?.csrReissue && (
        <div className="bg-amber-50 border border-amber-300 text-amber-950 p-4 rounded-2xl flex items-start gap-3 text-xs font-bold shadow-xs">
          <AlertCircle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
          <div className="space-y-2 flex-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-black text-amber-900">
                محرك السيرفر بالذاكرة يعمل بنسخة أقدم من الواجهة الحالية
              </p>
              <button
                type="button"
                onClick={handleManualRestartServer}
                disabled={isRestartingServer}
                className="px-3 py-1.5 bg-amber-900 hover:bg-black text-white rounded-lg text-[11px] font-black transition cursor-pointer active:scale-95 disabled:opacity-50"
              >
                {isRestartingServer ? 'جاري محاولة إعادة التشغيل...' : 'إعادة تشغيل السيرفر الآن ↻'}
              </button>
            </div>
            <p className="text-[11px] text-amber-900/90 leading-relaxed">
              هذا يعني أن الواجهة تحدّثت لكن نسخة قديمة من السيرفر ما زالت تعمل بالذاكرة (إما <span className="font-mono font-bold" dir="ltr">node.exe</span> قديم أو <span className="font-mono font-bold" dir="ltr">ExchangeRates_System.exe</span>).
              شغّل ملف{' '}
              <span className="font-mono font-bold bg-white/80 px-1.5 py-0.5 rounded border border-amber-200" dir="ltr">
                update_and_restart_server.bat
              </span>{' '}
              بصلاحيات المسؤول <span className="font-black">(Run as administrator)</span> من داخل مجلد السيرفر الفعلي ليتم إيقاف المحرك القديم وتشغيل المحرك الجديد مباشرة.
            </p>
            {systemInfo?.appRoot && (
              <div className="text-[11px] bg-white/80 border border-amber-200 rounded-lg px-2.5 py-1.5 flex flex-wrap items-center gap-1.5">
                <span className="font-black text-amber-950">مجلد السيرفر العامل الآن:</span>
                <span className="font-mono font-bold text-slate-800 select-all" dir="ltr">
                  {systemInfo.appRoot}
                </span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* GLOBAL ERROR NOTIFICATION */}
      {errorMessage && (
        <div className="bg-rose-50 border border-rose-300 text-rose-900 p-4 rounded-2xl flex items-center justify-between gap-3 text-xs font-bold shadow-xs animate-in fade-in">
          <div className="flex items-center gap-2.5">
            <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
            <span>{errorMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMessage(null)}
            className="text-rose-500 hover:text-rose-800 p-1 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* ========================================================================= */}
      {/* SUB-TAB 1: CLIENT LICENSES & EXPORTS */}
      {/* ========================================================================= */}
      {activeSubTab === 'licenses' && isPlatform && (
        <div className="space-y-5 animate-in fade-in duration-150">
          <ClientLicensesManager currentVersion={systemInfo?.version || 103} />
        </div>
      )}

      {/* ========================================================================= */}
      {/* SUB-TAB 2: WINDOWS MASTER PACKAGES & SETUPS */}
      {/* ========================================================================= */}
      {activeSubTab === 'windows_packages' && (
        <div className="space-y-5 animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-4">
            <div>
              <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
                <Crown className="w-5 h-5 text-amber-600" />
                <span>حزم ومثبتات الويندوز والتلفزيون</span>
              </h3>
              <p className="text-xs text-slate-500 font-medium mt-1">
                تنزيل مثبتات الويندوز الرسمية وحزم التحديث وتطبيق التلفزيون.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-1">
              
              {/* Card 1: Master Admin Setup (.exe) */}
              <div className="p-4 sm:p-5 rounded-2xl border border-slate-200 bg-slate-50/50 hover:bg-slate-50 hover:border-slate-300 transition space-y-4 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-black text-slate-900 flex items-center gap-1.5">
                      <Crown className="w-4 h-4 text-amber-500 shrink-0" />
                      <span>مثبت الأدمن (.exe)</span>
                    </span>
                    <span className="text-[11px] font-mono font-bold text-slate-600 bg-white px-2 py-0.5 rounded-md border border-slate-200 shrink-0">
                      53.0 MB
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 mt-2 leading-relaxed">
                    مثبت شامل لإدارة وتصدير التراخيص أوفلاين.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleExportMasterAdmin}
                  disabled={isExportingPackage}
                  className="w-full py-2.5 px-4 bg-slate-900 hover:bg-black text-white rounded-xl text-xs font-black transition flex items-center justify-center gap-2 cursor-pointer active:scale-95 shadow-xs disabled:opacity-50"
                >
                  <ArrowDownToLine className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>تحميل مثبت الأدمن (.exe)</span>
                </button>
              </div>

              {/* Card 2: Standalone Client Installer (.exe) */}
              <div className="p-4 sm:p-5 rounded-2xl border border-slate-200 bg-slate-50/50 hover:bg-slate-50 hover:border-slate-300 transition space-y-4 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-black text-slate-900 flex items-center gap-1.5">
                      <Laptop className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>مثبت العميل (.exe)</span>
                    </span>
                    <span className="text-[11px] font-mono font-bold text-slate-600 bg-white px-2 py-0.5 rounded-md border border-slate-200 shrink-0">
                      26.4 MB
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 mt-2 leading-relaxed">
                    شاشة أسعار للعملاء بفترة تجريبية 30 يوماً.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleExportClientInstaller}
                  disabled={isExportingPackage}
                  className="w-full py-2.5 px-4 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-black transition flex items-center justify-center gap-2 cursor-pointer active:scale-95 shadow-xs disabled:opacity-50"
                >
                  <Download className="w-4 h-4 text-emerald-200 shrink-0" />
                  <span>تحميل مثبت العميل (.exe)</span>
                </button>
              </div>

              {/* Card 3: Software Update Bundle (.zip) */}
              <div className="p-4 sm:p-5 rounded-2xl border border-slate-200 bg-slate-50/50 hover:bg-slate-50 hover:border-slate-300 transition space-y-4 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-black text-slate-900 flex items-center gap-1.5">
                      <FileArchive className="w-4 h-4 text-[#004d2e] shrink-0" />
                      <span>حزمة التحديث (.zip)</span>
                    </span>
                    <span className="text-[11px] font-mono font-bold text-slate-600 bg-white px-2 py-0.5 rounded-md border border-slate-200 shrink-0">
                      2.5 MB
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 mt-2 leading-relaxed">
                    ملفات التحديث البرمجية لترقية نسخ العملاء.
                  </p>
                </div>

                    <button
                  type="button"
                  onClick={handleExportUpdatePackage}
                  disabled={isExportingPackage}
                  className="fin-btn-dark w-full py-2.5 px-4 text-white rounded-xl text-xs font-black transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {isExportingPackage ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin text-[#2ee6d5] shrink-0" />
                      <span>جاري التصدير...</span>
                    </>
                  ) : (
                    <>
                      <Download className="w-4 h-4 text-[#2ee6d5] shrink-0" />
                      <span>تصدير حزمة التحديث (v{systemInfo?.version || 103})</span>
                    </>
                  )}
                </button>
              </div>

              {/* Card 4: Android TV APK for Hisense & Android TV Screens */}
              <div className="p-4 sm:p-5 rounded-2xl border border-sky-300 bg-gradient-to-br from-sky-50/80 via-blue-50/40 to-white hover:border-sky-400 transition space-y-4 flex flex-col justify-between shadow-xs md:col-span-3">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-black text-sky-950 flex items-center gap-1.5">
                        <Tv className="w-4 h-4 text-sky-600 shrink-0" />
                        <span>تطبيق التلفزيون الذكي (Android TV APK)</span>
                      </span>
                      <span className="text-[11px] font-mono font-bold text-sky-700 bg-sky-100/90 px-2 py-0.5 rounded-md border border-sky-200">
                        Hisense / Android TV · 1.4 MB
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                      ملف APK جاهز للتثبيت عبر USB لشاشات Android TV و Hisense.
                    </p>
                  </div>

                  {/* Branch Selector */}
                  <div className="flex items-center gap-2 bg-sky-100/60 px-3 py-2 rounded-xl border border-sky-200 shrink-0">
                    <span className="text-xs font-black text-sky-950 whitespace-nowrap">الفرع:</span>
                    <select
                      value={apkTargetBranch}
                      onChange={(e) => setApkTargetBranch(e.target.value)}
                      className="bg-white border border-sky-300 rounded-lg px-2.5 py-1.5 text-xs font-bold text-sky-900 focus:outline-hidden focus:ring-2 focus:ring-sky-500 shadow-2xs cursor-pointer"
                    >
                      <option value="all">النسخة العامة (جميع الفروع)</option>
                      {availableBranches.map((b) => (
                        <option key={b.slug} value={b.slug}>
                          {b.name} ({b.slug})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setIsCustomTvApkModalOpen(true)}
                    className="flex-1 py-2.5 px-4 bg-gradient-to-r from-sky-600 via-blue-600 to-sky-700 hover:from-sky-700 hover:to-blue-800 text-white rounded-xl text-xs font-black transition flex items-center justify-center gap-2 cursor-pointer active:scale-95 shadow-sm"
                  >
                    <Tv className="w-4 h-4 text-sky-200 shrink-0" />
                    <span>تخصيص وتصدير تطبيق التلفزيون</span>
                  </button>
                  <a
                    href="/ATAA-Rates-TV.apk"
                    download="ATAA-Rates-TV.apk"
                    className="sm:w-56 py-2.5 px-4 bg-white hover:bg-sky-50 text-sky-900 border border-sky-300 rounded-xl text-xs font-black transition flex items-center justify-center gap-2 cursor-pointer active:scale-95 shrink-0"
                    title="تنزيل مباشر للنسخة العامة (USB)"
                  >
                    <ArrowDownToLine className="w-4 h-4 text-sky-700 shrink-0" />
                    <span>تنزيل النسخة العامة</span>
                  </a>
                </div>
              </div>

              {/* Card 5: Mobile App Export (Android & iOS) */}
              <div className="p-4 sm:p-5 rounded-2xl border border-emerald-300 bg-gradient-to-br from-emerald-50/90 via-teal-50/40 to-white hover:border-emerald-400 transition space-y-4 shadow-xs md:col-span-3">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-black text-emerald-950 flex items-center gap-1.5">
                        <Smartphone className="w-4 h-4 text-emerald-700 shrink-0" />
                        <span>تصدير تطبيق الموبايل (Android &amp; iOS)</span>
                      </span>
                      <span className="text-[11px] font-mono font-bold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded-md border border-emerald-200">
                        Cash-Flow · Capacitor + Expo
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                      حزم جاهزة للبناء والتثبيت مربوطة تلقائياً بعنوان الخادم الحالي و<strong>معرّف المكتب</strong> ورابط التطبيق <code>/mobile</code>.
                    </p>
                  </div>
                  <div className="flex items-center gap-2 bg-emerald-100/70 px-3 py-2 rounded-xl border border-emerald-200 shrink-0">
                    <span className="text-xs font-black text-emerald-950 whitespace-nowrap">اسم التطبيق:</span>
                    <input
                      value={mobileExportAppName}
                      onChange={(e) => setMobileExportAppName(e.target.value)}
                      placeholder="Cash-Flow Mobile"
                      className="bg-white border border-emerald-300 rounded-lg px-2.5 py-1.5 text-xs font-bold text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-emerald-500 w-44"
                    />
                  </div>
                </div>

                {mobileExportMessage && (
                  <div
                    className={`p-2.5 rounded-xl text-xs font-bold flex items-center gap-2 border ${
                      mobileExportMessage.type === 'ok'
                        ? 'bg-emerald-100/70 border-emerald-300 text-emerald-950'
                        : 'bg-rose-50 border-rose-300 text-rose-800'
                    }`}
                  >
                    {mobileExportMessage.type === 'ok' ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                    ) : (
                      <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                    )}
                    <span>{mobileExportMessage.text}</span>
                  </div>
                )}

                {/* Instant Android APK QR Download Strip */}
                <div className="p-3.5 rounded-xl border border-emerald-200 bg-white flex flex-col sm:flex-row items-center gap-4">
                  <div className="w-28 h-28 rounded-xl border border-emerald-200 bg-white p-1.5 flex items-center justify-center shrink-0 shadow-xs">
                    {mobileQrDataUrl ? (
                      <img src={mobileQrDataUrl} alt="QR تنزيل ملف CashFlow-Mobile.apk" className="w-full h-full object-contain rounded-lg" />
                    ) : (
                      <QrCode className="w-10 h-10 text-emerald-700" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0 text-center sm:text-right space-y-2">
                    <div className="text-xs font-black text-emerald-950">
                      تنزيل وتثبيت ملف APK مباشرة على هاتف Android
                    </div>
                    <p className="text-[11px] text-slate-600 leading-relaxed">
                      امسح رمز <strong>QR</strong> بكاميرا هاتفك لتنزيل <strong>CashFlow-Mobile.apk</strong> مباشرة وتثبيته، أو اضغط زر التنزيل أدناه.
                    </p>
                    <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                      <a
                        href="/CashFlow-Mobile.apk?v=6"
                        download="CashFlow-Mobile-v6.apk"
                        className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold flex items-center gap-1.5 transition"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>تنزيل APK مباشر (v6)</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => void handleCopyMobileUrl()}
                        className="px-3 py-1.5 rounded-lg border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 text-[11px] font-bold flex items-center gap-1.5 cursor-pointer transition"
                      >
                        {copiedMobileUrl ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5 text-emerald-700" />}
                        <span>{copiedMobileUrl ? 'تم النسخ' : 'نسخ رابط /mobile'}</span>
                      </button>
                      <a
                        href="/mobile"
                        target="_blank"
                        rel="noreferrer"
                        className="px-3 py-1.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-800 text-[11px] font-bold flex items-center gap-1.5 transition"
                      >
                        <ExternalLink className="w-3.5 h-3.5 text-slate-600" />
                        <span>فتح التطبيق</span>
                      </a>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {/* Android Export */}
                  <div className="p-4 rounded-xl border border-emerald-200 bg-white space-y-3 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-black text-slate-900">تطبيق أندرويد (Android)</span>
                        <span className="text-[10px] font-mono font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                          Signed .APK
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600 mt-1.5 leading-relaxed">
                        ملف <strong>CashFlow-Mobile-v6.apk</strong> حقيقي وموقّع بحزمة مستقلة (بدون تعارض)، يعمل <strong>مباشرة داخل الهاتف حتى بدون إنترنت</strong> ويتكيّف تلقائياً مع أبعاد أي شاشة.
                      </p>
                    </div>
                    <div className="space-y-1.5">
                      <button
                        type="button"
                        onClick={handleDownloadAndroidApk}
                        className="w-full py-2.5 px-4 bg-gradient-to-l from-emerald-600 to-teal-700 hover:from-emerald-700 hover:to-teal-800 text-white rounded-xl text-xs font-black transition flex items-center justify-center gap-2 cursor-pointer active:scale-95 shadow-sm"
                      >
                        <Download className="w-4 h-4 shrink-0" />
                        <span>تنزيل Android (.apk) — v6.0</span>
                      </button>
                      <button
                        type="button"
                        disabled={exportingMobilePlatform !== null}
                        onClick={() => void handleExportMobilePackage('android')}
                        className="w-full py-1.5 px-3 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-200 rounded-lg text-[11px] font-bold transition flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                      >
                        {exportingMobilePlatform === 'android' ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                        ) : (
                          <FileArchive className="w-3.5 h-3.5 shrink-0" />
                        )}
                        <span>تنزيل مشروع المصدر (.zip)</span>
                      </button>
                    </div>
                  </div>

                  {/* iOS Export */}
                  <div className="p-4 rounded-xl border border-slate-300 bg-white space-y-3 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-black text-slate-900">تصدير تطبيق آيفون (iOS)</span>
                        <span className="text-[10px] font-mono font-bold text-slate-700 bg-slate-100 px-2 py-0.5 rounded border border-slate-300">
                          Xcode / EAS (.zip)
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600 mt-1.5 leading-relaxed">
                        يتضمن مشروع iOS Capacitor + ملف <code>Info.plist</code> وملف <code>eas.json</code> جاهز للبناء عبر Xcode أو البناء السحابي EAS إلى IPA.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={exportingMobilePlatform !== null}
                      onClick={() => void handleExportMobilePackage('ios')}
                      className="w-full py-2.5 px-4 bg-gradient-to-l from-slate-800 to-slate-950 hover:from-black hover:to-slate-900 text-white rounded-xl text-xs font-black transition flex items-center justify-center gap-2 cursor-pointer active:scale-95 shadow-sm disabled:opacity-60"
                    >
                      {exportingMobilePlatform === 'ios' ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                          <span>جاري تجهيز حزمة iOS...</span>
                        </>
                      ) : (
                        <>
                          <Download className="w-4 h-4 shrink-0" />
                          <span>تصدير iOS (.zip)</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>

            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* SUB-TAB 3: SYSTEM UPDATES & OTA */}
      {/* ========================================================================= */}
      {activeSubTab === 'system_update' && (
        <div className="space-y-5 animate-in fade-in duration-150">
          
          {/* Cloud OTA Banner */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center border border-amber-200 shrink-0">
                <CloudLightning className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h4 className="text-sm font-black text-slate-900">التحديث السحابي المباشر (Cloud OTA Sync)</h4>
                  {cloudStatus?.cloudConnected ? (
                    <span className="text-[11px] font-bold text-emerald-700 flex items-center gap-1">
                      <Wifi className="w-3.5 h-3.5" /> متصل بسحابة الإدارة
                    </span>
                  ) : (
                    <span className="text-[11px] font-medium text-slate-400 flex items-center gap-1">
                      <WifiOff className="w-3.5 h-3.5" /> جاهز للفحص السحابي
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500 font-medium mt-1">
                  فحص وتثبيت التحديثات الجديدة الصادرة من الإدارة مباشرة عبر السحابة بنقرة زر واحدة دون الحاجة لتحميل ملفات يدوياً.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleCloudOTAUpdate}
              disabled={isCloudUpdating || isUploading}
              className="w-full md:w-auto px-5 py-2.5 bg-slate-900 hover:bg-black text-white rounded-xl text-xs font-black transition flex items-center justify-center gap-2 shrink-0 active:scale-95 disabled:opacity-50 cursor-pointer shadow-xs"
            >
              {isCloudUpdating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-amber-400" />
                  <span>جاري المزامنة والتحديث...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4 text-amber-400" />
                  <span>تحديث النظام سحابياً الآن</span>
                </>
              )}
            </button>
          </div>

          {/* Manual Package Upload Card */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4 shadow-xs">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-50 text-[#004d2e] flex items-center justify-center border border-emerald-100">
                  <UploadCloud className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900">رفع وتثبيت حزمة التحديث يدوياً</h3>
                  <p className="text-xs text-slate-500 font-medium mt-0.5">
                    تثبيت ملف التحديث (.zip) مع الحفاظ التام 100% على الأسعار وقاعدة البيانات
                  </p>
                </div>
              </div>

              <span className="text-xs font-black text-emerald-800 bg-emerald-50 px-2.5 py-1 rounded-md border border-emerald-100">
                أمان وتوافق تام 100%
              </span>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed font-medium">
              إذا استلمت ملف تحديث (.zip) من الإدارة أو من المنصة، قم باختياره أو سحبه أدناه ليتم تطبيقه على النظام فورياً.
            </p>

            {/* Dropzone Area */}
            {!selectedFile ? (
              <div
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                className={`border-2 border-dashed rounded-xl p-8 text-center transition cursor-pointer flex flex-col items-center justify-center gap-2.5 ${
                  isDragging 
                    ? 'border-emerald-600 bg-emerald-50/50' 
                    : 'border-slate-200 hover:border-slate-300 bg-slate-50/60'
                }`}
              >
                <div className="w-12 h-12 rounded-full bg-white shadow-xs flex items-center justify-center text-slate-500 border border-slate-200">
                  <FileArchive className="w-6 h-6 text-emerald-700" />
                </div>
                <div>
                  <span className="text-xs font-black text-slate-800 block">اضغط لاختيار ملف التحديث (.zip) أو اسحبه هنا</span>
                  <span className="text-[11px] text-slate-400 font-medium">يدعم ملفات ZIP الخاصة بالتحديثات البرمجية</span>
                </div>
              </div>
            ) : (
              /* Selected File Preview Card */
              <div className="bg-slate-50 rounded-xl p-4 border border-slate-200 space-y-3 animate-in fade-in">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-800 flex items-center justify-center">
                      <FileCheck className="w-4 h-4" />
                    </div>
                    <div>
                      <span className="text-xs font-black text-slate-800 block truncate max-w-xs" dir="ltr">
                        {selectedFile.name}
                      </span>
                      <span className="text-[10px] text-slate-500 font-mono">
                        {formatBytes(selectedFile.size)} · حزمة جاهزة للتطبيق
                      </span>
                    </div>
                  </div>

                  {!isUploading && (
                    <button
                      type="button"
                      onClick={() => setSelectedFile(null)}
                      className="p-1 text-slate-400 hover:text-slate-700 rounded transition cursor-pointer"
                      title="إلغاء الملف المختار"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>

                {/* Progress bar during upload */}
                {isUploading && (
                  <div className="space-y-1.5 pt-1">
                    <div className="flex items-center justify-between text-[11px] font-bold text-slate-600">
                      <span>{statusStep}</span>
                      <span className="font-mono text-emerald-700">{uploadProgress}%</span>
                    </div>
                    <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                      <div 
                        className="h-full bg-[#00d2be] transition-all duration-300" 
                        style={{ width: `${uploadProgress}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={handleInstallNewVersion}
              disabled={!selectedFile || isUploading}
              className={`w-full py-3 px-4 rounded-xl font-black text-xs transition flex items-center justify-center gap-2 shadow-xs cursor-pointer ${
                selectedFile && !isUploading
                  ? 'fin-btn-gold'
                  : 'bg-slate-100 text-slate-400 cursor-not-allowed border border-slate-200'
              }`}
            >
              {isUploading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-white" />
                  <span>جاري تثبيت الإصدار الجديد ({uploadProgress}%)...</span>
                </>
              ) : (
                <>
                  <UploadCloud className="w-4 h-4" />
                  <span>تثبيت التحديث الآن 🚀</span>
                </>
              )}
            </button>
          </div>

        </div>
      )}

      {/* ========================================================================= */}
      {/* SUB-TAB 4: BACKUPS & RESTORE */}
      {/* ========================================================================= */}
      {activeSubTab === 'backup' && (
        <div className="space-y-5 animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
            <div>
              <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
                <Database className="w-5 h-5 text-slate-700" />
                <span>إدارة النسخ الاحتياطي واستعادة قاعدة البيانات</span>
              </h3>
              <p className="text-xs text-slate-500 font-medium mt-1">
                حفظ نسخة احتياطية فورية من كافة أسعار الصرف، العملات، الإعدادات، ومعلومات المكتب لاستعادتها في أي وقت.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
              
              {/* Card 1: Download JSON Backup */}
              <div className="p-5 rounded-2xl border border-slate-200 bg-slate-50/50 hover:bg-slate-50 hover:border-slate-300 transition space-y-3.5 flex flex-col justify-between">
                <div>
                  <div className="flex items-center gap-2 text-slate-900 font-black text-xs">
                    <ArrowDownToLine className="w-4 h-4 text-emerald-700" />
                    <span>تصدير نسخة احتياطية (JSON)</span>
                  </div>
                  <p className="text-xs text-slate-600 mt-2 leading-relaxed">
                    حفظ ملف JSON فوري يحوي جميع بيانات وأسعار العملات ومعلومات المكتب الحالية، يمكنك تخزينه كأرشيف آمن.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleDownloadBackup}
                  className="w-full py-2.5 px-4 bg-slate-900 hover:bg-black text-white rounded-xl text-xs font-black transition flex items-center justify-center gap-2 cursor-pointer active:scale-95 shadow-xs"
                >
                  <Download className="w-4 h-4 text-slate-300" />
                  <span>تنزيل النسخة الاحتياطية الآن</span>
                </button>
              </div>

              {/* Card 2: Restore JSON Backup */}
              <div className="p-5 rounded-2xl border border-slate-200 bg-slate-50/50 hover:bg-slate-50 hover:border-slate-300 transition space-y-3.5 flex flex-col justify-between">
                <div>
                  <div className="flex items-center gap-2 text-slate-900 font-black text-xs">
                    <Upload className="w-4 h-4 text-indigo-700" />
                    <span>استعادة نسخة احتياطية سابقة</span>
                  </div>
                  <p className="text-xs text-slate-600 mt-2 leading-relaxed">
                    استيراد ملف JSON احتياطي لاسترجاع الأسعار وقائمة العملات السابقة مع نافذة معاينة ذكية للتأكد قبل التطبيق.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => restoreFileInputRef.current?.click()}
                  className="w-full py-2.5 px-4 bg-indigo-700 hover:bg-indigo-800 text-white rounded-xl text-xs font-black transition flex items-center justify-center gap-2 cursor-pointer active:scale-95 shadow-xs"
                >
                  <Upload className="w-4 h-4 text-indigo-200" />
                  <span>اختيار ملف للاستعادة (.json)</span>
                </button>
              </div>

            </div>
          </div>
        </div>
      )}

      {/* Restore Backup Preview & Confirmation Modal */}
      {restoreModalData && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl p-6 text-slate-900 max-w-lg w-full shadow-xl space-y-4 animate-in fade-in">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-emerald-50 rounded-xl text-[#004d2e]">
                  <FileCheck className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-black text-sm text-slate-900">تأكيد استعادة النسخة الاحتياطية</h3>
                  <p className="text-[11px] text-slate-500 font-mono">{restoreModalData.filename}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setRestoreModalData(null)}
                className="text-slate-400 hover:text-slate-700 p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-slate-50 rounded-xl p-3.5 border border-slate-200/80 space-y-2 text-xs">
              <div className="flex items-center justify-between text-slate-600">
                <span>سعر الدولار بالنسخة:</span>
                <span className="font-mono font-bold text-slate-900">
                  {restoreModalData.data.usdData?.buy100 || 0} / {restoreModalData.data.usdData?.sell100 || 0}
                </span>
              </div>
              <div className="flex items-center justify-between text-slate-600">
                <span>عدد العملات المسجلة:</span>
                <span className="font-mono font-bold text-slate-900">
                  {restoreModalData.data.currencies?.length || 0} عملة
                </span>
              </div>
              <div className="flex items-center justify-between text-slate-600">
                <span>اسم الشركة:</span>
                <span className="font-bold text-slate-900">
                  {restoreModalData.data.shopInfo?.name || 'غير محدد'}
                </span>
              </div>
            </div>

            <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-[11px] text-amber-900 leading-relaxed font-medium">
              ⚠️ تنبيه: استعادة النسخة الاحتياطية ستقوم باستبدال الأسعار الحالية بالأسعار الموجودة في هذا الملف فورياً مع حفظ نسخة أرشيفية تلقائية.
            </div>

            {restoreError && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-center gap-2 font-bold">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                <span>{restoreError}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setRestoreModalData(null)}
                disabled={isRestoringBackup}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-bold text-xs transition cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={handleConfirmRestoreBackup}
                disabled={isRestoringBackup}
                className="fin-btn-gold px-5 py-2 rounded-xl font-black text-xs transition flex items-center gap-2 cursor-pointer"
              >
                {isRestoringBackup ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>جاري الاستعادة...</span>
                  </>
                ) : (
                  <span>تأكيد الاستعادة الآن</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Custom Android TV APK Export Modal */}
      <CustomTvApkExportModal
        isOpen={isCustomTvApkModalOpen}
        onClose={() => setIsCustomTvApkModalOpen(false)}
        shopInfo={systemInfo}
        defaultBranchSlug={apkTargetBranch !== 'all' ? apkTargetBranch : 'main'}
      />

    </div>
  );
};
