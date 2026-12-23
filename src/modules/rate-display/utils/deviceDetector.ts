import { useState, useEffect } from 'react';

export type DeviceCategory = 'tv' | 'desktop' | 'tablet' | 'mobile';

export interface DeviceInfo {
  category: DeviceCategory;
  labelAr: string;
  isTv: boolean;
  isDesktop: boolean;
  isTablet: boolean;
  isMobile: boolean;
  isTouch: boolean;
  screenWidth: number;
  screenHeight: number;
  pixelRatio: number;
  orientation: 'landscape' | 'portrait';
  shouldShowFullscreen: boolean; // Only true for desktop and TV
}

export function detectDevice(): DeviceInfo {
  if (typeof window === 'undefined') {
    return {
      category: 'desktop',
      labelAr: 'حاسوب / لابتوب (Desktop)',
      isTv: false,
      isDesktop: true,
      isTablet: false,
      isMobile: false,
      isTouch: false,
      screenWidth: 1920,
      screenHeight: 1080,
      pixelRatio: 1,
      orientation: 'landscape',
      shouldShowFullscreen: true,
    };
  }

  const ua = (navigator.userAgent || navigator.vendor || (window as any).opera || '').toLowerCase();
  const width = window.innerWidth || document.documentElement.clientWidth || screen.width;
  const height = window.innerHeight || document.documentElement.clientHeight || screen.height;
  const isTouch = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);
  const orientation: 'landscape' | 'portrait' = width > height ? 'landscape' : 'portrait';
  const pixelRatio = window.devicePixelRatio || 1;

  // Check URL query parameters for explicit device overrides (e.g. ?device=mobile or ?device=tv)
  let urlDeviceOverride: string | null = null;
  try {
    const urlParams = new URLSearchParams(window.location.search);
    urlDeviceOverride = urlParams.get('device') || urlParams.get('target') || null;
    if (!urlDeviceOverride) {
      if (urlParams.get('mobile') === 'true' || urlParams.get('mobile') === '1') urlDeviceOverride = 'mobile';
      if (urlParams.get('tv') === 'true' || urlParams.get('tv') === '1' || urlParams.get('app') === 'android_tv' || urlParams.get('screen') === 'tv') urlDeviceOverride = 'tv';
      if (urlParams.get('desktop') === 'true' || urlParams.get('desktop') === '1') urlDeviceOverride = 'desktop';
    }
  } catch (e) {}

  const isLocalApk = typeof window !== 'undefined' && (
    window.location.protocol === 'file:' ||
    window.location.href.includes('android_asset') ||
    Boolean((window as any).__IS_TV_APK__)
  );

  // 1. Smart TV Detection (Including TCL, Hisense, Android TV APK, and TV WebViews)
  const tvKeywords = [
    'smart-tv', 'smarttv', 'googletv', 'appletv', 'hbbtv', 'netcast', 'viera', 
    'nettv', 'roku', 'tizen', 'webos', 'playstation', 'xbox', 'android tv',
    'bravia', 'hisense', 'mitv', 'aftt', 'aftm', 'aftb', 'firetv', 'crkey',
    'tcl', 'ataaratestv'
  ];
  const isTvUA = tvKeywords.some(keyword => ua.includes(keyword));
  const isTv = isLocalApk || urlDeviceOverride === 'tv' || (urlDeviceOverride !== 'mobile' && isTvUA);

  // 2. Tablet Detection
  const isIPad = /ipad/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isAndroidTablet = /android/.test(ua) && !/mobile/.test(ua);
  const isTabletUA = isIPad || isAndroidTablet || /tablet|playbook|silk/.test(ua);
  const isTabletDimension = isTouch && !isTv && width >= 768 && width <= 1024;
  const isTablet = urlDeviceOverride === 'tablet' || (urlDeviceOverride !== 'mobile' && (isTabletUA || isTabletDimension) && !isTv);

  // 3. Mobile Phone Detection (Handsets & narrow mobile viewports < 768px, excluding TVs and tablets)
  const isMobileUA = /iphone|ipod|android.*mobile|windows phone|blackberry/.test(ua) && !isTv;
  const isMobileDimension = !isTv && !isTablet && width < 768;
  const isMobile = urlDeviceOverride === 'mobile' || (urlDeviceOverride !== 'tv' && urlDeviceOverride !== 'desktop' && (isMobileUA || isMobileDimension) && !isTablet && !isTv && !isLocalApk);

  // 4. Desktop Detection (Fallback if not TV, Tablet, or Mobile)
  const isDesktop = urlDeviceOverride === 'desktop' || (!isTv && !isTablet && !isMobile);

  let category: DeviceCategory = 'desktop';
  let labelAr = 'حاسوب / كمبيوتر (Desktop)';

  if (isTv) {
    category = 'tv';
    labelAr = 'شاشة تلفاز ذكية (Smart TV)';
  } else if (isTablet) {
    category = 'tablet';
    labelAr = 'جهاز لوحي (Tablet)';
  } else if (isMobile) {
    category = 'mobile';
    labelAr = 'هاتف ذكي (Smartphone)';
  }

  // Only Desktop PC and Smart TV require the fullscreen expand/minimize button
  const shouldShowFullscreen = category === 'desktop' || category === 'tv';

  return {
    category,
    labelAr,
    isTv,
    isDesktop,
    isTablet,
    isMobile,
    isTouch,
    screenWidth: width,
    screenHeight: height,
    pixelRatio,
    orientation,
    shouldShowFullscreen,
  };
}

export function useDeviceDetector(): DeviceInfo {
  const [deviceInfo, setDeviceInfo] = useState<DeviceInfo>(detectDevice);

  useEffect(() => {
    const handleResize = () => {
      setDeviceInfo(detectDevice());
    };

    window.addEventListener('resize', handleResize);
    window.addEventListener('orientationchange', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('orientationchange', handleResize);
    };
  }, []);

  return deviceInfo;
}

/**
 * Checks specifically whether the application is running inside the Android TV APK environment
 * (or explicit test mode via ?apk=true / ?app=android_tv).
 */
export function isTvApk(): boolean {
  if (typeof window === 'undefined') return false;
  
  // 1. Injected global flag by MainActivity.java
  if (Boolean((window as any).__IS_TV_APK__)) return true;

  // 2. Class injected onto <body> by MainActivity.java
  if (typeof document !== 'undefined' && document.body?.classList.contains('is-android-tv-apk')) return true;

  // 3. File protocol from assets/www inside APK
  if (window.location.protocol === 'file:' || window.location.href.includes('android_asset')) return true;

  // 4. Injected User Agent marker in WebView
  const ua = (navigator.userAgent || '').toLowerCase();
  if (ua.includes('ataaratestv')) return true;

  // 5. Query parameters appended by MainActivity.java or for preview testing
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get('app') === 'android_tv' || params.get('apk') === 'true' || params.get('tv_apk') === 'true') {
      return true;
    }
  } catch (e) {}

  return false;
}
