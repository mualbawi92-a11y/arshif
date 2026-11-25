import * as pdfjsLib from 'pdfjs-dist';
// @ts-ignore
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

// Use local worker bundled by Vite
pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

/**
 * Converts a PDF data URL into a high-resolution PNG image of the requested page
 */
export async function renderPdfToImage(
  pdfDataUrl: string,
  pageNumber: number = 1,
  scale: number = 2.0
): Promise<string> {
  try {
    let cleanData = pdfDataUrl;
    const loadingTask = pdfjsLib.getDocument({ url: cleanData });
    const pdfDoc = await loadingTask.promise;
    const page = await pdfDoc.getPage(pageNumber);

    const viewport = page.getViewport({ scale });

    const canvas = document.createElement('canvas');
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    const ctx = canvas.getContext('2d');

    if (!ctx) {
      throw new Error('Canvas context not available');
    }

    const renderContext = {
      canvasContext: ctx,
      viewport: viewport,
    };

    await (page.render(renderContext as any) as any).promise;
    return canvas.toDataURL('image/png');
  } catch (err) {
    console.warn('PDF to image conversion error:', err);
    throw err;
  }
}

/**
 * Converts all pages of a PDF data URL into crisp images for direct printing
 */
export async function renderAllPdfPagesToImages(pdfDataUrl: string): Promise<string[]> {
  const loadingTask = pdfjsLib.getDocument({ url: pdfDataUrl });
  const pdfDoc = await loadingTask.promise;
  const pageImages: string[] = [];

  for (let p = 1; p <= pdfDoc.numPages; p++) {
    const page = await pdfDoc.getPage(p);
    const viewport = page.getViewport({ scale: 2.0 });
    const canvas = document.createElement('canvas');
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;

    await (page.render({ canvasContext: ctx, viewport } as any) as any).promise;
    pageImages.push(canvas.toDataURL('image/jpeg', 0.94));
  }

  return pageImages;
}

/**
 * Fast extraction for AI OCR: tries instant text extraction first (~20ms),
 * and falls back to a compact grayscale JPEG of page 1 if the PDF is scanned.
 */
export async function extractPdfFirstPageFast(
  pdfSource: string | ArrayBuffer
): Promise<{ textContent?: string; imageDataUrl?: string }> {
  const loadingTask =
    typeof pdfSource === 'string'
      ? pdfjsLib.getDocument({ url: pdfSource })
      : pdfjsLib.getDocument({ data: pdfSource });

  const pdfDoc = await loadingTask.promise;
  const page = await pdfDoc.getPage(1);

  try {
    const textContent = await page.getTextContent();
    const joined = textContent.items
      .map((item: any) => (typeof item?.str === 'string' ? item.str : ''))
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();

    if (joined.length >= 35) {
      return { textContent: joined };
    }
  } catch {
    // Fallback to image rendering if text extraction fails
  }

  const baseViewport = page.getViewport({ scale: 1.0 });
  const scale = Math.min(1.4, 920 / Math.max(baseViewport.width, baseViewport.height));
  const viewport = page.getViewport({ scale });

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(viewport.width));
  canvas.height = Math.max(1, Math.round(viewport.height));
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas context not available');
  }

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await (page.render({ canvasContext: ctx, viewport } as any) as any).promise;
  return { imageDataUrl: canvas.toDataURL('image/jpeg', 0.68) };
}


