import { useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export function useMobilePwaInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [isAndroid, setIsAndroid] = useState(false);
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(isStandalone);

    const ua = window.navigator.userAgent.toLowerCase();
    setIsIOS(/iphone|ipad|ipod/.test(ua));
    setIsAndroid(/android/.test(ua));

    // Attach mobile-specific manifest, theme color & apple-touch-icon dynamically
    let manifestLink = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
    const createdManifest = !manifestLink;
    const prevManifestHref = manifestLink?.getAttribute('href') || null;
    if (!manifestLink) {
      manifestLink = document.createElement('link');
      manifestLink.rel = 'manifest';
      document.head.appendChild(manifestLink);
    }
    manifestLink.setAttribute('href', '/mobile-manifest.json');

    let touchLink = document.querySelector<HTMLLinkElement>('link[rel="apple-touch-icon"]');
    const prevTouchHref = touchLink?.getAttribute('href') || null;
    if (touchLink) {
      touchLink.setAttribute('href', '/cashflow-apple-touch.png');
    }

    const themeMeta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    const prevThemeColor = themeMeta?.getAttribute('content') || null;
    if (themeMeta) {
      themeMeta.setAttribute('content', '#007a65');
    }

    // Register scoped service worker for /mobile installability (web only)
    const isNativeApk =
      window.location.hostname === 'appassets.local' ||
      Boolean((window as unknown as { __CASHFLOW_ANDROID_APK__?: boolean }).__CASHFLOW_ANDROID_APK__);
    if (!isNativeApk && 'serviceWorker' in navigator) {
      void navigator.serviceWorker
        .register('/mobile-sw.js', { scope: '/mobile' })
        .catch(() => {});
    }

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);

      if (createdManifest && manifestLink?.parentNode) {
        manifestLink.parentNode.removeChild(manifestLink);
      } else if (manifestLink && prevManifestHref) {
        manifestLink.setAttribute('href', prevManifestHref);
      }
      if (touchLink && prevTouchHref) {
        touchLink.setAttribute('href', prevTouchHref);
      }
      if (themeMeta && prevThemeColor) {
        themeMeta.setAttribute('content', prevThemeColor);
      }
    };
  }, []);

  const install = async () => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
      return true;
    }
    return false;
  };

  return {
    isInstallable: Boolean(deferredPrompt),
    isInstalled,
    isIOS,
    isAndroid,
    isOnline,
    install,
  };
}
