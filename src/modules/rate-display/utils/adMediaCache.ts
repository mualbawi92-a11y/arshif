import { CommercialAdItem } from '../types';
import { getActiveApiBaseUrl, safeFetch } from './api';

const CACHE_NAME = 'ataa-ad-media-v1';
const MAX_CACHED_BLOB_BYTES = 80 * 1024 * 1024; // 80 MB safe RAM/cache cap for TV devices
const MAX_MEMORY_ENTRIES = 12;

const memoryBlobUrls = new Map<string, string>();
const inFlightRequests = new Map<string, Promise<string | null>>();

export function resolveAdMediaUrl(rawUrl: string): string {
  const raw = (rawUrl || '').trim();
  if (!raw) return '';
  if (raw.startsWith('data:') || raw.startsWith('blob:')) return raw;
  if (raw.startsWith('/')) {
    const base = getActiveApiBaseUrl();
    return base ? `${base}${raw}` : raw;
  }
  return raw;
}

function inferMimeType(url: string, headerCt: string | null, mediaType: 'video' | 'image'): string {
  const ct = (headerCt || '').split(';')[0].trim().toLowerCase();
  if (ct && ct !== 'application/octet-stream' && ct !== 'binary/octet-stream' && !ct.includes('text/html')) {
    return ct;
  }
  const cleanPath = url.split('?')[0].split('#')[0].toLowerCase();
  if (cleanPath.endsWith('.mp4') || cleanPath.endsWith('.m4v')) return 'video/mp4';
  if (cleanPath.endsWith('.webm')) return 'video/webm';
  if (cleanPath.endsWith('.mov')) return 'video/quicktime';
  if (cleanPath.endsWith('.mkv')) return 'video/x-matroska';
  if (cleanPath.endsWith('.png')) return 'image/png';
  if (cleanPath.endsWith('.webp')) return 'image/webp';
  if (cleanPath.endsWith('.gif')) return 'image/gif';
  if (cleanPath.endsWith('.jpg') || cleanPath.endsWith('.jpeg')) return 'image/jpeg';
  return mediaType === 'video' ? 'video/mp4' : 'image/jpeg';
}

export function getCachedMediaUrlSync(resolvedUrl: string): string | null {
  if (!resolvedUrl) return null;
  if (resolvedUrl.startsWith('blob:') || resolvedUrl.startsWith('data:')) return resolvedUrl;
  return memoryBlobUrls.get(resolvedUrl) || null;
}

function setMemoryBlobUrl(resolvedUrl: string, blobUrl: string): void {
  if (memoryBlobUrls.has(resolvedUrl)) {
    const existing = memoryBlobUrls.get(resolvedUrl);
    if (existing === blobUrl) return;
  }
  if (memoryBlobUrls.size >= MAX_MEMORY_ENTRIES) {
    const oldestKey = memoryBlobUrls.keys().next().value;
    if (oldestKey) {
      const oldestUrl = memoryBlobUrls.get(oldestKey);
      memoryBlobUrls.delete(oldestKey);
      if (oldestUrl && oldestUrl.startsWith('blob:')) {
        try { URL.revokeObjectURL(oldestUrl); } catch {}
      }
    }
  }
  memoryBlobUrls.set(resolvedUrl, blobUrl);
}

