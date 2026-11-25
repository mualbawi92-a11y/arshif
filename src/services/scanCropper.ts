import { ScanSizeMode } from '../types';

export const SCAN_SIZE_OPTIONS: Array<{
  id: ScanSizeMode;
  label: string;
  shortLabel: string;
  description: string;
  aspectRatio?: number;
}> = [
  {
    id: 'auto',
    label: 'تلقائي (قص وتعديل ميلان الوثيقة تلقائياً)',
    shortLabel: 'تلقائي',
    description: 'يكتشف حدود الهوية أو الجواز ويعدل الميلان تلقائياً أو يبقي الورقة الكاملة A4',
  },
  {
    id: 'id_card',
    label: 'هوية / بطاقة وطنية (أبعاد الهوية)',
    shortLabel: 'أبعاد الهوية',
    description: 'يلتقط أبعاد الهوية الموضوعة على السكنر ويعدل ميلانها مع تصفية المساحة الفارغة',
    aspectRatio: 85.6 / 54,
  },
  {
    id: 'passport',
    label: 'جواز سفر (أبعاد الجواز)',
    shortLabel: 'أبعاد الجواز',
    description: 'يلتقط أبعاد صفحة الجواز المفتوحة أو غلاف الجواز ويعدل ميلانه بدقة',
    aspectRatio: 125 / 88,
  },
  {
    id: 'a4',
    label: 'صفحة كاملة (A4)',
    shortLabel: 'صفحة A4 كاملة',
    description: 'حفظ كامل ورقة A4 مع تعديل الميلان البسيط إن وجد',
    aspectRatio: 210 / 297,
  },
];

export interface CropRectNormalized {
  x: number; // 0..1
  y: number; // 0..1
  width: number; // 0..1
  height: number; // 0..1
}

interface Point2D {
  x: number;
  y: number;
}

interface ForegroundAnalysis {
  w: number;
  h: number;
  data: Uint8ClampedArray;
  clean: Uint8Array;
  rectNorm: CropRectNormalized | null;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  fillsFrame: boolean;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('تعذر تحميل الصورة للمعالجة'));
    img.src = src;
  });
}

/**
 * تدوير صورة DataURL بزاوية محددة باتجاه عقارب الساعة (90 / 180 / 270 أو أي زاوية)
 */
export async function rotateImageByDegrees(
  dataUrl: string,
  degreesClockwise: number
): Promise<string> {
  if (typeof document === 'undefined') return dataUrl;
  const normalized = ((degreesClockwise % 360) + 360) % 360;
  if (normalized === 0) return dataUrl;

  try {
    const img = await loadImage(dataUrl);
    const natW = img.naturalWidth || img.width;
    const natH = img.naturalHeight || img.height;
    if (!natW || !natH) return dataUrl;

    const rad = (normalized * Math.PI) / 180;
    const swapDims = normalized === 90 || normalized === 270;
    const outW = swapDims
      ? natH
      : normalized === 180
      ? natW
      : Math.ceil(Math.abs(natW * Math.cos(rad)) + Math.abs(natH * Math.sin(rad)));
    const outH = swapDims
      ? natW
      : normalized === 180
      ? natH
      : Math.ceil(Math.abs(natW * Math.sin(rad)) + Math.abs(natH * Math.cos(rad)));

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, outW);
    canvas.height = Math.max(1, outH);
    const ctx = canvas.getContext('2d');
    if (!ctx) return dataUrl;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate(rad);
    ctx.drawImage(img, -natW / 2, -natH / 2);
    return canvas.toDataURL('image/jpeg', 0.94);
  } catch {
    return dataUrl;
  }
}

/**
 * يبني قناع المقدمة النظيف ومربع الإحاطة لتحليل الوثيقة/الهوية على خلفية السكنر
 */
