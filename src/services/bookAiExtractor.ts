import { extractPdfFirstPageFast } from './pdfRenderer';

export interface ExtractedBookInfo {
  bookNumber: string;
  bookDate: string;
  bookSubject: string;
  senderAuthority: string;
  senderDepartment: string;
  recipientAuthority: string;
  recipientDepartment: string;
}

export type ExtractedBookField = keyof ExtractedBookInfo;

function renderBitmapToCompactJpeg(source: CanvasImageSource, width: number, height: number): string {
  const maxDim = 800;
  const scale = Math.min(1, maxDim / Math.max(width, height));
  const targetW = Math.max(1, Math.round(width * scale));
  const targetH = Math.max(1, Math.round(height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas context not available');
  }
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, targetW, targetH);
  ctx.filter = 'grayscale(100%) contrast(120%)';
  ctx.drawImage(source, 0, 0, targetW, targetH);
  return canvas.toDataURL('image/jpeg', 0.62);
}

async function compressFileToCompactJpeg(file: File): Promise<string> {
  if (typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(file);
    try {
      return renderBitmapToCompactJpeg(bitmap, bitmap.width, bitmap.height);
    } finally {
      bitmap.close();
    }
  }

  const url = URL.createObjectURL(file);
  try {
    return await new Promise<string>((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        try {
          resolve(renderBitmapToCompactJpeg(img, img.width, img.height));
        } catch (err) {
          reject(err);
        }
      };
      img.onerror = () => reject(new Error('تعذر قراءة الصورة'));
      img.src = url;
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

function downscaleDataUrlToCompactJpeg(dataUrl: string): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        resolve(renderBitmapToCompactJpeg(img, img.width, img.height));
      } catch {
        resolve(dataUrl);
      }
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

async function streamExtractRequest(
  payload: { imageDataUrl?: string; textContent?: string },
  onField?: (field: ExtractedBookField, value: string) => void
): Promise<ExtractedBookInfo> {
  const response = await fetch('/api/extract-book-info', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const errJson = await response.json().catch(() => null);
    throw new Error(errJson?.error || 'تعذر قراءة بيانات الكتاب بالذكاء الاصطناعي');
  }

  const finalInfo: ExtractedBookInfo = {
    bookNumber: '',
    bookDate: '',
    bookSubject: '',
    senderAuthority: '',
    senderDepartment: '',
    recipientAuthority: '',
    recipientDepartment: '',
  };

  const reader = response.body?.getReader();
  if (!reader) {
    const fallback = await response.json().catch(() => null);
    return (fallback?.data as ExtractedBookInfo) || finalInfo;
  }

  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      const msg = JSON.parse(trimmed);
      if (msg.type === 'error') {
        throw new Error(msg.error || 'تعذر قراءة بيانات الكتاب بالذكاء الاصطناعي');
      }
      if (msg.type === 'field' && msg.field) {
        const key = msg.field as ExtractedBookField;
        const val = String(msg.value || '').trim();
        finalInfo[key] = val;
        if (val && onField) {
          onField(key, val);
        }
      } else if (msg.type === 'done' && msg.data) {
        Object.assign(finalInfo, msg.data);
      }
    }
  }

  if (buffer.trim()) {
    const msg = JSON.parse(buffer.trim());
    if (msg.type === 'error') {
      throw new Error(msg.error || 'تعذر قراءة بيانات الكتاب بالذكاء الاصطناعي');
    }
    if (msg.type === 'field' && msg.field) {
      const key = msg.field as ExtractedBookField;
      const val = String(msg.value || '').trim();
      finalInfo[key] = val;
      if (val && onField) {
        onField(key, val);
      }
    } else if (msg.type === 'done' && msg.data) {
      Object.assign(finalInfo, msg.data);
    }
  }

  return finalInfo;
}

export async function extractBookInfoFromFile(
  file: File,
  attachmentType: 'image' | 'pdf',
  onField?: (field: ExtractedBookField, value: string) => void
): Promise<ExtractedBookInfo> {
  if (attachmentType === 'pdf') {
    const buffer = await file.arrayBuffer();
    const fast = await extractPdfFirstPageFast(buffer);
    return streamExtractRequest(fast, onField);
  }

  const compactImage = await compressFileToCompactJpeg(file);
  return streamExtractRequest({ imageDataUrl: compactImage }, onField);
}

export async function extractBookInfoWithAi(
  dataUrl: string,
  attachmentType: 'image' | 'pdf' | 'scanner',
  onField?: (field: ExtractedBookField, value: string) => void
): Promise<ExtractedBookInfo> {
  if (attachmentType === 'pdf' || attachmentType === 'scanner') {
    const fast = await extractPdfFirstPageFast(dataUrl);
    return streamExtractRequest(fast, onField);
  }

  const compactImage = await downscaleDataUrlToCompactJpeg(dataUrl);
  return streamExtractRequest({ imageDataUrl: compactImage }, onField);
}