export async function ensureCachedMediaUrl(
  resolvedUrl: string,
  mediaType: 'video' | 'image'
): Promise<string | null> {
  if (!resolvedUrl || typeof window === 'undefined') return null;
  if (resolvedUrl.startsWith('blob:') || resolvedUrl.startsWith('data:')) return resolvedUrl;

  const existing = memoryBlobUrls.get(resolvedUrl);
  if (existing) return existing;

  const pending = inFlightRequests.get(resolvedUrl);
  if (pending) return pending;

  const task = (async (): Promise<string | null> => {
    try {
      // 1. Check CacheStorage first (instant local disk hit across TV reloads)
      if (typeof caches !== 'undefined') {
        try {
          const cache = await caches.open(CACHE_NAME);
          const cachedRes = await cache.match(resolvedUrl);
          if (cachedRes && cachedRes.ok) {
            const rawBlob = await cachedRes.blob();
            const ct = (cachedRes.headers.get('content-type') || '').toLowerCase();
            if (rawBlob.size >= 256 && rawBlob.size <= MAX_CACHED_BLOB_BYTES && !ct.includes('text/html')) {
              const mime = inferMimeType(resolvedUrl, ct, mediaType);
              const typedBlob = rawBlob.type === mime ? rawBlob : new Blob([rawBlob], { type: mime });
              const blobUrl = URL.createObjectURL(typedBlob);
              setMemoryBlobUrl(resolvedUrl, blobUrl);
              return blobUrl;
            }
          }
        } catch {}
      }

      // 2. Download media over WebView/Browser network stack (inherits WebView SSL trust & proxy rules)
      const controller = new AbortController();
      const timeoutId = setTimeout(() => {
        try { controller.abort('timeout'); } catch { controller.abort(); }
      }, 45000);

      let res: Response;
      try {
        res = await safeFetch(resolvedUrl, {
          method: 'GET',
          signal: controller.signal,
          cache: 'default',
        });
      } finally {
        clearTimeout(timeoutId);
      }

      if (!res.ok) return null;

      const contentType = (res.headers.get('content-type') || '').toLowerCase();
      if (contentType.includes('text/html')) {
        return null;
      }

      const contentLengthHeader = res.headers.get('content-length');
      if (contentLengthHeader) {
        const declaredSize = parseInt(contentLengthHeader, 10);
        if (!isNaN(declaredSize) && declaredSize > MAX_CACHED_BLOB_BYTES) {
          return null;
        }
      }

      const rawBlob = await res.blob();
      if (rawBlob.size < 256 || rawBlob.size > MAX_CACHED_BLOB_BYTES) {
        return null;
      }

      const mime = inferMimeType(resolvedUrl, contentType, mediaType);
      const typedBlob = rawBlob.type === mime ? rawBlob : new Blob([rawBlob], { type: mime });

      // Persist in CacheStorage for instant offline/relaunch playback on TV
      if (typeof caches !== 'undefined') {
        try {
          const cache = await caches.open(CACHE_NAME);
          await cache.put(
            resolvedUrl,
            new Response(typedBlob, {
              status: 200,
              headers: { 'Content-Type': mime },
            })
          );
        } catch {}
      }

      const blobUrl = URL.createObjectURL(typedBlob);
      setMemoryBlobUrl(resolvedUrl, blobUrl);
      return blobUrl;
    } catch {
      return null;
    } finally {
      inFlightRequests.delete(resolvedUrl);
    }
  })();

  inFlightRequests.set(resolvedUrl, task);
  return task;
}

let activePreloadSeq = 0;

export function preloadCommercialAds(ads: CommercialAdItem[] | undefined): void {
  if (!Array.isArray(ads) || ads.length === 0 || typeof window === 'undefined') return;
  const enabledAds = ads.filter((a) => a && a.enabled && a.url && a.url.trim().length > 0);
  if (enabledAds.length === 0) return;

  const seq = ++activePreloadSeq;

  // Prioritize video ads first since they benefit most from local Blob pre-buffering
  const ordered = [
    ...enabledAds.filter((a) => a.type === 'video'),
    ...enabledAds.filter((a) => a.type !== 'video'),
  ];

  (async () => {
    for (const ad of ordered) {
      if (seq !== activePreloadSeq) return;
      const resolved = resolveAdMediaUrl(ad.url);
      if (!resolved) continue;
      if (!getCachedMediaUrlSync(resolved)) {
        await ensureCachedMediaUrl(resolved, ad.type);
      }
    }
  })();
}