function analyzeForeground(
  img: HTMLImageElement,
  mode: ScanSizeMode
): ForegroundAnalysis | null {
  const natW = img.naturalWidth || img.width;
  const natH = img.naturalHeight || img.height;
  if (!natW || !natH) return null;

  const maxDim = 400;
  const scale = Math.min(1, maxDim / Math.max(natW, natH));
  const w = Math.max(24, Math.round(natW * scale));
  const h = Math.max(24, Math.round(natH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;

  ctx.drawImage(img, 0, 0, w, h);
  const { data } = ctx.getImageData(0, 0, w, h);

  // Sample outer 3-pixel perimeter to determine whether background is light lid or dark lid
  const borderLums: number[] = [];
  const borderR: number[] = [];
  const borderG: number[] = [];
  const borderB: number[] = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (x < 3 || x >= w - 3 || y < 3 || y >= h - 3) {
        const i = (y * w + x) * 4;
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        borderLums.push(0.299 * r + 0.587 * g + 0.114 * b);
        borderR.push(r);
        borderG.push(g);
        borderB.push(b);
      }
    }
  }

  borderLums.sort((a, b) => a - b);
  borderR.sort((a, b) => a - b);
  borderG.sort((a, b) => a - b);
  borderB.sort((a, b) => a - b);

  const bgLum = borderLums[Math.floor(borderLums.length * 0.75)] ?? 255;
  const mid = Math.floor(borderR.length / 2);
  const bgR = borderR[mid] ?? 255;
  const bgG = borderG[mid] ?? 255;
  const bgB = borderB[mid] ?? 255;
  const isLightBg = bgLum >= 190;

  const rawMask = new Uint8Array(w * h);

  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const idx = y * w + x;
      const p = idx * 4;
      const r = data[p];
      const g = data[p + 1];
      const b = data[p + 2];

      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      const chroma = Math.max(r, g, b) - Math.min(r, g, b);

      const pRight = (idx + 1) * 4;
      const pLeft = (idx - 1) * 4;
      const pDown = (idx + w) * 4;
      const pUp = (idx - w) * 4;
      const grad =
        Math.abs(r - data[pRight]) +
        Math.abs(g - data[pRight + 1]) +
        Math.abs(b - data[pRight + 2]) +
        Math.abs(r - data[pDown]) +
        Math.abs(g - data[pDown + 1]) +
        Math.abs(b - data[pDown + 2]) +
        Math.abs(r - data[pLeft]) +
        Math.abs(g - data[pLeft + 1]) +
        Math.abs(b - data[pLeft + 2]) +
        Math.abs(r - data[pUp]) +
        Math.abs(g - data[pUp + 1]) +
        Math.abs(b - data[pUp + 2]);

      if (isLightBg) {
        const inEdgeMargin = x < w * 0.04 || x > w * 0.96 || y < h * 0.03 || y > h * 0.97;
        const isSmoothShadow = lum > 210 && chroma < 12 && grad < 48;
        if (inEdgeMargin && lum > 195 && chroma < 14 && grad < 65) {
          continue;
        }
        if (
          grad >= 58 ||
          (chroma >= 13 && lum < 244) ||
          (lum < 214 && !isSmoothShadow) ||
          (lum < bgLum - 26 && chroma >= 9)
        ) {
          rawMask[idx] = 1;
        }
      } else {
        const dr = r - bgR;
        const dg = g - bgG;
        const db = b - bgB;
        const dist = Math.sqrt(dr * dr + dg * dg + db * db);
        if (dist > 32 || grad > 85) {
          rawMask[idx] = 1;
        }
      }
    }
  }

  // Despeckle (3x3)
  const clean = new Uint8Array(w * h);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const idx = y * w + x;
      if (!rawMask[idx]) continue;
      let neighbors = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (rawMask[(y + dy) * w + (x + dx)]) neighbors++;
        }
      }
      if (neighbors >= 3) {
        clean[idx] = 1;
      }
    }
  }

  if (mode === 'a4') {
    return {
      w,
      h,
      data,
      clean,
      rectNorm: null,
      minX: 0,
      maxX: w - 1,
      minY: 0,
      maxY: h - 1,
      fillsFrame: true,
    };
  }

  // 2-pass dilation
  let current = clean;
  for (let pass = 0; pass < 2; pass++) {
    const next = new Uint8Array(w * h);
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const idx = y * w + x;
        if (
          current[idx] ||
          current[idx - 1] ||
          current[idx + 1] ||
          current[idx - w] ||
          current[idx + w] ||
          current[idx - w - 1] ||
          current[idx - w + 1] ||
          current[idx + w - 1] ||
          current[idx + w + 1]
        ) {
          next[idx] = 1;
        }
      }
    }
    current = next;
  }

  const visited = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  const minCompPixels = Math.max(35, Math.round(w * h * 0.015));

  interface Comp {
    count: number;
    cleanHits: number;
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
  }
  const comps: Comp[] = [];

  for (let i = 0; i < w * h; i++) {
    if (!current[i] || visited[i]) continue;

    let head = 0;
    let tail = 0;
    queue[tail++] = i;
    visited[i] = 1;

    let cMinX = w;
    let cMinY = h;
    let cMaxX = 0;
    let cMaxY = 0;
    let count = 0;
    let cleanHits = 0;

    while (head < tail) {
      const cur = queue[head++];
      const cx = cur % w;
      const cy = Math.floor(cur / w);
      count++;
      if (clean[cur]) cleanHits++;
      if (cx < cMinX) cMinX = cx;
      if (cx > cMaxX) cMaxX = cx;
      if (cy < cMinY) cMinY = cy;
      if (cy > cMaxY) cMaxY = cy;

      const neighbors = [cur - 1, cur + 1, cur - w, cur + w];
      for (const n of neighbors) {
        if (n >= 0 && n < w * h && current[n] && !visited[n]) {
          const nx = n % w;
          if (Math.abs(nx - cx) <= 1) {
            visited[n] = 1;
            queue[tail++] = n;
          }
        }
      }
    }

    if (count >= minCompPixels) {
      comps.push({ count, cleanHits, minX: cMinX, minY: cMinY, maxX: cMaxX, maxY: cMaxY });
    }
  }

  if (comps.length === 0) {
    return {
      w,
      h,
      data,
      clean,
      rectNorm: null,
      minX: 0,
      maxX: w - 1,
      minY: 0,
      maxY: h - 1,
      fillsFrame: true,
    };
  }

  comps.sort((a, b) => b.count - a.count);
  const primary = comps[0];

  let mergedMinX = primary.minX;
  let mergedMinY = primary.minY;
  let mergedMaxX = primary.maxX;
  let mergedMaxY = primary.maxY;

  const proximityX = Math.round(w * 0.12);
  const proximityY = Math.round(h * 0.12);
  for (let k = 1; k < comps.length; k++) {
    const c = comps[k];
    const boxArea = Math.max(1, (c.maxX - c.minX + 1) * (c.maxY - c.minY + 1));
    const density = c.cleanHits / boxArea;
    const isNearPrimary =
      c.maxX >= mergedMinX - proximityX &&
      c.minX <= mergedMaxX + proximityX &&
      c.maxY >= mergedMinY - proximityY &&
      c.minY <= mergedMaxY + proximityY;

    const minRatio = mode === 'auto' ? 0.25 : 0.22;
    if (c.count >= primary.count * minRatio && density >= 0.18 && (isNearPrimary || mode === 'auto')) {
      if (c.minX < mergedMinX) mergedMinX = c.minX;
      if (c.minY < mergedMinY) mergedMinY = c.minY;
      if (c.maxX > mergedMaxX) mergedMaxX = c.maxX;
      if (c.maxY > mergedMaxY) mergedMaxY = c.maxY;
    }
  }

  let tMinX = mergedMinX;
  let tMaxX = mergedMaxX;
  let tMinY = mergedMinY;
  let tMaxY = mergedMaxY;
  const spanW = tMaxX - tMinX + 1;
  const spanH = tMaxY - tMinY + 1;

  while (tMinY < tMaxY) {
    let hits = 0;
    for (let x = tMinX; x <= tMaxX; x++) if (clean[tMinY * w + x]) hits++;
    if (hits >= Math.max(4, spanW * 0.12)) break;
    tMinY++;
  }
  while (tMaxY > tMinY) {
    let hits = 0;
    for (let x = tMinX; x <= tMaxX; x++) if (clean[tMaxY * w + x]) hits++;
    if (hits >= Math.max(4, spanW * 0.12)) break;
    tMaxY--;
  }
  while (tMinX < tMaxX) {
    let hits = 0;
    for (let y = tMinY; y <= tMaxY; y++) if (clean[y * w + tMinX]) hits++;
    if (hits >= Math.max(4, spanH * 0.12)) break;
    tMinX++;
  }
  while (tMaxX > tMinX) {
    let hits = 0;
    for (let y = tMinY; y <= tMaxY; y++) if (clean[y * w + tMaxX]) hits++;
    if (hits >= Math.max(4, spanH * 0.12)) break;
    tMaxX--;
  }

  if (tMaxX <= tMinX || tMaxY <= tMinY) {
    return {
      w,
      h,
      data,
      clean,
      rectNorm: null,
      minX: 0,
      maxX: w - 1,
      minY: 0,
      maxY: h - 1,
      fillsFrame: true,
    };
  }

  const boxWFrac = (tMaxX - tMinX + 1) / w;
  const boxHFrac = (tMaxY - tMinY + 1) / h;

  if (boxWFrac > 0.92 && boxHFrac > 0.92) {
    return {
      w,
      h,
      data,
      clean,
      rectNorm: null,
      minX: tMinX,
      maxX: tMaxX,
      minY: tMinY,
      maxY: tMaxY,
      fillsFrame: true,
    };
  }

  if (boxWFrac * boxHFrac < 0.03) {
    return {
      w,
      h,
      data,
      clean,
      rectNorm: null,
      minX: 0,
      maxX: w - 1,
      minY: 0,
      maxY: h - 1,
      fillsFrame: true,
    };
  }

  const padX = Math.max(0.005, boxWFrac * 0.012);
  const padY = Math.max(0.005, boxHFrac * 0.012);

  const x = Math.max(0, tMinX / w - padX);
  const y = Math.max(0, tMinY / h - padY);
  const right = Math.min(1, (tMaxX + 1) / w + padX);
  const bottom = Math.min(1, (tMaxY + 1) / h + padY);

  return {
    w,
    h,
    data,
    clean,
    rectNorm: {
      x,
      y,
      width: Math.max(0.05, right - x),
      height: Math.max(0.05, bottom - y),
    },
    minX: tMinX,
    maxX: tMaxX,
    minY: tMinY,
    maxY: tMaxY,
    fillsFrame: false,
  };
}

