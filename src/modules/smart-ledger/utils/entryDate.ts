/**
 * أدوات موحدة لإدارة تواريخ القيود والحركات المالية والسماح بالتسجيل بتاريخ سابق
 */

export function getLocalTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getLocalTimeHHMM(): string {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

/**
 * يحول أي نص تاريخ مدخل (YYYY-MM-DD أو DD/MM/YYYY أو YYYY/MM/DD أو YYYY-MM-DD HH:mm)
 * إلى صيغة ISO القياسية YYYY-MM-DD
 */
export function normalizeToIsoDate(input?: string | null, monthFirst = false): string {
  if (!input) return getLocalTodayIso();
  const raw = String(input).trim();
  if (!raw) return getLocalTodayIso();

  // YYYY-MM-DD أو YYYY-MM-DD HH:mm أو YYYY-MM-DDTHH:mm
  const isoMatch = raw.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (isoMatch) {
    const [, y, m, d] = isoMatch;
    const mi = Number(m);
    const di = Number(d);
    if (mi >= 1 && mi <= 12 && di >= 1 && di <= 31) {
      return `${y}-${String(mi).padStart(2, '0')}-${String(di).padStart(2, '0')}`;
    }
  }

  // DD/MM/YYYY أو MM/DD/YYYY (أو بشرطة -)
  const slashMatch = raw.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
  if (slashMatch) {
    const [, a, b, y] = slashMatch;
    const ai = Number(a);
    const bi = Number(b);
    let day = ai;
    let month = bi;
    if (monthFirst) {
      if (ai <= 12 && bi <= 31) {
        month = ai;
        day = bi;
      }
    } else if (bi > 12 && ai <= 12) {
      month = ai;
      day = bi;
    }
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${y}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }

  return getLocalTodayIso();
}

/**
 * يستخرج الوقت بصيغة HH:mm من نص تاريخ محفوظ أو يعيد الوقت المحلي الحالي
 */
export function extractTimeHHMM(dateTimeStr?: string | null): string {
  if (dateTimeStr) {
    const match = String(dateTimeStr).match(/(\d{1,2}:\d{2})/);
    if (match) return match[1].padStart(5, '0');
  }
  return getLocalTimeHHMM();
}

/**
 * يبني طابع القيد النهائي YYYY-MM-DD HH:mm اعتماداً على التاريخ المختار من المستخدم
 * ليعمل بشكل فوري ودقيق في كشف الحساب وميزان المراجعة وحركة الصندوق والتقارير
 */
export function buildEntryTimestamp(
  dateInput?: string | null,
  fallbackTimeSource?: string | null,
  monthFirst = false
): string {
  const isoDate = normalizeToIsoDate(dateInput, monthFirst);
  const timeStr = extractTimeHHMM(fallbackTimeSource);
  return `${isoDate} ${timeStr}`;
}
