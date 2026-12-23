import React, { useState, useEffect, useRef } from 'react';
import {
  Globe,
  Server,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Copy,
  ExternalLink,
  Radio,
  Info,
  RefreshCw,
  RotateCcw,
  Save,
  Building2,
  Monitor,
  ShieldCheck,
  ShieldAlert,
  Upload,
  KeyRound,
  Trash2,
  FileCheck2,
  Eye,
  EyeOff,
  Activity,
  Lock,
  Download,
  FileKey2,
  Link2,
  ChevronDown,
  ChevronUp,
  Cpu,
} from 'lucide-react';
import QRCode from 'qrcode';
import { ShopInfo, AppUser } from '../types';
import { generateBrowserCsrAndKey, inspectPemOrCsrText } from '../utils/browserCsrGenerator';

interface NetworkSettingsTabProps {
  shopInfo: ShopInfo;
  currentUser?: AppUser;
  onUpdateShopInfo: (updated: Partial<ShopInfo>) => Promise<boolean | void>;
  onDraftChange?: (updated: Partial<ShopInfo>) => void;
  savedCounter?: number;
}

interface UploadedSslFileItem {
  name: string;
  size: number;
  ext: string;
  mtime: string;
  role: 'pfx' | 'key' | 'ca-bundle' | 'cert' | 'unknown';
}

interface SslStatusPayload {
  success: boolean;
  configuredDomain: string;
  targetUrl: string;
  currentPort: number;
  serverPort: number;
  enableHttps: boolean;
  isHttpsActive: boolean;
  listeners: {
    port443Active: boolean;
    port443Error: string | null;
    port8844Active: boolean;
    port8844HttpsReady: boolean;
    port8844Error: string | null;
    isHttpsActive: boolean;
    lastReloadAt: string | null;
    activeFingerprint: string | null;
    httpPrimaryPort?: number;
  };
  activeMode: 'pfx' | 'pem' | 'incomplete' | 'none';
  canActivate: boolean;
  hasCertificate: boolean;
  hasPrivateKey: boolean;
  keyMatchesCert: boolean;
  matchedGeneratedKeyFile?: string | null;
  caChainValid: boolean;
  caChainTrustedToRoot: boolean;
  caChainError: string | null;
  caCertCount: number;
  isSelfSigned: boolean;
  domainMatches: boolean;
  isExpired: boolean;
  notYetValid: boolean;
  daysRemaining: number;
  hasPfxPassword: boolean;
  pfxPasswordValid: boolean | null;
  pfxPasswordRequired: boolean;
  missingFiles: string[];
  validationErrors: string[];
  warnings: string[];
  uploadedFiles: UploadedSslFileItem[];
  stagingFiles?: UploadedSslFileItem[];
  recoverableFiles?: Array<{
    name: string;
    size: number;
    mtime: string;
    role: 'key' | 'cert' | 'ca-bundle' | 'pfx' | 'csr' | 'unknown';
  }>;
  certPublicKeySha256?: string | null;
  keyVault?: Array<{
    id: string;
    spkiSha256: string;
    spkiShort: string;
    originalFileName: string;
    vaultKeyFileName: string;
    domain?: string;
    domains?: string[];
    keyBits?: number;
    source: 'generated' | 'uploaded' | 'deleted-backup' | 'staged';
    createdAt: string;
    lastSeenAt: string;
    hasCsr: boolean;
    csrPem?: string;
    matchesCurrentCert: boolean;
    isActiveInCerts: boolean;
  }>;
  files: {
    certFile: boolean;
    certFileName: string | null;
    caBundleFile: boolean;
    caBundleFileName: string | null;
    privateKeyFile: boolean;
    privateKeyFileName: string | null;
    pfxFile: boolean;
    pfxFileName: string | null;
  };
  certDetails: {
    subject?: string;
    issuer?: string;
    validFrom?: string;
    validTo?: string;
    subjectAltName?: string;
    fingerprint256?: string;
    daysRemaining?: number;
    isExpired?: boolean;
    notYetValid?: boolean;
    extractedDomains?: string[];
    domainMatches?: boolean;
    error?: string;
  } | null;
  extractedDomains: string[];
  platform?: string;
  isWindowsServer?: boolean;
  lastCsr?: {
    csrPem: string;
    domain: string;
    csrFileName: string;
    keyFileName: string;
    keyBits?: 2048 | 4096;
    publicKeySpkiSha256?: string | null;
    createdAt: string | null;
  } | null;
  capabilities?: {
    csrReissue?: boolean;
    stagingSsl?: boolean;
    windowsStorePair?: boolean;
    restart?: boolean;
    keyVault?: boolean;
  };
  engineMode?: string;
}

interface WindowsStoreCertItem {
  store: string;
  thumbprint: string;
  subject: string;
  issuer: string;
  notAfter: string;
  hasPrivateKey: boolean;
  isPendingRequest: boolean;
  dnsNames: string[];
}

interface LiveTestResult {
  success: boolean;
  testedUrl?: string;
  port?: number;
  status?: number;
  tlsAuthorized?: boolean;
  tlsError?: string | null;
  peerSubject?: string;
  peerIssuer?: string;
  peerValidTo?: string;
  message?: string;
  error?: string;
}

const normalizePortString = (rawPort?: number | string | null, httpsEnabled?: boolean): string => {
  if (rawPort === undefined || rawPort === null || rawPort === '') {
    return httpsEnabled ? '443' : '80';
  }
  const str = String(rawPort).trim();
  if (!str) return httpsEnabled ? '443' : '80';
  return str;
};