/**
 * Andrew's monotone chain 2D convex hull in O(N log N)
 */
function computeConvexHull(points: Point2D[]): Point2D[] {
  if (points.length <= 3) return points;
  const sorted = [...points].sort((a, b) => (a.x !== b.x ? a.x - b.x : a.y - b.y));
  const cross = (o: Point2D, a: Point2D, b: Point2D) =>
    (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);

  const lower: Point2D[] = [];
  for (const p of sorted) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) {
      lower.pop();
    }
    lower.push(p);
  }
  const upper: Point2D[] = [];
  for (let i = sorted.length - 1; i >= 0; i--) {
    const p = sorted[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) {
      upper.pop();
    }
    upper.push(p);
  }
  lower.pop();
  upper.pop();
  return lower.concat(upper);
}

interface MinAreaRectResult {
  cx: number; // normalized 0..1
  cy: number; // normalized 0..1
  width: number; // normalized 0..1 along upright horizontal
  height: number; // normalized 0..1 along upright vertical
  angleDeg: number; // -45..+45 clockwise tilt of the card on the scanner bed
  minRectArea: number;
  axisAlignedArea: number;
}

/**
 * Finds the exact minimum-area rotated bounding rectangle of a tilted ID card / document
 */
function findMinAreaBoundingRect(analysis: ForegroundAnalysis): MinAreaRectResult | null {
  const { w, h, clean, minX, maxX, minY, maxY } = analysis;
  const boundaryPts: Point2D[] = [];

  for (let y = minY; y <= maxY; y++) {
    let left = -1;
    let right = -1;
    for (let x = minX; x <= maxX; x++) {
      if (clean[y * w + x]) {
        if (left === -1) left = x;
        right = x;
      }
    }
    if (left !== -1) {
      boundaryPts.push({ x: left, y });
      if (right !== left) boundaryPts.push({ x: right, y });
    }
  }

  for (let x = minX; x <= maxX; x++) {
    let top = -1;
    let bottom = -1;
    for (let y = minY; y <= maxY; y++) {
      if (clean[y * w + x]) {
        if (top === -1) top = y;
        bottom = y;
      }
    }
    if (top !== -1) {
      boundaryPts.push({ x, y: top });
      if (bottom !== top) boundaryPts.push({ x, y: bottom });
    }
  }

  if (boundaryPts.length < 12) return null;
  const hull = computeConvexHull(boundaryPts);
  if (hull.length < 4) return null;

  let bestArea = Infinity;
  let bestTheta = 0;
  let bestCx = 0;
  let bestCy = 0;
  let bestSpanU = 0;
  let bestSpanV = 0;

  for (let i = 0; i < hull.length; i++) {
    const p1 = hull[i];
    const p2 = hull[(i + 1) % hull.length];
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    if (dx === 0 && dy === 0) continue;

    const theta = Math.atan2(dy, dx);
    const cosT = Math.cos(theta);
    const sinT = Math.sin(theta);

    let minU = Infinity;
    let maxU = -Infinity;
    let minV = Infinity;
    let maxV = -Infinity;

    for (const p of hull) {
      const u = p.x * cosT + p.y * sinT;
      const v = -p.x * sinT + p.y * cosT;
      if (u < minU) minU = u;
      if (u > maxU) maxU = u;
      if (v < minV) minV = v;
      if (v > maxV) maxV = v;
    }

    const spanU = maxU - minU;
    const spanV = maxV - minV;
    const area = spanU * spanV;
    if (area > 0 && area < bestArea) {
      bestArea = area;
      bestTheta = theta;
      bestSpanU = spanU;
      bestSpanV = spanV;
      const cu = (minU + maxU) / 2;
      const cv = (minV + maxV) / 2;
      bestCx = cu * cosT - cv * sinT;
      bestCy = cu * sinT + cv * cosT;
    }
  }

  if (!Number.isFinite(bestArea) || bestArea <= 0) return null;

  const axisAlignedArea = Math.max(1, (maxX - minX + 1) * (maxY - minY + 1));

  // Normalize tilt into [-45deg, +45deg] so we straighten to nearest orthogonal axis
  const halfPi = Math.PI / 2;
  const k = Math.round(bestTheta / halfPi);
  const normRad = bestTheta - k * halfPi;
  const angleDeg = (normRad * 180) / Math.PI;
  const isOddSwap = Math.abs(k) % 2 === 1;

  const rawW = isOddSwap ? bestSpanV : bestSpanU;
  const rawH = isOddSwap ? bestSpanU : bestSpanV;

  return {
    cx: bestCx / w,
    cy: bestCy / h,
    width: rawW / w,
    height: rawH / h,
    angleDeg,
    minRectArea: bestArea,
    axisAlignedArea,
  };
}

