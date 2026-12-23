/**
 * Airport Chime & Voice Announcement for USD Rate Changes
 * نداء المطار الأصلي المطابق لفيديوهات نداءات رحلات الطيران الدولية:
 * - الدكة الأصلية (Airport Chime / Bell) كما في الفيديو
 * - صوت المذيعة الهادئ الفصيح مع صدى صالة المطار (PA System): «تَمَّ تَغْيِيرْ سِعْرِ صَرْفِ الدُّولَارْ»
 * 
 * 100% Embedded & Self-Contained:
 * - يعمل بدون إنترنت، وبدون أي اعتمادية على متصفح أو حزم أصوات النظام
 */

const AIRPORT_USD_ALERT_AUTHENTIC_URL = '/sounds/usd_rate_airport_alert.wav';
const AIRPORT_USD_ALERT_DINGDONG_URL = '/sounds/usd_rate_airport_alert_dingdong.wav';

const AUDIO_STORAGE_KEY = 'ataa_airport_chime_enabled';
const CHIME_STYLE_KEY = 'ataa_airport_chime_style';

export type AirportChimeStyle = 'authentic' | 'dingdong';

let audioElementAuthentic: HTMLAudioElement | null = null;
let audioElementDingDong: HTMLAudioElement | null = null;
let isAudioUnlocked = false;
let isAlertActive = false;
let lastAlertTimestamp = 0;

/**
 * Get user selected chime style (defaults to 'authentic')
 */
export function getAirportChimeStyle(): AirportChimeStyle {
  if (typeof window === 'undefined') return 'authentic';
  try {
    const val = localStorage.getItem(CHIME_STYLE_KEY);
    if (val === 'dingdong' || val === '2tone') return 'dingdong';
    return 'authentic';
  } catch {
    return 'authentic';
  }
}

/**
 * Set the chime style ('authentic' or 'dingdong')
 */
export function setAirportChimeStyle(style: AirportChimeStyle): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(CHIME_STYLE_KEY, style);
  } catch {}
}

/**
 * Get or initialize the primary Audio element based on style
 */
function getAudioElement(style: AirportChimeStyle = getAirportChimeStyle()): HTMLAudioElement | null {
  if (typeof window === 'undefined') return null;

  try {
    if (style === 'dingdong') {
      if (!audioElementDingDong) {
        audioElementDingDong = new Audio(AIRPORT_USD_ALERT_DINGDONG_URL);
        audioElementDingDong.preload = 'auto';
        audioElementDingDong.volume = 1.0;
      }
      return audioElementDingDong;
    } else {
      if (!audioElementAuthentic) {
        audioElementAuthentic = new Audio(AIRPORT_USD_ALERT_AUTHENTIC_URL);
        audioElementAuthentic.preload = 'auto';
        audioElementAuthentic.volume = 1.0;
      }
      return audioElementAuthentic;
    }
  } catch (e) {
    console.warn('[AudioAlert] Failed to create Audio element:', e);
    return null;
  }
}

/**
 * Pre-warm and unlock audio playback on any user interaction
 */
export function unlockAudioContext(): void {
  if (isAudioUnlocked || typeof window === 'undefined') return;

  try {
    const audio = getAudioElement();
    if (audio) {
      audio.volume = 0.001;
      const playPromise = audio.play();
      if (playPromise !== undefined) {
        playPromise
          .then(() => {
            audio.pause();
            audio.currentTime = 0;
            audio.volume = 1.0;
            isAudioUnlocked = true;
          })
          .catch(() => {});
      }
    }
  } catch {}
}

// Attach automatic unlock listeners for the very first interaction anywhere on page
if (typeof window !== 'undefined') {
  const unlockEvents = ['pointerdown', 'touchstart', 'click', 'keydown'];
  const onFirstInteraction = () => {
    unlockAudioContext();
    unlockEvents.forEach((ev) => window.removeEventListener(ev, onFirstInteraction));
  };
  unlockEvents.forEach((ev) =>
    window.addEventListener(ev, onFirstInteraction, { passive: true, once: true })
  );
}

/**
 * Checks whether audio alert is enabled (defaults to true)
 */
export function isAudioAlertEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const val = localStorage.getItem(AUDIO_STORAGE_KEY);
    return val !== 'false';
  } catch {
    return true;
  }
}

/**
 * Toggle audio alert on/off
 */
export function setAudioAlertEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(AUDIO_STORAGE_KEY, enabled ? 'true' : 'false');
  } catch {}
}

/**
 * Triggers the Airport Chime + Female Voice Announcement:
 * 🔔 دكة المطار الأصلية
 * 🎙️ صوت المذيعة الفصيح الهادئ: «تَمَّ تَغْيِيرْ سِعْرِ صَرْفِ الدُّولَارْ»
 */
export async function playUsdRateChangeAlert(
  force = false,
  explicitStyle?: AirportChimeStyle
): Promise<void> {
  if (typeof window === 'undefined') return;

  if (!force) {
    if (!isAudioAlertEnabled()) {
      return;
    }

    // STRICT CHECK: Audio alert must ONLY play on the Display Screen (الشاشة), NEVER inside Control Panel (لوحة التحكم)
    const isControlPanel = 
      (window as any).__IS_CONTROL_PANEL__ === true ||
      document.querySelector('#control-panel-root') !== null ||
      document.querySelector('[data-control-panel="true"]') !== null;

    const isDisplayScreen = 
      (window as any).__IS_DISPLAY_SCREEN__ === true ||
      window.location.pathname.startsWith('/display') ||
      window.location.hash.startsWith('#display') ||
      window.location.search.includes('screen=tv') ||
      window.location.search.includes('app=android_tv');

    if (isControlPanel || !isDisplayScreen) {
      return;
    }
  }

  const now = Date.now();
  // Prevent duplicate overlapping triggers if rapid updates arrive
  if (isAlertActive || now - lastAlertTimestamp < 4500) {
    return;
  }

  isAlertActive = true;
  lastAlertTimestamp = now;

  try {
    const style = explicitStyle || getAirportChimeStyle();
    const audio = getAudioElement(style);
    if (!audio) {
      isAlertActive = false;
      return;
    }

    audio.pause();
    audio.currentTime = 0;
    audio.volume = 1.0;

    const playPromise = audio.play();
    if (playPromise !== undefined) {
      await playPromise;
    }
  } catch (err: any) {
    console.warn('[AudioAlert] Playback notice:', err?.message || err);

    if (err && err.name === 'NotAllowedError') {
      const retryOnTap = () => {
        const style = explicitStyle || getAirportChimeStyle();
        const audio = getAudioElement(style);
        if (audio) {
          audio.currentTime = 0;
          audio.volume = 1.0;
          audio.play().catch(() => {});
        }
        window.removeEventListener('pointerdown', retryOnTap);
      };
      window.addEventListener('pointerdown', retryOnTap, { once: true });
    }
  } finally {
    setTimeout(() => {
      isAlertActive = false;
    }, 4800);
  }
}
