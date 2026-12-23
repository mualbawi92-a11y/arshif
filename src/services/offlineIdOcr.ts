import { createWorker, OEM, PSM, type Worker } from 'tesseract.js';
import { ExtractedIdentityData } from '../types';

function normalizeDigits(text: string): string {
  return String(text || '')
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)));
}

function cleanArabicText(line: string): string {
  return normalizeDigits(line)
    .replace(/[\u064B-\u065F\u0670]/g, '') // strip Arabic diacritics
    .replace(/[|_=~`^*•·]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const NOISE_WORDS = [
  'جمهورية',
  'العراق',
  'العراقية',
  'وزارة',
  'الداخلية',
  'المديرية',
  'مديرية',
  'العامة',
  'الاحوال',
  'الأحوال',
  'المدنية',
  'والجوازات',
  'والاقامة',
  'والإقامة',
  'البطاقة',
  'الوطنية',
  'الموحدة',
  'بطاقة',
  'السكن',
  'جواز',
  'سفر',
  'هوية',
  'تاريخ',
  'الاصدار',
  'الإصدار',
  'الانتهاء',
  'النفاذ',
  'التولد',
  'الميلاد',
  'محل',
  'الولادة',
  'الديانة',
  'الجنسية',
  'عراقي',
  'عراقية',
  'الجنس',
  'ذكر',
  'انثى',
  'أنثى',
  'الرقم',
  'الوطني',
  'القيد',
  'الصحيفة',
  'السجل',
  'المحافظة',
  'القضاء',
  'الناحية',
  'الام',
  'الأم',
  'فصيلة',
  'الدم',
  'المهنة',
  'توقيع',
  'المدير',
  'العام',
  'ساري',
  'المفعول',
  'REPUBLIC',
  'IRAQ',
  'MINISTRY',
  'INTERIOR',
  'NATIONAL',
  'IDENTITY',
  'CARD',
  'PASSPORT',
  'SURNAME',
  'GIVEN',
  'NAME',
  'DATE',
  'BIRTH',
  'EXPIRY',
];

function stripLabelPrefix(line: string): string {
  return line
    .replace(
      /^(?:الاسم\s*الثلاثي|الاسم\s*الكامل|اسم\s*صاحب\s*الهوية|الاسم|اسم\s*الاب|اسم\s*الأب|الاب|الأب|الجد|اللقب|ناو|باوك|باپير|full\s*name|name|given\s*names?|surname)\s*[:：\-ـ]*\s*/i,
      ''
    )
    .trim();
}

function isLikelyArabicName(candidate: string): boolean {
  const cleaned = candidate.replace(/[^\u0621-\u064A\s]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!cleaned || cleaned.length < 5) return false;
  const words = cleaned.split(' ').filter((w) => w.length >= 2);
  if (words.length < 2 || words.length > 5) return false;

  const lower = cleaned.toLowerCase();
  for (const noise of NOISE_WORDS) {
    if (words.some((w) => w === noise.toLowerCase())) {
      return false;
    }
    if (lower.includes(noise.toLowerCase()) && words.length <= 2) {
      return false;
    }
  }
  return true;
}

function formatMrzDate(yymmdd: string, isExpiry = false): string {
  if (!/^\d{6}$/.test(yymmdd)) return '';
  const yy = Number(yymmdd.slice(0, 2));
  const mm = yymmdd.slice(2, 4);
  const dd = yymmdd.slice(4, 6);
  const currentTwoDigitYear = new Date().getFullYear() % 100;
  const yyyy = isExpiry
    ? 2000 + yy
    : yy > currentTwoDigitYear + 2
    ? 1900 + yy
    : 2000 + yy;
  return `${yyyy}-${mm}-${dd}`;
}

function parseMrzLines(rawText: string): Partial<ExtractedIdentityData> | null {
  const lines = normalizeDigits(rawText)
    .toUpperCase()
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, '').replace(/[^A-Z0-9<]/g, ''))
    .filter((l) => l.length >= 24 && l.includes('<'));

  if (lines.length === 0) return null;

  // TD3 Passport (2 lines x 44 chars)
  for (let i = 0; i < lines.length - 1; i++) {
    const l1 = lines[i];
    const l2 = lines[i + 1];
    if (l1.startsWith('P') && l1.includes('<<')) {
      const nameSection = l1.slice(5);
      const [surnamePart, givenPart = ''] = nameSection.split('<<');
      const fullName = [givenPart, surnamePart]
        .join(' ')
        .replace(/<+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      const mrzMatch = l2.match(/^([A-Z0-9<]{8,10})\d([A-Z]{3})(\d{6})\d[MFX<](\d{6})/);
      if (mrzMatch) {
        const docNum = mrzMatch[1].replace(/</g, '').trim();
        return {
          fullName,
          idNumber: docNum,
          documentType: 'جواز سفر',
          nationality: mrzMatch[2] === 'IRQ' ? 'عراقي' : mrzMatch[2],
          dateOfBirth: formatMrzDate(mrzMatch[3], false),
          expiryDate: formatMrzDate(mrzMatch[4], true),
        };
      }
      if (fullName) {
        return { fullName, documentType: 'جواز سفر' };
      }
    }
  }

  // TD1 ID Card (3 lines x 30 chars, e.g. Iraqi National Card back)
  for (let i = 0; i < lines.length - 2; i++) {
    const l1 = lines[i];
    const l2 = lines[i + 1];
    const l3 = lines[i + 2];
    if (/^[IC][A-Z<]/.test(l1) && l3.includes('<<')) {
      const docNum = l1.slice(5, 14).replace(/</g, '').trim();
      const optionalNationalId = (l1.slice(15) + l2.slice(18, 29)).replace(/</g, '').match(/\d{12}/)?.[0];
      const dobMatch = l2.match(/^(\d{6})\d[MFX<](\d{6})\d([A-Z]{3})/);
      const [surnamePart, givenPart = ''] = l3.split('<<');
      const fullName = [givenPart, surnamePart]
        .join(' ')
        .replace(/<+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      return {
        fullName,
        idNumber: optionalNationalId || docNum,
        documentType: 'البطاقة الوطنية',
        nationality: dobMatch?.[3] === 'IRQ' ? 'عراقي' : dobMatch?.[3] || '',
        dateOfBirth: dobMatch ? formatMrzDate(dobMatch[1], false) : '',
        expiryDate: dobMatch ? formatMrzDate(dobMatch[2], true) : '',
      };
    }
  }

  return null;
}

export function parseIdentityFromOcrText(rawText: string): ExtractedIdentityData {
  const normalized = normalizeDigits(rawText);
  const mrz = parseMrzLines(normalized);

  const lines = normalized
    .split(/\r?\n/)
    .map(cleanArabicText)
    .filter(Boolean);

  // 1. Extract ID / National / Document Number
  let idNumber = mrz?.idNumber || '';

  // Priority A: 12-digit Iraqi National ID (starts with 19xx or 20xx or any clean 12-digit run)
  if (!idNumber || !/^\d{12}$/.test(idNumber)) {
    const iraqiNationalMatch =
      normalized.match(/(?:الوطني|الرقم\s*الوطني|رقم\s*الهوية|الهوية|ID\s*No\.?|National\s*ID)\D{0,18}((?:19|20)\d{10}|\d{10,13})/i) ||
      normalized.match(/\b((?:19|20)\d{10})\b/) ||
      normalized.match(/\b(\d{12})\b/);
    if (iraqiNationalMatch?.[1]) {
      idNumber = iraqiNationalMatch[1].trim();
    }
  }

  // Priority B: Iraqi Unified Card number (e.g. A12345678 / E25700642) or Passport number
  if (!idNumber) {
    const docAlphaNumMatch =
      normalized.match(/(?:رقم\s*البطاقة|رقم\s*الجواز|رقم\s*الوثيقة|Passport\s*No\.?|Card\s*No\.?)\D{0,14}([A-Z]\d{7,9}|\d{7,11})/i) ||
      normalized.match(/\b([A-Z]\d{7,9})\b/);
    if (docAlphaNumMatch?.[1]) {
      idNumber = docAlphaNumMatch[1].trim();
    }
  }

  // Priority C: Any standalone 7-11 digit ID/Civil number (excluding dates like 20250101? skip 8 digits starting with 19/20 only if date-like)
  if (!idNumber) {
    const candidateDigits = normalized.match(/\b\d{7,11}\b/g) || [];
    const filtered = candidateDigits.find((num) => !/^(19|20)\d{2}(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])$/.test(num));
    if (filtered) {
      idNumber = filtered;
    }
  }

  // 2. Extract Full Name (Arabic priority, fallback to MRZ / English)
  let fullName = '';
  let firstName = '';
  let fatherName = '';
  let grandName = '';

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    const fullLabelMatch = line.match(
      /(?:الاسم\s*الثلاثي|الاسم\s*الكامل|اسم\s*صاحب\s*الهوية|الاسم)\s*[:：\-ـ]?\s*(.+)$/
    );
    if (fullLabelMatch?.[1]) {
      const stripped = stripLabelPrefix(fullLabelMatch[1]).replace(/\d+/g, '').trim();
      if (isLikelyArabicName(stripped) && stripped.length > fullName.length) {
        fullName = stripped;
      } else if (!firstName && /^[\u0621-\u064A]{2,18}$/.test(stripped) && !NOISE_WORDS.includes(stripped)) {
        firstName = stripped;
      }
    }

    const fatherMatch = line.match(/(?:اسم\s*الاب|اسم\s*الأب|الاب|الأب|باوك)\s*[:：\-ـ]?\s*([\u0621-\u064A\s]{2,24})/);
    if (fatherMatch?.[1] && !fatherName) {
      const val = fatherMatch[1].trim().split(' ')[0];
      if (val && !NOISE_WORDS.includes(val)) fatherName = val;
    }

    const grandMatch = line.match(/(?:الجد|اسم\s*الجد|باپير)\s*[:：\-ـ]?\s*([\u0621-\u064A\s]{2,24})/);
    if (grandMatch?.[1] && !grandName) {
      const val = grandMatch[1].trim().split(' ')[0];
      if (val && !NOISE_WORDS.includes(val)) grandName = val;
    }
  }

  if (!fullName && (firstName || fatherName)) {
    const composed = [firstName, fatherName, grandName].filter(Boolean).join(' ').trim();
    if (composed.length >= 4) {
      fullName = composed;
    }
  }

  // Fallback: scan lines for the best clean 2-4 word Arabic name line
  if (!fullName) {
    const arabicCandidates = lines
      .map((l) => stripLabelPrefix(l).replace(/[^\u0621-\u064A\s]/g, ' ').replace(/\s+/g, ' ').trim())
      .filter(isLikelyArabicName);
    if (arabicCandidates.length > 0) {
      // Prefer 3-4 word names
      arabicCandidates.sort((a, b) => {
        const aw = a.split(' ').length;
        const bw = b.split(' ').length;
        const aScore = aw === 3 ? 10 : aw === 4 ? 9 : aw === 2 ? 6 : 3;
        const bScore = bw === 3 ? 10 : bw === 4 ? 9 : bw === 2 ? 6 : 3;
        return bScore - aScore || b.length - a.length;
      });
      fullName = arabicCandidates[0];
    }
  }

  if (!fullName && mrz?.fullName) {
    fullName = mrz.fullName;
  }

  // 3. Extract Dates & Document Type
  let documentType = mrz?.documentType || 'وثيقة هوية';
  if (/البطاقة\s*الوطنية|الموحدة/.test(normalized)) documentType = 'البطاقة الوطنية';
  else if (/جواز\s*سفر|PASSPORT/i.test(normalized)) documentType = 'جواز سفر';
  else if (/بطاقة\s*سكن|السكن/.test(normalized)) documentType = 'بطاقة سكن';
  else if (/احوال|الأحوال/.test(normalized)) documentType = 'هوية أحوال';

  const dateMatches = normalized.match(/\b(?:19|20)\d{2}[\/\-](?:0?[1-9]|1[0-2])[\/\-](?:0?[1-9]|[12]\d|3[01])\b/g) || [];
  const dmyMatches = normalized.match(/\b(?:0?[1-9]|[12]\d|3[01])[\/\-](?:0?[1-9]|1[0-2])[\/\-](?:19|20)\d{2}\b/g) || [];
  const normalizedDates = [
    ...dateMatches.map((d) => d.replace(/\//g, '-')),
    ...dmyMatches.map((d) => {
      const [dd, mm, yyyy] = d.split(/[\/\-]/);
      return `${yyyy}-${mm.padStart(2, '0')}-${dd.padStart(2, '0')}`;
    }),
  ];

  const dob =
    mrz?.dateOfBirth ||
    normalizedDates.find((d) => Number(d.slice(0, 4)) <= new Date().getFullYear() - 10) ||
    '';
  const expiry =
    mrz?.expiryDate ||
    normalizedDates.find((d) => Number(d.slice(0, 4)) >= new Date().getFullYear() - 1) ||
    '';

  return {
    fullName,
    idNumber,
    documentType,
    dateOfBirth: dob,
    expiryDate: expiry,
    nationality: mrz?.nationality || (/عراق|IRQ/i.test(normalized) ? 'عراقي' : ''),
    authenticityStatus: 'unknown',
    source: 'offline_ai',
  };
}

async function preprocessImageForOcr(dataUrl: string): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const targetMinWidth = 1400;
        const scale = img.width < targetMinWidth ? Math.min(2.5, targetMinWidth / Math.max(1, img.width)) : 1;
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
        // Slight grayscale + contrast boost improves Arabic & digit OCR accuracy on ID cards
        ctx.filter = 'grayscale(100%) contrast(1.32) brightness(1.04)';
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/png'));
      } catch {
        resolve(dataUrl);
      }
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

let sharedWorkerPromise: Promise<Worker> | null = null;
let workerQueue: Promise<any> = Promise.resolve();

async function getOfflineWorker(): Promise<Worker> {
  if (!sharedWorkerPromise) {
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    sharedWorkerPromise = createWorker(['ara', 'eng'], OEM.LSTM_ONLY, {
      workerPath: `${origin}/ocr/worker.min.js`,
      corePath: `${origin}/ocr/core`,
      langPath: `${origin}/ocr/lang`,
      gzip: true,
      workerBlobURL: false,
      cacheMethod: 'write',
    }).then(async (worker) => {
      await worker.setParameters({
        tessedit_pageseg_mode: PSM.AUTO,
        preserve_interword_spaces: '1',
      });
      return worker;
    }).catch((err) => {
      sharedWorkerPromise = null;
      throw err;
    });
  }
  return sharedWorkerPromise;
}

export class OfflineIdOcrService {
  /**
   * Built-in 100% offline neural OCR engine (Tesseract LSTM WASM + local ara/eng models).
   * Runs directly inside the browser with zero internet connectivity required.
   */
  public static async extractFromImages(imagesDataUrls: string[]): Promise<ExtractedIdentityData> {
    const validImages = imagesDataUrls.filter((img) => /^data:image\//i.test(img));
    if (validImages.length === 0) {
      throw new Error('القراءة الآلية تدعم الصور الممسوحة أو المصورة');
    }

    const task = workerQueue.then(async () => {
      const worker = await getOfflineWorker();
      let combinedText = '';
      for (const img of validImages.slice(0, 2)) {
        const prepared = await preprocessImageForOcr(img);
        const result = await worker.recognize(prepared, { rotateAuto: true });
        if (result?.data?.text) {
          combinedText += '\n' + result.data.text;
        }
      }
      return parseIdentityFromOcrText(combinedText);
    });

    workerQueue = task.catch(() => undefined);
    return task;
  }
}
