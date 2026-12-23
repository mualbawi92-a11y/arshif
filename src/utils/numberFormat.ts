/**
 * Converts Arabic-Indic (٠-٩) and Extended Arabic-Indic (۰-۹) digits to English ASCII digits (0-9).
 */
export const toEnglishDigits = (str: string): string => {
  if (!str) return '';
  return str
    .replace(/[\u0660-\u0669]/g, (d) => (d.charCodeAt(0) - 1632).toString())
    .replace(/[\u06f0-\u06f9]/g, (d) => (d.charCodeAt(0) - 1776).toString());
};

/**
 * Formats a numeric string or number with thousand commas while preserving decimals
 * (including trailing decimal points like "150." or very small crypto decimals like "0.000000015").
 */
export const formatAmountWithCommas = (
  val: string | number | null | undefined,
  options?: { allowNegative?: boolean }
): string => {
  if (val === null || val === undefined || val === '') return '';
  let str = typeof val === 'number' ? String(val) : toEnglishDigits(String(val));
  str = str.replace(/,/g, '').trim();
  if (!str) return '';

  // Handle scientific notation from numbers (e.g. 1.5e-8)
  if (/^-?\d+(\.\d+)?[eE][+-]?\d+$/.test(str)) {
    const num = Number(str);
    if (!isNaN(num)) {
      if (Math.abs(num) < 1 && num !== 0) {
        str = num.toFixed(18).replace(/0+$/, '').replace(/\.$/, '');
      } else {
        str = String(num);
      }
    }
  }

  let isNegative = false;
  if (options?.allowNegative && str.startsWith('-')) {
    isNegative = true;
    str = str.slice(1);
  }

  const cleaned = str.replace(/[^0-9.]/g, '');
  if (!cleaned) return isNegative ? '-' : '';

  const firstDotIdx = cleaned.indexOf('.');
  let intPart = firstDotIdx === -1 ? cleaned : cleaned.slice(0, firstDotIdx);
  const decPart = firstDotIdx === -1 ? undefined : cleaned.slice(firstDotIdx + 1).replace(/\./g, '');

  if (intPart.length > 1 && intPart.startsWith('0')) {
    intPart = intPart.replace(/^0+/, '') || '0';
  }
  if (intPart === '' && firstDotIdx !== -1) {
    intPart = '0';
  }

  const formattedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const prefix = isNegative ? '-' : '';

  return decPart !== undefined ? `${prefix}${formattedInt}.${decPart}` : `${prefix}${formattedInt}`;
};

/**
 * Strips thousand commas and converts Arabic digits before parsing to a finite float.
 */
export const parseFormattedNumber = (val: string | number | null | undefined): number => {
  if (typeof val === 'number') return isFinite(val) ? val : 0;
  if (val === null || val === undefined) return 0;
  const cleaned = toEnglishDigits(String(val)).replace(/,/g, '').trim();
  if (!cleaned || cleaned === '-' || cleaned === '.') return 0;
  const parsed = parseFloat(cleaned);
  return isNaN(parsed) || !isFinite(parsed) ? 0 : parsed;
};
