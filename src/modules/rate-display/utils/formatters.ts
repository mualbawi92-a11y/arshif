export const toEnglishDigits = (str: string): string => {
  if (!str) return '';
  return str
    .replace(/[\u0660-\u0669]/g, (d) => (d.charCodeAt(0) - 1632).toString())
    .replace(/[\u06f0-\u06f9]/g, (d) => (d.charCodeAt(0) - 1776).toString());
};

/**
 * Formats any number or numeric string precisely.
 * Supports very small decimals (e.g. 0.000000015) without scientific notation or rounding to zero,
 * while formatting whole numbers and large numbers with comma separators (e.g. 154,500).
 */
export const formatPreciseNumber = (val: number | string | null | undefined): string => {
  if (val === null || val === undefined || val === '') return '0';
  let str = toEnglishDigits(String(val)).replace(/,/g, '').trim();
  if (str === '0' || str === '') return '0';

  // If scientific notation e.g. 1.5e-8 or 1.5E-8
  if (str.includes('e-') || str.includes('E-')) {
    const num = Number(str);
    if (!isNaN(num)) {
      str = num.toFixed(18).replace(/0+$/, '');
    }
  }

  // If decimal number
  if (str.includes('.')) {
    const [intPart, decPart] = str.split('.');
    let formattedInt = '0';
    try {
      formattedInt = new Intl.NumberFormat('en-US').format(BigInt(intPart || '0'));
    } catch {
      formattedInt = intPart || '0';
    }
    return decPart !== undefined ? `${formattedInt}.${decPart}` : formattedInt;
  }

  const num = Number(str);
  if (!isNaN(num)) {
    return new Intl.NumberFormat('en-US').format(num);
  }
  return str;
};

export const formatNumber = (val: number | string | null | undefined): string => {
  return formatPreciseNumber(val);
};

export const formatIQD = (val: number | string, showCurrencySymbol = true): string => {
  const formatted = formatNumber(val);
  return showCurrencySymbol ? `${formatted} د.ع` : formatted;
};

export const getCurrentTimeArabic = (): string => {
  const time = new Date().toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });
  return toEnglishDigits(time);
};

export const getCurrentDateArabic = (): string => {
  const rawDate = new Date().toLocaleDateString('ar-IQ-u-nu-latn', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
  return toEnglishDigits(rawDate);
};

// Safe LocalStorage helpers
export const loadSavedData = <T>(key: string, fallback: T): T => {
  try {
    const item = localStorage.getItem(key);
    return item ? JSON.parse(item) : fallback;
  } catch (e) {
    console.error(`Failed to load ${key} from localStorage:`, e);
    return fallback;
  }
};

export const saveLocalData = <T>(key: string, data: T): void => {
  try {
    if (key === 'shop_info_v60' && data && typeof data === 'object') {
      const shop = data as any;
      if (shop.adsConfig && Array.isArray(shop.adsConfig.ads)) {
        // Strip huge inline base64 from local storage cache to guarantee it never exceeds 5MB browser quota
        const safeAds = shop.adsConfig.ads.map((ad: any) => {
          if (ad && typeof ad.url === 'string' && ad.url.startsWith('data:') && ad.url.length > 300000) {
            // Keep preview prefix without blowing localStorage quota
            return { ...ad, url: ad.url.substring(0, 100) };
          }
          return ad;
        });
        const safeShop = { ...shop, adsConfig: { ...shop.adsConfig, ads: safeAds } };
        localStorage.setItem(key, JSON.stringify(safeShop));
        return;
      }
    }
    localStorage.setItem(key, JSON.stringify(data));
  } catch (e) {
    console.warn(`Failed to save ${key} to localStorage (quota or disabled):`, e);
  }
};
