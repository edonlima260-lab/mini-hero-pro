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
      window.matchMedia?.('(any-pointer:coarse)').matches ||
      (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0) ||
      /Android|iPhone|iPad|iPod|Mobile|SamsungBrowser|HarmonyOS/i.test(navigator.userAgent || ''),
  );
}

let autoLandscapeEnabled = true;

export function isCssLandscapeRotated(): boolean {
  if (typeof document === 'undefined') return false;
  return document.documentElement.dataset.landscapeRotated === '1';
}

function getRawViewportDims(): { w: number; h: number } {
  if (typeof window === 'undefined') return { w: 1280, h: 720 };
  // In DOM fullscreen on Android, innerWidth/innerHeight reflects the hidden status/nav bar area
  // faster than visualViewport right after fullscreenchange.
  if (isDomFullscreen()) {
    return {
      w: Math.max(1, Math.round(window.innerWidth || window.visualViewport?.width || 1280)),
      h: Math.max(1, Math.round(window.innerHeight || window.visualViewport?.height || 720)),
    };
  }
  return {
    w: Math.max(1, Math.round(window.visualViewport?.width || window.innerWidth || 1280)),
    h: Math.max(1, Math.round(window.visualViewport?.height || window.innerHeight || 720)),
  };
}

export function getLogicalViewportSize(): { width: number; height: number } {
  const { w: rawW, h: rawH } = getRawViewportDims();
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
  const { w: screenW } = getRawViewportDims();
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
  autoLandscapeEnabled = Boolean(enabled);
  const html = document.documentElement;
  const { w: pw, h: ph } = getRawViewportDims();
  const shouldRotate = Boolean(autoLandscapeEnabled && isTouchOrMobileDevice() && ph > pw && pw < 1024);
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
    const orientation = screen.orientation as
      | (ScreenOrientation & {
          lock?: (mode: string) => Promise<void>;
        })
      | undefined;
    if (orientation && typeof orientation.lock === 'function') {
      for (const mode of ['landscape', 'landscape-primary', 'landscape-secondary']) {
        try {
          await orientation.lock(mode);
          syncAutoLandscapeStage(autoLandscapeEnabled);
          return true;
        } catch {
          // Try next mode; Android Chrome requires active DOM fullscreen first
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

type FullscreenCapableElement = HTMLElement & {
  webkitRequestFullscreen?: (options?: FullscreenOptions) => Promise<void> | void;
  mozRequestFullScreen?: () => Promise<void> | void;
  msRequestFullscreen?: () => Promise<void> | void;
};

/**
 * Invokes the native Fullscreen API SYNCHRONOUSLY inside the active user gesture call stack
 * (zero async wrapper / zero microtask delay before requestFullscreen!).
 * This is CRITICAL on Android Chrome, Samsung One UI & WebAPKs so the very first tap hides
 * system status-bar icons (clock, 5G, battery) and bottom gesture bar AND unlocks orientation.lock!
 */
function invokeRequestFullscreenSync(target: FullscreenCapableElement): Promise<void> {
  if (target.requestFullscreen) {
    try {
      const res = target.requestFullscreen({ navigationUI: 'hide' } as FullscreenOptions);
      if (res && typeof res.then === 'function') {
        return res.catch(() => {
          try {
            return Promise.resolve(target.requestFullscreen());
          } catch (err) {
            return Promise.reject(err);
          }
        });
      }
      return Promise.resolve();
    } catch {
      try {
        return Promise.resolve(target.requestFullscreen());
      } catch (err) {
        return Promise.reject(err);
      }
    }
  }
  if (target.webkitRequestFullscreen) {
    try {
      const res = target.webkitRequestFullscreen({ navigationUI: 'hide' } as FullscreenOptions);
      if (res && typeof res.then === 'function') {
        return res.catch(() => Promise.resolve(target.webkitRequestFullscreen?.()));
      }
      return Promise.resolve();
    } catch {
      try {
        return Promise.resolve(target.webkitRequestFullscreen());
      } catch (err) {
        return Promise.reject(err);
      }
    }
  }
  if (target.mozRequestFullScreen) {
    try {
      return Promise.resolve(target.mozRequestFullScreen());
    } catch (err) {
      return Promise.reject(err);
    }
  }
  if (target.msRequestFullscreen) {
    try {
      return Promise.resolve(target.msRequestFullscreen());
    } catch (err) {
      return Promise.reject(err);
    }
  }
  return Promise.reject(new Error('Fullscreen API unavailable'));
}

function scheduleLandscapeLockRetries(): void {
  if (typeof window === 'undefined') return;
  void tryLockLandscape();
  // Android / Samsung One UI window manager often commits immersive fullscreen 1-2 frames after
  // fullscreenchange; follow-up retries guarantee hardware screen rotation locks automatically!
  window.setTimeout(() => {
    syncAutoLandscapeStage(autoLandscapeEnabled);
    if (isDomFullscreen() || isTouchOrMobileDevice()) {
      void tryLockLandscape();
    }
  }, 160);
  window.setTimeout(() => {
    syncAutoLandscapeStage(autoLandscapeEnabled);
    if (isDomFullscreen() && window.innerHeight > window.innerWidth) {
      void tryLockLandscape();
    }
  }, 420);
}

/**
 * Enters true DOM Immersive Fullscreen ({ navigationUI: 'hide' }) synchronously within the caller's
 * user-activation stack and immediately locks landscape orientation on mobile/touch devices.
 */
export function enterFullscreen(lockLandscapeOnTouch = true): Promise<boolean> {
  if (typeof document === 'undefined') return Promise.resolve(false);

  const isTouch = isTouchOrMobileDevice();
  const rootEl = document.documentElement as FullscreenCapableElement;
  const bodyEl = document.body as FullscreenCapableElement | null;

  // CRITICAL FOR ANDROID PWA / SAMSUNG ONE UI:
  // Always invoke true DOM requestFullscreen({ navigationUI: 'hide' }) whenever !isDomFullscreen(),
  // even inside an installed standalone/fullscreen WebAPK, because DOM fullscreen is what hides
  // Android's top status icons (clock/5G/battery) & bottom gesture bar and unlocks orientation.lock!
  const shouldRequestDomFs =
    !isDomFullscreen() && isFullscreenApiSupported() && (isTouch || !isFullscreenActive());

  let fsPromise: Promise<void> = Promise.resolve();
  if (shouldRequestDomFs) {
    // Call SYNCHRONOUSLY before any await so Chromium honors the user gesture on the VERY FIRST tap!
    fsPromise = invokeRequestFullscreenSync(rootEl).catch(() => {
      if (bodyEl && bodyEl !== rootEl) {
        return invokeRequestFullscreenSync(bodyEl).catch(() => {});
      }
      return undefined;
    });
  }

  return fsPromise
    .catch(() => {})
    .then(async () => {
      if (isDomFullscreen() || isFullscreenActive()) {
        tryLockEscapeKey();
      }
      if (lockLandscapeOnTouch || isTouch) {
        await tryLockLandscape();
        scheduleLandscapeLockRetries();
      }
      syncAutoLandscapeStage(autoLandscapeEnabled);
      if (typeof window !== 'undefined') {
        window.scrollTo(0, 1);
      }
      return isDomFullscreen() || isFullscreenActive();
    });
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
 * Installs permanent immersive DOM fullscreen (hiding Android status & navigation bars)
 * and automatic landscape orientation lock across the entire app:
 * - Immediately activates the zero-latency CSS landscape stage when opened in portrait.
 * - Fires SYNCHRONOUS DOM requestFullscreen({ navigationUI: 'hide' }) + screen.orientation.lock('landscape')
 *   on the VERY FIRST valid user gesture (`touchend` / `click` / `keydown` in capture phase), with ZERO
 *   pointerup/inFlight race conditions blocking the first tap!
 * - Re-enforces DOM fullscreen & landscape after returning from background or exiting system bars.
 */
export function installPermanentFullscreen(
  onChange?: (active: boolean) => void,
): () => void {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return () => {};
  }

  const isTouch = isTouchOrMobileDevice();
  let lastTouchEndFsMs = 0;

  const notify = () => {
    syncAutoLandscapeStage(autoLandscapeEnabled);
    const domFs = isDomFullscreen();
    const active = domFs || isFullscreenActive();
    if (domFs) {
      tryLockEscapeKey();
      if (isTouch) {
        scheduleLandscapeLockRetries();
      }
    } else if (active && isTouch) {
      void tryLockLandscape();
    }
    onChange?.(active);
  };

  const triggerSyncFullscreenFromGesture = (source: 'touchend' | 'click' | 'keydown') => {
    syncAutoLandscapeStage(autoLandscapeEnabled);
    const isPortraitNow = isTouch && window.innerHeight > window.innerWidth;

    if (isDomFullscreen()) {
      tryLockEscapeKey();
      if (isPortraitNow) {
        scheduleLandscapeLockRetries();
      }
      return;
    }

    if (!isTouch && isFullscreenActive()) {
      tryLockEscapeKey();
      return;
    }

    if (!isFullscreenApiSupported()) {
      if (isTouch || isPortraitNow) {
        void tryLockLandscape();
      }
      return;
    }

    // Avoid firing duplicate calls within 80ms ONLY if touchend ALREADY succeeded in entering DOM fullscreen.
    // If !isDomFullscreen(), ALWAYS allow click to call requestFullscreen synchronously!
    const now = performance.now();
    if (source === 'touchend') {
      lastTouchEndFsMs = now;
    } else if (source === 'click' && isDomFullscreen() && now - lastTouchEndFsMs < 150) {
      return;
    }

    // Call synchronously inside the gesture event handler (no setTimeout / no inFlight blocker!)
    void enterFullscreen(isTouch || isPortraitNow).then(() => {
      syncAutoLandscapeStage(autoLandscapeEnabled);
      onChange?.(isDomFullscreen() || isFullscreenActive());
    });
  };

  const onTouchEndCapture = () => {
    if (!isDomFullscreen() || (isTouch && window.innerHeight > window.innerWidth)) {
      triggerSyncFullscreenFromGesture('touchend');
    }
  };

  const onClickCapture = () => {
    if (!isDomFullscreen() || (isTouch && window.innerHeight > window.innerWidth)) {
      triggerSyncFullscreenFromGesture('click');
    }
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
    triggerSyncFullscreenFromGesture('keydown');
  };

  const onVisibilityOrFocus = () => {
    notify();
    if (document.visibilityState === 'visible' && isTouch) {
      void tryLockLandscape();
    }
  };

  const onOrientation = () => {
    syncAutoLandscapeStage(autoLandscapeEnabled);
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

  const screenOri = typeof screen !== 'undefined' ? screen.orientation : undefined;
  try {
    screenOri?.addEventListener?.('change', onOrientation);
  } catch {
    // ignore unsupported ScreenOrientation event listener
  }

  // Capture-phase listeners on document fire BEFORE any React onClick or stopPropagation,
  // ensuring the VERY FIRST tap anywhere immediately hides phone status/nav icons & locks landscape!
  document.addEventListener('touchend', onTouchEndCapture, { capture: true, passive: true });
  document.addEventListener('click', onClickCapture, { capture: true, passive: true });
  document.addEventListener('keydown', onKeyDown, { capture: true, passive: true });

  // Activate instant CSS landscape stage + try passive orientation lock on mount (never blocking gestures)
  syncAutoLandscapeStage(autoLandscapeEnabled);
  if (isTouch) {
    void tryLockLandscape();
  }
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
    try {
      screenOri?.removeEventListener?.('change', onOrientation);
    } catch {
      // ignore
    }

    document.removeEventListener('touchend', onTouchEndCapture, { capture: true });
    document.removeEventListener('click', onClickCapture, { capture: true });
    document.removeEventListener('keydown', onKeyDown, { capture: true });
  };
}
