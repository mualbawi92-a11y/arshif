import { UsdRateData, CurrencyItem, ShopInfo, PriceHistoryLog, AppUser } from '../types';

export interface AppServerState {
  usdData: UsdRateData;
  currencies: CurrencyItem[];
  shopInfo: ShopInfo;
  historyLogs: PriceHistoryLog[];
  users?: AppUser[];
  lastUpdated?: string;
  lastUpdatedTimestamp?: number;
  version?: number;
}

export type ConnectionStatus = 'connected' | 'syncing' | 'offline' | 'reconnecting';

let activeBackendUrl: string | null = null;

if (typeof window !== 'undefined') {
  try {
    const searchParams = new URLSearchParams(window.location.search);
    const serverParam = searchParams.get('server') || searchParams.get('backend');
    if (serverParam && serverParam.trim()) {
      const trimmed = serverParam.trim().replace(/\/+$/, '');
      if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
        activeBackendUrl = trimmed;
        localStorage.setItem('custom_backend_url', trimmed);
      }
    } else {
      const savedBackend = localStorage.getItem('custom_backend_url');
      if (savedBackend && (savedBackend.startsWith('http://') || savedBackend.startsWith('https://'))) {
        activeBackendUrl = savedBackend;
      }
    }
  } catch (e) {}
}

export function getCustomBackendUrl(): string | null {
  return activeBackendUrl;
}

export function setCustomBackendUrl(url: string | null): void {
  if (!url || !url.trim()) {
    activeBackendUrl = null;
    try { localStorage.removeItem('custom_backend_url'); } catch {}
  } else {
    const trimmed = url.trim().replace(/\/+$/, '');
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
      activeBackendUrl = trimmed;
      try { localStorage.setItem('custom_backend_url', trimmed); } catch {}
    } else {
      activeBackendUrl = null;
      try { localStorage.removeItem('custom_backend_url'); } catch {}
    }
  }
}

/**
 * Returns the base API URL. 
 * Defaults to empty string so fetch uses relative URL ('/api/*'), 
 * ensuring it always reaches the application's central Express server on the current origin without double-slash issues.
 */
export function getActiveApiBaseUrl(): string {
  if (activeBackendUrl) return activeBackendUrl;
  return '';
}

/**
 * Resolves the currently active branch from URL search params, hash, or localStorage.
 */
export function getActiveBranch(): string {
  try {
    if (typeof window === 'undefined') return 'main';

    // 1. Check URL query parameters (works on both display and admin routes)
    const u = new URL(window.location.href);
    let v = u.searchParams.get('branch');

    // 2. Check hash query parameters (e.g. #display?branch=muthanna or #branch=muthanna)
    if (!v && window.location.hash) {
      if (window.location.hash.includes('?')) {
        v = new URLSearchParams(window.location.hash.split('?')[1]).get('branch');
      } else if (window.location.hash.startsWith('#branch=')) {
        v = window.location.hash.replace('#branch=', '');
      }
    }

    if (v) {
      let clean = '';
      try {
        clean = decodeURIComponent(v).toLowerCase().trim();
      } catch {
        clean = v.toLowerCase().trim();
      }
      clean = clean.replace(/[^\p{L}\p{N}_-]/gu, '').slice(0, 60);
      if (clean === '-----') clean = 'muthanna';
      if (clean && clean.replace(/[-_]/g, '').length > 0) {
        try {
          localStorage.setItem('ataa_active_branch_v62', clean);
          localStorage.setItem('ataa_active_branch', clean);
        } catch {}
        return clean;
      }
    }

    // 3. Fallback to Android TV APK User-Agent branch metadata (e.g. "AtaaRatesTV/2.1 (... Branch:najaf-7697)")
    if (typeof navigator !== 'undefined' && navigator.userAgent) {
      const uaMatch = navigator.userAgent.match(/AtaaRatesTV\/[^\)]*Branch:([^);\s]+)/i);
      if (uaMatch && uaMatch[1]) {
        const cleanUaBranch = uaMatch[1].toLowerCase().trim().replace(/[^\p{L}\p{N}_-]/gu, '').slice(0, 60);
        if (cleanUaBranch && cleanUaBranch.replace(/[-_]/g, '').length > 0 && cleanUaBranch !== 'main') {
          return cleanUaBranch;
        }
      }
    }

    // 4. Fallback to localStorage
    const saved = localStorage.getItem('ataa_active_branch_v62') || localStorage.getItem('ataa_active_branch');
    if (saved) {
      let cleanSaved = '';
      try {
        cleanSaved = decodeURIComponent(saved).toLowerCase().trim();
      } catch {
        cleanSaved = saved.toLowerCase().trim();
      }
      cleanSaved = cleanSaved.replace(/[^\p{L}\p{N}_-]/gu, '').slice(0, 60);
      if (cleanSaved === '-----') cleanSaved = 'muthanna';
      if (cleanSaved && cleanSaved.replace(/[-_]/g, '').length > 0) {
        return cleanSaved;
      }
    }

    return 'main';
  } catch {
    return 'main';
  }
}

