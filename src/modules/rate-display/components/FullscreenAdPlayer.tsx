import React, { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import { CommercialAdItem } from '../types';
import {
  resolveAdMediaUrl,
  getCachedMediaUrlSync,
  ensureCachedMediaUrl,
} from '../utils/adMediaCache';

interface FullscreenAdPlayerProps {
  ad: CommercialAdItem;
  onAdCompleted: () => void;
  /**
   * If true, allows pressing Escape or Back to dismiss during manual preview from admin
   */
  allowManualDismiss?: boolean;
}

// 1x1 opaque solid black PNG suppresses Chromium/Android WebView's giant default grey Play triangle on all Android versions
const SOLID_BLACK_POSTER_DATA_URI =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGNgYGAAAAAEAAH2FzhVAAAAAElFTkSuQmCC';

/**
 * FullscreenAdPlayer:
 * 100% Fullscreen commercial takeover screen for TV APK.
 * - Completely hides the rates screen.
 * - 0 buttons, 0 menus, 0 controls, 0 banners.
 * - Plays images for configured duration (seconds).
 * - Forces strict muted autoplay (never pauses to attempt unmute on TV kiosk WebView),
 *   hides all native WebView shadow-DOM play buttons, and keeps a solid black cover until
 *   actual decoded frames advance past 0.15s.
 */
export const FullscreenAdPlayer: React.FC<FullscreenAdPlayerProps> = ({
  ad,
  onAdCompleted,
  allowManualDismiss = false,
}) => {
  const isVideo = ad.type === 'video';
  const [isVisible, setIsVisible] = useState(isVideo);
  const [hasVideoFrames, setHasVideoFrames] = useState(false);
  const hasEndedRef = useRef(false);
  const hasVideoStartedRef = useRef(false);
  const blobFallbackTriggeredRef = useRef(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const resolvedUrl = useMemo(() => resolveAdMediaUrl(ad.url || ''), [ad.url]);

  const [activeSrc, setActiveSrc] = useState<string>(() => {
    if (!resolvedUrl) return '';
    return getCachedMediaUrlSync(resolvedUrl) || resolvedUrl;
  });

  useEffect(() => {
    hasVideoStartedRef.current = false;
    blobFallbackTriggeredRef.current = false;
    setHasVideoFrames(false);

    if (!resolvedUrl) {
      setActiveSrc('');
      return;
    }

    const syncCached = getCachedMediaUrlSync(resolvedUrl);
    if (syncCached) {
      setActiveSrc(syncCached);
      return;
    }

    setActiveSrc(resolvedUrl);
  }, [ad.id, resolvedUrl]);

  const triggerBlobFallback = useCallback(async () => {
    if (!isVideo || !resolvedUrl || blobFallbackTriggeredRef.current || hasEndedRef.current) return;
    if (activeSrc.startsWith('blob:')) return;
    blobFallbackTriggeredRef.current = true;
    const blobUrl = await ensureCachedMediaUrl(resolvedUrl, 'video');
    if (blobUrl && !hasEndedRef.current && !hasVideoStartedRef.current) {
      setActiveSrc(blobUrl);
    }
  }, [isVideo, resolvedUrl, activeSrc]);

  const releaseVideoDecoder = useCallback(() => {
    const v = videoRef.current;
    if (v) {
      try {
        v.pause();
        v.removeAttribute('src');
        v.load();
      } catch {}
    }
  }, []);

  // Immediate clean finish without software opacity fade over hardware <video>
  const finishAd = useCallback(() => {
    if (hasEndedRef.current) return;
    hasEndedRef.current = true;
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }

    if (isVideo) {
      releaseVideoDecoder();
      onAdCompleted();
      return;
    }

    setIsVisible(false);
    setTimeout(() => {
      onAdCompleted();
    }, 220);
  }, [isVideo, onAdCompleted, releaseVideoDecoder]);

  // Reset per ad instance
  useEffect(() => {
    hasEndedRef.current = false;
    if (isVideo) {
      setIsVisible(true);
    } else {
      const enterTimer = setTimeout(() => setIsVisible(true), 20);
      return () => clearTimeout(enterTimer);
    }
  }, [ad.id, isVideo]);

  // Release hardware MediaCodec decoder immediately upon unmount
  useEffect(() => {
    return () => {
      releaseVideoDecoder();
    };
  }, [releaseVideoDecoder]);

  // Image duration timer
  useEffect(() => {
    if (!isVideo) {
      const durationMs = Math.max(3, ad.durationSeconds || 15) * 1000;
      timerRef.current = setTimeout(() => {
        finishAd();
      }, durationMs);

      return () => {
        if (timerRef.current) {
          clearTimeout(timerRef.current);
          timerRef.current = null;
        }
      };
    }
  }, [isVideo, ad.durationSeconds, finishAd]);

  // Video safety timeout + stall recovery + Blob failover watchdog
  useEffect(() => {
    if (!isVideo) return;

    // 1. Absolute max playback time per ad (3 minutes)
    const maxVideoSafetyTimer = setTimeout(() => {
      finishAd();
    }, 180000);

    // 2. If direct stream doesn't advance real frames within 2.5s, switch to JS fetch Blob URL
    const blobFailoverTimer = setTimeout(() => {
      const v = videoRef.current;
      if (!hasEndedRef.current && !hasVideoStartedRef.current && (!v || v.currentTime < 0.15)) {
        triggerBlobFallback();
      }
    }, 2500);

    // 3. Startup watchdog: if no real video frames advance within 10s, skip cleanly back to rates board
    const startupStallTimer = setTimeout(() => {
      const v = videoRef.current;
      if (!hasEndedRef.current && !hasVideoStartedRef.current && (!v || v.currentTime < 0.15)) {
        finishAd();
      }
    }, 10000);

    // 4. Aggressive muted-autoplay heartbeat every 350ms until frames genuinely advance
    const retryInterval = setInterval(() => {
      const v = videoRef.current;
      if (!v || hasEndedRef.current || hasVideoStartedRef.current) return;
      if (v.paused && !v.ended) {
        try {
          v.defaultMuted = true;
          v.muted = true;
          const p = v.play();
          if (p && typeof p.catch === 'function') p.catch(() => {});
        } catch {}
      }
    }, 350);

    return () => {
      clearTimeout(maxVideoSafetyTimer);
      clearTimeout(blobFailoverTimer);
      clearTimeout(startupStallTimer);
      clearInterval(retryInterval);
    };
  }, [isVideo, activeSrc, triggerBlobFallback, finishAd]);

  // Optional keyboard / remote listener for manual dismiss (Escape or Backspace or Back key)
  useEffect(() => {
    if (!allowManualDismiss) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Backspace' || e.keyCode === 27 || e.keyCode === 4) {
        finishAd();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [allowManualDismiss, finishAd]);

  const attemptVideoPlay = useCallback(() => {
    const v = videoRef.current;
    if (!v || hasEndedRef.current) return;
    try {
      v.defaultMuted = true;
      v.muted = true;
      const p = v.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {
          try {
            v.muted = true;
            v.play().catch(() => {});
          } catch {}
        });
      }
    } catch {}
  }, []);

  // Trigger play whenever activeSrc changes
  useEffect(() => {
    if (!isVideo || !activeSrc) return;
    const v = videoRef.current;
    if (v) {
      v.defaultMuted = true;
      v.muted = true;
      try { v.load(); } catch {}
      attemptVideoPlay();
    }
  }, [isVideo, activeSrc, attemptVideoPlay]);

  const handleVideoError = useCallback(async () => {
    if (hasEndedRef.current) return;
    if (activeSrc && !activeSrc.startsWith('blob:') && resolvedUrl && !blobFallbackTriggeredRef.current) {
      await triggerBlobFallback();
      return;
    }
    setTimeout(finishAd, 500);
  }, [activeSrc, resolvedUrl, triggerBlobFallback, finishAd]);

  const fitClass = ad.fitMode === 'contain' ? 'object-contain' : 'object-cover';

  return (
    <div
      id="tv-fullscreen-ad-player"
      className={`fixed inset-0 z-[9999999] w-screen h-screen bg-black overflow-hidden flex items-center justify-center select-none pointer-events-none ${
        isVideo ? 'opacity-100' : `transition-opacity duration-200 ease-in-out ${isVisible ? 'opacity-100' : 'opacity-0'}`
      }`}
      style={{
        margin: 0,
        padding: 0,
        width: '100vw',
        height: '100vh',
        backgroundColor: '#000000',
      }}
    >
      <style>{`
        #tv-fullscreen-ad-player video::-webkit-media-controls,
        #tv-fullscreen-ad-player video::-webkit-media-controls-enclosure,
        #tv-fullscreen-ad-player video::-webkit-media-controls-panel,
        #tv-fullscreen-ad-player video::-webkit-media-controls-play-button,
        #tv-fullscreen-ad-player video::-webkit-media-controls-overlay-play-button,
        #tv-fullscreen-ad-player video::-webkit-media-controls-start-playback-button {
          display: none !important;
          opacity: 0 !important;
          visibility: hidden !important;
          pointer-events: none !important;
          -webkit-appearance: none !important;
        }
      `}</style>

      {isVideo ? (
        <>
          <video
            key={`${ad.id}_${activeSrc}`}
            ref={videoRef}
            src={activeSrc}
            poster={SOLID_BLACK_POSTER_DATA_URI}
            autoPlay
            muted
            playsInline
            preload="auto"
            controls={false}
            disablePictureInPicture
            disableRemotePlayback
            className={`w-full h-full ${fitClass}`}
            onLoadedMetadata={attemptVideoPlay}
            onLoadedData={attemptVideoPlay}
            onCanPlay={attemptVideoPlay}
            onCanPlayThrough={attemptVideoPlay}
            onPlaying={attemptVideoPlay}
            onTimeUpdate={() => {
              const v = videoRef.current;
              // Reveal video strictly after real decoded frames are actively advancing
              if (v && v.currentTime > 0.15 && !v.paused && v.videoWidth > 0) {
                hasVideoStartedRef.current = true;
                if (!hasVideoFrames) {
                  setHasVideoFrames(true);
                }
              }
            }}
            onEnded={finishAd}
            onError={handleVideoError}
            style={{
              width: '100vw',
              height: '100vh',
              backgroundColor: '#000000',
            }}
          />
          {/* Solid black shield hides any native WebView play-poster bitmap until real frames advance */}
          {!hasVideoFrames && (
            <div
              className="absolute inset-0 z-20 pointer-events-none"
              style={{ backgroundColor: '#000000' }}
            />
          )}
        </>
      ) : (
        <img
          src={activeSrc || resolvedUrl}
          alt={ad.title || 'إعلان'}
          decoding="async"
          className={`w-full h-full ${fitClass}`}
          onError={() => {
            setTimeout(finishAd, 1200);
          }}
          style={{
            width: '100vw',
            height: '100vh',
          }}
        />
      )}
    </div>
  );
};