/**
 * Estimates slight text-line / ruling-line skew angle in [-15°, +15°] via Horizontal Projection Profile Variance.
 * Ideal for slightly skewed full-page A4 scans or close-up ID card scans.
 */
function detectProjectionSkewDegrees(analysis: ForegroundAnalysis): number {
  const { w, h, data, minX, maxX, minY, maxY } = analysis;
  const cx = w / 2;
  const cy = h / 2;
  const edgeX: number[] = [];
  const edgeY: number[] = [];

  const startX = Math.max(2, minX + 2);
  const endX = Math.min(w - 3, maxX - 2);
  const startY = Math.max(2, minY + 2);
  const endY = Math.min(h - 3, maxY - 2);

  for (let y = startY; y <= endY; y++) {
    for (let x = startX; x <= endX; x++) {
      const idx = y * w + x;
      const p = idx * 4;
      const pUp = (idx - w) * 4;
      const pDn = (idx + w) * 4;
      const pLt = (idx - 1) * 4;
      const pRt = (idx + 1) * 4;

      const gy =
        Math.abs(data[pUp] - data[pDn]) +
        Math.abs(data[pUp + 1] - data[pDn + 1]) +
        Math.abs(data[pUp + 2] - data[pDn + 2]);
      const gx =
        Math.abs(data[pLt] - data[pRt]) +
        Math.abs(data[pLt + 1] - data[pRt + 1]) +
        Math.abs(data[pLt + 2] - data[pRt + 2]);

      const lum = 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2];

      // Focus on strong horizontal text strokes / document borders
      if (gy >= 70 && gy >= gx * 0.9 && lum < 235) {
        edgeX.push(x - cx);
        edgeY.push(y - cy);
      }
    }
  }

  if (edgeX.length < 40) return 0;

  // Downsample uniformly if dense
  const step = Math.max(1, Math.floor(edgeX.length / 2200));
  const sx: number[] = [];
  const sy: number[] = [];
  for (let i = 0; i < edgeX.length; i += step) {
    sx.push(edgeX[i]);
    sy.push(edgeY[i]);
  }

  const maxBins = Math.ceil(Math.sqrt(w * w + h * h)) + 4;
  const binOffset = Math.floor(maxBins / 2);
  const hist = new Int32Array(maxBins);

  const scoreAngle = (deg: number): number => {
    const rad = (deg * Math.PI) / 180;
    const sinA = Math.sin(rad);
    const cosA = Math.cos(rad);
    hist.fill(0);
    for (let i = 0; i < sx.length; i++) {
      const p = Math.round(-sx[i] * sinA + sy[i] * cosA) + binOffset;
      if (p >= 0 && p < maxBins) hist[p]++;
    }
    let sumSq = 0;
    for (let b = 0; b < maxBins; b++) {
      const c = hist[b];
      if (c > 0) sumSq += c * c;
    }
    return sumSq;
  };

  const zeroScore = scoreAngle(0);
  let bestDeg = 0;
  let bestScore = zeroScore;

  // Coarse sweep [-15..+15]
  for (let deg = -15; deg <= 15; deg += 1) {
    const s = deg === 0 ? zeroScore : scoreAngle(deg);
    if (s > bestScore) {
      bestScore = s;
      bestDeg = deg;
    }
  }

  // Fine sweep around peak
  const fineStart = bestDeg - 1.25;
  const fineEnd = bestDeg + 1.25;
  for (let deg = fineStart; deg <= fineEnd; deg += 0.25) {
    const s = scoreAngle(deg);
    if (s > bestScore) {
      bestScore = s;
      bestDeg = deg;
    }
  }

  if (Math.abs(bestDeg) < 0.7 || bestScore <= zeroScore * 1.07) {
    return 0;
  }
  return bestDeg;
}

