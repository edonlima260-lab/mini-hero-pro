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

export function isDomFullscreen(): boolean {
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
      doc.msFullscreenElement,
  );
}

export function isFullscreenActive(): boolean {
  return isDomFullscreen() || isStandaloneDisplayMode();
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

export function isTouchOrMobileDevice(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean(
    window.matchMedia?.('(pointer:coarse)').matches ||
      /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || ''),
  );
}

let autoLandscapeEnabled = true;

export function isCssLandscapeRotated(): boolean {
  if (typeof document === 'undefined') return false;
  return document.documentElement.dataset.landscapeRotated === '1';
}

export function getLogicalViewportSize(): { width: number; height: number } {
  if (typeof window === 'undefined') return { width: 1280, height: 720 };
  const rawW = Math.max(1, Math.round(window.visualViewport?.width || window.innerWidth));
  const rawH = Math.max(1, Math.round(window.visualViewport?.height || window.innerHeight));
  if (isCssLandscapeRotated()) {
    return { width: rawH, height: rawW };
  }
  return { width: rawW, height: rawH };
}

/**
 * Converts physical viewport client coordinates into #mhp-landscape-stage coordinates.
 * Stage CSS transform when rotated: translate3d(screenW, 0, 0) rotate(90deg), origin top-left.
 * Forward: (sx, sy) -> (screenW - sy, sx). Inverse: sx = clientY, sy = screenW - clientX.
 */
export function clientToStagePoint(clientX: number, clientY: number): { x: number; y: number } {
  if (!isCssLandscapeRotated() || typeof window === 'undefined') {
    return { x: clientX, y: clientY };
  }
  const screenW = window.visualViewport?.width || window.innerWidth;
  return {
    x: clientY,
    y: screenW - clientX,
  };
}

export function clientDeltaToStageDelta(dx: number, dy: number): { dx: number; dy: number } {
  if (!isCssLandscapeRotated()) {
    return { dx, dy };
  }
  return { dx: dy, dy: -dx };
}

export function clientToElementNormalized(
  clientX: number,
  clientY: number,
  rect: DOMRect,
): { nx: number; ny: number } {
  if (!isCssLandscapeRotated()) {
    return {
      nx: (clientX - rect.left) / Math.max(1, rect.width),
      ny: (clientY - rect.top) / Math.max(1, rect.height),
    };
  }
  return {
    nx: (clientY - rect.top) / Math.max(1, rect.height),
    ny: (rect.right - clientX) / Math.max(1, rect.width),
  };
}

/**
 * Instantly enforces horizontal landscape presentation on mobile portrait devices
 * from millisecond 0 (before any browser gesture or on iOS/locked-rotation phones),
 * and seamlessly hands off back to 0deg as soon as native hardware landscape activates.
 */
export function syncAutoLandscapeStage(enabled = autoLandscapeEnabled): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  autoLandscapeEnabled = enabled;
  const html = document.documentElement;
  const pw = Math.max(1, Math.round(window.visualViewport?.width || window.innerWidth));
  const ph = Math.max(1, Math.round(window.visualViewport?.height || window.innerHeight));
  const shouldRotate = Boolean(enabled && isTouchOrMobileDevice() && ph > pw && pw < 1024);
  const prevRotated = html.dataset.landscapeRotated === '1';

  if (shouldRotate) {
    html.dataset.landscapeRotated = '1';
    html.style.setProperty('--mhp-stage-w', `${ph}px`);
    html.style.setProperty('--mhp-stage-h', `${pw}px`);
  } else {
    if (html.dataset.landscapeRotated !== '0') {
      html.dataset.landscapeRotated = '0';
    }
    html.style.removeProperty('--mhp-stage-w');
    html.style.removeProperty('--mhp-stage-h');
  }

  if (prevRotated !== shouldRotate) {
    window.requestAnimationFrame(() => {
      window.dispatchEvent(new Event('resize'));
    });
  }
  return shouldRotate;
}

