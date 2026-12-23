import { CurrencyItem } from '../types';

export const ENGLISH_CURRENCY_NAMES: Record<string, string> = {
  USD: 'United States Dollar',
  EUR: 'Euro',
  TRY: 'Turkish Lira',
  AED: 'UAE Dirham',
  AUD: 'Australian Dollar',
  KWD: 'Kuwaiti Dinar',
  GBP: 'Pound Sterling',
  SAR: 'Saudi Riyal',
  CAD: 'Canadian Dollar',
  JOD: 'Jordanian Dinar',
  QAR: 'Qatari Riyal',
  BHD: 'Bahraini Dinar',
  OMR: 'Omani Rial',
  EGP: 'Egyptian Pound',
  CHF: 'Swiss Franc',
  IRR: 'Iranian Toman',
  SYP: 'Syrian Pound',
  LBP: 'Lebanese Pound',
  YER: 'Yemeni Rial',
  LYD: 'Libyan Dinar',
  TND: 'Tunisian Dinar',
  DZD: 'Algerian Dinar',
  MAD: 'Moroccan Dirham',
  SDG: 'Sudanese Pound',
  SEK: 'Swedish Krona',
  NOK: 'Norwegian Krone',
  DKK: 'Danish Krone',
  CNY: 'Chinese Yuan',
  JPY: 'Japanese Yen',
  INR: 'Indian Rupee',
  PKR: 'Pakistani Rupee',
  RUB: 'Russian Ruble',
  NZD: 'New Zealand Dollar',
  SGD: 'Singapore Dollar',
  MYR: 'Malaysian Ringgit',
  THB: 'Thai Baht',
  IDR: 'Indonesian Rupiah',
  KRW: 'South Korean Won',
  PHP: 'Philippine Peso',
  BRL: 'Brazilian Real',
  ZAR: 'South African Rand',
  GOLD_21: 'Gold Mithqal 21K',
  GOLD_24: 'Gold Mithqal 24K',
  GOLD_18: 'Gold Mithqal 18K',
  GOLD_OZ: 'Gold Ounce ($)',
  SILVER: 'Silver Ounce ($)',
  USDT: 'Tether USD₮',
  BTC: 'Bitcoin',
  ETH: 'Ethereum',
};

export const ARABIC_CURRENCY_NAMES: Record<string, string> = {
  USD: 'الدولار الأمريكي',
  EUR: 'اليورو',
  TRY: 'الليرة التركية',
  AED: 'الدرهم الإماراتي',
  AUD: 'الدولار الأسترالي',
  KWD: 'الدينار الكويتي',
  GBP: 'الجنيه الإسترليني',
  SAR: 'الريال السعودي',
  CAD: 'الدولار الكندي',
  JOD: 'الدينار الأردني',
  QAR: 'الريال القطري',
  BHD: 'الدينار البحريني',
  OMR: 'الريال العماني',
  EGP: 'الجنيه المصري',
  CHF: 'الفرنك السويسري',
  IRR: 'تومان إيراني',
  SYP: 'ليرة سورية',
  LBP: 'ليرة لبنانية',
  YER: 'الريال اليمني',
  LYD: 'الدينار الليبي',
  TND: 'الدينار التونسي',
  DZD: 'الدينار الجزائري',
  MAD: 'الدرهم المغربي',
  SDG: 'الجنيه السوداني',
  SEK: 'الكرون السويدي',
  NOK: 'الكرون النرويجي',
  DKK: 'الكرون الدانماركي',
  CNY: 'اليوان الصيني',
  JPY: 'الين الياباني',
  INR: 'الروبية الهندية',
  PKR: 'الروبية الباكستانية',
  RUB: 'الروبل الروسي',
  NZD: 'الدولار النيوزيلندي',
  SGD: 'الدولار السنغافوري',
  MYR: 'الرينغيت الماليزي',
  THB: 'البات التايلندي',
  IDR: 'الروبية الإندونيسية',
  KRW: 'الوون الكوري',
  PHP: 'البيزو الفلبيني',
  BRL: 'الريال البرازيلي',
  ZAR: 'الراند الجنوب أفريقي',
  GOLD_21: 'مثقال ذهب عيار 21',
  GOLD_24: 'مثقال ذهب عيار 24',
  GOLD_18: 'مثقال ذهب عيار 18',
  GOLD_OZ: 'أونصة الذهب عالمياً ($)',
  SILVER: 'أونصة الفضة عالمياً ($)',
  USDT: 'تيذر دولار رقمي (USDT)',
  BTC: 'بيتكوين (Bitcoin)',
  ETH: 'إيثيريوم (Ethereum)',
};

export function getEnglishName(currency: CurrencyItem): string {
  if (currency.nameEn && currency.nameEn.trim()) {
    return currency.nameEn;
  }
  const code = (currency.code || '').toUpperCase();
  return ENGLISH_CURRENCY_NAMES[code] || currency.code || '';
}

export function getArabicName(currency: CurrencyItem): string {
  if (currency.nameAr && currency.nameAr.trim()) {
    return currency.nameAr;
  }
  const code = (currency.code || '').toUpperCase();
  return ARABIC_CURRENCY_NAMES[code] || currency.code || '';
}

export function getUnitSubtitle(currency: CurrencyItem): string {
  if (currency.unitNameAr && currency.unitNameAr.trim()) {
    const trimmed = currency.unitNameAr.trim();
    if (trimmed.startsWith('لكل')) return trimmed;
    return `لكل ${trimmed}`;
  }
  const unit = currency.unit || 100;
  const name = currency.nameAr || currency.code;
  return `لكل ${unit} ${name}`;
}