/**
 * Optical foreground detection for flatbed scans (light/white OR dark scanner lids)
 * and document cameras. Handles gradual scanner lid vignetting/shading and dust specks
 * cleanly, returning a tightly trimmed normalized bounding box or null for full-sheet scans.
 */
export function detectForegroundBoundingBox(
  img: HTMLImageElement,
  mode: ScanSizeMode
): CropRectNormalized | null {
  if (mode === 'a4') return null;
  const analysis = analyzeForeground(img, mode);
  return analysis?.rectNorm || null;
}

export async function applyCropRectToDataUrl(
  dataUrl: string,
  rect: CropRectNormalized
): Promise<string> {
  if (typeof document === 'undefined') return dataUrl;
  const img = await loadImage(dataUrl);
  const natW = img.naturalWidth || img.width;
  const natH = img.naturalHeight || img.height;
  if (!natW || !natH) return dataUrl;

  const sx = Math.max(0, Math.round(rect.x * natW));
  const sy = Math.max(0, Math.round(rect.y * natH));
  const sw = Math.max(20, Math.min(natW - sx, Math.round(rect.width * natW)));
  const sh = Math.max(20, Math.min(natH - sy, Math.round(rect.height * natH)));

  const canvas = document.createElement('canvas');
  canvas.width = sw;
  canvas.height = sh;
  const ctx = canvas.getContext('2d');
  if (!ctx) return dataUrl;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, sw, sh);
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
  return canvas.toDataURL('image/jpeg', 0.94);
}