/**
 * Persists the active branch to localStorage safely.
 */
export function setActiveBranchStorage(slug: string): string {
  let clean = '';
  try {
    clean = decodeURIComponent(slug || 'main').toLowerCase().trim();
  } catch {
    clean = (slug || 'main').toLowerCase().trim();
  }
  clean = clean.replace(/[^\p{L}\p{N}_-]/gu, '').slice(0, 60);
  if (!clean || clean.replace(/[-_]/g, '').length === 0) clean = 'main';
  if (clean === '-----') clean = 'muthanna';
  try {
    localStorage.setItem('ataa_active_branch_v62', clean);
    localStorage.setItem('ataa_active_branch', clean);
  } catch {}
  return clean;
}

/**
 * Robust URL builder that prevents double slashes (e.g. //api/state) which cause 404s.
 */
export function buildApiUrl(endpoint: string, queryParams?: Record<string, string | number>): string {
  const base = getActiveApiBaseUrl();
  const cleanEndpoint = '/' + endpoint.replace(/^\/+/, '');
  let fullUrl = base ? `${base}${cleanEndpoint}` : cleanEndpoint;

  const params = new URLSearchParams();
  if (queryParams) {
    for (const [key, value] of Object.entries(queryParams)) {
      if (value !== undefined && value !== null) {
        params.set(key, String(value));
      }
    }
  }

  // Ensure branch query parameter is set for state/events/rates endpoints if not explicitly provided
  if (/^\/api\/(state|events|stream|database|db|rates)(\/|$)/.test(cleanEndpoint)) {
    if (!params.has('branch')) {
      params.set('branch', getActiveBranch());
    }
  }

  const qs = params.toString();
  if (qs) {
    fullUrl += (fullUrl.includes('?') ? '&' : '?') + qs;
  }

  return fullUrl;
}

/**
 * Safe fetch helper that handles proxying when mixing protocols if needed.
 */
export async function safeFetch(url: string, options: RequestInit = {}): Promise<Response> {
  const isHttpsPage = typeof window !== 'undefined' && window.location.protocol === 'https:';
  const isHttpTarget = url.startsWith('http://');

  if (isHttpsPage && isHttpTarget) {
    try {
      const proxyUrl = `/api/proxy?url=${encodeURIComponent(url)}`;
      return await fetch(proxyUrl, options);
    } catch {
      return await fetch(url, options);
    }
  }

  return await fetch(url, options);
}

/**
 * Authoritative Server State Fetcher.
 * Queries strictly the central server database endpoint (/api/state).
 */
export async function fetchServerState(branchSlug?: string): Promise<AppServerState | null> {
  if (typeof window === 'undefined') return null;

  const activeSlug = branchSlug || getActiveBranch();
  const timestamp = Date.now();
  const cacheBuster = Math.random().toString(36).substring(2, 9);
  const primaryUrl = buildApiUrl('/api/state', { t: timestamp, _cb: cacheBuster, branch: activeSlug });

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => {
      try { controller.abort('timeout'); } catch { controller.abort(); }
    }, 6000);

    try {
      const res = await safeFetch(primaryUrl, {
        method: 'GET',
        signal: controller.signal,
        headers: {
          'Accept': 'application/json',
          'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0',
          'Pragma': 'no-cache',
          'Expires': '0'
        }
      });

      if (res.ok) {
        const contentType = res.headers.get('content-type') || '';
        if (contentType.includes('application/json')) {
          const data = await res.json();
          if (data && (data.usdData || Array.isArray(data.currencies) || data.shopInfo)) {
            return data as AppServerState;
          }
        }
      }
    } finally {
      clearTimeout(timeoutId);
    }
  } catch (err) {
    // Network error or timeout when reaching server
  }

  return null;
}

/**
 * Checks server health and connection status quickly.
 */
