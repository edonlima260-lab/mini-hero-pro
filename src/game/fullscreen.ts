export function isIosDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return (
    /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  );
}

export function isStandaloneDisplayMode(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    Boolean(nav.standalone) ||
    window.matchMedia?.('(display-mode: standalone)').matches ||
    window.matchMedia?.('(display-mode: fullscreen)').matches
  );
}

export function isFullscreenActive(): boolean {
  if (typeof document === 'undefined') return false;
  const doc = document as Document & {
    webkitFullscreenElement?: Element | null;
    mozFullScreenElement?: Element | null;
    msFullscreenElement?: Element | null;
  };
  return Boolean(
    doc.fullscreenElement ||
      doc.webkitFullscreenElement ||
      doc.mozFullScreenElement ||
      doc.msFullscreenElement ||
      isStandaloneDisplayMode(),
  );
}

export function isFullscreenApiSupported(): boolean {
  if (typeof document === 'undefined') return false;
  const doc = document as Document & {
    fullscreenEnabled?: boolean;
    webkitFullscreenEnabled?: boolean;
    mozFullScreenEnabled?: boolean;
    msFullscreenEnabled?: boolean;
  };
  const enabled =
    doc.fullscreenEnabled ??
    doc.webkitFullscreenEnabled ??
    doc.mozFullScreenEnabled ??
    doc.msFullscreenEnabled ??
    true;
  if (!enabled) return false;
  const el = document.documentElement as HTMLElement & {
    webkitRequestFullscreen?: () => Promise<void> | void;
    mozRequestFullScreen?: () => Promise<void> | void;
    msRequestFullscreen?: () => Promise<void> | void;
  };
  return Boolean(
    el.requestFullscreen ||
      el.webkitRequestFullscreen ||
      el.mozRequestFullScreen ||
      el.msRequestFullscreen,
  );
}

function tryLockEscapeKey(): void {
  try {
    const nav = navigator as Navigator & {
      keyboard?: { lock?: (keys?: string[]) => Promise<void> };
    };
    if (nav.keyboard?.lock) {
      void nav.keyboard.lock(['Escape']).catch(() => {});
    }
  } catch {
    // Ignore when unsupported or inside restricted iframes
  }
}

export async function enterFullscreen(lockLandscapeOnTouch = true): Promise<boolean> {
  if (typeof document === 'undefined') return false;
  try {
    const el = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void> | void;
      mozRequestFullScreen?: () => Promise<void> | void;
      msRequestFullscreen?: () => Promise<void> | void;
    };

    if (!isFullscreenActive() && isFullscreenApiSupported()) {
      if (el.requestFullscreen) {
        try {
          await el.requestFullscreen({ navigationUI: 'hide' } as FullscreenOptions);
        } catch {
          await el.requestFullscreen();
        }
      } else if (el.webkitRequestFullscreen) {
        await el.webkitRequestFullscreen();
      } else if (el.mozRequestFullScreen) {
        await el.mozRequestFullScreen();
      } else if (el.msRequestFullscreen) {
        await el.msRequestFullscreen();
      }
    }

    if (isFullscreenActive()) {
      tryLockEscapeKey();
    }

    if (
      lockLandscapeOnTouch &&
      typeof window !== 'undefined' &&
      window.matchMedia?.('(pointer:coarse)').matches &&
      screen.orientation &&
      'lock' in screen.orientation
    ) {
      const orientation = screen.orientation as ScreenOrientation & {
        lock?: (mode: string) => Promise<void>;
      };
      await orientation.lock?.('landscape').catch(() => {});
    }

    if (typeof window !== 'undefined') {
      window.scrollTo(0, 1);
    }
    return isFullscreenActive();
  } catch {
    return isFullscreenActive();
  }
}

export async function exitFullscreen(): Promise<void> {
  if (typeof document === 'undefined') return;
  try {
    const doc = document as Document & {
      webkitExitFullscreen?: () => Promise<void> | void;
      mozCancelFullScreen?: () => Promise<void> | void;
      msExitFullscreen?: () => Promise<void> | void;
    };
    if (doc.fullscreenElement && doc.exitFullscreen) {
      await doc.exitFullscreen();
    } else if (doc.webkitExitFullscreen) {
      await doc.webkitExitFullscreen();
    } else if (doc.mozCancelFullScreen) {
      await doc.mozCancelFullScreen();
    } else if (doc.msExitFullscreen) {
      await doc.msExitFullscreen();
    }
  } catch {
    // ignore
  }
}

