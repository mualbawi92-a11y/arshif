import { jsPDF } from 'jspdf';

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('تعذر تحميل الصفحة الممسوحة للتحويل إلى PDF'));
    img.src = src;
  });
}

function normalizeImageAsJpeg(img: HTMLImageElement): { dataUrl: string; width: number; height: number } {
  const width = Math.max(1, img.naturalWidth || img.width || 1240);
  const height = Math.max(1, img.naturalHeight || img.height || 1754);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('تعذر تهيئة محول PDF في المتصفح');
  }
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);
  return {
    dataUrl: canvas.toDataURL('image/jpeg', 0.92),
    width,
    height,
  };
}

/**
 * يحوّل صفحة واحدة أو عدة صفحات ممسوحة من السكنر إلى ملف PDF حقيقي متعدد الصفحات
 * جاهز للحفظ في الأرشيف المركزي والمعاينة والطباعة.
 */
export async function buildPdfDataUrlFromImages(
  images: string[],
  options?: { title?: string }
): Promise<string> {
  const valid = images.filter((s) => typeof s === 'string' && s.trim().length > 0);
  if (valid.length === 0) {
    throw new Error('لا توجد صفحات ممسوحة لتحويلها إلى PDF');
  }

  let pdf: jsPDF | null = null;

  for (let i = 0; i < valid.length; i++) {
    const imgEl = await loadImage(valid[i]);
    const isJpeg = /^data:image\/jpe?g/i.test(valid[i]);
    const isPng = /^data:image\/png/i.test(valid[i]);
    const pageW = Math.max(1, imgEl.naturalWidth || imgEl.width || 1240);
    const pageH = Math.max(1, imgEl.naturalHeight || imgEl.height || 1754);

    // تحويل الأبعاد إلى نقاط PDF القياسية (72 DPI) مع الحفاظ على نسبة العرض إلى الارتفاع بدقة
    const ptW = Math.max(100, Math.round((pageW * 72) / 150));
    const ptH = Math.max(100, Math.round((pageH * 72) / 150));
    const orientation: 'portrait' | 'landscape' = ptW > ptH ? 'landscape' : 'portrait';

    let embedDataUrl = valid[i];
    let embedFormat: 'JPEG' | 'PNG' = isPng ? 'PNG' : 'JPEG';
    if (!isJpeg && !isPng) {
      const normalized = normalizeImageAsJpeg(imgEl);
      embedDataUrl = normalized.dataUrl;
      embedFormat = 'JPEG';
    }

    if (!pdf) {
      pdf = new jsPDF({
        orientation,
        unit: 'pt',
        format: [ptW, ptH],
        compress: true,
      });
      if (options?.title) {
        pdf.setProperties({ title: options.title });
      }
    } else {
      pdf.addPage([ptW, ptH], orientation);
    }

    pdf.addImage(embedDataUrl, embedFormat, 0, 0, ptW, ptH, undefined, 'FAST');
  }

  if (!pdf) {
    throw new Error('تعذر إنشاء ملف PDF');
  }

  const dataUri = pdf.output('datauristring');
  const b64Idx = dataUri.indexOf('base64,');
  if (b64Idx >= 0) {
    return `data:application/pdf;base64,${dataUri.slice(b64Idx + 7)}`;
  }
  return dataUri;
}