export async function checkServerStatus(): Promise<{
  connected: boolean;
  isBackendActive: boolean;
  serverUrl: string;
  message: string;
  version?: number;
}> {
  if (typeof window === 'undefined') {
    return { connected: false, isBackendActive: false, serverUrl: '', message: 'غير متصل' };
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      connected: false,
      isBackendActive: false,
      serverUrl: getActiveApiBaseUrl(),
      message: 'الجهاز غير متصل بشبكة الإنترنت (Offline)'
    };
  }

  const timestamp = Date.now();
  const healthUrl = buildApiUrl('/api/health', { t: timestamp });

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => {
      try { controller.abort('timeout'); } catch { controller.abort(); }
    }, 5000);

    try {
      const res = await safeFetch(healthUrl, {
        method: 'GET',
        signal: controller.signal,
        headers: { 
          'Accept': 'application/json',
          'Cache-Control': 'no-store, no-cache, must-revalidate',
          'Pragma': 'no-cache'
        }
      });

      if (res.ok) {
        const json = await res.json();
        if (json && json.status === 'ok') {
          return {
            connected: true,
            isBackendActive: true,
            serverUrl: getActiveApiBaseUrl() || window.location.origin,
            message: 'سيرفر التطبيق متصل ويعمل بنجاح',
            version: json.version
          };
        }
      }
    } finally {
      clearTimeout(timeoutId);
    }
  } catch (err) {}

  return {
    connected: false,
    isBackendActive: false,
    serverUrl: getActiveApiBaseUrl() || window.location.origin,
    message: 'جاري محاولة الاتصال بالسيرفر...'
  };
}

/**
 * Saves state directly and authoritatively to the central server database.
 * The Admin UI only confirms success after the server responds HTTP 200 with confirmation.
 */
export async function saveServerState(
  payload: {
    usdData?: UsdRateData;
    currencies?: CurrencyItem[];
    shopInfo?: ShopInfo;
    historyLogs?: PriceHistoryLog[];
    users?: AppUser[];
    currencySettings?: any;
    lastUpdatedTimestamp?: number;
  },
  branchSlug?: string
): Promise<{
  success: boolean;
  error?: string;
  serverUrl?: string;
  version?: number;
  lastUpdatedTimestamp?: number;
  state?: AppServerState;
}> {
  if (typeof window === 'undefined') {
    return { success: false, error: 'نافذة غير موجودة' };
  }

  const activeSlug = branchSlug || getActiveBranch();
  const timestamp = payload.lastUpdatedTimestamp || Date.now();

  const candidateUrls: string[] = [];
  const primaryApiUrl = buildApiUrl('/api/state', { t: timestamp, branch: activeSlug });
  candidateUrls.push(primaryApiUrl);
  if (primaryApiUrl !== `/api/state?t=${timestamp}&branch=${encodeURIComponent(activeSlug)}` && !primaryApiUrl.startsWith('/api/state')) {
    candidateUrls.push(`/api/state?branch=${encodeURIComponent(activeSlug)}&t=${timestamp}`);
  }
  // Single lightweight alias fallback if reverse proxy blocks /api/state
  candidateUrls.push(buildApiUrl('/api/rates', { t: timestamp, branch: activeSlug }));

  const bodyData = {
    ...payload,
    branch: activeSlug,
    lastUpdatedTimestamp: timestamp
  };

  let lastStatus = 0;
  let lastErrorMsg = '';

  for (let i = 0; i < candidateUrls.length; i++) {
    const url = candidateUrls[i];
    const controller = new AbortController();
    const timeoutId = setTimeout(() => {
      try { controller.abort('timeout'); } catch { controller.abort(); }
    }, 20000);
    try {
      const res = await safeFetch(url, {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Accept': 'application/json',
          'Cache-Control': 'no-store, no-cache, must-revalidate',
          'Pragma': 'no-cache'
        },
        body: JSON.stringify(bodyData)
      });

      lastStatus = res.status;

      if (res.ok) {
        const result = await res.json();
        if (result && result.success) {
          return {
            success: true,
            serverUrl: url,
            version: result.version,
            lastUpdatedTimestamp: result.lastUpdatedTimestamp,
            state: result.state
          };
        }
      }

      // Do not waste time trying fallback URLs on explicit 400 validation errors
      if (res.status >= 400 && res.status < 500 && res.status !== 404 && res.status !== 405 && res.status !== 408) {
        const errJson = await res.json().catch(() => null);
        lastErrorMsg = errJson?.error || '';
        break;
      }
    } catch (err: any) {
      const rawMsg = typeof err === 'string' ? err : (err?.message || '');
      const isAbort = err?.name === 'AbortError' || rawMsg === 'timeout' || rawMsg.toLowerCase().includes('abort');
      lastErrorMsg = isAbort
        ? 'انتهت مهلة الاتصال بالسيرفر أثناء الحفظ (تأكد من الاتصال أو حاول مجدداً).'
        : rawMsg;
    } finally {
      clearTimeout(timeoutId);
    }
  }

  let detailedError = lastStatus ? `فشل الحفظ في السيرفر المركزي (رمز الاستجابة: ${lastStatus})` : (lastErrorMsg || 'تعذر الاتصال بالسيرفر المركزي لحفظ التعديلات');
  if (lastStatus === 502) {
    detailedError = 'خطأ 502 (Bad Gateway): محرك Node.js الخلفي غير شغال على الويندوز سيرفر. تم حفظ تعديلاتك محلياً! يرجى تشغيل ملف (حل_مشكلة_502_وتشغيل_السيرفر_فوراً.bat) لتشغيله وربطه مع IIS فوراً.';
  } else if (lastStatus === 503) {
    detailedError = 'خطأ 503: خدمة السيرفر غير متوفرة حالياً أو جاري إعادة تشغيلها.';
  } else if (lastStatus === 504 || lastStatus === 408) {
    detailedError = `انتهت مهلة الاتصال بالسيرفر المركزي (${lastStatus}). يرجى التحقق من اتصال الشبكة والسيرفر.`;
  }

  return {
    success: false,
    error: detailedError
  };
}