/**
 * Enforces permanent fullscreen: always activates/restores fullscreen
 * rather than exiting it.
 */
export async function toggleFullscreen(lockLandscapeOnTouch = true): Promise<boolean> {
  return enterFullscreen(lockLandscapeOnTouch);
}

/**
 * Installs permanent fullscreen listeners across the entire app:
 * - Attempts fullscreen immediately on mount.
 * - Re-enters fullscreen automatically on the first (and any subsequent)
 *   user gesture whenever the browser is not in fullscreen.
 * - Keeps keyboard Escape locked (when supported) so ESC pauses the match
 *   instead of breaking fullscreen.
 */
export function installPermanentFullscreen(
  onChange?: (active: boolean) => void,
): () => void {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return () => {};
  }

  let lastAttemptAt = 0;
  let inFlight = false;
  const isTouch = window.matchMedia?.('(pointer:coarse)').matches ?? false;

  const notify = () => {
    const active = isFullscreenActive();
    if (active) {
      tryLockEscapeKey();
    }
    onChange?.(active);
  };

  const attemptEnter = (force = false) => {
    if (isFullscreenActive()) {
      tryLockEscapeKey();
      return;
    }
    if (!isFullscreenApiSupported()) return;
    const now = performance.now();
    if (!force && (inFlight || now - lastAttemptAt < 400)) return;
    lastAttemptAt = now;
    inFlight = true;
    void enterFullscreen(isTouch)
      .then(() => {
        notify();
      })
      .finally(() => {
        inFlight = false;
      });
  };

  const onPointerOrTouch = () => {
    attemptEnter(false);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (
      e.key === 'Escape' ||
      e.key === 'Tab' ||
      e.key === 'Meta' ||
      e.key === 'Alt' ||
      e.key === 'Control' ||
      e.key === 'Shift'
    ) {
      return;
    }
    const target = e.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT' ||
        target.isContentEditable)
    ) {
      return;
    }
    attemptEnter(false);
  };

  const onVisibilityOrFocus = () => {
    notify();
    if (document.visibilityState === 'visible') {
      attemptEnter(false);
    }
  };

  document.addEventListener('fullscreenchange', notify);
  document.addEventListener('webkitfullscreenchange', notify);
  document.addEventListener('mozfullscreenchange', notify);
  document.addEventListener('MSFullscreenChange', notify);
  document.addEventListener('visibilitychange', onVisibilityOrFocus);
  window.addEventListener('focus', onVisibilityOrFocus);
  window.addEventListener('resize', notify);
  window.addEventListener('orientationchange', notify);

  window.addEventListener('pointerdown', onPointerOrTouch, { capture: true, passive: true });
  window.addEventListener('click', onPointerOrTouch, { capture: true, passive: true });
  window.addEventListener('touchstart', onPointerOrTouch, { capture: true, passive: true });
  window.addEventListener('keydown', onKeyDown, { capture: true, passive: true });

  // Attempt immediately on load (succeeds in standalone/permissive contexts)
  attemptEnter(true);
  notify();

  return () => {
    document.removeEventListener('fullscreenchange', notify);
    document.removeEventListener('webkitfullscreenchange', notify);
    document.removeEventListener('mozfullscreenchange', notify);
    document.removeEventListener('MSFullscreenChange', notify);
    document.removeEventListener('visibilitychange', onVisibilityOrFocus);
    window.removeEventListener('focus', onVisibilityOrFocus);
    window.removeEventListener('resize', notify);
    window.removeEventListener('orientationchange', notify);

    window.removeEventListener('pointerdown', onPointerOrTouch, { capture: true });
    window.removeEventListener('click', onPointerOrTouch, { capture: true });
    window.removeEventListener('touchstart', onPointerOrTouch, { capture: true });
    window.removeEventListener('keydown', onKeyDown, { capture: true });
  };
}