export function setAutoLandscapeStageEnabled(enabled: boolean): boolean {
  return syncAutoLandscapeStage(enabled);
}

export async function tryLockLandscape(): Promise<boolean> {
  if (typeof window === 'undefined' || typeof screen === 'undefined') return false;
  if (!isTouchOrMobileDevice() && window.innerWidth >= window.innerHeight) return false;
  try {
    const orientation = screen.orientation as (ScreenOrientation & {
      lock?: (mode: string) => Promise<void>;
    }) | undefined;
    if (orientation && typeof orientation.lock === 'function') {
      for (const mode of ['landscape', 'landscape-primary', 'landscape-secondary']) {
        try {
          await orientation.lock(mode);
          syncAutoLandscapeStage(autoLandscapeEnabled);
          return true;
        } catch {
          // Try next mode; browser may require fullscreen or user gesture first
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

    // Request real DOM fullscreen even in standalone PWA if still in portrait so Android Chrome permits screen.orientation.lock()
    const needsDomFullscreenForRotation =
      lockLandscapeOnTouch &&
      isTouchOrMobileDevice() &&
      typeof window !== 'undefined' &&
      window.innerHeight > window.innerWidth;

    if ((!isFullscreenActive() || needsDomFullscreenForRotation) && !isDomFullscreen() && isFullscreenApiSupported()) {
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

    syncAutoLandscapeStage(autoLandscapeEnabled);

    if (typeof window !== 'undefined') {
      window.scrollTo(0, 1);
    }
    return isFullscreenActive();
  } catch {
    if (lockLandscapeOnTouch) {
      await tryLockLandscape();
    }
    syncAutoLandscapeStage(autoLandscapeEnabled);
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
 * - Immediately activates the zero-latency CSS landscape stage when launched in mobile portrait.
 * - Attempts hardware landscape lock & fullscreen immediately on mount and on first gesture,
 *   seamlessly transitioning to native hardware landscape as soon as the OS rotates.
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
    syncAutoLandscapeStage(autoLandscapeEnabled);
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
    syncAutoLandscapeStage(autoLandscapeEnabled);
    const isPortraitNow = isTouch && window.innerHeight > window.innerWidth;
    if (isDomFullscreen() && !isPortraitNow) {
      tryLockEscapeKey();
      return;
    }
    if (isFullscreenActive() && !isPortraitNow) {
      tryLockEscapeKey();
      if (isTouch) {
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

  const onVisualViewportResize = () => {
    syncAutoLandscapeStage(autoLandscapeEnabled);
  };

  document.addEventListener('fullscreenchange', notify);
  document.addEventListener('webkitfullscreenchange', notify);
  document.addEventListener('mozfullscreenchange', notify);
  document.addEventListener('MSFullscreenChange', notify);
  document.addEventListener('visibilitychange', onVisibilityOrFocus);
  window.addEventListener('focus', onVisibilityOrFocus);
  window.addEventListener('resize', notify);
  window.addEventListener('orientationchange', onOrientation);
  window.visualViewport?.addEventListener('resize', onVisualViewportResize);

  window.addEventListener('pointerdown', onPointerOrTouch, { capture: true, passive: true });
  window.addEventListener('click', onPointerOrTouch, { capture: true, passive: true });
  window.addEventListener('touchstart', onPointerOrTouch, { capture: true, passive: true });
  window.addEventListener('keydown', onKeyDown, { capture: true, passive: true });

  // Activate instant CSS landscape stage + attempt hardware rotation immediately on load
  syncAutoLandscapeStage(autoLandscapeEnabled);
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
    window.visualViewport?.removeEventListener('resize', onVisualViewportResize);

    window.removeEventListener('pointerdown', onPointerOrTouch, { capture: true });
    window.removeEventListener('click', onPointerOrTouch, { capture: true });
    window.removeEventListener('touchstart', onPointerOrTouch, { capture: true });
    window.removeEventListener('keydown', onKeyDown, { capture: true });
  };
}