/**
 * Subscribes to real-time Server-Sent Events (SSE) for zero-latency updates on TV and mobile screens.
 * Provides explicit connection status updates: connected, reconnecting, offline.
 */
export function subscribeToServerUpdates(
  onUpdate: (state: AppServerState) => void,
  onConnectionChange?: (status: ConnectionStatus) => void,
  branchSlug?: string
): () => void {
  if (typeof window === 'undefined' || typeof EventSource === 'undefined') {
    return () => {};
  }

  let eventSource: EventSource | null = null;
  let isClosed = false;
  let reconnectTimeout: any = null;
  let consecutiveErrors = 0;

  const connect = () => {
    if (isClosed) return;
    try {
      const activeSlug = branchSlug || getActiveBranch();
      const streamUrl = buildApiUrl('/api/events', { branch: activeSlug });
      eventSource = new EventSource(streamUrl);

      eventSource.onopen = () => {
        consecutiveErrors = 0;
        onConnectionChange?.('connected');
      };

      eventSource.onmessage = (event) => {
        consecutiveErrors = 0;
        onConnectionChange?.('connected');
        try {
          if (event.data && event.data.startsWith('{')) {
            const parsed = JSON.parse(event.data);
            if (parsed && (parsed.usdData || Array.isArray(parsed.currencies) || parsed.shopInfo)) {
              onUpdate(parsed);
            }
          }
        } catch (err) {
          console.warn('Failed to parse SSE payload:', err);
        }
      };

      eventSource.onerror = () => {
        consecutiveErrors++;
        eventSource?.close();
        eventSource = null;

        onConnectionChange?.('reconnecting');

        // Check health before declaring offline
        checkServerStatus().then((status) => {
          if (status.connected) {
            consecutiveErrors = 0;
            onConnectionChange?.('connected');
          } else if (consecutiveErrors >= 2) {
            onConnectionChange?.('offline');
          }
        });

        if (!isClosed) {
          reconnectTimeout = setTimeout(connect, 3000);
        }
      };
    } catch (err) {
      consecutiveErrors++;
      onConnectionChange?.('reconnecting');
      if (!isClosed) {
        reconnectTimeout = setTimeout(connect, 3000);
      }
    }
  };

  connect();

  return () => {
    isClosed = true;
    if (reconnectTimeout) clearTimeout(reconnectTimeout);
    if (eventSource) {
      eventSource.close();
      eventSource = null;
    }
  };
}

/**
 * Propagate typography and appearance settings to all companies / branches.
 */
export async function applySettingsToAllBranches(shopInfo: ShopInfo): Promise<{ success: boolean; error?: string }> {
  try {
    const url = buildApiUrl('/api/branches/apply-settings-all');
    const res = await safeFetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      },
      body: JSON.stringify({ shopInfo })
    });

    if (res.ok) {
      const data = await res.json().catch(() => ({ success: true }));
      return { success: true };
    }

    const errData = await res.json().catch(() => null);
    return { success: false, error: errData?.error || 'فشل تطبيق الإعدادات على جميع الشركات' };
  } catch (err: any) {
    console.error('Error applying settings to all branches:', err);
    return { success: false, error: err?.message || 'خطأ في الاتصال بالسيرفر' };
  }
}
