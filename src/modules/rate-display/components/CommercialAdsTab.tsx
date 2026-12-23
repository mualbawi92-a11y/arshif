import React, { useState, useRef } from 'react';
import { 
  Tv, 
  Plus, 
  Trash2, 
  Play, 
  Film, 
  Image as ImageIcon, 
  Clock, 
  Eye, 
  CheckCircle2, 
  Sliders, 
  Maximize2,
  Upload,
  Link2,
  Save,
  Check
} from 'lucide-react';
import { ShopInfo, CommercialAdItem, CommercialAdsConfig } from '../types';
import { buildApiUrl, getCustomBackendUrl, setCustomBackendUrl } from '../utils/api';

interface CommercialAdsTabProps {
  shopInfo: ShopInfo;
  setShopInfo: React.Dispatch<React.SetStateAction<ShopInfo>>;
  onSaveSuccess: (msg?: string, override?: any) => Promise<any> | void;
  addHistoryLog: (title: string, detail: string) => void;
  onPreviewAd?: (ad: CommercialAdItem) => void;
  savedCounter?: number;
}

export const CommercialAdsTab: React.FC<CommercialAdsTabProps> = ({
  shopInfo,
  setShopInfo,
  onSaveSuccess,
  addHistoryLog,
  onPreviewAd,
  savedCounter,
}) => {
  const currentConfig: CommercialAdsConfig = shopInfo.adsConfig || {
    enabled: false,
    intervalMinutes: 10,
    intervalSeconds: 600,
    playOrder: 'sequential',
    startAfterSaveDelaySeconds: -1,
    ads: [],
  };

  const [localConfig, setLocalConfig] = useState<CommercialAdsConfig>(currentConfig);
  const [isAddingModalOpen, setIsAddingModalOpen] = useState(false);
  const [saveSuccessNotice, setSaveSuccessNotice] = useState(false);
  const [serverFiles, setServerFiles] = useState<Array<{ filename: string; url: string; size: number; type: 'video' | 'image' }>>([]);
  const [isLoadingServerFiles, setIsLoadingServerFiles] = useState(false);

  // New Ad Form State
  const [newTitle, setNewTitle] = useState('');
  const [newType, setNewType] = useState<'image' | 'video'>('image');
  const [newUrl, setNewUrl] = useState('');
  const [newDuration, setNewDuration] = useState<number>(15);
  const [newFitMode, setNewFitMode] = useState<'cover' | 'contain'>('cover');
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadProgressMsg, setUploadProgressMsg] = useState<string | null>(null);
  const [uploadPercent, setUploadPercent] = useState<number | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [activeRemoteBackend, setActiveRemoteBackend] = useState<string | null>(() => getCustomBackendUrl());
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const shopInfoRef = useRef<ShopInfo>(shopInfo);
  const localConfigRef = useRef<CommercialAdsConfig>(localConfig);
  const isDirtyRef = useRef<boolean>(false);

  React.useEffect(() => { shopInfoRef.current = shopInfo; }, [shopInfo]);
  React.useEffect(() => { localConfigRef.current = localConfig; }, [localConfig]);
  React.useEffect(() => {
    if (savedCounter && savedCounter > 0) {
      isDirtyRef.current = false;
    }
  }, [savedCounter]);

  // Load server files from /api/ad-media-files
  const fetchServerFiles = async () => {
    try {
      setIsLoadingServerFiles(true);
      const res = await fetch(buildApiUrl('/api/ad-media-files'));
      if (res.ok) {
        const json = await res.json();
        if (json.success && Array.isArray(json.files)) {
          setServerFiles(json.files);
        }
      }
    } catch (e) {
      console.warn('[CommercialAdsTab] Failed to fetch server ad media:', e);
    } finally {
      setIsLoadingServerFiles(false);
    }
  };

  React.useEffect(() => {
    fetchServerFiles();
  }, []);

  // Sync when prop updates externally only if user isn't editing locally
  React.useEffect(() => {
    if (shopInfo.adsConfig && !isDirtyRef.current) {
      localConfigRef.current = shopInfo.adsConfig;
      setLocalConfig(shopInfo.adsConfig);
    }
  }, [shopInfo.adsConfig]);

  const updateConfig = (updater: (prev: CommercialAdsConfig) => CommercialAdsConfig) => {
    isDirtyRef.current = true;
    const next = updater(localConfigRef.current);
    localConfigRef.current = next;
    setLocalConfig(next);
    const nextShop: ShopInfo = {
      ...shopInfoRef.current,
      adsConfig: next,
    };
    shopInfoRef.current = nextShop;
    setShopInfo(prev => ({ ...prev, adsConfig: next }));
  };

  const handleSaveAll = async () => {
    isDirtyRef.current = true;
    const stampedConfig: CommercialAdsConfig = {
      ...localConfigRef.current,
      adsUpdatedAt: Date.now(),
    };
    localConfigRef.current = stampedConfig;
    setLocalConfig(stampedConfig);
    const nextShop: ShopInfo = {
      ...shopInfoRef.current,
      adsConfig: stampedConfig,
    };
    shopInfoRef.current = nextShop;
    setShopInfo(nextShop);
    try {
      const res = await onSaveSuccess('تم حفظ إعدادات الإعلانات وتطبيقها بنجاح ✅', { shopInfo: nextShop });
      if (res !== false) {
        isDirtyRef.current = false;
        addHistoryLog(
          'تحديث إعدادات الإعلانات (APK TV)',
          `الحالة: ${stampedConfig.enabled ? 'مفعل' : 'معطل'} • الفاصل: ${stampedConfig.intervalMinutes} د • عدد الإعلانات: ${stampedConfig.ads.length}`
        );
        setSaveSuccessNotice(true);
        setTimeout(() => setSaveSuccessNotice(false), 2500);
      }
    } catch (err) {
      console.error('[CommercialAdsTab] Save failed:', err);
    }
  };

  const blobToDataUrl = (blob: Blob): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('حدث خطأ أثناء قراءة الملف من الجهاز'));
      reader.readAsDataURL(blob);
    });

  // Pure-TS uncompressed STORE ZIP builder for zero-restart compatibility bridge with older server processes
  const createStoreZipBlob = async (entries: Array<{ name: string; blob: Blob }>): Promise<Blob> => {
    const crcTable = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) {
        c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      }
      crcTable[n] = c >>> 0;
    }

    const computeCrc32 = (bytes: Uint8Array): number => {
      let crc = 0xffffffff;
      for (let i = 0; i < bytes.length; i++) {
        crc = crcTable[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
      }
      return (crc ^ 0xffffffff) >>> 0;
    };

    const encoder = new TextEncoder();
    const parts: BlobPart[] = [];
    const centralDirs: Uint8Array[] = [];
    let offset = 0;

    for (const entry of entries) {
      const nameBytes = encoder.encode(entry.name.replace(/\\/g, '/'));
      const rawBytes = new Uint8Array(await entry.blob.arrayBuffer());
      const crc = computeCrc32(rawBytes);
      const size = rawBytes.length >>> 0;

      const localHeader = new Uint8Array(30 + nameBytes.length);
      const lhView = new DataView(localHeader.buffer);
      lhView.setUint32(0, 0x04034b50, true); // Local file header signature
      lhView.setUint16(4, 20, true);         // Version needed (2.0)
      lhView.setUint16(6, 0x0800, true);     // UTF-8 filename flag
      lhView.setUint16(8, 0, true);          // Compression method: 0 = STORE
      lhView.setUint16(10, 0, true);         // Mod time
      lhView.setUint16(12, 0x5421, true);    // Mod date
      lhView.setUint32(14, crc, true);       // CRC-32
      lhView.setUint32(18, size, true);      // Compressed size
      lhView.setUint32(22, size, true);      // Uncompressed size
      lhView.setUint16(26, nameBytes.length, true);
      lhView.setUint16(28, 0, true);         // Extra field length
      localHeader.set(nameBytes, 30);

      parts.push(localHeader.slice(), entry.blob);

      const cdHeader = new Uint8Array(46 + nameBytes.length);
      const cdView = new DataView(cdHeader.buffer);
      cdView.setUint32(0, 0x02014b50, true); // Central directory signature
      cdView.setUint16(4, 20, true);         // Version made by
      cdView.setUint16(6, 20, true);         // Version needed
      cdView.setUint16(8, 0x0800, true);     // UTF-8 flag
      cdView.setUint16(10, 0, true);         // STORE
      cdView.setUint16(12, 0, true);         // Mod time
      cdView.setUint16(14, 0x5421, true);    // Mod date
      cdView.setUint32(16, crc, true);       // CRC-32
      cdView.setUint32(20, size, true);      // Compressed size
      cdView.setUint32(24, size, true);      // Uncompressed size
      cdView.setUint16(28, nameBytes.length, true);
      cdView.setUint16(30, 0, true);
      cdView.setUint16(32, 0, true);
      cdView.setUint16(34, 0, true);
      cdView.setUint16(36, 0, true);
      cdView.setUint32(38, 0, true);
      cdView.setUint32(42, offset >>> 0, true); // Relative offset of local header
      cdHeader.set(nameBytes, 46);
      centralDirs.push(cdHeader);

      offset += localHeader.length + size;
    }

    let cdSize = 0;
    for (const cd of centralDirs) {
      parts.push(cd.slice());
      cdSize += cd.length;
    }

    const eocd = new Uint8Array(22);
    const eocdView = new DataView(eocd.buffer);
    eocdView.setUint32(0, 0x06054b50, true); // EOCD signature
    eocdView.setUint16(4, 0, true);
    eocdView.setUint16(6, 0, true);
    eocdView.setUint16(8, entries.length, true);
    eocdView.setUint16(10, entries.length, true);
    eocdView.setUint32(12, cdSize >>> 0, true);
    eocdView.setUint32(16, offset >>> 0, true);
    eocdView.setUint16(20, 0, true);
    parts.push(eocd.slice());

    return new Blob(parts, { type: 'application/zip' });
  };

  const parseResponseSafely = async (res: Response): Promise<{ json: any; rawText: string }> => {
    const rawText = await res.text().catch(() => '');
    let json: any = null;
    try {
      json = JSON.parse(rawText);
    } catch {}
    return { json, rawText };
  };

  const diagnoseUnexpectedResponse = (
    status: number,
    json: any,
    rawText: string,
    targetHost: string
  ): string => {
    if (json && typeof json.error === 'string' && json.error.trim()) {
      return json.error.trim();
    }
    const trimmed = (rawText || '').trim();
    if (/^\s*<!doctype|^\s*<html/i.test(trimmed)) {
      return `السيرفر أو البروكسي (${targetHost}) أعاد صفحة HTML بدل استجابة الرفع [HTTP ${status}] — تحقق من إعدادات IIS أو تسجيل الدخول`;
    }
    if (
      json &&
      (json.state ||
        json.version !== undefined ||
        json.currencies ||
        json.shopInfo ||
        (json.success === true && !json.url && !json.completed && json.message))
    ) {
      return `السيرفر (${targetHost}) يعمل بنسخة قديمة بالذاكرة (ردّ بحفظ الحالة بدل حفظ الفيديو) [HTTP ${status}] — أعد تشغيل السيرفر (Node) ثم حاول مجدداً`;
    }
    return `HTTP ${status}${trimmed ? ` (${trimmed.slice(0, 90)})` : ''}`;
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const currentRemoteBackend = getCustomBackendUrl();
    setActiveRemoteBackend(currentRemoteBackend);
    const targetHostLabel = currentRemoteBackend || (typeof window !== 'undefined' ? window.location.host : 'localhost');

    setUploadError(null);
    setUploadPercent(0);
    setUploadProgressMsg('جاري تجهيز الملف ورفعه إلى السيرفر...');
    setIsUploading(true);

    const lowerName = file.name.toLowerCase();
    const isVideoFile =
      file.type.startsWith('video/') ||
      lowerName.endsWith('.mp4') ||
      lowerName.endsWith('.webm') ||
      lowerName.endsWith('.mov') ||
      lowerName.endsWith('.m4v') ||
      lowerName.endsWith('.mkv');
    const isImageFile =
      file.type.startsWith('image/') ||
      lowerName.endsWith('.jpg') ||
      lowerName.endsWith('.jpeg') ||
      lowerName.endsWith('.png') ||
      lowerName.endsWith('.webp') ||
      lowerName.endsWith('.gif');

    if (!isVideoFile && !isImageFile) {
      setUploadError('يرجى اختيار ملف صورة (JPG, PNG, WebP) أو فيديو (MP4, WebM, MOV)');
      setIsUploading(false);
      setUploadPercent(null);
      setUploadProgressMsg(null);
      return;
    }

    // Auto-detect type
    const mediaType: 'video' | 'image' = isVideoFile ? 'video' : 'image';
    setNewType(mediaType);

    if (!newTitle) {
      const nameWithoutExt = file.name.substring(0, file.name.lastIndexOf('.')) || file.name;
      setNewTitle(nameWithoutExt);
    }

    const totalMb = (file.size / (1024 * 1024)).toFixed(1);
    const CHUNK_SIZE = 1 * 1024 * 1024; // 1MB chunks — passes cleanly through IIS, Cloudflare & any proxy
    let lastDetailedError = '';
    let serverIsLegacyHandlePostState = false;

    const isLegacyStateResponse = (json: any): boolean =>
      Boolean(
        json &&
          (json.state ||
            json.version !== undefined ||
            json.currencies ||
            json.shopInfo ||
            (json.success === true && !json.url && !json.completed && json.message))
      );

    const isValidChunkResponse = (json: any): boolean =>
      Boolean(
        json &&
          json.success === true &&
          ((json.completed === true && typeof json.url === 'string' && json.url.length > 0) ||
            (json.completed === false && typeof json.chunkIndex === 'number'))
      );

    // 1. Dual-mode (binary + JSON Base64) chunked upload for all videos or files > 1MB
    if (isVideoFile || file.size > CHUNK_SIZE) {
      const totalChunks = Math.max(1, Math.ceil(file.size / CHUNK_SIZE));
      const uploadId = `ad_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
      let chunkEndpointSupported = true;
      let preferJsonChunk = false;
      let chunkStepSucceeded = false;

      for (let chunkIndex = 0; chunkIndex < totalChunks; chunkIndex++) {
        const start = chunkIndex * CHUNK_SIZE;
        const end = Math.min(file.size, start + CHUNK_SIZE);
        const chunkBlob = file.slice(start, end);
        const chunkUrl = buildApiUrl('/api/upload-ad-media-chunk', {
          uploadId,
          chunkIndex,
          totalChunks,
          filename: file.name,
        });

        let validChunkJson: any = null;

        for (let attempt = 0; attempt < 3; attempt++) {
          // Try raw octet-stream first unless proxy already rejected binary chunks
          if (!preferJsonChunk) {
            try {
              const binRes = await fetch(chunkUrl, {
                method: 'POST',
                headers: { 'Content-Type': 'application/octet-stream' },
                body: chunkBlob,
              });

              if (binRes.status === 404) {
                chunkEndpointSupported = false;
                break;
              }

              const { json: binJson, rawText: binRaw } = await parseResponseSafely(binRes);
              if (binRes.ok && !isValidChunkResponse(binJson)) {
                lastDetailedError = diagnoseUnexpectedResponse(binRes.status, binJson, binRaw, targetHostLabel);
                if (isLegacyStateResponse(binJson)) {
                  serverIsLegacyHandlePostState = true;
                }
                chunkEndpointSupported = false;
                break;
              }

              if (binRes.ok && isValidChunkResponse(binJson)) {
                validChunkJson = binJson;
                break;
              }

              lastDetailedError = diagnoseUnexpectedResponse(binRes.status, binJson, binRaw, targetHostLabel);
              // Switch to JSON Base64 chunk mode if proxy/server stripped or rejected binary body
              preferJsonChunk = true;
            } catch (binErr: any) {
              lastDetailedError = binErr?.message || 'Network error';
              preferJsonChunk = true;
            }
          }

          if (!chunkEndpointSupported) break;

          // JSON Base64 chunk mode (passes even through strict proxies/firewalls that block raw octet-stream)
          if (preferJsonChunk) {
            try {
              const b64Chunk = await blobToDataUrl(chunkBlob);
              const jsonRes = await fetch(chunkUrl, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  uploadId,
                  chunkIndex,
                  totalChunks,
                  filename: file.name,
                  data: b64Chunk,
                }),
              });

              if (jsonRes.status === 404) {
                chunkEndpointSupported = false;
                break;
              }

              const { json: parsed, rawText: jsonRaw } = await parseResponseSafely(jsonRes);
              if (jsonRes.ok && !isValidChunkResponse(parsed)) {
                lastDetailedError = diagnoseUnexpectedResponse(jsonRes.status, parsed, jsonRaw, targetHostLabel);
                chunkEndpointSupported = false;
                break;
              }

              if (jsonRes.ok && isValidChunkResponse(parsed)) {
                validChunkJson = parsed;
                break;
              }

              lastDetailedError = diagnoseUnexpectedResponse(jsonRes.status, parsed, jsonRaw, targetHostLabel);
            } catch (jsonErr: any) {
              lastDetailedError = jsonErr?.message || 'Network error';
            }
          }
        }

        if (!chunkEndpointSupported) {
          break;
        }

        if (!validChunkJson) {
          chunkStepSucceeded = false;
          break;
        }

        chunkStepSucceeded = true;
        const uploadedMb = (end / (1024 * 1024)).toFixed(1);
        const pct = Math.min(100, Math.round(((chunkIndex + 1) / totalChunks) * 100));
        setUploadPercent(pct);
        setUploadProgressMsg(
          `جاري رفع ${isVideoFile ? 'الفيديو عالي الدقة HD' : 'الملف'}... ${pct}% (${uploadedMb} / ${totalMb} MB)`
        );

        if (validChunkJson.completed && validChunkJson.url) {
          setNewUrl(validChunkJson.url);
          setUploadPercent(100);
          setUploadProgressMsg(`تم رفع وحفظ الملف (${totalMb} MB) في السيرفر بنجاح ✅ يمكنك الآن حفظه بالقائمة!`);
          setIsUploading(false);
          fetchServerFiles();
          return;
        }
      }

      if (chunkEndpointSupported && chunkStepSucceeded) {
        setUploadError(
          `لم تكتمل عملية رفع الملف${lastDetailedError ? ` (${lastDetailedError})` : ''}. يرجى المحاولة مرة أخرى.`
        );
        setUploadProgressMsg(null);
        setUploadPercent(null);
        setIsUploading(false);
        return;
      }
      if (!chunkStepSucceeded && file.size > 25 * 1024 * 1024 && chunkEndpointSupported) {
        setUploadError(
          `فشل رفع الفيديو (${totalMb} MB) إلى السيرفر${lastDetailedError ? `: ${lastDetailedError}` : ''}. تأكد من الاتصال وحاول مجدداً.`
        );
        setUploadProgressMsg(null);
        setUploadPercent(null);
        setIsUploading(false);
        return;
      }
    }

    // 2. Direct single binary upload with XHR progress via query parameter (skip if legacy RAM server detected)
    if (!serverIsLegacyHandlePostState) {
      try {
        setUploadProgressMsg(`جاري رفع الملف (${totalMb} MB) إلى السيرفر...`);
        const singleUrl = buildApiUrl('/api/upload-ad-media', { filename: file.name });
        const xhrResult = await new Promise<{ ok: boolean; status: number; json: any; rawText: string }>((resolve, reject) => {
          const xhr = new XMLHttpRequest();
          xhr.open('POST', singleUrl, true);
          xhr.setRequestHeader('Content-Type', 'application/octet-stream');
          xhr.upload.onprogress = (ev) => {
            if (ev.lengthComputable && ev.total > 0) {
              const pct = Math.min(99, Math.round((ev.loaded / ev.total) * 100));
              const loadedMb = (ev.loaded / (1024 * 1024)).toFixed(1);
              setUploadPercent(pct);
              setUploadProgressMsg(`جاري رفع الملف للسيرفر... ${pct}% (${loadedMb} / ${totalMb} MB)`);
            }
          };
          xhr.onload = () => {
            const rawText = xhr.responseText || '';
            let parsed: any = null;
            try { parsed = JSON.parse(rawText); } catch {}
            resolve({ ok: xhr.status >= 200 && xhr.status < 300, status: xhr.status, json: parsed, rawText });
          };
          xhr.onerror = () => reject(new Error('تعذر الاتصال بالسيرفر أثناء رفع الملف'));
          xhr.send(file);
        });

        if (xhrResult.ok && xhrResult.json?.success && xhrResult.json?.url) {
          setNewUrl(xhrResult.json.url);
          setUploadPercent(100);
          setUploadProgressMsg(`تم رفع وحفظ الملف (${totalMb} MB) في السيرفر بنجاح ✅ يمكنك الآن حفظه بالقائمة!`);
          setIsUploading(false);
          fetchServerFiles();
          return;
        }

        if (isLegacyStateResponse(xhrResult.json)) {
          serverIsLegacyHandlePostState = true;
        }
        lastDetailedError = diagnoseUnexpectedResponse(xhrResult.status, xhrResult.json, xhrResult.rawText, targetHostLabel);
        if (xhrResult.status === 413 && file.size > 25 * 1024 * 1024) {
          setUploadError(`حجم الفيديو (${totalMb} MB) تجاوز حد الطلب الواحد في السيرفر الحالي. يرجى تحديث وإعادة تشغيل السيرفر لتفعيل الرفع المجزأ للـ 1080p HD.`);
          setUploadProgressMsg(null);
          setUploadPercent(null);
          setIsUploading(false);
          return;
        }
      } catch (streamErr: any) {
        lastDetailedError = streamErr?.message || lastDetailedError || 'Network error';
        console.warn('[Upload] Direct binary stream upload failed:', streamErr);
      }
    }

    // 3. Base64 JSON upload fallback to /api/upload-ad-media (skip if legacy RAM server detected)
    if (!serverIsLegacyHandlePostState && file.size <= 25 * 1024 * 1024) {
      try {
        setUploadProgressMsg(`جاري رفع الملف (${totalMb} MB) بصيغة JSON الآمنة إلى السيرفر...`);
        const dataUrl = await blobToDataUrl(file);
        const uploadRes = await fetch(buildApiUrl('/api/upload-ad-media'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            filename: file.name,
            type: mediaType,
            data: dataUrl,
          }),
        });

        const { json, rawText } = await parseResponseSafely(uploadRes);
        if (uploadRes.ok && json?.success && json?.url) {
          setNewUrl(json.url);
          setUploadPercent(100);
          setUploadProgressMsg(`تم رفع وحفظ الملف (${totalMb} MB) في السيرفر بنجاح ✅ يمكنك الآن حفظه بالقائمة!`);
          setIsUploading(false);
          fetchServerFiles();
          return;
        }

        lastDetailedError = diagnoseUnexpectedResponse(uploadRes.status, json, rawText, targetHostLabel);

        // Only allow in-state Data URL for tiny images <= 1.5MB (NEVER for videos or large files)
        if (!isVideoFile && file.size <= 1.5 * 1024 * 1024) {
          setNewUrl(dataUrl);
          setUploadPercent(100);
          setUploadProgressMsg('تم تجهيز الصورة محلياً بنجاح ✅');
          setIsUploading(false);
          return;
        }
      } catch (uploadErr: any) {
        lastDetailedError = uploadErr?.message || lastDetailedError;
        console.warn('[Upload] Base64 JSON server upload failed:', uploadErr);
      }
    }

    // 4. Legacy Un-Restarted Server Compatibility Bridge via /api/system/upload-chunk (or /api/system/update)
    // Even if the running Windows Node.js process hasn't restarted yet after an update, its built-in
    // chunked ZIP extractor writes both dist/uploads/ads/* and public/uploads/ads/* cleanly without restarting.
    try {
      const extMatch = lowerName.match(/\.(mp4|webm|mov|m4v|mkv|jpg|jpeg|png|webp|gif)$/);
      const safeExt = extMatch ? extMatch[0] : (isVideoFile ? '.mp4' : '.jpg');
      const uniqueName = `ad_${Date.now()}_${Math.random().toString(36).substring(2, 7)}${safeExt}`;
      const candidateUrl = `/uploads/ads/${uniqueName}`;

      setUploadPercent(5);
      setUploadProgressMsg(`جاري تفعيل الرفع المتوافق (${totalMb} MB) ليعمل مباشرة دون الحاجة لإعادة تشغيل السيرفر...`);

      // Including both dist/ and public/ prevents commonPrefix folder stripping in executeSystemUpdate
      const zipBlob = await createStoreZipBlob([
        { name: `dist/uploads/ads/${uniqueName}`, blob: file },
        { name: `public/uploads/ads/${uniqueName}`, blob: file },
      ]);

      const zipTotalChunks = Math.max(1, Math.ceil(zipBlob.size / CHUNK_SIZE));
      const zipUploadId = `adzip_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
      let bridgeExtracted = false;
      let chunkBridgeAvailable = true;

      for (let chunkIndex = 0; chunkIndex < zipTotalChunks; chunkIndex++) {
        const start = chunkIndex * CHUNK_SIZE;
        const end = Math.min(zipBlob.size, start + CHUNK_SIZE);
        const chunkSlice = zipBlob.slice(start, end);
        let chunkJson: any = null;

        for (let attempt = 0; attempt < 3; attempt++) {
          try {
            const cRes = await fetch(buildApiUrl('/api/system/upload-chunk'), {
              method: 'POST',
              headers: {
                'Content-Type': 'application/octet-stream',
                'x-upload-id': zipUploadId,
                'x-chunk-index': String(chunkIndex),
                'x-total-chunks': String(zipTotalChunks),
                'x-filename': encodeURIComponent('ad_media.zip'),
                'x-update-type': 'zip',
              },
              body: chunkSlice,
            });

            if (cRes.status === 404) {
              chunkBridgeAvailable = false;
              break;
            }

            const { json, rawText } = await parseResponseSafely(cRes);
            if (cRes.ok && json?.success === true) {
              chunkJson = json;
              break;
            }
            lastDetailedError = diagnoseUnexpectedResponse(cRes.status, json, rawText, targetHostLabel);
          } catch (cErr: any) {
            lastDetailedError = cErr?.message || lastDetailedError;
          }
        }

        if (!chunkBridgeAvailable || !chunkJson) {
          bridgeExtracted = false;
          break;
        }

        const pct = Math.min(98, Math.round(((chunkIndex + 1) / zipTotalChunks) * 98));
        setUploadPercent(pct);
        setUploadProgressMsg(`جاري نقل الفيديو عبر قناة النظام الآمنة... ${pct}%`);

        if (chunkIndex === zipTotalChunks - 1 && chunkJson.success === true) {
          bridgeExtracted = true;
        }
      }

      if (!bridgeExtracted && zipBlob.size <= 25 * 1024 * 1024) {
        try {
          const singleRes = await fetch(buildApiUrl('/api/system/update'), {
            method: 'POST',
            headers: {
              'Content-Type': 'application/octet-stream',
              'X-Filename': encodeURIComponent('ad_media.zip'),
              'X-Update-Type': 'zip',
            },
            body: zipBlob,
          });
          const { json, rawText } = await parseResponseSafely(singleRes);
          if (singleRes.ok && json?.success === true) {
            bridgeExtracted = true;
          } else {
            lastDetailedError = diagnoseUnexpectedResponse(singleRes.status, json, rawText, targetHostLabel);
          }
        } catch (sErr: any) {
          lastDetailedError = sErr?.message || lastDetailedError;
        }
      }

      if (bridgeExtracted) {
        // Verify static media route actually serves the uploaded file (not SPA HTML fallback)
        const mediaCheckUrl = buildApiUrl(candidateUrl);
        const verifyRes = await fetch(mediaCheckUrl, {
          method: 'GET',
          headers: { Range: 'bytes=0-15' },
          cache: 'no-store',
        });
        try { await verifyRes.body?.cancel(); } catch {}
        const verifyCt = (verifyRes.headers.get('content-type') || '').toLowerCase();
        if ((verifyRes.ok || verifyRes.status === 206) && !verifyCt.includes('text/html')) {
          setNewUrl(candidateUrl);
          setUploadPercent(100);
          setUploadProgressMsg(`تم رفع وحفظ الملف (${totalMb} MB) في السيرفر بنجاح ✅ يمكنك الآن حفظه بالقائمة!`);
          setIsUploading(false);
          fetchServerFiles();
          return;
        }
      }
    } catch (bridgeErr: any) {
      lastDetailedError = bridgeErr?.message || lastDetailedError;
      console.warn('[Upload] Legacy compatibility bridge failed:', bridgeErr);
    }

    setUploadError(
      `تعذر رفع ${isVideoFile ? 'الفيديو' : 'الملف'} (${totalMb} MB) إلى السيرفر${
        lastDetailedError ? ` — ${lastDetailedError}` : ''
      }`
    );
    setUploadProgressMsg(null);
    setUploadPercent(null);
    setIsUploading(false);
  };

  const handleQuickAddServerFile = async (sFile: { filename: string; url: string; size: number; type: 'video' | 'image' }) => {
    const currentCfg = localConfigRef.current;
    const existing = currentCfg.ads.find(a => a.url === sFile.url);
    if (existing) {
      setUploadError('هذا الملف مضاف بالفعل في قائمة الإعلانات!');
      return;
    }

    isDirtyRef.current = true;
    const title = sFile.type === 'video' ? 'إعلان فيديو شركة عطاء الغري' : 'إعلان صورة تجاري';
    const newAdItem: CommercialAdItem = {
      id: 'ad_' + Date.now(),
      title,
      type: sFile.type,
      url: sFile.url,
      durationSeconds: sFile.type === 'image' ? 15 : 0,
      fitMode: 'cover',
      enabled: true,
      createdAt: new Date().toLocaleDateString('ar-IQ'),
    };

    const nextAds = [...currentCfg.ads, newAdItem];
    const nextConfig: CommercialAdsConfig = {
      ...currentCfg,
      enabled: true,
      adsUpdatedAt: Date.now(),
      ads: nextAds,
    };
    localConfigRef.current = nextConfig;
    setLocalConfig(nextConfig);

    const nextShop: ShopInfo = {
      ...shopInfoRef.current,
      adsConfig: nextConfig,
    };
    shopInfoRef.current = nextShop;
    setShopInfo(nextShop);

    try {
      const res = await onSaveSuccess(`تمت إضافة ${newAdItem.title} وحفظه فورياً ✅`, { shopInfo: nextShop });
      if (res !== false) {
        isDirtyRef.current = false;
        addHistoryLog('إضافة إعلان من السيرفر', `تمت إضافة إعلان (${newAdItem.title}) من ملفات السيرفر المحفوظة`);
      }
    } catch (err) {
      console.error('[CommercialAdsTab] Quick add save failed:', err);
    }
  };

  const handleAddNewAd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUrl.trim()) {
      setUploadError('يرجى اختيار ملف أو إدخال رابط الإعلان');
      return;
    }

    isDirtyRef.current = true;
    const newAdItem: CommercialAdItem = {
      id: 'ad_' + Date.now(),
      title: newTitle.trim() || (newType === 'video' ? 'إعلان فيديو جديد' : 'إعلان صورة جديد'),
      type: newType,
      url: newUrl.trim(),
      durationSeconds: newType === 'image' ? (Number(newDuration) || 15) : 0,
      fitMode: newFitMode,
      enabled: true,
      createdAt: new Date().toLocaleDateString('ar-IQ'),
    };

    const currentCfg = localConfigRef.current;
    const nextAds = [...currentCfg.ads, newAdItem];
    const nextConfig: CommercialAdsConfig = {
      ...currentCfg,
      enabled: true, // Auto-enable ad system if an ad is added
      adsUpdatedAt: Date.now(),
      ads: nextAds,
    };
    localConfigRef.current = nextConfig;
    setLocalConfig(nextConfig);

    const nextShop: ShopInfo = {
      ...shopInfoRef.current,
      adsConfig: nextConfig,
    };
    shopInfoRef.current = nextShop;
    setShopInfo(nextShop);

    // Reset form & close modal immediately
    setNewTitle('');
    setNewUrl('');
    setNewDuration(15);
    setUploadError(null);
    setUploadProgressMsg(null);
    setIsAddingModalOpen(false);

    // Auto save to persistent storage and backend
    try {
      const res = await onSaveSuccess(`تمت إضافة ${newAdItem.title} وحفظه بنجاح ✅`, { shopInfo: nextShop });
      if (res !== false) {
        isDirtyRef.current = false;
        addHistoryLog('إضافة إعلان جديد', `تمت إضافة إعلان (${newAdItem.title}) بنوع ${newAdItem.type}`);
      }
    } catch (err) {
      console.error('[CommercialAdsTab] Add ad save failed:', err);
    }
    fetchServerFiles();
  };

  const handleDeleteAd = async (adId: string) => {
    const currentCfg = localConfigRef.current;
    const target = currentCfg.ads.find(a => a.id === adId);

    isDirtyRef.current = true;
    const nextAds = currentCfg.ads.filter(a => a.id !== adId);
    const nextConfig = {
      ...currentCfg,
      adsUpdatedAt: Date.now(),
      ads: nextAds,
    };
    localConfigRef.current = nextConfig;
    setLocalConfig(nextConfig);

    const nextShop: ShopInfo = {
      ...shopInfoRef.current,
      adsConfig: nextConfig,
    };
    shopInfoRef.current = nextShop;
    setShopInfo(nextShop);

    try {
      const res = await onSaveSuccess('تم حذف الإعلان بنجاح', { shopInfo: nextShop });
      if (res !== false) {
        isDirtyRef.current = false;
        addHistoryLog('حذف إعلان', `تم حذف إعلان ${target?.title || ''}`);
      }
    } catch (err) {
      console.error('[CommercialAdsTab] Delete ad save failed:', err);
    }
  };

  const handleToggleAd = async (adId: string) => {
    isDirtyRef.current = true;
    const currentCfg = localConfigRef.current;
    const nextAds = currentCfg.ads.map(ad => {
      if (ad.id === adId) {
        return { ...ad, enabled: !ad.enabled };
      }
      return ad;
    });

    const nextConfig = {
      ...currentCfg,
      adsUpdatedAt: Date.now(),
      ads: nextAds,
    };
    localConfigRef.current = nextConfig;
    setLocalConfig(nextConfig);

    const nextShop: ShopInfo = {
      ...shopInfoRef.current,
      adsConfig: nextConfig,
    };
    shopInfoRef.current = nextShop;
    setShopInfo(nextShop);

    try {
      const res = await onSaveSuccess(undefined, { shopInfo: nextShop });
      if (res !== false) {
        isDirtyRef.current = false;
      }
    } catch (err) {
      console.error('[CommercialAdsTab] Toggle ad save failed:', err);
    }
  };

  const handleUpdateAdDuration = async (adId: string, durationSec: number) => {
    isDirtyRef.current = true;
    const currentCfg = localConfigRef.current;
    const nextAds = currentCfg.ads.map(ad => {
      if (ad.id === adId) {
        return { ...ad, durationSeconds: Math.max(3, durationSec) };
      }
      return ad;
    });

    const nextConfig = {
      ...currentCfg,
      adsUpdatedAt: Date.now(),
      ads: nextAds,
    };
    localConfigRef.current = nextConfig;
    setLocalConfig(nextConfig);

    const nextShop: ShopInfo = {
      ...shopInfoRef.current,
      adsConfig: nextConfig,
    };
    shopInfoRef.current = nextShop;
    setShopInfo(nextShop);

    try {
      const res = await onSaveSuccess(undefined, { shopInfo: nextShop });
      if (res !== false) {
        isDirtyRef.current = false;
      }
    } catch (err) {
      console.error('[CommercialAdsTab] Duration save failed:', err);
    }
  };

  const handleUpdateAdFitMode = async (adId: string, fitMode: 'cover' | 'contain') => {
    isDirtyRef.current = true;
    const currentCfg = localConfigRef.current;
    const nextAds = currentCfg.ads.map(ad => {
      if (ad.id === adId) {
        return { ...ad, fitMode };
      }
      return ad;
    });

    const nextConfig = {
      ...currentCfg,
      adsUpdatedAt: Date.now(),
      ads: nextAds,
    };
    localConfigRef.current = nextConfig;
    setLocalConfig(nextConfig);

    const nextShop: ShopInfo = {
      ...shopInfoRef.current,
      adsConfig: nextConfig,
    };
    shopInfoRef.current = nextShop;
    setShopInfo(nextShop);

    try {
      const res = await onSaveSuccess(undefined, { shopInfo: nextShop });
      if (res !== false) {
        isDirtyRef.current = false;
      }
    } catch (err) {
      console.error('[CommercialAdsTab] Fit mode save failed:', err);
    }
  };

  const currentIntervalMin = Math.max(1, localConfig.intervalMinutes || 10);
  const presetIntervals = [1, 3, 5, 10, 15, 20, 30, 45, 60];
  const isPresetInterval = presetIntervals.includes(currentIntervalMin);
  const startDelaySec = localConfig.startAfterSaveDelaySeconds ?? -1;

  return (
    <div className="space-y-5 animate-in fade-in duration-200">
      {/* 1. Compact Header & Timing Settings Card (Clean, Zero Clutter) */}
      <div className="bg-white rounded-3xl p-4 sm:p-5 border border-slate-200/80 shadow-xs space-y-4">
        {/* Top Bar: Title + Toggle + Preview + Save */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#13212a] text-[#2ee6d5] border border-[#00d2be]/50 flex items-center justify-center shrink-0">
              <Tv className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-black text-slate-900">إعلانات شاشة التلفزيون (APK)</h2>
              <p className="text-[11px] text-slate-500">تعمل على تطبيق التلفزيون فقط بملء الشاشة</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Master Enable Switch */}
            <label className="flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer select-none">
              <span className="text-xs font-bold text-slate-700">
                {localConfig.enabled ? 'مفعل' : 'معطل'}
              </span>
              <div className="relative inline-flex items-center">
                <input
                  type="checkbox"
                  className="sr-only peer"
                  checked={localConfig.enabled}
                  onChange={(e) => updateConfig(prev => ({ ...prev, enabled: e.target.checked }))}
                />
                <div className="w-10 h-5 bg-slate-300 peer-focus:outline-hidden rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-[#00d2be]" />
              </div>
            </label>

            {/* Quick Preview */}
            {localConfig.ads.length > 0 && onPreviewAd && (
              <button
                type="button"
                onClick={() => onPreviewAd(localConfig.ads[0])}
                className="fin-btn-silver px-3 py-2 font-bold rounded-xl transition flex items-center gap-1.5 cursor-pointer text-xs"
              >
                <Eye className="w-3.5 h-3.5 text-[#071115]" />
                <span>معاينة</span>
              </button>
            )}

            {/* Save Button */}
            <button
              type="button"
              onClick={handleSaveAll}
              className={`px-4 py-2 rounded-xl text-xs font-black transition flex items-center gap-1.5 cursor-pointer ${
                saveSuccessNotice
                  ? 'fin-btn-dark text-[#2ee6d5]'
                  : 'fin-btn-gold'
              }`}
            >
              {saveSuccessNotice ? <Check className="w-4 h-4 text-[#2ee6d5]" /> : <Save className="w-4 h-4" />}
              <span>{saveSuccessNotice ? 'تم الحفظ!' : 'حفظ الإعدادات'}</span>
            </button>
          </div>
        </div>

        {/* 3 Compact Controls Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Control 1: Interval (Dropdown + +/- Stepper / Manual input) */}
          <div className="bg-slate-50/80 p-3.5 rounded-2xl border border-slate-200/70 space-y-2">
            <label className="text-xs font-black text-slate-800 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-emerald-600" />
              <span>كل شكد يشتغل الإعلان (بالدقائق):</span>
            </label>

            <div className="flex items-center gap-2">
              <select
                value={isPresetInterval ? String(currentIntervalMin) : 'custom'}
                onChange={(e) => {
                  if (e.target.value !== 'custom') {
                    const val = parseInt(e.target.value, 10) || 10;
                    updateConfig(prev => ({ ...prev, intervalMinutes: val, intervalSeconds: val * 60 }));
                  }
                }}
                className="flex-1 px-2.5 py-2 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-800 focus:ring-2 focus:ring-emerald-500 focus:outline-hidden cursor-pointer"
              >
                <option value="1">كل 1 دقيقة</option>
                <option value="3">كل 3 دقائق</option>
                <option value="5">كل 5 دقائق</option>
                <option value="10">كل 10 دقائق</option>
                <option value="15">كل 15 دقيقة (ربع ساعة)</option>
                <option value="20">كل 20 دقيقة (ثلث ساعة)</option>
                <option value="30">كل 30 دقيقة (نصف ساعة)</option>
                <option value="45">كل 45 دقيقة</option>
                <option value="60">كل 60 دقيقة (ساعة كاملة)</option>
                {!isPresetInterval && <option value="custom">مخصص ({currentIntervalMin} دقيقة)</option>}
              </select>

              {/* Stepper - / input / + */}
              <div className="flex items-center bg-white border border-slate-300 rounded-xl overflow-hidden shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    const next = Math.max(1, currentIntervalMin - 1);
                    updateConfig(prev => ({ ...prev, intervalMinutes: next, intervalSeconds: next * 60 }));
                  }}
                  className="w-7 h-8 flex items-center justify-center bg-slate-100 hover:bg-slate-200 text-slate-700 font-black text-sm cursor-pointer transition"
                  title="إنقاص دقيقة"
                >
                  -
                </button>
                <input
                  type="number"
                  min={1}
                  max={360}
                  value={currentIntervalMin}
                  onChange={(e) => {
                    const val = Math.max(1, parseInt(e.target.value) || 1);
                    updateConfig(prev => ({ ...prev, intervalMinutes: val, intervalSeconds: val * 60 }));
                  }}
                  className="w-11 h-8 text-center text-xs font-black text-slate-900 focus:outline-hidden bg-white"
                />
                <button
                  type="button"
                  onClick={() => {
                    const next = Math.min(360, currentIntervalMin + 1);
                    updateConfig(prev => ({ ...prev, intervalMinutes: next, intervalSeconds: next * 60 }));
                  }}
                  className="w-7 h-8 flex items-center justify-center bg-slate-100 hover:bg-slate-200 text-slate-700 font-black text-sm cursor-pointer transition"
                  title="زيادة دقيقة"
                >
                  +
                </button>
              </div>
            </div>
          </div>

          {/* Control 2: Start Ad After Save Delay */}
          <div className="bg-slate-50/80 p-3.5 rounded-2xl border border-slate-200/70 space-y-2">
            <label className="text-xs font-black text-slate-800 flex items-center gap-1.5">
              <Play className="w-3.5 h-3.5 text-emerald-600" />
              <span>متى تشغيل الإعلان من بعد الحفظ</span>
            </label>

            <select
              value={String(startDelaySec)}
              onChange={(e) => {
                const val = parseInt(e.target.value, 10);
                updateConfig(prev => ({ ...prev, startAfterSaveDelaySeconds: isNaN(val) ? -1 : val }));
              }}
              className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-800 focus:ring-2 focus:ring-emerald-500 focus:outline-hidden cursor-pointer"
            >
              <option value="0">فوراً بعد الحفظ مباشرة (خلال ثانيتين)</option>
              <option value="10">بعد 10 ثواني من الحفظ</option>
              <option value="30">بعد 30 ثانية من الحفظ</option>
              <option value="60">بعد 1 دقيقة من الحفظ</option>
              <option value="180">بعد 3 دقائق من الحفظ</option>
              <option value="300">بعد 5 دقائق من الحفظ</option>
              <option value="-1">حسب الفاصل الزمني المعتاد</option>
            </select>
          </div>

          {/* Control 3: Play Order (Dropdown) */}
          <div className="bg-slate-50/80 p-3.5 rounded-2xl border border-slate-200/70 space-y-2">
            <label className="text-xs font-black text-slate-800 flex items-center gap-1.5">
              <Sliders className="w-3.5 h-3.5 text-emerald-600" />
              <span>ترتيب تشغيل الإعلانات</span>
            </label>

            <select
              value={localConfig.playOrder || 'sequential'}
              onChange={(e) =>
                updateConfig(prev => ({
                  ...prev,
                  playOrder: e.target.value === 'random' ? 'random' : 'sequential',
                }))
              }
              className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-800 focus:ring-2 focus:ring-emerald-500 focus:outline-hidden cursor-pointer"
            >
              <option value="sequential">بالتتابع (تسلسلي: 1 ثم 2 ثم 3)</option>
              <option value="random">عشوائي (اختيار عشوائي في كل موعد)</option>
            </select>
          </div>
        </div>
      </div>

      {/* 3. Ads Management List */}
      <div className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200/80 shadow-xs space-y-5">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
          <div>
            <h3 className="text-sm sm:text-base font-black text-slate-900 flex items-center gap-2">
              <span>قائمة الإعلانات المسجلة</span>
              <span className="px-2 py-0.5 rounded-full bg-[#132028] text-[#2ee6d5] border border-[#00d2be]/50 text-[11px] font-black">
                {localConfig.ads.length} إعلان
              </span>
            </h3>
            <p className="text-[11px] text-slate-500">
              أضف الصور والفيديوهات الترويجية لشركتك أو فروعك أو عروضك الخاصة
            </p>
          </div>

          <button
            type="button"
            onClick={() => setIsAddingModalOpen(true)}
            className="fin-btn-gold px-4 py-2.5 rounded-xl text-xs font-black flex items-center gap-2 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>➕ إضافة إعلان جديد (صورة أو فيديو)</span>
          </button>
        </div>

        {/* Server Media Files Quick Restore Banner if available */}
        {serverFiles.length > 0 && localConfig.ads.length === 0 && (
          <div className="p-4 bg-[#f0fcfa] border-2 border-[#009e94]/70 rounded-2xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4 shadow-sm animate-in fade-in">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-[#13212a] text-[#2ee6d5] border border-[#00d2be]/50 flex items-center justify-center shrink-0 shadow-md">
                <Film className="w-6 h-6" />
              </div>
              <div className="text-right">
                <div className="text-xs font-black text-slate-900 flex items-center gap-2">
                  <span>تم العثور على فيديو/إعلان مرفوع ومحفوظ بالسيرفر ({serverFiles[0].filename})</span>
                  <span className="px-2 py-0.5 bg-[#132028] text-[#2ee6d5] rounded text-[10px] font-bold">جاهز</span>
                </div>
                <div className="text-[11px] text-slate-600 mt-0.5">
                  الملف محفوظ على القرص بحجم {(serverFiles[0].size / (1024 * 1024)).toFixed(1)} ميجابايت. اضغط على الزر لتثبيته في شاشة التلفزيون فوراً.
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => handleQuickAddServerFile(serverFiles[0])}
              className="fin-btn-gold px-4 py-2.5 font-black rounded-xl text-xs flex items-center gap-2 cursor-pointer shrink-0"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>تثبيت هذا الفيديو في القائمة الآن ⚡</span>
            </button>
          </div>
        )}

        {/* Empty State */}
        {localConfig.ads.length === 0 ? (
          <div className="text-center py-12 px-4 rounded-3xl bg-slate-50 border-2 border-dashed border-slate-200 space-y-3">
            <div className="w-16 h-16 rounded-2xl bg-[#13212a] text-[#2ee6d5] border border-[#00d2be]/50 flex items-center justify-center mx-auto shadow-inner">
              <Film className="w-8 h-8" />
            </div>
            <h4 className="text-sm font-bold text-slate-800">لا توجد إعلانات مسجلة حتى الآن</h4>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              اضغط على زر "إضافة إعلان جديد" بالأعلى لرفع صورة إعلان أو فيديو ترويجي يظهر على شاشات التلفزيون بدلاً من الأسعار مؤقتاً.
            </p>
            <button
              type="button"
              onClick={() => setIsAddingModalOpen(true)}
              className="mt-2 px-4 py-2 bg-white text-emerald-800 border border-emerald-300 font-bold rounded-xl text-xs hover:bg-emerald-50 transition cursor-pointer shadow-xs"
            >
              إضافة إعلان جديد الآن
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {localConfig.ads.map((ad, idx) => (
              <div
                key={ad.id}
                className={`relative rounded-2xl border p-4 transition-all flex flex-col justify-between gap-4 ${
                  ad.enabled 
                    ? 'bg-white border-slate-200/90 shadow-xs hover:shadow-md' 
                    : 'bg-slate-50 border-slate-200 opacity-60'
                }`}
              >
                <div className="space-y-3">
                  {/* Top Bar: Type, Title, Status */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className={`px-2 py-0.5 rounded-lg text-[10px] font-black flex items-center gap-1 ${
                        ad.type === 'video' 
                          ? 'bg-purple-100 text-purple-800 border border-purple-200' 
                          : 'bg-blue-100 text-blue-800 border border-blue-200'
                      }`}>
                        {ad.type === 'video' ? <Film className="w-3 h-3" /> : <ImageIcon className="w-3 h-3" />}
                        <span>{ad.type === 'video' ? 'فيديو' : 'صورة'}</span>
                      </span>
                      <span className="text-xs font-black text-slate-800 truncate max-w-[180px]">
                        {ad.title}
                      </span>
                    </div>

                    {/* Enable Toggle */}
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        className="sr-only peer"
                        checked={ad.enabled}
                        onChange={() => handleToggleAd(ad.id)}
                      />
                      <div className="w-9 h-5 bg-slate-300 peer-focus:outline-hidden rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-emerald-600 shadow-2xs" />
                    </label>
                  </div>

                  {/* Media Preview Thumbnail */}
                  <div className="relative w-full h-36 bg-black rounded-xl overflow-hidden group border border-slate-200 flex items-center justify-center">
                    {ad.type === 'video' ? (
                      <video
                        src={ad.url}
                        className={`w-full h-full ${ad.fitMode === 'contain' ? 'object-contain' : 'object-cover'}`}
                        muted
                        preload="metadata"
                      />
                    ) : (
                      <img
                        src={ad.url}
                        alt={ad.title}
                        className={`w-full h-full ${ad.fitMode === 'contain' ? 'object-contain' : 'object-cover'}`}
                      />
                    )}

                    {/* Hover Overlay with Preview Button */}
                    <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                      {onPreviewAd && (
                        <button
                          type="button"
                          onClick={() => onPreviewAd(ad)}
                          className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 transition shadow-lg cursor-pointer"
                        >
                          <Maximize2 className="w-3.5 h-3.5" />
                          <span>معاينة بملء الشاشة</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Duration & Fit Mode Info */}
                  <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
                    {ad.type === 'image' ? (
                      <div className="flex items-center gap-1.5">
                        <span className="text-slate-500 font-bold text-[11px]">مدة العرض:</span>
                        <div className="flex items-center gap-1">
                          <input
                            type="number"
                            min={3}
                            max={300}
                            value={ad.durationSeconds || 15}
                            onChange={(e) => handleUpdateAdDuration(ad.id, parseInt(e.target.value) || 15)}
                            className="w-14 px-2 py-0.5 bg-white border border-slate-300 rounded text-center font-bold text-xs"
                          />
                          <span className="text-[11px] text-slate-500 font-bold">ثانية</span>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center gap-1 text-purple-700 font-bold text-[11px]">
                        <Play className="w-3 h-3 text-purple-600" />
                        <span>يعمل تلقائياً حتى نهاية الفيديو</span>
                      </div>
                    )}

                    {/* Fit mode selector */}
                    <div className="flex items-center gap-1">
                      <span className="text-[10px] text-slate-400">الملء:</span>
                      <select
                        value={ad.fitMode || 'cover'}
                        onChange={(e) => handleUpdateAdFitMode(ad.id, e.target.value as 'cover' | 'contain')}
                        className="bg-white border border-slate-200 text-slate-700 text-[10px] font-bold rounded px-1.5 py-0.5 cursor-pointer"
                      >
                        <option value="cover">100% ملء الشاشة (Cover)</option>
                        <option value="contain">احتواء كامل (Contain)</option>
                      </select>
                    </div>
                  </div>
                </div>

                {/* Bottom Actions */}
                <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                  <span className="text-[10px] text-slate-400">
                    #{idx + 1} • {ad.createdAt || 'إعلان تلفزيوني'}
                  </span>
                  
                  <div className="flex items-center gap-2">
                    {onPreviewAd && (
                      <button
                        type="button"
                        onClick={() => onPreviewAd(ad)}
                        className="px-2.5 py-1 text-xs text-slate-700 hover:text-emerald-700 hover:bg-emerald-50 rounded-lg transition font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>معاينة</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDeleteAd(ad.id)}
                      className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition cursor-pointer"
                      title="حذف الإعلان"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 4. Add New Ad Modal */}
      {isAddingModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-100 animate-in zoom-in-95 duration-150 text-right space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
                <span>➕ إضافة إعلان شاشة كاملة جديد</span>
              </h3>
              <button
                type="button"
                onClick={() => setIsAddingModalOpen(false)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center transition cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleAddNewAd} className="space-y-4">
              {/* Type Selection */}
              <div>
                <label className="text-xs font-black text-slate-700 mb-1.5 block">نوع الإعلان:</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setNewType('image')}
                    className={`py-2 px-3 rounded-xl border text-xs font-bold transition flex items-center justify-center gap-2 cursor-pointer ${
                      newType === 'image'
                        ? 'bg-blue-50 border-blue-500 text-blue-800 ring-2 ring-blue-500/20'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <ImageIcon className="w-4 h-4 text-blue-600" />
                    <span>صورة (Image)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setNewType('video')}
                    className={`py-2 px-3 rounded-xl border text-xs font-bold transition flex items-center justify-center gap-2 cursor-pointer ${
                      newType === 'video'
                        ? 'bg-purple-50 border-purple-500 text-purple-800 ring-2 ring-purple-500/20'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <Film className="w-4 h-4 text-purple-600" />
                    <span>فيديو (Video)</span>
                  </button>
                </div>
              </div>

              {/* Title */}
              <div>
                <label className="text-xs font-black text-slate-700 mb-1 block">عنوان أو وصف الإعلان:</label>
                <input
                  type="text"
                  placeholder="مثال: عروض الحوالات لتركيا والإمارات"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                />
              </div>

              {/* File Upload OR Direct URL */}
              <div className="space-y-2">
                <label className="text-xs font-black text-slate-700 block">محتوى الإعلان:</label>
                
                {/* Upload Button */}
                <div className="p-3 bg-slate-50 rounded-2xl border border-dashed border-slate-300 text-center space-y-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept={newType === 'video' ? 'video/mp4,video/webm,video/quicktime,video/*,.mp4,.webm,.mov,.m4v,.mkv' : 'image/png,image/jpeg,image/webp,image/gif'}
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={isUploading}
                    className="px-4 py-2.5 bg-white text-emerald-800 border-2 border-emerald-400 hover:bg-emerald-50 rounded-xl text-xs font-bold inline-flex items-center gap-2 transition cursor-pointer shadow-xs active:scale-95"
                  >
                    <Upload className="w-4 h-4 text-emerald-600" />
                    <span>{isUploading ? `جاري الرفع ${uploadPercent !== null ? `${uploadPercent}%` : '...'}` : '📁 اختيار ملف من الجهاز (فيديو HD / صورة)'}</span>
                  </button>
                  <p className="text-[10px] text-slate-400">
                    {newType === 'video'
                      ? 'يدعم فيديوهات 1080p Full HD (MP4, WebM, MOV) برفع مجزأ سريع ومستقر حتى 500MB'
                      : 'يدعم صور JPG أو PNG أو WebP بدقة عالية'}
                  </p>
                </div>

                {/* Previously Uploaded Server Files Quick Picker */}
                {serverFiles.length > 0 && (
                  <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200 space-y-2">
                    <div className="text-[11px] font-bold text-slate-700 flex items-center justify-between">
                      <span className="flex items-center gap-1.5">
                        <Film className="w-3.5 h-3.5 text-purple-600" />
                        <span>أو اختر من الفيديوهات المحفوظة مسبقاً في السيرفر:</span>
                      </span>
                      <span className="text-[10px] text-slate-400">{serverFiles.length} ملف</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                      {serverFiles.map(sFile => (
                        <button
                          key={sFile.filename}
                          type="button"
                          onClick={() => {
                            setNewUrl(sFile.url);
                            setNewType(sFile.type);
                            if (!newTitle) {
                              setNewTitle(sFile.type === 'video' ? 'إعلان فيديو شركة عطاء الغري' : 'إعلان صورة تجاري');
                            }
                            setUploadProgressMsg(`تم اختيار ${sFile.filename} من السيرفر بنجاح ✅`);
                          }}
                          className={`px-2.5 py-1.5 rounded-lg text-[11px] font-mono font-bold transition flex items-center gap-1.5 cursor-pointer border ${
                            newUrl === sFile.url
                              ? 'bg-emerald-700 text-white border-emerald-800 shadow-xs'
                              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          {sFile.type === 'video' ? <Film className="w-3 h-3 text-purple-400" /> : <ImageIcon className="w-3 h-3 text-blue-400" />}
                          <span className="truncate max-w-[170px]">{sFile.filename}</span>
                          <span className="text-[9px] opacity-70">({(sFile.size / (1024 * 1024)).toFixed(1)}MB)</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Upload Status / Progress Indicator */}
                {uploadProgressMsg && (
                  <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-900 text-xs font-bold space-y-1.5 animate-in fade-in">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>{uploadProgressMsg}</span>
                    </div>
                    {isUploading && uploadPercent !== null && (
                      <div className="w-full h-2 bg-emerald-200 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-emerald-600 transition-all duration-200"
                          style={{ width: `${uploadPercent}%` }}
                        />
                      </div>
                    )}
                  </div>
                )}

                {/* Direct URL alternative */}
                <div className="pt-1">
                  <div className="flex items-center gap-1.5 text-[11px] text-slate-500 mb-1">
                    <Link2 className="w-3.5 h-3.5" />
                    <span>أو أدخل رابطاً مباشراً للملف (Direct URL):</span>
                  </div>
                  <input
                    type="text"
                    placeholder="https://example.com/ad-video.mp4"
                    value={newUrl}
                    onChange={(e) => setNewUrl(e.target.value)}
                    className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono text-slate-800 focus:ring-2 focus:ring-emerald-500 focus:outline-hidden dir-ltr text-left"
                  />
                </div>

                {/* Live Preview Box */}
                {newUrl && (
                  <div className="space-y-2 p-3 rounded-2xl bg-slate-900 text-white border border-slate-700 animate-in zoom-in-95">
                    <div className="flex items-center justify-between text-xs font-bold text-emerald-400">
                      <span className="flex items-center gap-1.5">
                        <Play className="w-3.5 h-3.5" />
                        <span>معاينة الإعلان مباشرة:</span>
                      </span>
                      <span className="px-2 py-0.5 bg-emerald-600 text-white rounded text-[10px] font-bold">جاهز للإضافة ✅</span>
                    </div>

                    <div className="w-full max-h-44 bg-black rounded-xl overflow-hidden flex items-center justify-center">
                      {newType === 'video' ? (
                        <video
                          src={newUrl}
                          controls
                          autoPlay
                          muted
                          className="w-full max-h-44 object-contain"
                        />
                      ) : (
                        <img
                          src={newUrl}
                          alt="Ad Preview"
                          className="w-full max-h-44 object-contain"
                        />
                      )}
                    </div>
                  </div>
                )}

                {uploadError && (
                  <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold space-y-2">
                    <p>{uploadError}</p>
                    {activeRemoteBackend && (
                      <button
                        type="button"
                        onClick={() => {
                          setCustomBackendUrl(null);
                          setActiveRemoteBackend(null);
                          setUploadError(null);
                        }}
                        className="px-3 py-1.5 bg-white border border-rose-300 text-rose-800 rounded-lg text-[11px] font-bold hover:bg-rose-100 transition cursor-pointer"
                      >
                        🔄 متصل حالياً بسيرفر خارجي ({activeRemoteBackend}) — اضغط للعودة للسيرفر المحلي وإعادة المحاولة
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Image Duration Setting (only if image) */}
              {newType === 'image' && (
                <div className="bg-slate-50 p-3 rounded-2xl border border-slate-100 flex items-center justify-between">
                  <div>
                    <label className="text-xs font-bold text-slate-800 block">مدة عرض الصورة على الشاشة:</label>
                    <span className="text-[10px] text-slate-400">تختفي الصورة وتعود الأسعار بعد هذه المدة</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min={3}
                      max={180}
                      value={newDuration}
                      onChange={(e) => setNewDuration(parseInt(e.target.value) || 15)}
                      className="w-16 px-2 py-1 bg-white border border-slate-300 rounded-lg text-center font-bold text-xs"
                    />
                    <span className="text-xs text-slate-600 font-bold">ثانية</span>
                  </div>
                </div>
              )}

              {/* Video Notice */}
              {newType === 'video' && (
                <div className="bg-purple-50 border border-purple-200 p-3 rounded-2xl text-[11px] text-purple-900 flex items-center gap-2">
                  <Film className="w-4 h-4 text-purple-600 shrink-0" />
                  <span>بالنسبة للفيديو: يعمل تلقائياً حتى نهايته ثم يعود إلى شاشة الأسعار تلقائياً.</span>
                </div>
              )}

              {/* Fit Mode */}
              <div className="flex items-center justify-between bg-slate-50 p-3 rounded-2xl border border-slate-100">
                <span className="text-xs font-bold text-slate-800">طريقة ملء الشاشة:</span>
                <div className="flex items-center gap-2">
                  <label className="inline-flex items-center gap-1 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="radio"
                      name="fitMode"
                      value="cover"
                      checked={newFitMode === 'cover'}
                      onChange={() => setNewFitMode('cover')}
                    />
                    <span>100% ملء الشاشة (Cover)</span>
                  </label>
                  <label className="inline-flex items-center gap-1 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="radio"
                      name="fitMode"
                      value="contain"
                      checked={newFitMode === 'contain'}
                      onChange={() => setNewFitMode('contain')}
                    />
                    <span>احتواء كامل (Contain)</span>
                  </label>
                </div>
              </div>

              {/* Buttons */}
              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsAddingModalOpen(false)}
                  className="fin-btn-silver px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={!newUrl.trim() || isUploading}
                  className={`px-5 py-2.5 rounded-xl text-xs font-black transition flex items-center gap-2 cursor-pointer ${
                    newUrl.trim() && !isUploading
                      ? 'fin-btn-gold'
                      : 'bg-slate-200 text-slate-400 cursor-not-allowed opacity-60'
                  }`}
                >
                  <Check className="w-4 h-4" />
                  <span>{newUrl.trim() ? 'حفظ وإضافة الإعلان للقائمة الآن ✅' : 'يرجى اختيار ملف أو رابط أولاً'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
