/**
 * Safe in-memory blob downloader for AI Studio and Web environments.
 * Prevents iframe cookie truncation and blocks HTML pages from being saved as .exe/.zip.
 * Automatically fails over to Cloud Platform mirror if a local desktop server returns 500/404.
 */

const CLOUD_FALLBACK_BASE = 'https://ais-pre-o6u3ibeckha3ihj7rkr3vf-543727373284.europe-west2.run.app';

export async function downloadAuthenticatedBlob(
  url: string,
  fallbackFilename: string,
  onProgress?: (percent: number, loadedMb: string, totalMb: string) => void,
  explicitFallbackUrl?: string
): Promise<void> {
  // Determine candidate mirrors to try if local server does not have the binary
  const mirrors: string[] = [];
  
  // 1. Direct requested URL
  mirrors.push(url);

  // 2. If client setup requested, add direct static paths which Express serves immediately
  const isClientSetup = fallbackFilename.toLowerCase().includes('client') || fallbackFilename.includes('العميل') || fallbackFilename.includes('الصرف');
  const isMasterSetup = fallbackFilename.toLowerCase().includes('master') || fallbackFilename.includes('أدمن') || fallbackFilename.includes('setup');

  if (isClientSetup) {
    mirrors.push('/downloads/ATAA-Rates-Client-Setup.exe');
    mirrors.push('https://ataarates.net/downloads/ATAA-Rates-Client-Setup.exe');
    mirrors.push(`${CLOUD_FALLBACK_BASE}/downloads/ATAA-Rates-Client-Setup.exe`);
    mirrors.push(`${CLOUD_FALLBACK_BASE}/api/system/licenses/download-client-setup/generic`);
  } else if (isMasterSetup) {
    mirrors.push('/downloads/ATAA-Rates-Setup.exe');
    mirrors.push('https://ataarates.net/downloads/ATAA-Rates-Setup.exe');
    mirrors.push(`${CLOUD_FALLBACK_BASE}/downloads/ATAA-Rates-Setup.exe`);
  }

  if (explicitFallbackUrl && !mirrors.includes(explicitFallbackUrl)) {
    mirrors.push(explicitFallbackUrl);
  }

  let finalBlob: Blob | null = null;
  let finalContentType = '';
  let finalFilename = fallbackFilename;
  let lastError: any = null;

  for (const targetUrl of mirrors) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => {
      try { controller.abort('timeout'); } catch { controller.abort(); }
    }, 15000);
    try {
      const res = await fetch(targetUrl, {
        signal: controller.signal,
        credentials: targetUrl.startsWith('http') ? 'omit' : 'same-origin'
      });

      if (!res.ok) continue;

      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('text/html') || contentType.includes('application/json')) {
        continue;
      }

      // Check header filename if present
      const disposition = res.headers.get('content-disposition');
      if (disposition && disposition.includes('filename=')) {
        const match = disposition.match(/filename\*?=(?:UTF-8'')?"?([^";]+)"?/i);
        if (match && match[1]) {
          try {
            finalFilename = decodeURIComponent(match[1].trim());
          } catch {
            finalFilename = match[1].trim();
          }
        }
      }

      const contentLength = res.headers.get('content-length');
      const totalBytes = contentLength ? parseInt(contentLength, 10) : 0;

      let blob: Blob;
      if (res.body && totalBytes > 0 && onProgress) {
        const reader = res.body.getReader();
        const chunks: BlobPart[] = [];
        let receivedBytes = 0;

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value) {
            chunks.push(value.slice());
            receivedBytes += value.length;
            const percent = Math.min(100, Math.round((receivedBytes / totalBytes) * 100));
            const loadedMb = (receivedBytes / (1024 * 1024)).toFixed(1);
            const totalMb = (totalBytes / (1024 * 1024)).toFixed(1);
            onProgress(percent, loadedMb, totalMb);
          }
        }
        blob = new Blob(chunks, { type: contentType || 'application/octet-stream' });
      } else {
        blob = await res.blob();
      }

      // If the file is valid and not a tiny 10KB skeleton error, accept it!
      if (blob.size >= 50000 || (!fallbackFilename.endsWith('.exe') && !fallbackFilename.endsWith('.zip'))) {
        finalBlob = blob;
        finalContentType = contentType;
        break;
      } else {
        console.warn(`[Downloader] Mirror ${targetUrl} returned small file (${blob.size} bytes). Trying next mirror...`);
      }
    } catch (err: any) {
      lastError = err;
      console.warn(`[Downloader] Attempt on ${targetUrl} failed:`, err);
    } finally {
      clearTimeout(timeoutId);
    }
  }

  if (!finalBlob) {
    const rawMsg = typeof lastError === 'string' ? lastError : (lastError?.message || '');
    const errorMsg = (lastError?.name === 'AbortError' || rawMsg.toLowerCase().includes('abort'))
      ? '(انتهت مهلة التحميل)'
      : (rawMsg ? `(${rawMsg})` : '');
    throw new Error(`تعذر تنزيل ملف المثبت بالكامل ${errorMsg}. يرجى استخدام زر "تحميل مثبت العميل المباشر" أو التأكد من اتصال الإنترنت.`);
  }

  // Create local memory blob URL and trigger download
  const blobUrl = window.URL.createObjectURL(finalBlob);
  const a = document.createElement('a');
  a.href = blobUrl;
  a.download = finalFilename;
  document.body.appendChild(a);
  a.click();

  setTimeout(() => {
    if (document.body.contains(a)) {
      document.body.removeChild(a);
    }
    window.URL.revokeObjectURL(blobUrl);
  }, 2500);
}