export const NetworkSettingsTab: React.FC<NetworkSettingsTabProps> = ({
  shopInfo,
  currentUser,
  onUpdateShopInfo,
  onDraftChange,
  savedCounter,
}) => {
  const isAdminUser = !currentUser || currentUser.role === 'admin';
  const [domain, setDomain] = useState<string>(String(shopInfo?.customDomain || 'ataarates.net'));
  const [enableHttps, setEnableHttps] = useState<boolean>(Boolean(shopInfo?.enableHttps));
  const [port, setPort] = useState<string>(() =>
    normalizePortString(shopInfo?.serverPort, Boolean(shopInfo?.enableHttps))
  );
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [isSavingLinks, setIsSavingLinks] = useState(false);
  const [linksSaved, setLinksSaved] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [qrCodeUrl, setQrCodeUrl] = useState<string>('');
  const [localIps, setLocalIps] = useState<string[]>([]);
  const [activeConnections, setActiveConnections] = useState<number>(1);
  const [branches, setBranches] = useState<Array<{ slug: string; name: string }>>([
    { slug: 'main', name: 'الفرع الرئيسي' },
  ]);
  const [selectedLinkBranch, setSelectedLinkBranch] = useState<string>(String(shopInfo?.selectedLinkBranch || 'main'));
  const [customWebsiteUrl, setCustomWebsiteUrl] = useState<string | null>(
    typeof shopInfo?.customWebsiteUrl === 'string' && shopInfo.customWebsiteUrl ? shopInfo.customWebsiteUrl : null
  );
  const [customWebAppDisplayUrl, setCustomWebAppDisplayUrl] = useState<string | null>(
    typeof shopInfo?.customWebAppDisplayUrl === 'string' && shopInfo.customWebAppDisplayUrl ? shopInfo.customWebAppDisplayUrl : null
  );
  const [customWebAppAdminUrl, setCustomWebAppAdminUrl] = useState<string | null>(
    typeof shopInfo?.customWebAppAdminUrl === 'string' && shopInfo.customWebAppAdminUrl ? shopInfo.customWebAppAdminUrl : null
  );

  // SSL Management states
  const [sslStatus, setSslStatus] = useState<SslStatusPayload | null>(null);
  const [sslLoading, setSslLoading] = useState<boolean>(false);
  const [sslUploading, setSslUploading] = useState<boolean>(false);
  const [sslActivating, setSslActivating] = useState<boolean>(false);
  const [sslFeedback, setSslFeedback] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);
  const [autoSetDomainOnUpload, setAutoSetDomainOnUpload] = useState<boolean>(false);
  const [pfxPasswordInput, setPfxPasswordInput] = useState<string>('');
  const [showPfxPassword, setShowPfxPassword] = useState<boolean>(false);
  const [savingPfxPassword, setSavingPfxPassword] = useState<boolean>(false);
  const [testingMode, setTestingMode] = useState<'ssl443' | 'ssl8844' | 'http' | null>(null);
  const [liveTestResult, setLiveTestResult] = useState<LiveTestResult | null>(null);
  const [stagedValidationPreview, setStagedValidationPreview] = useState<any | null>(null);
  const [pasteImportOpen, setPasteImportOpen] = useState<boolean>(false);
  const [pasteImportText, setPasteImportText] = useState<string>('');
  const [restoringFileName, setRestoringFileName] = useState<string | null>(null);

  // Generate Private Key & CSR (Namecheap Reissue) states
  const [csrGenerating, setCsrGenerating] = useState<boolean>(false);
  const [csrKeySize, setCsrKeySize] = useState<2048 | 4096>(2048);
  const [csrOrg, setCsrOrg] = useState<string>('ATAA');
  const [csrCountry, setCsrCountry] = useState<string>('IQ');
  const [csrIncludeWww, setCsrIncludeWww] = useState<boolean>(true);
  const [generatedCsrData, setGeneratedCsrData] = useState<{
    csrPem: string;
    csrFileName: string;
    keyFileName: string;
    keyBits?: 2048 | 4096;
    createdAt?: string | null;
    domains?: string[];
    missingKeyOnly?: boolean;
  } | null>(null);
  const [confirmDeleteFileName, setConfirmDeleteFileName] = useState<string | null>(null);
  const [keyDownloadPromptOpen, setKeyDownloadPromptOpen] = useState<boolean>(false);
  const [keyDownloadTarget, setKeyDownloadTarget] = useState<{
    fileName?: string;
    spkiSha256?: string;
    alsoDownloadCsr?: { fileName: string; pem: string };
  } | null>(null);
  const [keyVaultOpen, setKeyVaultOpen] = useState<boolean>(true);
  const [keyDownloadSecret, setKeyDownloadSecret] = useState<string>('');
  const [keyDownloading, setKeyDownloading] = useState<boolean>(false);
  const [keyDownloadError, setKeyDownloadError] = useState<string | null>(null);

  // Advanced Windows Store tools states
  const [advancedSslToolsOpen, setAdvancedSslToolsOpen] = useState<boolean>(false);
  const [winPairing, setWinPairing] = useState<boolean>(false);
  const [winCertsLoading, setWinCertsLoading] = useState<boolean>(false);
  const [winCertsSupported, setWinCertsSupported] = useState<boolean | null>(null);
  const [winCertsList, setWinCertsList] = useState<WindowsStoreCertItem[]>([]);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const sslCardRef = useRef<HTMLDivElement | null>(null);
  const isDirtyDomainRef = useRef<boolean>(false);
  const isDirtyLinksRef = useRef<boolean>(false);
  const fallbackKeyMemoryRef = useRef<{ fileName: string; keyPem: string; uploadedToServer: boolean } | null>(null);
  const sessionKeyCacheRef = useRef<Record<string, string>>({});

  // Reset dirty locks whenever parent ControlPanel completes a full save
  useEffect(() => {
    if (savedCounter && savedCounter > 0) {
      isDirtyDomainRef.current = false;
      isDirtyLinksRef.current = false;
    }
  }, [savedCounter]);

  // Sync state if shopInfo updates externally and user is not editing
  useEffect(() => {
    if (!isDirtyDomainRef.current) {
      if (shopInfo?.customDomain !== undefined) setDomain(String(shopInfo.customDomain || 'ataarates.net'));
      if (shopInfo?.enableHttps !== undefined) setEnableHttps(Boolean(shopInfo.enableHttps));
      if (shopInfo?.serverPort !== undefined) {
        setPort(normalizePortString(shopInfo.serverPort, Boolean(shopInfo.enableHttps)));
      }
    }
    if (!isDirtyLinksRef.current) {
      if (shopInfo?.selectedLinkBranch !== undefined) setSelectedLinkBranch(String(shopInfo.selectedLinkBranch || 'main'));
      if (shopInfo?.customWebsiteUrl !== undefined) {
        setCustomWebsiteUrl(typeof shopInfo.customWebsiteUrl === 'string' && shopInfo.customWebsiteUrl ? shopInfo.customWebsiteUrl : null);
      }
      if (shopInfo?.customWebAppDisplayUrl !== undefined) {
        setCustomWebAppDisplayUrl(typeof shopInfo.customWebAppDisplayUrl === 'string' && shopInfo.customWebAppDisplayUrl ? shopInfo.customWebAppDisplayUrl : null);
      }
      if (shopInfo?.customWebAppAdminUrl !== undefined) {
        setCustomWebAppAdminUrl(typeof shopInfo.customWebAppAdminUrl === 'string' && shopInfo.customWebAppAdminUrl ? shopInfo.customWebAppAdminUrl : null);
      }
    }
  }, [
    shopInfo?.customDomain,
    shopInfo?.serverPort,
    shopInfo?.enableHttps,
    shopInfo?.selectedLinkBranch,
    shopInfo?.customWebsiteUrl,
    shopInfo?.customWebAppDisplayUrl,
    shopInfo?.customWebAppAdminUrl,
  ]);

  const cleanDomain =
    String(domain || '').trim().toLowerCase().replace(/^https?:\/\//i, '').replace(/\/.*$/, '').replace(/:\d+$/, '') ||
    'ataarates.net';

  const fetchSslStatus = async (domainOverride?: string) => {
    setSslLoading(true);
    try {
      const target = encodeURIComponent(domainOverride || cleanDomain);
      const res = await fetch(`/api/system/ssl-status?domain=${target}&t=${Date.now()}`);
      if (res.ok) {
        const raw = await res.json();
        if (raw && raw.success) {
          const normalized: SslStatusPayload = {
            ...raw,
            configuredDomain: raw.configuredDomain || cleanDomain,
            targetUrl: raw.targetUrl || '',
            currentPort: Number(raw.currentPort || 3000),
            serverPort: Number(raw.serverPort || 80),
            enableHttps: Boolean(raw.enableHttps),
            isHttpsActive: Boolean(raw.isHttpsActive),
            listeners: raw.listeners && typeof raw.listeners === 'object' ? raw.listeners : {
              port443Active: false,
              port443Error: null,
              port8844Active: false,
              port8844HttpsReady: false,
              port8844Error: null,
              isHttpsActive: Boolean(raw.isHttpsActive),
              lastReloadAt: null,
              activeFingerprint: null,
            },
            activeMode: raw.activeMode || 'none',
            canActivate: Boolean(raw.canActivate),
            hasCertificate: Boolean(raw.hasCertificate ?? raw.certExists ?? raw.files?.certFile),
            hasPrivateKey: Boolean(raw.hasPrivateKey ?? raw.keyExists ?? raw.files?.privateKeyFile),
            keyMatchesCert: Boolean(raw.keyMatchesCert),
            caChainValid: Boolean(raw.caChainValid),
            caChainTrustedToRoot: Boolean(raw.caChainTrustedToRoot),
            caChainError: raw.caChainError || null,
            caCertCount: Number(raw.caCertCount || 0),
            isSelfSigned: Boolean(raw.isSelfSigned),
            domainMatches: Boolean(raw.domainMatches),
            isExpired: Boolean(raw.isExpired),
            notYetValid: Boolean(raw.notYetValid),
            daysRemaining: Number(raw.daysRemaining || 0),
            hasPfxPassword: Boolean(raw.hasPfxPassword),
            pfxPasswordValid: raw.pfxPasswordValid ?? null,
            pfxPasswordRequired: Boolean(raw.pfxPasswordRequired),
            missingFiles: Array.isArray(raw.missingFiles) ? raw.missingFiles : [],
            validationErrors: Array.isArray(raw.validationErrors) ? raw.validationErrors : [],
            warnings: Array.isArray(raw.warnings) ? raw.warnings : [],
            uploadedFiles: Array.isArray(raw.uploadedFiles) ? raw.uploadedFiles : [],
            recoverableFiles: Array.isArray(raw.recoverableFiles) ? raw.recoverableFiles : [],
            files: raw.files && typeof raw.files === 'object' ? raw.files : {
              certFile: Boolean(raw.certExists),
              certFileName: null,
              caBundleFile: false,
              caBundleFileName: null,
              privateKeyFile: Boolean(raw.keyExists),
              privateKeyFileName: null,
              pfxFile: Boolean(raw.pfxExists),
              pfxFileName: null,
            },
            certDetails: raw.certDetails || null,
            extractedDomains: Array.isArray(raw.extractedDomains) ? raw.extractedDomains : [],
            platform: raw.platform,
            isWindowsServer: Boolean(raw.isWindowsServer),
            lastCsr: raw.lastCsr && typeof raw.lastCsr === 'object' ? raw.lastCsr : null,
          };
          setSslStatus(normalized);
          if (!normalized.stagingFiles || normalized.stagingFiles.length === 0) {
            setStagedValidationPreview(null);
          }
          if (normalized.lastCsr && (!generatedCsrData || generatedCsrData.missingKeyOnly)) {
            setGeneratedCsrData({
              csrPem: normalized.lastCsr.csrPem,
              csrFileName: normalized.lastCsr.csrFileName,
              keyFileName: normalized.lastCsr.keyFileName,
              keyBits: normalized.lastCsr.keyBits || 2048,
              createdAt: normalized.lastCsr.createdAt || null,
              missingKeyOnly: false,
            });
          }
        }
      }
    } catch {
      // Ignore transient network errors
    } finally {
      setSslLoading(false);
    }
  };

  // Fetch local server network info, registered branches, and live SSL status
  const fetchNetworkInfo = async () => {
    try {
      const [netRes, branchesRes] = await Promise.all([
        fetch('/api/system/network-config'),
        fetch('/api/branches'),
      ]);

      if (netRes.ok) {
        const data = await netRes.json();
        if (data.success) {
          if (data.localIps && Array.isArray(data.localIps)) setLocalIps(data.localIps);
          if (data.activeConnections) setActiveConnections(data.activeConnections);
          if (data.customDomain && !shopInfo.customDomain && !isDirtyDomainRef.current) {
            setDomain(data.customDomain);
          }
          if (!isDirtyDomainRef.current) {
            if (typeof data.enableHttps === 'boolean' && shopInfo.enableHttps === undefined) {
              setEnableHttps(data.enableHttps);
            }
            if (data.serverPort && !shopInfo.serverPort) {
              setPort(normalizePortString(data.serverPort, Boolean(data.enableHttps)));
            }
          }
        }
      }

      if (branchesRes.ok) {
        const bData = await branchesRes.json();
        if (bData?.success && Array.isArray(bData.branches)) {
          const seen = new Set<string>();
          const normalizedList: Array<{ slug: string; name: string }> = [];
          const hasMain = bData.branches.some((b: any) => b?.slug === 'main');
          if (!hasMain) {
            seen.add('main');
            normalizedList.push({ slug: 'main', name: shopInfo.name || 'الفرع الرئيسي' });
          }
          for (const b of bData.branches) {
            const slug = typeof b?.slug === 'string' ? b.slug.trim() : '';
            if (!slug || seen.has(slug)) continue;
            seen.add(slug);
            normalizedList.push({
              slug,
              name: typeof b?.name === 'string' && b.name.trim() ? b.name.trim() : slug,
            });
          }
          if (normalizedList.length > 0) {
            setBranches(normalizedList);
          }
        }
      }
    } catch {
      // Ignore fallback errors
    }
  };

  useEffect(() => {
    fetchNetworkInfo();
    fetchSslStatus();
  }, []);

  // Re-check domain against loaded certificate whenever domain text stabilizes
  useEffect(() => {
    const timer = setTimeout(() => {
      fetchSslStatus(cleanDomain);
    }, 350);
    return () => clearTimeout(timer);
  }, [cleanDomain]);

  // Compute protocol-aware URLs dynamically (/admin & /display?branch=...)
  const activeProto = enableHttps ? 'https' : 'http';
  const cleanPort = normalizePortString(port, enableHttps);
  const omitPort =
    (activeProto === 'https' && cleanPort === '443') || (activeProto === 'http' && cleanPort === '80');
  const portSuffix = !omitPort && cleanPort ? `:${cleanPort}` : '';
  const baseUrl = `${activeProto}://${cleanDomain}${portSuffix}`;

  const normalizedBranch = selectedLinkBranch.trim() || 'main';
  const branchQuery = `?branch=${encodeURIComponent(normalizedBranch)}`;

  const defaultLinks = {
    website: `${baseUrl}/display${branchQuery}`,
    webAppDisplay: `${baseUrl}/display${branchQuery}`,
    webAppAdmin: `${baseUrl}/admin`,
  };

  const effectiveWebsiteUrl = (customWebsiteUrl ?? '').trim() || defaultLinks.website;
  const effectiveWebAppDisplayUrl = (customWebAppDisplayUrl ?? '').trim() || defaultLinks.webAppDisplay;
  const effectiveWebAppAdminUrl = (customWebAppAdminUrl ?? '').trim() || defaultLinks.webAppAdmin;

  // Generate QR Code strictly for the Display-only Web App URL
  useEffect(() => {
    const targetUrl = effectiveWebAppDisplayUrl;
    if (targetUrl) {
      QRCode.toDataURL(targetUrl, {
        width: 200,
        margin: 1,
        color: {
          dark: '#004d2e',
          light: '#ffffff',
        },
      })
        .then((url) => setQrCodeUrl(url))
        .catch(() => setQrCodeUrl(''));
    } else {
      setQrCodeUrl('');
    }
  }, [effectiveWebAppDisplayUrl]);

  const handleCopy = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2500);
  };

  const normalizeCustomUrl = (rawVal: string | null, defaultVal: string): string => {
    if (rawVal === null) return '';
    const trimmed = rawVal.trim();
    if (!trimmed || trimmed === defaultVal) return '';
    return trimmed;
  };

  const buildFullNetworkPayload = (overrides?: {
    domainVal?: string;
    portVal?: string;
    httpsVal?: boolean;
    branchVal?: string;
    websiteVal?: string | null;
    webAppDisplayVal?: string | null;
    webAppAdminVal?: string | null;
  }): Partial<ShopInfo> => {
    const rawDomain = overrides?.domainVal !== undefined ? overrides.domainVal : domain;
    const httpsFlag = overrides?.httpsVal !== undefined ? overrides.httpsVal : enableHttps;
    const rawPort = overrides?.portVal !== undefined ? overrides.portVal : port;
    const targetBranch =
      (overrides?.branchVal !== undefined ? overrides.branchVal : selectedLinkBranch).trim() || 'main';

    const targetDomain =
      rawDomain.trim().toLowerCase().replace(/^https?:\/\//i, '').replace(/\/.*$/, '').replace(/:\d+$/, '') ||
      'ataarates.net';
    const parsedPort = parseInt(String(rawPort).trim(), 10);
    const validPort =
      !isNaN(parsedPort) && parsedPort > 0 && parsedPort <= 65535
        ? parsedPort
        : httpsFlag
          ? 443
          : 80;

    const proto = httpsFlag ? 'https' : 'http';
    const shouldOmitPort = (proto === 'https' && validPort === 443) || (proto === 'http' && validPort === 80);
    const suffix = shouldOmitPort ? '' : `:${validPort}`;
    const computedBase = `${proto}://${targetDomain}${suffix}`;
    const q = `?branch=${encodeURIComponent(targetBranch)}`;
    const defaultsForPayload = {
      website: `${computedBase}/display${q}`,
      webAppDisplay: `${computedBase}/display${q}`,
      webAppAdmin: `${computedBase}/admin`,
    };

    const websiteCandidate = overrides?.websiteVal !== undefined ? overrides.websiteVal : customWebsiteUrl;
    const displayCandidate =
      overrides?.webAppDisplayVal !== undefined ? overrides.webAppDisplayVal : customWebAppDisplayUrl;
    const adminCandidate = overrides?.webAppAdminVal !== undefined ? overrides.webAppAdminVal : customWebAppAdminUrl;

    return {
      customDomain: targetDomain,
      serverPort: validPort,
      enableHttps: httpsFlag,
      selectedLinkBranch: targetBranch,
      customWebsiteUrl: normalizeCustomUrl(websiteCandidate, defaultsForPayload.website),
      customWebAppDisplayUrl: normalizeCustomUrl(displayCandidate, defaultsForPayload.webAppDisplay),
      customWebAppAdminUrl: normalizeCustomUrl(adminCandidate, defaultsForPayload.webAppAdmin),
    };
  };

  const syncDraftToParent = (overrides?: Parameters<typeof buildFullNetworkPayload>[0]) => {
    if (!onDraftChange) return;
    onDraftChange(buildFullNetworkPayload(overrides));
  };

  const handleSaveCustomLinks = async () => {
    setIsSavingLinks(true);
    setLinksSaved(false);
    isDirtyLinksRef.current = true;
    const payload = buildFullNetworkPayload();
    try {
      const saved = await onUpdateShopInfo(payload);
      if (saved !== false) {
        isDirtyDomainRef.current = false;
        isDirtyLinksRef.current = false;
        setLinksSaved(true);
        setTimeout(() => setLinksSaved(false), 3500);
      }
    } catch (err) {
      console.error('Failed to save custom links:', err);
    } finally {
      setIsSavingLinks(false);
    }
  };

  const handleSave = async (e?: React.FormEvent, overrideDomain?: string) => {
    if (e) e.preventDefault();
    setIsSaving(true);
    setSaveSuccess(false);
    setSaveError(null);
    isDirtyDomainRef.current = true;
    isDirtyLinksRef.current = true;

    const payload = buildFullNetworkPayload(overrideDomain ? { domainVal: overrideDomain } : undefined);

    try {
      // Apply and validate live listeners on server first
      const netRes = await fetch('/api/system/network-config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customDomain: payload.customDomain,
          serverPort: payload.serverPort,
          enableHttps: payload.enableHttps,
        }),
      });
      const netData = await netRes.json();

      if (!netRes.ok || !netData.success) {
        setSaveError(netData?.error || 'تعذر تفعيل هذه الإعدادات على السيرفر. تأكد من اكتمال الشهادة.');
        await fetchSslStatus(payload.customDomain);
        return;
      }

      const finalPayload = {
        ...payload,
        enableHttps: Boolean(netData.enableHttps),
      };
      setEnableHttps(Boolean(netData.enableHttps));

      const saved = await onUpdateShopInfo(finalPayload);
      if (saved !== false) {
        isDirtyDomainRef.current = false;
        isDirtyLinksRef.current = false;
        setSaveSuccess(true);
        setTimeout(() => setSaveSuccess(false), 4000);
      }
      await fetchSslStatus(payload.customDomain);
    } catch (err: any) {
      setSaveError(err?.message || 'حدث خطأ أثناء الاتصال بالسيرفر لحفظ الإعدادات.');
    } finally {
      setIsSaving(false);
    }
  };

  const readFileAsDataUrl = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error(`فشل قراءة الملف: ${file.name}`));
      reader.readAsDataURL(file);
    });
  };

  const handleSslFilesUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;

    setSslUploading(true);
    setSslFeedback(null);

    try {
      let lastResponse: any = null;
      const filesArray: File[] = Array.from(fileList);

      // If a fallback key was generated in memory while an old PEM cert was active, attach it now along with the new cert upload
      if (
        fallbackKeyMemoryRef.current &&
        !fallbackKeyMemoryRef.current.uploadedToServer &&
        filesArray.some((f) => /\.(crt|cer|pem|p7b)$/i.test(f.name))
      ) {
        const pendingKey = fallbackKeyMemoryRef.current;
        const keyRes = await fetch('/api/system/upload-ssl', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fileName: pendingKey.fileName,
            fileContent: encodePemToDataUrl(pendingKey.keyPem),
            autoSetDomain: false,
            autoActivate: false,
          }),
        });
        if (keyRes.ok) {
          pendingKey.uploadedToServer = true;
        }
      }

      for (const file of filesArray) {
        let uploadName = file.name;
        let dataUrl = await readFileAsDataUrl(file);
        let inspectedInfo: Awaited<ReturnType<typeof inspectPemOrCsrText>> | null = null;

        // Inspect text PEM / CSR / Key / .txt files so .txt or .csr uploads work on both new & older server processes
        if (/\.(txt|csr|key|pem|crt|ca-bundle)$/i.test(file.name)) {
          try {
            const rawText = await file.text();
            if (rawText.includes('-----BEGIN ')) {
              inspectedInfo = await inspectPemOrCsrText(rawText, file.name);
              if (inspectedInfo.kind !== 'unknown') {
                uploadName = inspectedInfo.suggestedFileName;
                dataUrl = encodePemToDataUrl(inspectedInfo.normalizedText);
                if (inspectedInfo.kind === 'private-key') {
                  sessionKeyCacheRef.current[uploadName] = inspectedInfo.normalizedText;
                  sessionKeyCacheRef.current[file.name] = inspectedInfo.normalizedText;
                }
              }
            }
          } catch {}
        }

        const res = await fetch('/api/system/upload-ssl', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fileName: uploadName,
            fileContent: dataUrl,
            autoSetDomain: autoSetDomainOnUpload,
            pfxPassword: pfxPasswordInput ? pfxPasswordInput : undefined,
            autoActivate: true,
          }),
        });
        const json = await res.json().catch(() => ({}));

        // Graceful client-side handling when an older server process in RAM doesn't yet accept .csr files directly
        if ((!res.ok || !json.success) && (inspectedInfo?.kind === 'csr' || /\.csr$/i.test(uploadName))) {
          if (!inspectedInfo) {
            try {
              const rawText = await file.text();
              inspectedInfo = await inspectPemOrCsrText(rawText, file.name);
            } catch {}
          }
          if (inspectedInfo?.kind === 'csr') {
            setGeneratedCsrData({
              csrPem: inspectedInfo.normalizedText,
              csrFileName: inspectedInfo.suggestedFileName,
              keyFileName: `${(inspectedInfo.domain || cleanDomain).replace(/[^a-zA-Z0-9._-]/g, '_')}.key`,
              keyBits: csrKeySize,
              domains: inspectedInfo.domains || [inspectedInfo.domain || cleanDomain],
              missingKeyOnly: !sslStatus?.hasPrivateKey,
            });
            lastResponse = {
              success: true,
              csrRestored: true,
              message: sslStatus?.hasPrivateKey
                ? `تمت قراءة ملف CSR (${inspectedInfo.suggestedFileName})! المفتاح الخاص موجود على السيرفر — ارفع ملف .crt و .ca-bundle لتفعيل HTTPS.`
                : `تمت قراءة ملف CSR (${inspectedInfo.suggestedFileName})، لكن المفتاح الخاص (.key) غير موجود على السيرفر! ارفع ملف .key أو اضغط Generate New Key & CSR بالأسفل لعمل Reissue مجاني.`,
            };
            continue;
          }
        }

        if (!res.ok || !json.success) {
          throw new Error(json?.error || `فشل رفع الملف (${file.name})`);
        }

        if (json.csrRestored && json.csrData?.csrPem) {
          setGeneratedCsrData({
            csrPem: json.csrData.csrPem,
            csrFileName: json.csrData.csrFileName || uploadName,
            keyFileName: json.csrData.keyFileName || `${cleanDomain}.key`,
            keyBits: csrKeySize,
            domains: json.csrData.domains || [cleanDomain],
            missingKeyOnly: !json.keyMatched,
          });
        }
        lastResponse = json;
      }

      if (lastResponse) {
        if (lastResponse.csrRestored) {
          setStagedValidationPreview(null);
          setSslFeedback({
            type: lastResponse.isHttpsActive || lastResponse.keyMatched ? 'success' : 'info',
            text: lastResponse.message || 'تم استقبال ملف CSR بنجاح!',
          });
          if (lastResponse.isHttpsActive) {
            setEnableHttps(true);
            if (!port || port === '80') setPort('443');
            await onUpdateShopInfo(
              buildFullNetworkPayload({
                domainVal: lastResponse.appliedDomain || cleanDomain,
                httpsVal: true,
                portVal: port === '80' ? '443' : port,
              })
            );
          }
        } else if (lastResponse.staged && !lastResponse.stagedApplied) {
          setStagedValidationPreview(lastResponse.stagedValidation || null);
          setSslFeedback({
            type: lastResponse.stagedValidation?.keyMatchesCert === false ? 'error' : 'info',
            text:
              lastResponse.message ||
              'تم حفظ الملف في مسودة الاختبار مع بقاء الشهادة القديمة فعالة دون حذف.',
          });
        } else {
          setStagedValidationPreview(null);
          if (lastResponse.appliedDomain && autoSetDomainOnUpload) {
            setDomain(lastResponse.appliedDomain);
          }
          const activeNow = Boolean(lastResponse.isHttpsActive);
          if (activeNow) {
            setEnableHttps(true);
            if (!port || port === '80') {
              setPort('443');
            }
            await onUpdateShopInfo(
              buildFullNetworkPayload({
                domainVal: lastResponse.appliedDomain || cleanDomain,
                httpsVal: true,
                portVal: port === '80' ? '443' : port,
              })
            );
            setSslFeedback({
              type: 'success',
              text: lastResponse.message || 'تم رفع الشهادة والتحقق منها وتفعيل HTTPS مباشرة على Node.js!',
            });
          } else {
            setSslFeedback({
              type: lastResponse.validation?.canActivate
                ? 'info'
                : lastResponse.validation?.keyMatchesCert
                  ? 'info'
                  : 'info',
              text:
                lastResponse.message ||
                'تم حفظ الملف في مجلد certs/. استكمل الملفات الناقصة أو اضغط تفعيل HTTPS.',
            });
          }
        }
      }

      await fetchSslStatus();
    } catch (err: any) {
      setSslFeedback({
        type: 'error',
        text: err?.message || 'حدث خطأ أثناء رفع ملفات الشهادة.',
      });
    } finally {
      setSslUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleSavePfxPassword = async () => {
    setSavingPfxPassword(true);
    setSslFeedback(null);
    try {
      const res = await fetch('/api/system/ssl-pfx-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pfxPassword: pfxPasswordInput,
          activate: true,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setSslFeedback({
          type: 'error',
          text: data?.error || 'كلمة مرور PFX غير صحيحة أو الشهادة غير مكتملة.',
        });
      } else {
        const activeNow = Boolean(data.isHttpsActive);
        if (activeNow) {
          setEnableHttps(true);
        }
        setSslFeedback({
          type: activeNow ? 'success' : 'info',
          text: activeNow
            ? 'تم التحقق من كلمة مرور PFX وتفعيل HTTPS بنجاح!'
            : `${data.message} يمكنك الآن الضغط على تفعيل HTTPS.`,
        });
      }
      await fetchSslStatus();
    } catch (err: any) {
      setSslFeedback({
        type: 'error',
        text: err?.message || 'تعذر التحقق من كلمة مرور PFX.',
      });
    } finally {
      setSavingPfxPassword(false);
    }
  };

  const handleActivateSsl = async (enable: boolean) => {
    setSslActivating(true);
    setSslFeedback(null);
    try {
      const res = await fetch('/api/system/ssl-activate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          enable,
          domain: cleanDomain,
          usePort443: enable && port === '443',
        }),
      });
      const data = await res.json();

      if (!res.ok || !data.success) {
        setSslFeedback({
          type: 'error',
          text: data?.error || 'فشل تفعيل HTTPS — يرجى مراجعة متطلبات الشهادة الناقصة.',
        });
        if (enable) {
          setEnableHttps(false);
        }
      } else {
        const nextHttps = Boolean(data.isHttpsActive) && enable;
        setEnableHttps(nextHttps);
        const nextPort = !enable && port === '443' ? '80' : enable && port === '80' && data.port443Active ? '443' : port;
        setPort(nextPort);
        await onUpdateShopInfo(
          buildFullNetworkPayload({
            httpsVal: nextHttps,
            portVal: nextPort,
          })
        );
        setSslFeedback({
          type: 'success',
          text: data.message || (nextHttps ? 'تم تفعيل HTTPS بنجاح!' : 'تم إيقاف HTTPS وإرجاع الاتصال إلى HTTP.'),
        });
      }
      await fetchSslStatus();
    } catch (err: any) {
      setSslFeedback({
        type: 'error',
        text: err?.message || 'تعذر تحديث حالة مستمع HTTPS على السيرفر.',
      });
    } finally {
      setSslActivating(false);
    }
  };

  const handleDeleteSslFile = async (fileName: string) => {
    setSslFeedback(null);
    try {
      const res = await fetch(`/api/system/ssl-file?fileName=${encodeURIComponent(fileName)}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setSslFeedback({
          type: 'error',
          text: data?.error || 'فشل حذف ملف الشهادة.',
        });
      } else {
        const stillActive = Boolean(data.isHttpsActive);
        if (!stillActive && enableHttps) {
          setEnableHttps(false);
        }
        setSslFeedback({
          type: 'info',
          text: data.message || `تم حذف الملف (${fileName}).`,
        });
      }
      await fetchSslStatus();
    } catch (err: any) {
      setSslFeedback({
        type: 'error',
        text: err?.message || 'حدث خطأ أثناء حذف الملف.',
      });
    }
  };

  const handleRestoreSslFile = async (
    fileName: string,
    spkiSha256?: string,
    restoreAsName?: string
  ) => {
    setRestoringFileName(fileName || spkiSha256 || 'key');
    setSslFeedback(null);
    try {
      const res = await fetch('/api/system/ssl-restore-file', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fileName, spkiSha256, restoreAsName }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.status === 404 || String(json?.error || '').includes('API endpoint not found')) {
        throw new Error('محرك السيرفر الحالي بالذاكرة لا يدعم الاسترجاع التلقائي — حدّث/أعد تشغيل السيرفر أولاً أو ارفع ملف .key مباشرة.');
      }
      if (!res.ok || !json.success) {
        throw new Error(json?.error || `تعذر استرجاع الملف (${fileName}).`);
      }
      if (json.isHttpsActive) {
        setEnableHttps(true);
        if (!port || port === '80') setPort('443');
        await onUpdateShopInfo(
          buildFullNetworkPayload({
            domainVal: cleanDomain,
            httpsVal: true,
            portVal: port === '80' ? '443' : port,
          })
        );
      }
      setSslFeedback({
        type: json.isHttpsActive ? 'success' : 'info',
        text: json.message || `تم استرجاع الملف (${fileName}) بنجاح!`,
      });
      await fetchSslStatus();
    } catch (err: any) {
      setSslFeedback({
        type: 'error',
        text: err?.message || 'تعذر استرجاع الملف.',
      });
    } finally {
      setRestoringFileName(null);
    }
  };

  const handlePasteSslImport = async () => {
    const raw = pasteImportText.trim();
    if (!raw) {
      setSslFeedback({ type: 'error', text: 'الرجاء لصق نص المفتاح الخاص أو CSR أو الشهادة أولاً.' });
      return;
    }
    setSslUploading(true);
    setSslFeedback(null);
    try {
      const safeDomain = cleanDomain.replace(/[^a-zA-Z0-9._-]/g, '_') || 'ataarates.net';
      const inspected = await inspectPemOrCsrText(raw, safeDomain);
      if (inspected.kind === 'unknown') {
        throw new Error('النص الملصوق غير معروف — يجب أن يبدأ بـ -----BEGIN PRIVATE KEY----- أو -----BEGIN CERTIFICATE----- أو -----BEGIN CERTIFICATE REQUEST-----.');
      }

      const fileName =
        inspected.kind === 'private-key'
          ? `${safeDomain}.key`
          : inspected.kind === 'csr'
            ? `${safeDomain}.csr`
            : inspected.kind === 'ca-bundle'
              ? `${safeDomain}.ca-bundle`
              : `${safeDomain}.crt`;

      if (inspected.kind === 'private-key') {
        sessionKeyCacheRef.current[fileName] = inspected.normalizedText;
      }

      const res = await fetch('/api/system/upload-ssl', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileName,
          fileContent: encodePemToDataUrl(inspected.normalizedText),
          autoSetDomain: autoSetDomainOnUpload,
          autoActivate: true,
        }),
      });
      const json = await res.json().catch(() => ({}));

      if ((!res.ok || !json.success) && inspected.kind === 'csr') {
        setGeneratedCsrData({
          csrPem: inspected.normalizedText,
          csrFileName: fileName,
          keyFileName: `${(inspected.domain || safeDomain).replace(/[^a-zA-Z0-9._-]/g, '_')}.key`,
          keyBits: csrKeySize,
          domains: inspected.domains || [inspected.domain || cleanDomain],
          missingKeyOnly: !sslStatus?.hasPrivateKey,
        });
        setPasteImportText('');
        setPasteImportOpen(false);
        setSslFeedback({
          type: 'info',
          text: `تم استيراد نص CSR! المفتاح الخاص (.key) مطلوب لتشغيل الشهادة — ارفعه أو اضغط Generate New Key & CSR بالأسفل لعمل Reissue مجاني.`,
        });
        return;
      }

      if (!res.ok || !json.success) {
        throw new Error(json?.error || 'تعذر حفظ النص المرفوع على السيرفر.');
      }

      if (res.ok && json.success && inspected.kind === 'csr' && !json.csrRestored) {
        // Older server saved .csr as a generic file without key-matching endpoint logic
        setGeneratedCsrData({
          csrPem: inspected.normalizedText,
          csrFileName: fileName,
          keyFileName: `${(inspected.domain || safeDomain).replace(/[^a-zA-Z0-9._-]/g, '_')}.key`,
          keyBits: csrKeySize,
          domains: inspected.domains || [inspected.domain || cleanDomain],
          missingKeyOnly: !sslStatus?.hasPrivateKey,
        });
        setPasteImportText('');
        setPasteImportOpen(false);
        setSslFeedback({
          type: 'info',
          text: sslStatus?.hasPrivateKey
            ? `تم حفظ نص CSR (${fileName}). تأكد من أن المفتاح الخاص الموجود على السيرفر يطابق هذا الطلب، أو حدّث محرك السيرفر للمطابقة التلقائية.`
            : `تم استيراد نص CSR (${fileName})، لكن محرك السيرفر الحالي بالذاكرة لم يُحدَّث بعد لاسترجاع المفتاح تلقائياً — ارفع ملف (.key) مباشرة أو حدّث/أعد تشغيل السيرفر.`,
        });
        await fetchSslStatus();
        return;
      }

      if (json.csrRestored && json.csrData?.csrPem) {
        setGeneratedCsrData({
          csrPem: json.csrData.csrPem,
          csrFileName: json.csrData.csrFileName || fileName,
          keyFileName: json.csrData.keyFileName || `${safeDomain}.key`,
          keyBits: csrKeySize,
          domains: json.csrData.domains || [cleanDomain],
          missingKeyOnly: !json.keyMatched,
        });
      }

      if (json.isHttpsActive) {
        setEnableHttps(true);
        if (!port || port === '80') setPort('443');
        await onUpdateShopInfo(
          buildFullNetworkPayload({
            domainVal: json.appliedDomain || cleanDomain,
            httpsVal: true,
            portVal: port === '80' ? '443' : port,
          })
        );
      }

      setPasteImportText('');
      setPasteImportOpen(false);
      setSslFeedback({
        type: json.isHttpsActive || json.keyMatched ? 'success' : 'info',
        text: json.message || `تم حفظ (${fileName}) على السيرفر بنجاح!`,
      });
      await fetchSslStatus();
    } catch (err: any) {
      setSslFeedback({
        type: 'error',
        text: err?.message || 'تعذر استيراد النص الملصوق.',
      });
    } finally {
      setSslUploading(false);
    }
  };

  const handleLiveConnectionTest = async (mode: 'ssl443' | 'ssl8844' | 'http') => {
    setTestingMode(mode);
    setLiveTestResult(null);
    try {
      const endpoint = mode === 'http' ? '/api/system/test-http' : '/api/system/test-ssl';
      const bodyPayload =
        mode === 'ssl443'
          ? { domain: cleanDomain, port: 443 }
          : mode === 'ssl8844'
            ? { domain: cleanDomain, port: 8844 }
            : { domain: cleanDomain, port: port === '443' ? 80 : Number(cleanPort) || 80 };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bodyPayload),
      });
      const data = (await res.json()) as LiveTestResult;
      setLiveTestResult(data);
    } catch (err: any) {
      setLiveTestResult({
        success: false,
        error: err?.message || 'تعذر تنفيذ الفحص المباشر للاتصال.',
      });
    } finally {
      setTestingMode(null);
    }
  };

  const downloadTextFile = (fileName: string, content: string) => {
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const encodePemToDataUrl = (pem: string): string => {
    const encoded = btoa(unescape(encodeURIComponent(pem)));
    return `data:application/x-pem-file;base64,${encoded}`;
  };

  const handleGenerateCsr = async () => {
    if (!isAdminUser) {
      setSslFeedback({
        type: 'error',
        text: 'غير مصرح: إنشاء مفتاح SSL وطلب CSR متاح لمدير النظام فقط.',
      });
      return;
    }

    setCsrGenerating(true);
    setSslFeedback(null);
    try {
      const res = await fetch('/api/system/ssl-generate-csr', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          domain: cleanDomain,
          keySize: csrKeySize,
          includeWww: csrIncludeWww,
          country: csrCountry || 'IQ',
          state: 'NAJAF',
          locality: 'NAJAF',
          organization: csrOrg || 'ATAA',
          organizationalUnit: csrOrg || 'ATAA',
          requesterRole: currentUser?.role || 'admin',
        }),
      });
      const json = await res.json().catch(() => ({}));

      if (res.status === 404 || String(json?.error || '').includes('API endpoint not found')) {
        // Transparent direct-from-app generation + immediate server key upload (no RDP / .bat needed)
        const generated = await generateBrowserCsrAndKey({
          domain: cleanDomain,
          keySize: csrKeySize,
          includeWww: csrIncludeWww,
          country: csrCountry || 'IQ',
          state: 'NAJAF',
          locality: 'NAJAF',
          organization: csrOrg || 'ATAA',
          organizationalUnit: csrOrg || 'ATAA',
        });

        let uploadedToServer = false;
        const canSaveDirectlyToCerts = !(sslStatus?.isHttpsActive && sslStatus?.activeMode === 'pem');

        if (canSaveDirectlyToCerts) {
          if (!sslStatus?.hasCertificate && !sslStatus?.isHttpsActive) {
            const staleKeys = (sslStatus?.uploadedFiles || []).filter(
              (f) => f.role === 'key' && f.name !== generated.keyFileName
            );
            for (const sk of staleKeys) {
              await fetch(`/api/system/ssl-file?fileName=${encodeURIComponent(sk.name)}`, {
                method: 'DELETE',
              }).catch(() => {});
            }
          }

          const upRes = await fetch('/api/system/upload-ssl', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              fileName: generated.keyFileName,
              fileContent: encodePemToDataUrl(generated.keyPem),
              autoSetDomain: false,
              autoActivate: false,
            }),
          });
          const upJson = await upRes.json().catch(() => ({}));
          if (!upRes.ok || !upJson?.success) {
            throw new Error(upJson?.error || 'تعذر حفظ المفتاح الخاص على السيرفر.');
          }
          uploadedToServer = true;
        }

        fallbackKeyMemoryRef.current = {
          fileName: generated.keyFileName,
          keyPem: generated.keyPem,
          uploadedToServer,
        };
        sessionKeyCacheRef.current[generated.keyFileName] = generated.keyPem;

        setGeneratedCsrData({
          csrPem: generated.csrPem,
          csrFileName: generated.csrFileName,
          keyFileName: generated.keyFileName,
          keyBits: generated.keyBits,
          createdAt: generated.createdAt,
          domains: generated.domains,
        });

        setSslFeedback({
          type: 'success',
          text: uploadedToServer
            ? `تم توليد المفتاح الخاص (RSA ${generated.keyBits}-bit) وحفظه على السيرفر وتجهيز ملف CSR بنجاح! نزّل ملف CSR وأرسله إلى Namecheap لإعادة الإصدار.`
            : `تم توليد المفتاح الخاص وCSR بنجاح (الشهادة الحالية تبقى فعالة — ارفع .crt و .ca-bundle الجديدين وسيتم تطبيق المفتاح تلقائياً).`,
        });
        await fetchSslStatus();
        return;
      }

      if (!res.ok || !json.success) {
        throw new Error(json?.error || 'فشل إنشاء طلب الشهادة (CSR).');
      }

      fallbackKeyMemoryRef.current = null;
      setGeneratedCsrData({
        csrPem: json.csrPem,
        csrFileName: json.csrFileName,
        keyFileName: json.keyFileName,
        keyBits: json.keyBits || csrKeySize,
        createdAt: json.createdAt,
        domains: Array.isArray(json.domains) ? json.domains : [cleanDomain],
      });
      setSslFeedback({
        type: 'success',
        text: json.message || 'تم توليد المفتاح الخاص وحفظه بأمان في خزنة السيرفر الدائمة وإنشاء CSR بنجاح!',
      });
      await fetchSslStatus();
    } catch (err: any) {
      setSslFeedback({
        type: 'error',
        text: err?.message || 'تعذر إنشاء CSR.',
      });
    } finally {
      setCsrGenerating(false);
    }
  };

  const verifyAdminSecretViaState = async (secret: string): Promise<boolean> => {
    try {
      const stateRes = await fetch('/api/state');
      if (!stateRes.ok) return false;
      const st = await stateRes.json().catch(() => null);
      if (!st) return false;
      const admins = Array.isArray(st.users) ? st.users.filter((u: any) => u && u.role === 'admin') : [];
      if (currentUser?.username) {
        const matched = admins.find(
          (u: any) => String(u.username || '').toLowerCase() === String(currentUser.username).toLowerCase()
        );
        if (matched && String(matched.password || '') === secret) return true;
      } else {
        if (admins.some((u: any) => u.password && String(u.password) === secret)) return true;
      }
      if (st.shopInfo?.pinCode && String(st.shopInfo.pinCode) === secret) return true;
    } catch {}
    return false;
  };

  const openKeyDownloadModal = (target?: {
    fileName?: string;
    spkiSha256?: string;
    alsoDownloadCsr?: { fileName: string; pem: string };
  }) => {
    setKeyDownloadTarget(target || null);
    setKeyDownloadError(null);
    setKeyDownloadPromptOpen(true);
  };

  const handleDownloadPrivateKey = async () => {
    if (!isAdminUser) {
      setKeyDownloadError('تنزيل المفتاح الخاص متاح لمدير النظام فقط.');
      return;
    }
    if (!keyDownloadSecret.trim()) {
      setKeyDownloadError('أدخل كلمة مرور المدير أو رمز PIN للتأكيد.');
      return;
    }
    setKeyDownloading(true);
    setKeyDownloadError(null);
    const targetFileName =
      keyDownloadTarget?.fileName ||
      generatedCsrData?.keyFileName ||
      sslStatus?.lastCsr?.keyFileName ||
      sslStatus?.files?.privateKeyFileName ||
      undefined;
    try {
      const res = await fetch('/api/system/ssl-download-key', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          keyFileName: targetFileName,
          spkiSha256: keyDownloadTarget?.spkiSha256,
          adminUsername: currentUser?.username,
          adminPassword: keyDownloadSecret,
          pinCode: keyDownloadSecret,
          requesterRole: currentUser?.role || 'admin',
        }),
      });
      const json = await res.json().catch(() => ({}));

      if (res.status === 404 || String(json?.error || '').includes('API endpoint not found')) {
        const ok = await verifyAdminSecretViaState(keyDownloadSecret);
        if (!ok) {
          throw new Error('كلمة مرور المدير أو رمز PIN غير صحيحة — تم رفض تنزيل المفتاح الخاص.');
        }
        const cachedPem = targetFileName ? sessionKeyCacheRef.current[targetFileName] : undefined;
        const memKey = cachedPem
          ? { fileName: targetFileName || `${cleanDomain}.key`, keyPem: cachedPem }
          : fallbackKeyMemoryRef.current;
        if (!memKey?.keyPem) {
          throw new Error('محرك السيرفر الحالي بالذاكرة لا يدعم تنزيل المفتاح القديم عن بُعد — حدّث/أعد تشغيل السيرفر ليعمل زر الحفظ من خزنة السيرفر مباشرة.');
        }
        downloadTextFile(memKey.fileName || `${cleanDomain}.key`, memKey.keyPem);
        if (keyDownloadTarget?.alsoDownloadCsr?.pem) {
          downloadTextFile(keyDownloadTarget.alsoDownloadCsr.fileName, keyDownloadTarget.alsoDownloadCsr.pem);
        }
        setKeyDownloadPromptOpen(false);
        setKeyDownloadTarget(null);
        setKeyDownloadSecret('');
        setSslFeedback({
          type: 'info',
          text: `تم التحقق من صلاحيات المدير وحفظ نسخة من المفتاح الخاص (${memKey.fileName}).`,
        });
        return;
      }

      if (!res.ok || !json.success || !json.keyPem) {
        throw new Error(json?.error || 'غير مصرح بتنزيل المفتاح الخاص.');
      }
      downloadTextFile(json.fileName || targetFileName || `${cleanDomain}.key`, json.keyPem);
      if (keyDownloadTarget?.alsoDownloadCsr?.pem) {
        downloadTextFile(keyDownloadTarget.alsoDownloadCsr.fileName, keyDownloadTarget.alsoDownloadCsr.pem);
      }
      setKeyDownloadPromptOpen(false);
      setKeyDownloadTarget(null);
      setKeyDownloadSecret('');
      setSslFeedback({
        type: 'success',
        text: keyDownloadTarget?.alsoDownloadCsr
          ? `تم التحقق من صلاحيات المدير وحفظ نسخة الأمان الكاملة (${json.fileName} + ${keyDownloadTarget.alsoDownloadCsr.fileName}) على جهازك بنجاح!`
          : `تم التحقق من صلاحيات المدير وتنزيل نسخة من المفتاح الخاص (${json.fileName}). احتفظ به في مكان آمن.`,
      });
    } catch (err: any) {
      setKeyDownloadError(err?.message || 'تعذر تنزيل المفتاح الخاص.');
    } finally {
      setKeyDownloading(false);
    }
  };

  const handleCancelSslStaging = async () => {
    try {
      await fetch('/api/system/ssl-staging', { method: 'DELETE' });
      setStagedValidationPreview(null);
      setSslFeedback({
        type: 'info',
        text: 'تم إلغاء المسودة مع الإبقاء على الشهادة الحالية تعمل بدون تغيير.',
      });
      await fetchSslStatus();
    } catch {}
  };

  const handleLoadWindowsCerts = async () => {
    setWinCertsLoading(true);
    try {
      const res = await fetch('/api/system/ssl-windows-certs');
      const json = await res.json().catch(() => ({}));
      if (res.status === 404 || String(json?.error || '').includes('API endpoint not found')) {
        setWinCertsSupported(false);
        setSslFeedback({
          type: 'info',
          text: 'استخدم أداة Generate New Key & CSR أعلاه لإنشاء CSR وحفظ المفتاح تلقائياً دون الحاجة لمخزن ويندوز.',
        });
        return;
      }
      setWinCertsSupported(Boolean(json?.supported));
      setWinCertsList(Array.isArray(json?.certs) ? json.certs : []);
      if (json?.error) {
        setSslFeedback({ type: 'error', text: json.error });
      }
    } catch (err: any) {
      setSslFeedback({
        type: 'error',
        text: err?.message || 'تعذر قراءة مخزن شهادات ويندوز.',
      });
    } finally {
      setWinCertsLoading(false);
    }
  };

  const handlePairWindowsCert = async (thumbprint?: string) => {
    setWinPairing(true);
    setSslFeedback(null);
    try {
      const res = await fetch('/api/system/ssl-pair-windows', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          domain: cleanDomain,
          thumbprint: thumbprint || undefined,
          pfxPassword: pfxPasswordInput ? pfxPasswordInput : undefined,
          usePort443: true,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.status === 404 || String(json?.error || '').includes('API endpoint not found')) {
        throw new Error(
          'أنشئ CSR جديد من أداة (Generate New Key & CSR) وأعد إصدار الشهادة من Namecheap، ثم ارفع .crt و .ca-bundle مباشرة.'
        );
      }
      if (!res.ok || !json.success) {
        throw new Error(json?.error || 'تعذر ربط الشهادة بالمفتاح المحفوظ في سيرفر الويندوز.');
      }

      if (json.isHttpsActive) {
        setEnableHttps(true);
        setPort('443');
        await onUpdateShopInfo(
          buildFullNetworkPayload({
            domainVal: cleanDomain,
            httpsVal: true,
            portVal: '443',
          })
        );
      }

      setSslFeedback({
        type: json.isHttpsActive ? 'success' : 'info',
        text: json.message || 'تم ربط الشهادة بنجاح!',
      });
      await fetchSslStatus();
    } catch (err: any) {
      setSslFeedback({
        type: 'error',
        text: err?.message || 'تعذر تنفيذ الربط مع مخزن شهادات السيرفر.',
      });
    } finally {
      setWinPairing(false);
    }
  };

  const getRoleLabel = (role: UploadedSslFileItem['role'] | undefined, fileName?: string) => {
    const lower = String(fileName || '').toLowerCase();
    const effectiveRole: string =
      role && role !== 'unknown'
        ? role
        : lower.endsWith('.pfx') || lower.endsWith('.p12')
          ? 'pfx'
          : lower.endsWith('.key')
            ? 'key'
            : lower.endsWith('.ca-bundle') || /ca[-_]?bundle|chain|intermediate|rootca/i.test(lower)
              ? 'ca-bundle'
              : lower.endsWith('.csr')
                ? 'csr'
                : lower.endsWith('.p7b')
                  ? 'p7b'
                  : /\.(crt|cer|pem)$/i.test(lower)
                    ? 'cert'
                    : 'unknown';

    if (effectiveRole === 'pfx') return { text: 'PFX / P12', cls: 'bg-purple-100 text-purple-800 border-purple-200' };
    if (effectiveRole === 'key') return { text: 'Private Key', cls: 'bg-amber-100 text-amber-800 border-amber-200' };
    if (effectiveRole === 'ca-bundle') return { text: 'CA Bundle', cls: 'bg-sky-100 text-sky-800 border-sky-200' };
    if (effectiveRole === 'csr') return { text: 'طلب CSR (بدون مفتاح)', cls: 'bg-slate-100 text-slate-700 border-slate-300' };
    if (effectiveRole === 'p7b') return { text: 'PKCS#7 (.p7b)', cls: 'bg-indigo-100 text-indigo-800 border-indigo-200' };
    if (effectiveRole === 'cert') return { text: 'شهادة CRT/PEM', cls: 'bg-emerald-100 text-emerald-800 border-emerald-200' };
    return { text: 'ملف SSL', cls: 'bg-slate-100 text-slate-700 border-slate-200' };
  };

  const isHttpsRunning = Boolean(sslStatus?.isHttpsActive);
  const canActivateHttps = Boolean(sslStatus?.canActivate);
  const isManualPfx = Boolean(
    sslStatus?.files?.pfxFile && !String(sslStatus?.files?.pfxFileName || '').endsWith('-windows.pfx')
  );
  const showPfxBox = Boolean(
    isManualPfx || sslStatus?.pfxPasswordRequired || sslStatus?.pfxPasswordValid === false || pfxPasswordInput
  );

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12">
      {/* Main Two-Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Domain, Protocol, Port & Direct Node.js SSL Management (7 cols) */}
        <div className="lg:col-span-7 space-y-6">
          {/* Card 1: Custom Domain, Protocol & Port Configuration */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sm:p-6 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Globe className="w-4 h-4 text-[#004d2e]" />
                <h3 className="font-bold text-slate-800 text-sm">ضبط الدومين المخصص ومنفذ السيرفر</h3>
              </div>
              {isHttpsRunning ? (
                <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200 flex items-center gap-1">
                  <Lock className="w-3 h-3" />
                  HTTPS مباشر (Node.js) نشط
                </span>
              ) : (
                <span className="text-[11px] font-bold text-slate-700 bg-slate-100 px-2.5 py-0.5 rounded-full border border-slate-200">
                  HTTP مباشر • تشغيل ثنائي المنفذ (8844)
                </span>
              )}
            </div>

            <form onSubmit={(e) => handleSave(e)} className="space-y-5">
              {/* Domain Input */}
              <div>
                <label className="block text-xs font-black text-slate-700 mb-1.5">
                  اسم الدومين أو عنوان IP السيرفر:
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 right-0 pr-3.5 flex items-center pointer-events-none text-slate-400">
                    <Globe className="w-4 h-4" />
                  </div>
                  <input
                    type="text"
                    value={domain}
                    onChange={(e) => {
                      const nextDomain = e.target.value;
                      isDirtyDomainRef.current = true;
                      setDomain(nextDomain);
                      syncDraftToParent({ domainVal: nextDomain });
                    }}
                    placeholder="مثال: ataarates.net أو 192.168.1.50"
                    dir="ltr"
                    className="w-full pr-10 pl-4 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm font-bold text-slate-800 focus:bg-white focus:border-[#004d2e] focus:ring-2 focus:ring-[#004d2e]/20 outline-none transition"
                  />
                </div>
              </div>

              {/* Protocol Switcher (HTTP vs Direct Node.js HTTPS) */}
              <div className="space-y-2">
                <label className="block text-xs font-black text-slate-700">بروتوكول الاتصال الافتراضي للروابط:</label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      isDirtyDomainRef.current = true;
                      const nextPort = port === '443' ? '80' : port;
                      setEnableHttps(false);
                      setPort(nextPort);
                      syncDraftToParent({ httpsVal: false, portVal: nextPort });
                    }}
                    className={`p-3 rounded-xl border text-right transition cursor-pointer flex items-center justify-between ${
                      !enableHttps
                        ? 'bg-[#004d2e]/5 border-[#004d2e] text-[#004d2e]'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <div>
                      <div className="text-xs font-black">HTTP قياسي / مباشر</div>
                      <div className="text-[10px] opacity-80 mt-0.5">بدون اشتراط شهادة SSL</div>
                    </div>
                    <CheckCircle2 className={`w-4 h-4 ${!enableHttps ? 'text-[#004d2e]' : 'text-slate-300'}`} />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      isDirtyDomainRef.current = true;
                      const nextPort = port === '80' || port === '3000' ? '443' : port;
                      setEnableHttps(true);
                      setPort(nextPort);
                      syncDraftToParent({ httpsVal: true, portVal: nextPort });
                      if (!isHttpsRunning) {
                        setTimeout(() => sslCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 100);
                      }
                    }}
                    className={`p-3 rounded-xl border text-right transition cursor-pointer flex items-center justify-between ${
                      enableHttps
                        ? 'bg-emerald-50 border-emerald-600 text-emerald-900'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <div>
                      <div className="text-xs font-black flex items-center gap-1">
                        <Lock className="w-3.5 h-3.5" />
                        HTTPS (Node.js مباشر)
                      </div>
                      <div className="text-[10px] opacity-80 mt-0.5">
                        {canActivateHttps ? 'الشهادة مكتملة وجاهزة للتشغيل' : 'يتطلب اكتمال شهادة SSL أدناه'}
                      </div>
                    </div>
                    <CheckCircle2 className={`w-4 h-4 ${enableHttps ? 'text-emerald-600' : 'text-slate-300'}`} />
                  </button>
                </div>
              </div>

              {/* Port Input */}
              <div>
                <label className="block text-xs font-black text-slate-700 mb-1.5">رقم المنفذ العام (Server Port):</label>
                <div className="relative">
                  <div className="absolute inset-y-0 right-0 pr-3.5 flex items-center pointer-events-none text-slate-400">
                    <Radio className="w-4 h-4" />
                  </div>
                  <input
                    type="text"
                    value={port}
                    onChange={(e) => {
                      const nextPort = e.target.value.replace(/[^0-9]/g, '');
                      isDirtyDomainRef.current = true;
                      setPort(nextPort);
                      syncDraftToParent({ portVal: nextPort });
                    }}
                    placeholder={enableHttps ? '443' : '80'}
                    dir="ltr"
                    className="w-full pr-10 pl-4 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm font-bold text-slate-800 focus:bg-white focus:border-[#004d2e] focus:ring-2 focus:ring-[#004d2e]/20 outline-none transition"
                  />
                </div>

                {/* Port Presets */}
                <div className="flex flex-wrap items-center gap-2 mt-2">
                  <span className="text-[11px] text-slate-500 font-medium">منافذ جاهزة:</span>
                  {[
                    { p: '443', label: '443 (HTTPS مباشر)', https: true },
                    { p: '8844', label: '8844 (HTTP + HTTPS معاً)', https: enableHttps },
                    { p: '80', label: '80 (HTTP القياسي)', https: false },
                    { p: '3000', label: '3000 (محرك Node الداخلي)', https: false },
                  ].map((preset) => (
                    <button
                      key={preset.p}
                      type="button"
                      onClick={() => {
                        isDirtyDomainRef.current = true;
                        setPort(preset.p);
                        setEnableHttps(preset.https);
                        syncDraftToParent({ portVal: preset.p, httpsVal: preset.https });
                      }}
                      className={`text-xs px-2.5 py-1 rounded-lg border font-bold transition cursor-pointer ${
                        cleanPort === preset.p
                          ? 'bg-[#004d2e] text-white border-[#004d2e]'
                          : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Dual-protocol & Zero-IIS Engine Note */}
              <div className="p-3.5 rounded-xl bg-emerald-50/80 border border-emerald-200 text-xs text-emerald-950 space-y-1 leading-relaxed">
                <div className="flex items-center gap-1.5 font-black text-emerald-900">
                  <Info className="w-4 h-4 text-emerald-700 shrink-0" />
                  <span>محرك Node.js المستقل (بدون IIS أو إيقاف خدمات أخرى)</span>
                </div>
                <p className="text-[11px] text-emerald-900/90">
                  يشغّل السيرفر HTTPS مباشرة من خلال Node.js على المنفذ <span className="font-mono font-bold">443</span>، مع دعم{' '}
                  <span className="font-mono font-bold">HTTP + HTTPS</span> معاً على المنفذ{' '}
                  <span className="font-mono font-bold">8844</span> دون المساس بإعدادات IIS أو أي برامج أخرى على السيرفر.
                </p>
              </div>

              {/* Local Server IPs Reference */}
              {localIps.length > 0 && (
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <div className="flex items-center justify-between text-xs font-bold text-slate-700">
                    <span>عناوين الشبكة المحلية المتوفرة على السيرفر ({activeConnections} اتصال نشط):</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {localIps.map((ip) => (
                      <button
                        key={ip}
                        type="button"
                        onClick={() => {
                          isDirtyDomainRef.current = true;
                          setDomain(ip);
                          syncDraftToParent({ domainVal: ip });
                        }}
                        className="text-xs font-mono font-bold px-2.5 py-1 rounded-lg bg-white border border-slate-300 hover:border-emerald-600 text-slate-800 transition cursor-pointer"
                        title="اضغط لاستخدام هذا الـ IP كدومين"
                      >
                        {activeProto}://{ip}{portSuffix}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {saveError && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 font-bold flex items-start gap-2">
                  <XCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                  <span>{saveError}</span>
                </div>
              )}

              {/* Save Button */}
              <div className="pt-1">
                <button
                  type="submit"
                  disabled={isSaving}
                  className="w-full flex items-center justify-center gap-2 py-3 bg-[#004d2e] hover:bg-[#003822] active:scale-[0.99] text-white font-bold rounded-xl text-sm transition shadow-md disabled:opacity-50 cursor-pointer"
                >
                  {isSaving ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>جاري الحفظ والتحقق من المستمعين...</span>
                    </>
                  ) : saveSuccess ? (
                    <>
                      <CheckCircle2 className="w-4 h-4 text-emerald-300" />
                      <span>تم حفظ وتطبيق إعدادات الدومين بنجاح!</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      <span>
                        حفظ وتفعيل إعدادات الدومين ({activeProto}://{cleanDomain}
                        {portSuffix})
                      </span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>

          {/* Card 2: Streamlined & Concise Node.js SSL / HTTPS Management */}
          <div ref={sslCardRef} className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sm:p-6 space-y-4">
            {/* Compact Header */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                {isHttpsRunning ? (
                  <ShieldCheck className="w-5 h-5 text-emerald-600" />
                ) : (
                  <ShieldAlert className="w-5 h-5 text-amber-600" />
                )}
                <div>
                  <h3 className="font-bold text-slate-800 text-sm">شهادة SSL وتشغيل HTTPS</h3>
                  <p className="text-[11px] text-slate-500">
                    ارفع ملفات الشهادة مباشرة للتفعيل على المنفذ 443 و 8844 (بدون IIS)
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => fetchSslStatus()}
                  disabled={sslLoading}
                  className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold flex items-center gap-1 transition cursor-pointer"
                  title="إعادة فحص حالة الشهادة"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${sslLoading ? 'animate-spin' : ''}`} />
                  <span>فحص</span>
                </button>
                <span
                  className={`text-[11px] font-black px-2.5 py-1 rounded-full border ${
                    isHttpsRunning
                      ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                      : canActivateHttps
                        ? 'bg-sky-100 text-sky-800 border-sky-300'
                        : 'bg-amber-100 text-amber-900 border-amber-300'
                  }`}
                >
                  {isHttpsRunning ? 'HTTPS نشط' : canActivateHttps ? 'جاهز للتفعيل' : 'غير مفعّل'}
                </span>
              </div>
            </div>

            {sslStatus !== null && !sslStatus.capabilities?.csrReissue && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-[11px] text-amber-950 space-y-1">
                <div className="font-black text-amber-900 flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
                  <span>تنبيه مزامنة السيرفر المحلي:</span>
                </div>
                <p className="leading-relaxed">
                  الواجهة محدثة، لكن المحرك العامل بالذاكرة على هذا السيرفر ما زال بالإصدار القديم (إما <span className="font-mono font-bold" dir="ltr">node.exe</span> قديم أو <span className="font-mono font-bold" dir="ltr">ExchangeRates_System.exe</span>). ارفع حزمة التحديث في تبويب{' '}
                  <span className="font-black">تحديث البرنامج</span> ثم شغّل{' '}
                  <span className="font-mono font-bold bg-white/80 px-1 rounded border border-amber-200" dir="ltr">
                    update_and_restart_server.bat
                  </span>{' '}
                  بصلاحيات المسؤول <span className="font-black">(Run as administrator)</span> من نفس مجلد السيرفر الفعلي.
                </p>
              </div>
            )}

            {/* Primary Direct Upload Box */}
            <div className="p-4 rounded-xl border-2 border-dashed border-emerald-300/80 bg-emerald-50/30 space-y-2.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="text-xs font-black text-slate-800">رفع ملفات شهادة الدومين</div>
                  <div className="text-[11px] text-slate-600">
                    يدعم:{' '}
                    <span className="font-mono font-bold text-slate-800" dir="ltr">
                      .crt , .ca-bundle , .key , .csr , .pem , .pfx , .p12 , .cer , .p7b , .txt
                    </span>
                  </div>
                </div>

                <label className="px-4 py-2.5 bg-[#004d2e] hover:bg-[#003822] text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition cursor-pointer shrink-0 shadow-xs">
                  {sslUploading ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>جاري الرفع...</span>
                    </>
                  ) : (
                    <>
                      <Upload className="w-4 h-4" />
                      <span>اختيار ورفع الملفات</span>
                    </>
                  )}
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    accept=".crt,.ca-bundle,.key,.csr,.pem,.pfx,.p12,.cer,.p7b,.txt"
                    onChange={handleSslFilesUpload}
                    disabled={sslUploading}
                    className="hidden"
                  />
                </label>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="flex items-center gap-2 text-[11px] font-bold text-slate-700 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={autoSetDomainOnUpload}
                    onChange={(e) => setAutoSetDomainOnUpload(e.target.checked)}
                    className="rounded border-slate-300 text-[#004d2e] focus:ring-[#004d2e]"
                  />
                  <span>ضبط اسم الدومين تلقائياً من الشهادة</span>
                </label>

                <button
                  type="button"
                  onClick={() => setPasteImportOpen((v) => !v)}
                  className="text-[11px] font-bold text-[#004d2e] hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <FileKey2 className="w-3.5 h-3.5" />
                  <span>{pasteImportOpen ? 'إغلاق لصق النص' : 'أو لصق نص المفتاح (.key) / CSR يدوياً'}</span>
                </button>
              </div>

              {pasteImportOpen && (
                <div className="pt-2 border-t border-emerald-200/70 space-y-2">
                  <textarea
                    value={pasteImportText}
                    onChange={(e) => setPasteImportText(e.target.value)}
                    rows={4}
                    dir="ltr"
                    placeholder="-----BEGIN PRIVATE KEY----- أو -----BEGIN CERTIFICATE REQUEST----- أو -----BEGIN CERTIFICATE-----"
                    className="w-full p-2.5 bg-white border border-slate-300 rounded-xl font-mono text-[11px] text-slate-800 outline-none focus:border-[#004d2e]"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={handlePasteSslImport}
                      disabled={sslUploading || !pasteImportText.trim()}
                      className="px-3.5 py-1.5 bg-[#004d2e] hover:bg-[#003822] disabled:opacity-50 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>رفع وحفظ النص على السيرفر</span>
                    </button>
                  </div>
                </div>
              )}

              {sslStatus?.recoverableFiles && sslStatus.recoverableFiles.length > 0 && (
                <div className="pt-2 border-t border-emerald-200/70 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <span className="font-bold text-slate-700">ملفات محذوفة يمكن استعادتها فوراً:</span>
                  <div className="flex flex-wrap gap-1.5">
                    {sslStatus.recoverableFiles.map((rf) => (
                      <button
                        key={rf.name}
                        type="button"
                        onClick={() => handleRestoreSslFile(rf.name)}
                        disabled={restoringFileName !== null}
                        className="px-2.5 py-1 bg-white hover:bg-emerald-50 border border-emerald-400 text-[#004d2e] rounded-lg font-mono font-bold flex items-center gap-1 transition cursor-pointer disabled:opacity-50"
                        dir="ltr"
                      >
                        <RotateCcw className={`w-3 h-3 ${restoringFileName === rf.name ? 'animate-spin' : ''}`} />
                        <span>استرجاع {rf.name}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* PFX / P12 Password Input — ONLY shown when using PFX/P12 */}
            {showPfxBox && (
              <div className="p-3 rounded-xl border bg-purple-50/70 border-purple-200 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-xs font-black text-slate-800">
                    <KeyRound className="w-4 h-4 text-purple-700" />
                    <span>كلمة مرور ملف PFX / P12</span>
                  </div>
                  {sslStatus?.hasPfxPassword && (
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        sslStatus.pfxPasswordValid === false
                          ? 'bg-red-100 text-red-700'
                          : 'bg-emerald-100 text-emerald-800'
                      }`}
                    >
                      {sslStatus.pfxPasswordValid === false ? 'غير صحيحة' : 'محفوظة'}
                    </span>
                  )}
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <div className="relative flex-1">
                    <input
                      type={showPfxPassword ? 'text' : 'password'}
                      value={pfxPasswordInput}
                      onChange={(e) => setPfxPasswordInput(e.target.value)}
                      placeholder="أدخل كلمة مرور PFX..."
                      dir="ltr"
                      className="w-full pl-9 pr-3 py-1.5 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-800 focus:border-[#004d2e] outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPfxPassword(!showPfxPassword)}
                      className="absolute inset-y-0 left-0 pl-2.5 flex items-center text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      {showPfxPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={handleSavePfxPassword}
                    disabled={savingPfxPassword}
                    className="px-3.5 py-1.5 bg-purple-700 hover:bg-purple-800 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition shrink-0 disabled:opacity-50 cursor-pointer"
                  >
                    {savingPfxPassword ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <KeyRound className="w-3.5 h-3.5" />}
                    <span>تأكيد</span>
                  </button>
                </div>
              </div>
            )}

            {/* Uploaded Files List inside certs/ */}
            {sslStatus && (sslStatus.uploadedFiles?.length || 0) > 0 && (
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden bg-white">
                {(sslStatus.uploadedFiles || []).map((f) => {
                  const roleBadge = getRoleLabel(f.role, f.name);
                  const isProtectedKey = f.role === 'key' || f.name.toLowerCase().endsWith('.key');
                  const isCsrFile = f.name.toLowerCase().endsWith('.csr');
                  const isConfirming = confirmDeleteFileName === f.name;
                  return (
                    <div key={f.name} className="px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md border shrink-0 ${roleBadge.cls}`}>
                          {roleBadge.text}
                        </span>
                        <span className="font-mono font-bold text-slate-800 truncate" dir="ltr">
                          {f.name}
                        </span>
                        <span className="text-[10px] text-slate-400 font-mono shrink-0">
                          {(f.size / 1024).toFixed(1)} KB
                        </span>
                      </div>
                      {isProtectedKey && !isConfirming ? (
                        <div className="flex items-center gap-1.5 shrink-0">
                          {isAdminUser && (
                            <button
                              type="button"
                              onClick={() => openKeyDownloadModal({ fileName: f.name })}
                              className="px-2 py-1 bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-900 rounded-lg text-[10px] font-bold flex items-center gap-1 transition cursor-pointer"
                              title={`حفظ نسخة احتياطية من ${f.name} على جهازك`}
                            >
                              <Download className="w-3 h-3" />
                              <span>حفظ نسخة</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteFileName(f.name)}
                            className="p-1 text-rose-600 hover:bg-rose-50 rounded-lg transition cursor-pointer shrink-0"
                            title={`حذف ${f.name} (تنبيه: حذف المفتاح يوقف ربط الشهادة)`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : isConfirming ? (
                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          {isAdminUser && (
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmDeleteFileName(null);
                                openKeyDownloadModal({ fileName: f.name });
                              }}
                              className="px-2 py-0.5 bg-amber-600 hover:bg-amber-700 text-white rounded-md text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                            >
                              <Download className="w-3 h-3" />
                              <span>حفظ نسخة أولاً</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmDeleteFileName(null);
                              handleDeleteSslFile(f.name);
                            }}
                            className="px-2 py-0.5 bg-rose-600 hover:bg-rose-700 text-white rounded-md text-[10px] font-bold cursor-pointer"
                          >
                            تأكيد حذف المفتاح
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteFileName(null)}
                            className="px-2 py-0.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-md text-[10px] font-bold cursor-pointer"
                          >
                            إلغاء
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1.5 shrink-0">
                          {isCsrFile && sslStatus?.lastCsr?.csrPem && (
                            <button
                              type="button"
                              onClick={() => downloadTextFile(f.name, sslStatus.lastCsr!.csrPem)}
                              className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-[10px] font-bold flex items-center gap-1 transition cursor-pointer"
                              title={`تنزيل ${f.name}`}
                            >
                              <Download className="w-3 h-3" />
                              <span>حفظ</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleDeleteSslFile(f.name)}
                            className="p-1 text-rose-600 hover:bg-rose-50 rounded-lg transition cursor-pointer shrink-0"
                            title={`حذف ${f.name}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Unified Admin Security Verification Prompt for Private Key Download */}
            {keyDownloadPromptOpen && isAdminUser && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 space-y-2 text-[11px] shadow-xs">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-black text-amber-950 flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                    <span>
                      حفظ نسخة من المفتاح الخاص (
                      <span className="font-mono" dir="ltr">
                        {keyDownloadTarget?.fileName || generatedCsrData?.keyFileName || sslStatus?.files?.privateKeyFileName || `${cleanDomain}.key`}
                      </span>
                      ) — للمدير فقط:
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setKeyDownloadPromptOpen(false);
                      setKeyDownloadTarget(null);
                      setKeyDownloadError(null);
                    }}
                    className="text-amber-800 hover:text-amber-950 font-bold text-[10px] cursor-pointer"
                  >
                    إغلاق
                  </button>
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="password"
                    value={keyDownloadSecret}
                    onChange={(e) => setKeyDownloadSecret(e.target.value)}
                    placeholder="أدخل كلمة مرور المدير أو رمز PIN..."
                    dir="ltr"
                    className="flex-1 px-2.5 py-1.5 bg-white border border-amber-300 rounded-lg text-xs font-bold outline-none focus:border-amber-600"
                  />
                  <button
                    type="button"
                    onClick={handleDownloadPrivateKey}
                    disabled={keyDownloading}
                    className="px-3.5 py-1.5 bg-amber-700 hover:bg-amber-800 text-white rounded-lg text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {keyDownloading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                    <span>
                      {keyDownloadTarget?.alsoDownloadCsr ? 'تأكيد وحفظ الحزمة (.key + .csr)' : 'تأكيد وحفظ .key على جهازي'}
                    </span>
                  </button>
                </div>
                {keyDownloadError && (
                  <div className="text-rose-700 font-bold">{keyDownloadError}</div>
                )}
              </div>
            )}

            {/* Permanent Key & CSR Vault Card */}
            {sslStatus?.keyVault && sslStatus.keyVault.length > 0 && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setKeyVaultOpen((v) => !v)}
                  className="w-full px-3 py-2.5 flex items-center justify-between gap-2 text-xs font-black text-emerald-950 hover:bg-emerald-50/80 transition cursor-pointer"
                >
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                    <span>خزنة حفظ المفاتيح والرموز الدائمة ({sslStatus.keyVault.length})</span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200">
                      حفظ تلقائي ضد الضياع
                    </span>
                  </div>
                  {keyVaultOpen ? <ChevronUp className="w-4 h-4 text-emerald-700" /> : <ChevronDown className="w-4 h-4 text-emerald-700" />}
                </button>

                {keyVaultOpen && (
                  <div className="px-3 pb-3 space-y-2 border-t border-emerald-200/70 pt-2">
                    <p className="text-[10px] text-emerald-900 font-medium">
                      كل مفتاح خاص أو رمز CSR يتم توليده أو رفعه يُحفظ هنا تلقائياً ببصمته الفريدة ولا يضيع أبداً حتى إذا تم حذفه من القائمة أعلاه.
                    </p>
                    <div className="divide-y divide-emerald-100 border border-emerald-200 rounded-xl bg-white overflow-hidden">
                      {sslStatus.keyVault.map((kv) => (
                        <div key={kv.id} className="p-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px]">
                          <div className="space-y-0.5 min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-mono font-bold text-slate-800 truncate" dir="ltr">
                                {kv.originalFileName}
                              </span>
                              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200" dir="ltr">
                                #{kv.spkiShort}
                              </span>
                              {kv.keyBits && (
                                <span className="text-[10px] font-bold text-slate-500">
                                  RSA {kv.keyBits}
                                </span>
                              )}
                              {kv.matchesCurrentCert && (
                                <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300">
                                  يطابق الشهادة الحالية ✓
                                </span>
                              )}
                              {kv.isActiveInCerts ? (
                                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-sky-50 text-sky-800 border border-sky-200">
                                  مفعّل بالمجلد
                                </span>
                              ) : (
                                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200">
                                  محفوظ بالخزنة
                                </span>
                              )}
                            </div>
                            <div className="text-[10px] text-slate-500 flex flex-wrap gap-2">
                              {kv.domain && <span className="font-mono" dir="ltr">{kv.domain}</span>}
                              <span>{new Date(kv.createdAt).toLocaleString('ar-IQ')}</span>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                            {!kv.isActiveInCerts && (
                              <button
                                type="button"
                                onClick={() => handleRestoreSslFile(kv.vaultKeyFileName, kv.spkiSha256, kv.originalFileName)}
                                disabled={restoringFileName !== null}
                                className="px-2.5 py-1 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-[10px] font-bold flex items-center gap-1 transition cursor-pointer disabled:opacity-50"
                              >
                                <RotateCcw className={`w-3 h-3 ${restoringFileName === kv.vaultKeyFileName ? 'animate-spin' : ''}`} />
                                <span>استعادة للسيرفر</span>
                              </button>
                            )}
                            {isAdminUser && (
                              <button
                                type="button"
                                onClick={() =>
                                  openKeyDownloadModal({
                                    fileName: kv.originalFileName,
                                    spkiSha256: kv.spkiSha256,
                                  })
                                }
                                className="px-2.5 py-1 bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-900 rounded-lg text-[10px] font-bold flex items-center gap-1 transition cursor-pointer"
                              >
                                <Download className="w-3 h-3" />
                                <span>حفظ .key</span>
                              </button>
                            )}
                            {kv.csrPem && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleCopy(kv.csrPem!, `vault-csr-${kv.id}`)}
                                  className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-[10px] font-bold flex items-center gap-1 transition cursor-pointer"
                                >
                                  <Copy className="w-3 h-3" />
                                  <span>{copiedKey === `vault-csr-${kv.id}` ? 'تم النسخ!' : 'نسخ CSR'}</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    downloadTextFile(
                                      `${(kv.domain || cleanDomain).replace(/[^a-zA-Z0-9._-]/g, '_')}_${kv.spkiShort}.csr`,
                                      kv.csrPem!
                                    )
                                  }
                                  className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-[10px] font-bold flex items-center gap-1 transition cursor-pointer"
                                >
                                  <Download className="w-3 h-3" />
                                  <span>.csr</span>
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Compact Live Status Pills (Ports 443/8844 + 5-Point Verification) */}
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
              <span
                className={`px-2 py-1 rounded-lg border flex items-center gap-1 ${
                  sslStatus?.listeners?.port443Active
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-slate-50 border-slate-200 text-slate-600'
                }`}
              >
                {sslStatus?.listeners?.port443Active ? <CheckCircle2 className="w-3 h-3 text-emerald-600" /> : <XCircle className="w-3 h-3 text-slate-400" />}
                443 {sslStatus?.listeners?.port443Active ? 'نشط' : 'متوقف'}
              </span>
              <span
                className={`px-2 py-1 rounded-lg border flex items-center gap-1 ${
                  sslStatus?.listeners?.port8844HttpsReady
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-sky-50 border-sky-200 text-sky-800'
                }`}
              >
                <CheckCircle2 className="w-3 h-3" />
                8844 {sslStatus?.listeners?.port8844HttpsReady ? 'HTTP+HTTPS' : 'HTTP'}
              </span>
              {[
                { label: 'الشهادة', ok: Boolean(sslStatus?.hasCertificate) },
                { label: 'المفتاح', ok: Boolean(sslStatus?.hasPrivateKey) },
                { label: 'التطابق', ok: Boolean(sslStatus?.keyMatchesCert) },
                { label: 'الدومين', ok: Boolean(sslStatus?.domainMatches) },
                {
                  label: sslStatus?.isExpired ? 'منتهية' : 'السلسلة',
                  ok:
                    sslStatus?.caChainValid !== undefined
                      ? Boolean(sslStatus.caChainValid && !sslStatus?.isExpired && !sslStatus?.notYetValid)
                      : Boolean(
                          (sslStatus?.uploadedFiles || []).some((uf) => /\.(ca-bundle|p7b)$/i.test(uf.name)) &&
                            !sslStatus?.isExpired &&
                            !sslStatus?.notYetValid
                        ),
                },
              ].map((item, idx) => (
                <span
                  key={idx}
                  className={`px-2 py-1 rounded-lg border flex items-center gap-1 ${
                    item.ok
                      ? 'bg-emerald-50/70 border-emerald-200 text-emerald-800'
                      : 'bg-rose-50/70 border-rose-200 text-rose-700'
                  }`}
                >
                  {item.ok ? <CheckCircle2 className="w-3 h-3 text-emerald-600" /> : <XCircle className="w-3 h-3 text-rose-500" />}
                  {item.label}
                </span>
              ))}
            </div>

            {/* Concise Certificate Details Line (only when certificate is loaded) */}
            {sslStatus?.certDetails && !sslStatus.certDetails.error && (
              <div className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-slate-700 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <FileCheck2 className="w-3.5 h-3.5 text-[#004d2e] shrink-0" />
                  <span className="font-mono font-bold truncate" dir="ltr">
                    {(sslStatus.extractedDomains || []).join(', ') || '—'}
                  </span>
                </div>
                <span className={`font-bold ${sslStatus.isExpired ? 'text-rose-700' : 'text-emerald-700'}`}>
                  {sslStatus.isExpired
                    ? 'منتهية الصلاحية'
                    : typeof sslStatus.daysRemaining === 'number' && sslStatus.daysRemaining > 0
                      ? `صالحة (${sslStatus.daysRemaining} يوم متبقي)`
                      : 'صالحة'}
                </span>
              </div>
            )}

            {/* Missing Files / Validation Errors Box (only when incomplete) */}
            {sslStatus && ((sslStatus.missingFiles?.length || 0) > 0 || (sslStatus.validationErrors?.length || 0) > 0 || (sslStatus.hasCertificate && !sslStatus.hasPrivateKey)) && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-[11px] text-amber-950 space-y-1.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-1.5 font-black text-amber-900">
                    <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
                    <span>مطلوب استكمال التالي لتفعيل HTTPS:</span>
                  </div>
                  {sslStatus.hasCertificate && !sslStatus.hasPrivateKey && (() => {
                    const matchedVaultKey = (sslStatus.keyVault || []).find((kv) => kv.matchesCurrentCert);
                    if (matchedVaultKey) {
                      return (
                        <button
                          type="button"
                          onClick={() =>
                            handleRestoreSslFile(
                              matchedVaultKey.vaultKeyFileName,
                              matchedVaultKey.spkiSha256,
                              matchedVaultKey.originalFileName
                            )
                          }
                          disabled={restoringFileName !== null}
                          className="px-3 py-1 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                        >
                          <RotateCcw className={`w-3 h-3 ${restoringFileName ? 'animate-spin' : ''}`} />
                          <span>استعادة المفتاح المطابق من الخزنة وتفعيل HTTPS</span>
                        </button>
                      );
                    }
                    return null;
                  })()}
                  {sslStatus.hasCertificate && !sslStatus.hasPrivateKey && sslStatus.isWindowsServer && (
                    <button
                      type="button"
                      onClick={() => handlePairWindowsCert()}
                      disabled={winPairing}
                      className="px-2.5 py-1 bg-sky-700 hover:bg-sky-800 text-white rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                    >
                      {winPairing ? <RefreshCw className="w-3 h-3 animate-spin" /> : <Link2 className="w-3 h-3" />}
                      <span>ربط بمفتاح هذا السيرفر</span>
                    </button>
                  )}
                </div>
                {sslStatus.hasCertificate && !sslStatus.hasPrivateKey && (sslStatus.uploadedFiles || []).some((uf) => uf.name.toLowerCase().endsWith('.csr')) && (
                  <p className="text-amber-950 font-bold leading-relaxed bg-white/70 px-2.5 py-1.5 rounded-lg border border-amber-200">
                    ملف <span className="font-mono" dir="ltr">.csr</span> هو طلب الشهادة العام فقط ولا يحتوي على المفتاح الخاص (<span className="font-mono" dir="ltr">.key</span>). ارفع ملف <span className="font-mono" dir="ltr">.key</span> إذا كان لديك، أو اضغط <span className="text-[#004d2e]">Generate New Key &amp; CSR</span> بالأسفل لعمل Reissue مجاني من Namecheap.
                  </p>
                )}
                {sslStatus.hasCertificate && sslStatus.hasPrivateKey && !sslStatus.keyMatchesCert && (
                  <p className="text-amber-950 font-bold leading-relaxed bg-white/70 px-2.5 py-1.5 rounded-lg border border-amber-200">
                    الشهادة المرفوعة (<span className="font-mono" dir="ltr">{sslStatus.files?.certFileName || '.crt'}</span>) صادرة لطلب قديم ولا تطابق المفتاح الموجود حالياً (<span className="font-mono" dir="ltr">{sslStatus.files?.privateKeyFileName || '.key'}</span>). نزّل الـ <span className="font-mono" dir="ltr">CSR</span> من الأسفل واطلب <span className="text-[#004d2e]">Reissue</span> مجاني من Namecheap ثم ارفع ملف <span className="font-mono" dir="ltr">.crt</span> الجديد.
                  </p>
                )}
                <ul className="list-disc list-inside space-y-0.5 text-amber-900">
                  {(sslStatus.missingFiles || []).map((mf, i) => (
                    <li key={`m-${i}`}>{mf}</li>
                  ))}
                  {(sslStatus.validationErrors || []).map((ve, i) => (
                    <li key={`e-${i}`} className="text-rose-800 font-bold">{ve}</li>
                  ))}
                </ul>
              </div>
            )}

            {sslStatus && (sslStatus.warnings?.length || 0) > 0 && (
              <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-900 font-bold">
                {(sslStatus.warnings || []).join(' • ')}
              </div>
            )}

            {/* Feedback Banner */}
            {sslFeedback && (
              <div
                className={`p-3 rounded-xl border text-xs font-bold flex items-start gap-2 ${
                  sslFeedback.type === 'success'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : sslFeedback.type === 'error'
                      ? 'bg-rose-50 border-rose-200 text-rose-900'
                      : 'bg-sky-50 border-sky-200 text-sky-900'
                }`}
              >
                {sslFeedback.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                ) : sslFeedback.type === 'error' ? (
                  <XCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                ) : (
                  <Info className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
                )}
                <span className="flex-1">{sslFeedback.text}</span>
              </div>
            )}

            {/* Staged Replacement Candidate Banner (keeps old cert safe until new cert passes all tests) */}
            {sslStatus && ((sslStatus.stagingFiles?.length || 0) > 0 || stagedValidationPreview) && (
              <div className="p-3 rounded-xl bg-sky-50 border border-sky-300 text-xs text-sky-950 space-y-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-1.5 font-black text-sky-900">
                    <ShieldCheck className="w-4 h-4 text-sky-700 shrink-0" />
                    <span>مسودة اختبار شهادة جديدة (الشهادة القديمة ما زالت تعمل بأمان)</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleCancelSslStaging}
                    className="px-2.5 py-1 bg-white hover:bg-sky-100 border border-sky-300 text-sky-900 rounded-lg text-[10px] font-bold cursor-pointer"
                  >
                    إلغاء المسودة
                  </button>
                </div>
                {sslStatus.stagingFiles && sslStatus.stagingFiles.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {sslStatus.stagingFiles.map((sf) => (
                      <span key={sf.name} className="px-2 py-0.5 rounded-md bg-white border border-sky-200 font-mono text-[10px] font-bold" dir="ltr">
                        {sf.name}
                      </span>
                    ))}
                  </div>
                )}
                {stagedValidationPreview && (
                  <div className="text-[11px] space-y-1">
                    <div className="flex flex-wrap gap-1.5 font-bold">
                      <span className={`px-2 py-0.5 rounded border ${stagedValidationPreview.keyMatchesCert ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-rose-50 border-rose-200 text-rose-800'}`}>
                        {stagedValidationPreview.keyMatchesCert ? '✓ المفتاح الخاص متطابق' : '✗ لا يوجد مفتاح مطابق'}
                      </span>
                      <span className={`px-2 py-0.5 rounded border ${stagedValidationPreview.caChainValid ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-amber-50 border-amber-200 text-amber-900'}`}>
                        {stagedValidationPreview.caChainValid ? '✓ سلسلة CA مكتملة' : 'بانتظار .ca-bundle'}
                      </span>
                      <span className={`px-2 py-0.5 rounded border ${stagedValidationPreview.domainMatches ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-rose-50 border-rose-200 text-rose-800'}`}>
                        {stagedValidationPreview.domainMatches ? '✓ الدومين متطابق' : '✗ الدومين غير متطابق'}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Activate & Live Tests */}
            <div className="space-y-2 pt-1">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => handleActivateSsl(true)}
                  disabled={sslActivating || !canActivateHttps}
                  className="flex-1 min-w-[200px] py-2.5 px-4 bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-200 disabled:text-slate-500 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition cursor-pointer disabled:cursor-not-allowed shadow-xs"
                >
                  {sslActivating ? <RefreshCw className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
                  <span>تفعيل وتحديث HTTPS الآن (443 & 8844)</span>
                </button>

                {isHttpsRunning && (
                  <button
                    type="button"
                    onClick={() => handleActivateSsl(false)}
                    disabled={sslActivating}
                    className="py-2.5 px-4 bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 rounded-xl text-xs font-bold transition cursor-pointer"
                  >
                    إيقاف HTTPS
                  </button>
                )}
              </div>

              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => handleLiveConnectionTest('ssl443')}
                  disabled={testingMode !== null}
                  className="py-1.5 px-2 bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1 transition cursor-pointer"
                >
                  {testingMode === 'ssl443' ? <RefreshCw className="w-3 h-3 animate-spin" /> : <Activity className="w-3 h-3 text-emerald-700" />}
                  <span>فحص 443</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleLiveConnectionTest('ssl8844')}
                  disabled={testingMode !== null}
                  className="py-1.5 px-2 bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1 transition cursor-pointer"
                >
                  {testingMode === 'ssl8844' ? <RefreshCw className="w-3 h-3 animate-spin" /> : <Activity className="w-3 h-3 text-sky-700" />}
                  <span>فحص 8844</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleLiveConnectionTest('http')}
                  disabled={testingMode !== null}
                  className="py-1.5 px-2 bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1 transition cursor-pointer"
                >
                  {testingMode === 'http' ? <RefreshCw className="w-3 h-3 animate-spin" /> : <Globe className="w-3 h-3 text-slate-600" />}
                  <span>فحص HTTP</span>
                </button>
              </div>

              {liveTestResult && (
                <div
                  className={`p-2.5 rounded-xl border text-[11px] space-y-0.5 ${
                    liveTestResult.success
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                      : 'bg-rose-50 border-rose-200 text-rose-950'
                  }`}
                >
                  <div className="font-black flex items-center gap-1.5">
                    {liveTestResult.success ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" /> : <XCircle className="w-3.5 h-3.5 text-rose-600 shrink-0" />}
                    <span>{liveTestResult.success ? liveTestResult.message : liveTestResult.error}</span>
                  </div>
                  {liveTestResult.testedUrl && (
                    <div className="font-mono opacity-80" dir="ltr">
                      {liveTestResult.testedUrl}{liveTestResult.status ? ` (HTTP ${liveTestResult.status})` : ''}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Dedicated Feature: Generate Private Key & CSR (for Namecheap Reissue) */}
            <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <FileKey2 className="w-4 h-4 text-[#004d2e]" />
                  <div>
                    <div className="text-xs font-black text-slate-800 flex items-center gap-1.5">
                      <span>Generate Private Key &amp; CSR</span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                        Namecheap Reissue
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500">
                      إنشاء مفتاح خاص + CSR على السيرفر لإعادة إصدار شهادة Namecheap مجاناً بدون فقدان الشهادة الحالية
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 mb-0.5">Domain</label>
                  <input
                    type="text"
                    value={cleanDomain}
                    readOnly
                    dir="ltr"
                    className="w-full px-2.5 py-1.5 bg-slate-100 border border-slate-200 rounded-lg text-[11px] font-mono font-bold text-slate-700"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 mb-0.5">Country</label>
                  <input
                    type="text"
                    maxLength={2}
                    value={csrCountry}
                    onChange={(e) => setCsrCountry(e.target.value.toUpperCase())}
                    placeholder="IQ"
                    dir="ltr"
                    className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-[11px] font-mono font-bold text-slate-800"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 mb-0.5">Organization</label>
                  <input
                    type="text"
                    value={csrOrg}
                    onChange={(e) => setCsrOrg(e.target.value)}
                    placeholder="ATAA"
                    dir="ltr"
                    className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-[11px] font-bold text-slate-800"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 mb-0.5">Key Size (RSA)</label>
                  <select
                    value={csrKeySize}
                    onChange={(e) => setCsrKeySize(Number(e.target.value) === 4096 ? 4096 : 2048)}
                    dir="ltr"
                    className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-[11px] font-mono font-bold text-slate-800"
                  >
                    <option value={2048}>2048-bit (موصى به)</option>
                    <option value={4096}>4096-bit</option>
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="flex items-center gap-1.5 text-[11px] font-bold text-slate-700 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={csrIncludeWww}
                    onChange={(e) => setCsrIncludeWww(e.target.checked)}
                    className="rounded border-slate-300 text-[#004d2e]"
                  />
                  <span>تضمين www.{cleanDomain.replace(/^www\./, '')}</span>
                </label>

                <button
                  type="button"
                  onClick={handleGenerateCsr}
                  disabled={csrGenerating}
                  className="px-4 py-2 bg-[#004d2e] hover:bg-[#003822] text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer shadow-xs disabled:opacity-60"
                >
                  {csrGenerating ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <FileKey2 className="w-3.5 h-3.5" />}
                  <span>{csrGenerating ? 'جاري التوليد...' : 'Generate New Key & CSR'}</span>
                </button>
              </div>

              {generatedCsrData?.csrPem && (
                <div className={`p-3 rounded-xl bg-white border space-y-2.5 ${generatedCsrData.missingKeyOnly ? 'border-amber-300' : 'border-emerald-200'}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    {generatedCsrData.missingKeyOnly ? (
                      <span className="font-bold text-amber-900 flex items-center gap-1">
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                        <span>
                          ملف CSR مستورد بدون المفتاح الخاص — اضغط Generate New Key &amp; CSR لإنشاء مفتاح جديد وإعادة الإصدار (Reissue)
                        </span>
                      </span>
                    ) : (
                      <span className="font-bold text-emerald-900 flex items-center gap-1">
                        <Lock className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                        <span>
                          المفتاح الخاص محفوظ بأمان على السيرفر (
                          <span className="font-mono" dir="ltr">{generatedCsrData.keyFileName}</span>
                          {generatedCsrData.keyBits ? ` · RSA ${generatedCsrData.keyBits}-bit` : ''})
                        </span>
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        downloadTextFile(
                          generatedCsrData.csrFileName || `${cleanDomain}.csr`,
                          generatedCsrData.csrPem
                        )
                      }
                      className="px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-[11px] font-bold flex items-center gap-1.5 transition cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download CSR</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleCopy(generatedCsrData.csrPem, 'csr-pem')}
                      className="px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 text-emerald-900 rounded-lg text-[11px] font-bold flex items-center gap-1.5 cursor-pointer transition"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>{copiedKey === 'csr-pem' ? 'تم نسخ CSR!' : 'نسخ CSR'}</span>
                    </button>

                    {isAdminUser && (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            openKeyDownloadModal({
                              fileName: generatedCsrData.keyFileName,
                            })
                          }
                          className="px-3 py-1.5 bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-950 rounded-lg text-[11px] font-bold flex items-center gap-1.5 cursor-pointer transition"
                        >
                          <KeyRound className="w-3.5 h-3.5 text-amber-700" />
                          <span>Download Private Key</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            openKeyDownloadModal({
                              fileName: generatedCsrData.keyFileName,
                              alsoDownloadCsr: {
                                fileName: generatedCsrData.csrFileName || `${cleanDomain}.csr`,
                                pem: generatedCsrData.csrPem,
                              },
                            })
                          }
                          className="px-3 py-1.5 bg-sky-50 hover:bg-sky-100 border border-sky-300 text-sky-950 rounded-lg text-[11px] font-bold flex items-center gap-1.5 cursor-pointer transition"
                        >
                          <Save className="w-3.5 h-3.5 text-sky-700" />
                          <span>حفظ حزمة الأمان (.key + .csr)</span>
                        </button>
                      </>
                    )}
                  </div>

                  <textarea
                    readOnly
                    value={generatedCsrData.csrPem}
                    rows={3}
                    dir="ltr"
                    className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg font-mono text-[10px] text-slate-700 select-all"
                  />
                  <p className="text-[10px] text-slate-500">
                    أرسل ملف الـ CSR إلى Namecheap لإعادة الإصدار (Reissue)، وعند استلام ملفات `.crt` و `.ca-bundle` ارفعها في المربع أعلاه — سيتم مطابقتها تلقائياً مع هذا المفتاح الخاص.
                  </p>
                </div>
              )}
            </div>

            {/* Subtle Collapsed Windows Store Diagnostics (hidden by default) */}
            <div className="pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => {
                  const next = !advancedSslToolsOpen;
                  setAdvancedSslToolsOpen(next);
                  if (next && winCertsList.length === 0) {
                    void handleLoadWindowsCerts();
                  }
                }}
                className="text-[11px] font-bold text-slate-500 hover:text-slate-800 flex items-center gap-1 transition cursor-pointer"
              >
                {advancedSslToolsOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                <span>فحص مخزن شهادات ويندوز (اختياري)</span>
              </button>

              {advancedSslToolsOpen && (
                <div className="mt-2.5 p-3 rounded-xl border border-sky-200 bg-sky-50/40 space-y-2 text-[11px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-sky-950 flex items-center gap-1.5">
                      <Cpu className="w-3.5 h-3.5 text-sky-700" />
                      <span>ربط أو استيراد شهادة من مخزن السيرفر (Windows)</span>
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleLoadWindowsCerts()}
                        disabled={winCertsLoading}
                        className="px-2 py-1 bg-white border border-sky-300 text-sky-900 rounded-lg text-[10px] font-bold cursor-pointer"
                      >
                        {winCertsLoading ? 'جاري الفحص...' : 'تحديث'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handlePairWindowsCert()}
                        disabled={winPairing || !sslStatus?.hasCertificate}
                        className="px-2.5 py-1 bg-sky-700 hover:bg-sky-800 disabled:bg-slate-200 text-white rounded-lg text-[10px] font-bold cursor-pointer"
                      >
                        {winPairing ? 'جاري الربط...' : 'ربط الشهادة المرفوعة'}
                      </button>
                    </div>
                  </div>
                  {winCertsSupported && winCertsList.length > 0 && (
                    <div className="divide-y divide-sky-100 border border-sky-200 rounded-lg bg-white overflow-hidden">
                      {winCertsList.map((wc) => (
                        <div key={`${wc.store}-${wc.thumbprint}`} className="p-2 flex items-center justify-between gap-2">
                          <span className="font-mono truncate" dir="ltr">
                            {(wc.dnsNames && wc.dnsNames.length > 0 ? wc.dnsNames.join(', ') : wc.subject) || wc.thumbprint}
                          </span>
                          {!wc.isPendingRequest && (
                            <button type="button" onClick={() => handlePairWindowsCert(wc.thumbprint)} disabled={winPairing} className="px-2 py-0.5 bg-sky-600 text-white rounded text-[10px] font-bold shrink-0 cursor-pointer">
                              استيراد
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right Column: Live Links, QR Code & Branch Selector (5 cols) */}
        <div className="lg:col-span-5 space-y-6">
          {/* Live Customizable Links & Web App Isolation Card */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Radio className="w-4 h-4 text-emerald-600 animate-pulse" />
                <h3 className="font-bold text-slate-800 text-sm">تخصيص الروابط المباشرة والويب آب</h3>
              </div>
              <span className="text-[10px] font-bold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full font-mono uppercase">
                {activeProto} / {cleanPort}
              </span>
            </div>

            {/* Branch Selector for Generated Display Links */}
            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200/80 space-y-1.5">
              <label className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
                <Building2 className="w-3.5 h-3.5 text-emerald-700" />
                <span>الفرع المستهدف لروابط الشاشة والويب سايت:</span>
              </label>
              <select
                value={normalizedBranch}
                onChange={(e) => {
                  const nextBranch = e.target.value;
                  isDirtyLinksRef.current = true;
                  setSelectedLinkBranch(nextBranch);
                  syncDraftToParent({ branchVal: nextBranch });
                }}
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs font-bold text-slate-800 focus:border-[#004d2e] focus:ring-2 focus:ring-[#004d2e]/15 outline-none transition"
              >
                {branches.map((b) => (
                  <option key={b.slug} value={b.slug}>
                    {b.name} ({b.slug})
                  </option>
                ))}
              </select>
            </div>

            {/* 1. Website Link */}
            <div className="p-3.5 bg-sky-50/50 rounded-xl border border-sky-200/80 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-sky-950">
                  <Globe className="w-3.5 h-3.5 text-sky-700 shrink-0" />
                  <span>رابط الويب سايت (للعملاء وشاشة العرض):</span>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {customWebsiteUrl !== null &&
                    customWebsiteUrl.trim() !== '' &&
                    customWebsiteUrl.trim() !== defaultLinks.website && (
                      <button
                        type="button"
                        onClick={() => {
                          isDirtyLinksRef.current = true;
                          setCustomWebsiteUrl(null);
                          syncDraftToParent({ websiteVal: null });
                        }}
                        className="px-1.5 py-0.5 hover:bg-sky-200/70 text-sky-800 rounded text-[10px] font-bold flex items-center gap-1 transition cursor-pointer"
                        title="إرجاع للرابط التلقائي"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>افتراضي</span>
                      </button>
                    )}
                  <button
                    type="button"
                    onClick={() => handleCopy(effectiveWebsiteUrl, 'website')}
                    className="p-1 hover:bg-sky-200/60 text-sky-800 rounded text-xs transition cursor-pointer"
                    title="نسخ الرابط"
                  >
                    {copiedKey === 'website' ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                  <a
                    href={effectiveWebsiteUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="p-1 hover:bg-sky-200/60 text-sky-800 rounded text-xs transition"
                    title="فتح رابط الويب سايت"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>
              <input
                type="text"
                dir="ltr"
                value={customWebsiteUrl !== null ? customWebsiteUrl : defaultLinks.website}
                onChange={(e) => {
                  const val = e.target.value;
                  isDirtyLinksRef.current = true;
                  setCustomWebsiteUrl(val);
                  syncDraftToParent({ websiteVal: val });
                }}
                onBlur={() => {
                  if (
                    customWebsiteUrl !== null &&
                    (!customWebsiteUrl.trim() || customWebsiteUrl.trim() === defaultLinks.website)
                  ) {
                    setCustomWebsiteUrl(null);
                    syncDraftToParent({ websiteVal: null });
                  }
                }}
                placeholder={defaultLinks.website}
                className="w-full font-mono text-xs text-sky-950 font-bold bg-white px-2.5 py-2 rounded-lg border border-sky-200 focus:border-sky-500 focus:ring-2 focus:ring-sky-500/15 outline-none transition"
              />
            </div>

            {/* 2. Display-Only Web App Link */}
            <div className="p-3.5 bg-emerald-50/70 rounded-xl border border-emerald-300 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-950 flex-wrap">
                  <Monitor className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                  <span>رابط تطبيق الويب آب للشاشة فقط:</span>
                  <span className="text-[10px] font-bold bg-emerald-700 text-white px-2 py-0.5 rounded-full">
                    بدون لوحة تحكم • PWA
                  </span>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {customWebAppDisplayUrl !== null &&
                    customWebAppDisplayUrl.trim() !== '' &&
                    customWebAppDisplayUrl.trim() !== defaultLinks.webAppDisplay && (
                      <button
                        type="button"
                        onClick={() => {
                          isDirtyLinksRef.current = true;
                          setCustomWebAppDisplayUrl(null);
                          syncDraftToParent({ webAppDisplayVal: null });
                        }}
                        className="px-1.5 py-0.5 hover:bg-emerald-200/70 text-emerald-800 rounded text-[10px] font-bold flex items-center gap-1 transition cursor-pointer"
                        title="إرجاع للرابط التلقائي"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>افتراضي</span>
                      </button>
                    )}
                  <button
                    type="button"
                    onClick={() => handleCopy(effectiveWebAppDisplayUrl, 'webapp-display')}
                    className="p-1 hover:bg-emerald-200/60 text-emerald-800 rounded text-xs transition cursor-pointer"
                    title="نسخ الرابط"
                  >
                    {copiedKey === 'webapp-display' ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                  <a
                    href={effectiveWebAppDisplayUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="p-1 hover:bg-emerald-200/60 text-emerald-800 rounded text-xs transition"
                    title="فتح تطبيق الويب آب للشاشة"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>
              <input
                type="text"
                dir="ltr"
                value={customWebAppDisplayUrl !== null ? customWebAppDisplayUrl : defaultLinks.webAppDisplay}
                onChange={(e) => {
                  const val = e.target.value;
                  isDirtyLinksRef.current = true;
                  setCustomWebAppDisplayUrl(val);
                  syncDraftToParent({ webAppDisplayVal: val });
                }}
                onBlur={() => {
                  if (
                    customWebAppDisplayUrl !== null &&
                    (!customWebAppDisplayUrl.trim() || customWebAppDisplayUrl.trim() === defaultLinks.webAppDisplay)
                  ) {
                    setCustomWebAppDisplayUrl(null);
                    syncDraftToParent({ webAppDisplayVal: null });
                  }
                }}
                placeholder={defaultLinks.webAppDisplay}
                className="w-full font-mono text-xs text-emerald-950 font-bold bg-white px-2.5 py-2 rounded-lg border border-emerald-300 focus:border-[#004d2e] focus:ring-2 focus:ring-[#004d2e]/15 outline-none transition"
              />
              <p className="text-[11px] text-emerald-800/90 leading-relaxed">
                عند فتح هذا الرابط أو تثبيته كتطبيق ويب، يفتح شاشة الأسعار فقط ولا يسمح بالوصول إلى لوحة التحكم.
              </p>
            </div>

            {/* 3. Admin Control Web App Link */}
            <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 flex-wrap">
                  <Server className="w-3.5 h-3.5 text-[#004d2e] shrink-0" />
                  <span>رابط ويب آب التحكم (لوحة الإدارة):</span>
                  <span className="text-[10px] font-mono font-bold bg-slate-200 text-slate-700 px-2 py-0.5 rounded-full">
                    /admin
                  </span>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {customWebAppAdminUrl !== null &&
                    customWebAppAdminUrl.trim() !== '' &&
                    customWebAppAdminUrl.trim() !== defaultLinks.webAppAdmin && (
                      <button
                        type="button"
                        onClick={() => {
                          isDirtyLinksRef.current = true;
                          setCustomWebAppAdminUrl(null);
                          syncDraftToParent({ webAppAdminVal: null });
                        }}
                        className="px-1.5 py-0.5 hover:bg-slate-200 text-slate-700 rounded text-[10px] font-bold flex items-center gap-1 transition cursor-pointer"
                        title="إرجاع للرابط التلقائي"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>افتراضي</span>
                      </button>
                    )}
                  <button
                    type="button"
                    onClick={() => handleCopy(effectiveWebAppAdminUrl, 'webapp-admin')}
                    className="p-1 hover:bg-slate-200 text-slate-600 rounded text-xs transition cursor-pointer"
                    title="نسخ الرابط"
                  >
                    {copiedKey === 'webapp-admin' ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                  <a
                    href={effectiveWebAppAdminUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="p-1 hover:bg-slate-200 text-slate-600 rounded text-xs transition"
                    title="فتح ويب آب التحكم"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>
              <input
                type="text"
                dir="ltr"
                value={customWebAppAdminUrl !== null ? customWebAppAdminUrl : defaultLinks.webAppAdmin}
                onChange={(e) => {
                  const val = e.target.value;
                  isDirtyLinksRef.current = true;
                  setCustomWebAppAdminUrl(val);
                  syncDraftToParent({ webAppAdminVal: val });
                }}
                onBlur={() => {
                  if (
                    customWebAppAdminUrl !== null &&
                    (!customWebAppAdminUrl.trim() || customWebAppAdminUrl.trim() === defaultLinks.webAppAdmin)
                  ) {
                    setCustomWebAppAdminUrl(null);
                    syncDraftToParent({ webAppAdminVal: null });
                  }
                }}
                placeholder={defaultLinks.webAppAdmin}
                className="w-full font-mono text-xs text-slate-800 font-bold bg-white px-2.5 py-2 rounded-lg border border-slate-300 focus:border-[#004d2e] focus:ring-2 focus:ring-[#004d2e]/15 outline-none transition"
              />
            </div>

            {/* Save Custom Links Button */}
            <button
              type="button"
              onClick={handleSaveCustomLinks}
              disabled={isSavingLinks}
              className="w-full flex items-center justify-center gap-2 py-2.5 bg-[#004d2e] hover:bg-[#003822] active:scale-[0.99] text-white font-bold rounded-xl text-xs transition shadow-sm disabled:opacity-50 cursor-pointer"
            >
              {isSavingLinks ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  <span>جاري حفظ الروابط المخصصة...</span>
                </>
              ) : linksSaved ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300" />
                  <span>تم حفظ وتطبيق الروابط المخصصة بنجاح</span>
                </>
              ) : (
                <>
                  <Save className="w-3.5 h-3.5" />
                  <span>حفظ وتطبيق الروابط المخصصة</span>
                </>
              )}
            </button>

            {/* QR Code Preview */}
            {qrCodeUrl && (
              <div className="pt-2 flex flex-col items-center justify-center p-4 bg-slate-50 rounded-xl border border-slate-200/70 text-center">
                <div className="p-2 bg-white rounded-xl shadow-sm border border-slate-200">
                  <img src={qrCodeUrl} alt="QR Code" className="w-32 h-32 object-contain" />
                </div>
                <span className="text-[11px] font-bold text-slate-700 mt-2">
                  امسح الباركود لتشغيل أو تثبيت تطبيق الويب آب للشاشة فقط ({activeProto.toUpperCase()})
                </span>
                <span className="text-[10px] text-slate-500 font-mono mt-0.5 break-all" dir="ltr">
                  {effectiveWebAppDisplayUrl}
                </span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
