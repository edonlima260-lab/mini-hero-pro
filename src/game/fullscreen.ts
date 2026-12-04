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

function isTouchOrMobileDevice(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean(
    window.matchMedia?.('(pointer:coarse)').matches ||
      /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || ''),
  );
}

export async function tryLockLandscape(): Promise<boolean> {
  if (typeof window === 'undefined' || typeof screen === 'undefined') return false;
  if (!isTouchOrMobileDevice() && window.innerWidth >= window.innerHeight) return false;
  try {
    const orientation = screen.orientation as (ScreenOrientation & {
      lock?: (mode: string) => Promise<void>;
    }) | undefined;
    if (orientation && typeof orientation.lock === 'function') {
      try {
        await orientation.lock('landscape');
        return true;
      } catch {
        try {
          await orientation.lock('landscape-primary');
          return true;
        } catch {
          // Browser may require fullscreen or user gesture first
        }
      }
    }
    const legacyScreen = screen as Screen & {
      lockOrientation?: (mode: string) => boolean;
      mozLockOrientation?: (mode: string) => boolean;
      msLockOrientation?: (mode: string) => boolean;
    };
    if (legacyScreen.lockOrientation) return Boolean(legacyScreen.lockOrientation('landscape'));
    if (legacyScreen.mozLockOrientation) return Boolean(legacyScreen.mozLockOrientation('landscape'));
    if (legacyScreen.msLockOrientation) return Boolean(legacyScreen.msLockOrientation('landscape'));
  } catch {
    // Ignore unsupported orientation lock
  }
  return false;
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
      try {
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
      } catch {
        // Continue to attempt orientation lock even if fullscreen is denied
      }
    }

    if (isFullscreenActive()) {
      tryLockEscapeKey();
    }

    if (lockLandscapeOnTouch) {
      await tryLockLandscape();
    }

    if (typeof window !== 'undefined') {
      window.scrollTo(0, 1);
    }
    return isFullscreenActive();
  } catch {
    if (lockLandscapeOnTouch) {
      await tryLockLandscape();
    }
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
 * Installs permanent fullscreen & automatic landscape orientation listeners across the entire app:
 * - Attempts landscape lock & fullscreen immediately on mount.
 * - Re-locks landscape and enters fullscreen automatically on user gesture so mobile
 *   devices rotate straight into the horizontal gameplay screen without any manual button.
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
  const isTouch = isTouchOrMobileDevice();

  const notify = () => {
    const active = isFullscreenActive();
    if (active) {
      tryLockEscapeKey();
      if (isTouch) {
        void tryLockLandscape();
      }
    }
    onChange?.(active);
  };

  const attemptEnter = (force = false) => {
    const isPortraitNow = isTouch && window.innerHeight > window.innerWidth;
    if (isFullscreenActive()) {
      tryLockEscapeKey();
      if (isTouch || isPortraitNow) {
        void tryLockLandscape();
      }
      return;
    }
    if (!isFullscreenApiSupported()) {
      if (isTouch || isPortraitNow) {
        void tryLockLandscape();
      }
      return;
    }
    const now = performance.now();
    if (!force && (inFlight || now - lastAttemptAt < 400)) return;
    lastAttemptAt = now;
    inFlight = true;
    void enterFullscreen(isTouch || isPortraitNow)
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
      if (isTouch) void tryLockLandscape();
      attemptEnter(false);
    }
  };

  const onOrientation = () => {
    notify();
    if (isTouch && window.innerHeight > window.innerWidth) {
      void tryLockLandscape();
    }
  };

  document.addEventListener('fullscreenchange', notify);
  document.addEventListener('webkitfullscreenchange', notify);
  document.addEventListener('mozfullscreenchange', notify);
  document.addEventListener('MSFullscreenChange', notify);
  document.addEventListener('visibilitychange', onVisibilityOrFocus);
  window.addEventListener('focus', onVisibilityOrFocus);
  window.addEventListener('resize', notify);
  window.addEventListener('orientationchange', onOrientation);

  window.addEventListener('pointerdown', onPointerOrTouch, { capture: true, passive: true });
  window.addEventListener('click', onPointerOrTouch, { capture: true, passive: true });
  window.addEventListener('touchstart', onPointerOrTouch, { capture: true, passive: true });
  window.addEventListener('keydown', onKeyDown, { capture: true, passive: true });

  // Attempt landscape rotation + fullscreen immediately on load
  if (isTouch) {
    void tryLockLandscape();
  }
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
    window.removeEventListener('orientationchange', onOrientation);

    window.removeEventListener('pointerdown', onPointerOrTouch, { capture: true });
    window.removeEventListener('click', onPointerOrTouch, { capture: true });
    window.removeEventListener('touchstart', onPointerOrTouch, { capture: true });
    window.removeEventListener('keydown', onKeyDown, { capture: true });
  };
}