/**
 * Computes a clean top-corner preset crop rectangle (e.g. if scanner scanned full A4
 * and foreground detection did not find clear margins around white background).
 */
export function getCornerPresetRect(
  natW: number,
  natH: number,
  mode: ScanSizeMode
): CropRectNormalized {
  if (mode === 'a4' || mode === 'auto') {
    return { x: 0, y: 0, width: 1, height: 1 };
  }
  const isPortrait = natH >= natW;
  if (mode === 'id_card') {
    return isPortrait
      ? { x: 0.02, y: 0.02, width: 0.48, height: 0.24 }
      : { x: 0.02, y: 0.02, width: 0.34, height: 0.36 };
  }
  return isPortrait
    ? { x: 0.02, y: 0.02, width: 0.66, height: 0.44 }
    : { x: 0.02, y: 0.02, width: 0.48, height: 0.58 };
}

/**
 * Straightens a full-frame image by angleDeg clockwise tilt (rotates by -angleDeg)
 */
async function rotateFullImageToDeskew(
  img: HTMLImageElement,
  tiltDeg: number
): Promise<string> {
  const natW = img.naturalWidth || img.width;
  const natH = img.naturalHeight || img.height;
  const rad = (-tiltDeg * Math.PI) / 180;
  const cosA = Math.abs(Math.cos(rad));
  const sinA = Math.abs(Math.sin(rad));
  const outW = Math.max(natW, Math.round(natW * cosA + natH * sinA));
  const outH = Math.max(natH, Math.round(natW * sinA + natH * cosA));

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return img.src;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, outW, outH);
  ctx.translate(outW / 2, outH / 2);
  ctx.rotate(rad);
  ctx.drawImage(img, -natW / 2, -natH / 2);
  return canvas.toDataURL('image/jpeg', 0.94);
}

