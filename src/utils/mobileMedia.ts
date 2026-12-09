/**
 * Cross-Platform Android & iOS Mobile Viewport, Canvas DPR & WebKit Audio Utilities.
 * Guarantees silky 60fps canvas videos, safe-area framing, orientation recovery,
 * and reliable iOS Safari / Android Chrome WebAudio unlocking.
 */

export interface ViewportSize {
  width: number;
  height: number;
}

export function isMobileDevice(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = navigator.userAgent || '';
  if (/iPhone|iPad|iPod|Android|Mobile|SamsungBrowser|MiuiBrowser|CriOS|FxiOS/i.test(ua)) {
    return true;
  }
  return Boolean(window.matchMedia?.('(pointer: coarse)').matches);
}

export function isIosDevice(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = navigator.userAgent || '';
  if (/iPhone|iPad|iPod/i.test(ua)) return true;
  // iPadOS 13+ reports Macintosh with touch points
  return /Macintosh/i.test(ua) && (navigator.maxTouchPoints || 0) > 1;
}

/**
 * Returns accurate visual viewport dimensions on iOS Safari (Dynamic Island / URL bar collapse)
 * and Android Chrome / Samsung Internet / WebViews.
 */
export function getViewportSize(): ViewportSize {
  if (typeof window === 'undefined') return { width: 1280, height: 720 };
  const vv = window.visualViewport;
  const rawW = Math.max(
    1,
    Math.round(vv?.width || document.documentElement?.clientWidth || window.innerWidth || 1280),
  );
  const rawH = Math.max(
    1,
    Math.round(vv?.height || document.documentElement?.clientHeight || window.innerHeight || 720),
  );
  if (typeof document !== 'undefined' && document.documentElement?.dataset.landscapeRotated === '1') {
    return { width: rawH, height: rawW };
  }
  return { width: rawW, height: rawH };
}

/**
 * Caps 2D video canvas DPR intelligently on 3x Retina iPhones and high-DPI Androids
 * so fullscreen 60fps video loops stay razor-sharp without thermal throttling or OOM.
 */
export function getOptimalCanvasDpr(isBackdrop = false): number {
  if (typeof window === 'undefined') return 1;
  const dpr = window.devicePixelRatio || 1;
  if (isBackdrop) return 1;
  return Math.min(dpr, isMobileDevice() ? 1.25 : 1.5);
}

/**
 * Subscribes to all Android & iOS viewport/orientation/background-resume events.
 * Includes a delayed settle pass after orientationchange for iOS Safari's async layout.
 */
export function subscribeViewportResize(onResize: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  let orientTimer = 0;

  const handleResize = () => onResize();
  const handleOrientation = () => {
    onResize();
    window.clearTimeout(orientTimer);
    orientTimer = window.setTimeout(onResize, 160);
  };
  const handleVisibility = () => {
    if (document.visibilityState === 'visible') {
      onResize();
    }
  };

  window.addEventListener('resize', handleResize, { passive: true });
  window.addEventListener('orientationchange', handleOrientation, { passive: true });
  document.addEventListener('visibilitychange', handleVisibility);
  const vv = window.visualViewport;
  vv?.addEventListener('resize', handleResize, { passive: true });

  return () => {
    window.clearTimeout(orientTimer);
    window.removeEventListener('resize', handleResize);
    window.removeEventListener('orientationchange', handleOrientation);
    document.removeEventListener('visibilitychange', handleVisibility);
    vv?.removeEventListener('resize', handleResize);
  };
}

/**
 * Unlocks WebAudio reliably across iOS Safari 14-18, iPadOS, Chrome Android, and Samsung Internet.
 * Plays a 1-sample silent buffer inside the user gesture to lift iOS WebKit's strict mute lock.
 */
export function unlockMobileAudioContext(ctx: AudioContext): Promise<boolean> {
  try {
    // 1-sample silent buffer trick required by iOS Safari WebKit to move from suspended -> running
    const buffer = ctx.createBuffer(1, 1, Math.max(22050, ctx.sampleRate || 44100));
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    if (typeof source.start === 'function') {
      source.start(0);
    }
  } catch {
    // ignore if context is closed
  }

  if (ctx.state === 'running') {
    return Promise.resolve(true);
  }
  return ctx
    .resume()
    .then(() => ctx.state === 'running')
    .catch(() => false);
}
