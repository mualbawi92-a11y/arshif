export type TrendType = 'up' | 'down' | 'stable';

export interface CurrencyItem {
  id: string;
  code: string;
  nameAr: string;
  nameEn: string;
  flag: string;
  buyPrice: number; // IQD price shown on display screen
  sellPrice: number; // IQD price shown on display screen
  buyPriceUsd?: number; // Price in USD (e.g. 107 or 120 $)
  sellPriceUsd?: number; // Price in USD (e.g. 108 or 120 $)
  priceCalculationMode?: 'usd_rate' | 'manual_iqd'; // 'usd_rate' multiplies USD price by USD/IQD rate
  unit: number; // e.g., 100 for $100 or 100 EUR, 1 for 1 JOD
  unitNameAr: string; // e.g. "لكل 100 يورو"
  trend: TrendType;
  lastUpdated: string;
  isGold?: boolean;
  notes?: string;
  enabled: boolean;
}

export interface UsdRateData {
  buy100: number; // Buying price in IQD per 100 USD (e.g. 153250)
  sell100: number; // Selling price in IQD per 100 USD (e.g. 153750)
  officialRate100: number; // Central bank official rate (e.g. 132000)
  trend: TrendType;
  lastUpdated: string;
  notes: string;
  unitMode: '100usd' | '1usd';
}

export interface ShopInfo {
  name: string;
  subTitle: string;
  phone: string;
  location: string;
  tickerText: string;
  logoIcon: string;
  logoImageUrl?: string;
  showOfficialRate: boolean;
  showTicker: boolean;
  showGoldSection: boolean;
  pinCode?: string;
  fontFamily?: 'cairo' | 'tajawal' | 'alexandria' | 'ibm-plex' | 'almarai' | 'noto-sans' | 'kufi';
  fontSize?: 'compact' | 'normal' | 'large' | 'extra-large';
  fontSizePx?: number; // Numeric font size in pixels (e.g. 14, 16, 18, 20, 24)
  fontWeight?: 'normal' | 'semibold' | 'bold' | 'black';
  tickerSpeedSeconds?: number; // Speed of ticker animation in seconds (default 55s for slow smooth reading)
  theme?: 'sky' | 'white' | 'black' | 'light' | 'dark'; // Display screen theme per company (sky = سمائي فاتح بلمعة, black = أسود ملكي بلمعة, white = أبيض كلاسيكي)
  currencyPriceFontSizePx?: number; // Custom font size for currency buy/sell numbers on display screen (e.g. 24, 28, 32, 36)
  currencyPriceFontFamily?: 'mono' | 'cairo' | 'tajawal' | 'alexandria' | 'ibm-plex' | 'almarai'; // Font style for currency prices
  currencyPriceFontWeight?: 'bold' | 'black'; // Weight for currency prices
  currencyNameFontSizePx?: number; // Custom font size for currency names (e.g. 16, 18, 22)
  flagWidthPx?: number; // Custom flag width in pixels for currency tables (e.g. 32, 40, 48, 56, 64)
  usdFlagWidthPx?: number; // Custom flag width in pixels for USD cards (e.g. 32, 40, 48, 56)
  tableRowHeightPx?: number; // Custom row height / spacing in pixels (e.g. 38, 42, 48, 54) to eliminate excessive gaps
  usdPriceFontSizePx?: number; // Custom font size for USD buy/sell numbers on display screen (e.g. 50, 70, 90, 110, 130)
  tickerBadgeText?: string; // Custom badge label before ticker message (e.g. "تنويه البورصة:")
  tickerBranchesText?: string; // Custom branches & services text in ticker
  tickerMottoText?: string; // Custom company motto / slogan in ticker
  tickerCustomText?: string; // Additional custom announcements
  tickerDirection?: 'rtl' | 'ltr'; // Direction of ticker scrolling (rtl = reversed direction, ltr = standard)
  showTickerPhone?: boolean; // Show phone number in ticker
  showTickerLocation?: boolean; // Show address/location in ticker
  showTickerBranches?: boolean; // Show branches text in ticker
  showTickerMotto?: boolean; // Show motto in ticker
  customDomain?: string; // Custom domain or Public IP for online access (e.g. "ataarates.net" or "85.114.23.10")
  serverPort?: number; // Port used for direct online access (e.g. 8844, 80, 443, 3000)
  enableHttps?: boolean; // Whether HTTPS is configured for the domain
  customWebsiteUrl?: string; // Custom website/display URL configured by admin
  customWebAppDisplayUrl?: string; // Custom Web App URL dedicated to display screen only
  customWebAppAdminUrl?: string; // Custom Web App URL dedicated to admin control panel
  selectedLinkBranch?: string; // Preferred branch slug for generated display links
  adsConfig?: CommercialAdsConfig; // Fullscreen TV APK Takeover Ads Configuration
}

export interface CommercialAdItem {
  id: string;
  title: string;
  type: 'image' | 'video';
  url: string; // Image/video direct URL or data: base64
  durationSeconds: number; // Display duration for images in seconds (e.g. 15)
  fitMode?: 'cover' | 'contain'; // 'cover' fills 100% screen, 'contain' shows full image/video with black letterbox
  enabled: boolean;
  createdAt?: string;
}

export interface CommercialAdsConfig {
  enabled: boolean; // Master toggle: whether full-screen takeover ads are active on TV APK
  intervalMinutes: number; // Interval between ads in minutes (e.g. 10)
  intervalSeconds?: number; // Custom interval in seconds for fine precision (e.g. 300)
  playOrder: 'sequential' | 'random'; // Sequential order (1, 2, 3...) or random selection
  startAfterSaveDelaySeconds?: number; // Delay in seconds to start first ad after saving (0 = immediately, -1 = wait normal interval)
  adsUpdatedAt?: number; // Timestamp of last ads save to detect post-save trigger
  ads: CommercialAdItem[]; // List of registered image and video ads
}

export type ThemeMode = 'borsa-dark' | 'modern-light' | 'gold-classic' | 'neon-cyber';
export type AppViewMode = 'display-main' | 'admin-panel';

export interface PriceHistoryLog {
  id: string;
  timestamp: string;
  title: string;
  detail: string;
}

export interface AppUserPermissions {
  canEditUsd: boolean; // تغيير سعر الدينار والدولار فقط
  canEditCurrencies: boolean; // تغيير أسعار العملات الأجنبية والذهب فقط
  canEditShopInfo: boolean; // تغيير بيانات الشركة والشريط الإخباري فقط
  canEditTypography: boolean; // تخصيص الخط والمظهر
  canManageUsers: boolean; // إدارة وإنشاء المستخدمين وتفعيل الصلاحيات
  canViewLogs: boolean; // عرض سجل التحديثات
}

export interface AppUser {
  id: string;
  username: string;
  fullName: string;
  password: string;
  mustChangePassword?: boolean; // هل كلمة المرور منتهية الصلاحية / مطلوبة لأول مرة
  role: 'admin' | 'custom';
  permissions: AppUserPermissions;
  createdAt: string;
  lastLogin?: string;
}