/**
 * يصحح ميلان الهوية/المستمسك تلقائياً (يميناً أو يساراً) ويقص حدوده بدقة حسب الوضع المحدد
 */
export async function cropScannedImageByMode(
  dataUrl: string,
  mode: ScanSizeMode
): Promise<string> {
  if (typeof document === 'undefined') {
    return dataUrl;
  }

  try {
    const img = await loadImage(dataUrl);
    const natW = img.naturalWidth || img.width;
    const natH = img.naturalHeight || img.height;
    if (!natW || !natH) return dataUrl;

    const analysis = analyzeForeground(img, mode);
    if (!analysis) return dataUrl;

    // 1. إذا كان المستمسك معزولاً على سطح السكنر، نستخدم مستطيل الإحاطة الأصغر (Convex Hull + Rotating Calipers)
    if (mode !== 'a4' && analysis.rectNorm && !analysis.fillsFrame) {
      const minRect = findMinAreaBoundingRect(analysis);
      if (
        minRect &&
        Math.abs(minRect.angleDeg) >= 0.75 &&
        minRect.minRectArea < minRect.axisAlignedArea * 0.985
      ) {
        const cxNat = minRect.cx * natW;
        const cyNat = minRect.cy * natH;
        const padW = Math.max(12, Math.round(minRect.width * natW * 0.022));
        const padH = Math.max(12, Math.round(minRect.height * natH * 0.022));
        const outW = Math.max(40, Math.round(minRect.width * natW) + padW);
        const outH = Math.max(40, Math.round(minRect.height * natH) + padH);

        const canvas = document.createElement('canvas');
        canvas.width = outW;
        canvas.height = outH;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, outW, outH);
          ctx.translate(outW / 2, outH / 2);
          ctx.rotate((-minRect.angleDeg * Math.PI) / 180);
          ctx.drawImage(img, -cxNat, -cyNat);
          return canvas.toDataURL('image/jpeg', 0.94);
        }
      }

      return await applyCropRectToDataUrl(dataUrl, analysis.rectNorm);
    }

    // 2. للوثائق الكاملة (A4) أو الصور المملوءة: نفحص ميلان السطور/الحواف ونعدّله تلقائياً
    const skewDeg = detectProjectionSkewDegrees(analysis);
    if (Math.abs(skewDeg) >= 0.7) {
      return await rotateFullImageToDeskew(img, skewDeg);
    }

    return dataUrl;
  } catch {
    return dataUrl;
  }
}
