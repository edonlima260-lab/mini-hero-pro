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

function hasTransientUserActivation(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = (navigator as Navigator & { userActivation?: { isActive?: boolean } }).userActivation;
  return Boolean(ua?.isActive);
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
  // Already natively landscape — do NOT call orientation.lock() unnecessarily (avoids Chrome Android fullscreen flicker!)
  if (window.innerWidth > window.innerHeight && screen.orientation?.type?.startsWith('landscape')) {
    return true;
  }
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

function callRequestFullscreenOn(
  target: FullscreenCapableElement,
  withHideOption: boolean,
): Promise<void> {
  if (target.requestFullscreen) {
    try {
      const res = withHideOption
        ? target.requestFullscreen({ navigationUI: 'hide' } as FullscreenOptions)
        : target.requestFullscreen();
      return res && typeof res.then === 'function' ? res : Promise.resolve();
    } catch (err) {
      return Promise.reject(err);
    }
  }
  if (target.webkitRequestFullscreen) {
    try {
      const res = withHideOption
        ? target.webkitRequestFullscreen({ navigationUI: 'hide' } as FullscreenOptions)
        : target.webkitRequestFullscreen();
      return res && typeof res.then === 'function' ? res : Promise.resolve();
    } catch (err) {
      return Promise.reject(err);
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

/**
 * Invokes requestFullscreen SYNCHRONOUSLY on the primary element (`document.documentElement`)
 * inside the active user gesture, then gracefully falls back on async rejection (no-options -> body -> stage)
 * so Android Chrome, Samsung Internet, and WebAPKs ALWAYS commit true Immersive Fullscreen!
 */
function requestFullscreenWithFallback(): Promise<boolean> {
  if (typeof document === 'undefined') return Promise.resolve(false);
  if (isDomFullscreen()) return Promise.resolve(true);

  const htmlEl = document.documentElement as FullscreenCapableElement;
  const bodyEl = document.body as FullscreenCapableElement | null;
  const stageEl = document.getElementById('mhp-landscape-stage') as FullscreenCapableElement | null;

  // Step 1: Synchronous call inside active user-gesture stack
  return callRequestFullscreenOn(htmlEl, true)
    .then(() => {
      if (isDomFullscreen()) return true;
      return callRequestFullscreenOn(htmlEl, false).then(() => isDomFullscreen());
    })
    .catch(async () => {
      // Step 2: Retry without options on <html>
      try {
        await callRequestFullscreenOn(htmlEl, false);
        if (isDomFullscreen()) return true;
      } catch {
        // continue fallback
      }
      // Step 3: Retry on #mhp-landscape-stage or <body> (fixes certain Android WebView / Samsung quirks)
      const altTarget = stageEl || bodyEl;
      if (altTarget) {
        try {
          await callRequestFullscreenOn(altTarget, true);
          if (isDomFullscreen()) return true;
        } catch {
          try {
            await callRequestFullscreenOn(altTarget, false);
            if (isDomFullscreen()) return true;
          } catch {
            // exhausted
          }
        }
      }
      return isDomFullscreen();
    });
}

let landscapeRetryTimers: number[] = [];
let fsRequestInFlight: Promise<boolean> | null = null;
let lastFsAttemptMs = 0;

function syncDomFullscreenAttr(): boolean {
  const domFs = isDomFullscreen();
  if (typeof document !== 'undefined') {
    const nextVal = domFs ? '1' : '0';
    if (document.documentElement.dataset.domFullscreen !== nextVal) {
      document.documentElement.dataset.domFullscreen = nextVal;
    }
  }
  return domFs;
}

function clearLandscapeRetryTimers(): void {
  if (typeof window === 'undefined') return;
  for (let i = 0; i < landscapeRetryTimers.length; i++) {
    window.clearTimeout(landscapeRetryTimers[i]);
  }
  landscapeRetryTimers = [];
}

function scheduleLandscapeLockRetries(): void {
  if (typeof window === 'undefined') return;
  // Skip retries completely when already in native landscape!
  if (window.innerWidth > window.innerHeight) return;
  clearLandscapeRetryTimers();
  void tryLockLandscape();
  for (const delay of [140, 360]) {
    const id = window.setTimeout(() => {
      syncDomFullscreenAttr();
      syncAutoLandscapeStage(autoLandscapeEnabled);
      if (isDomFullscreen() && window.innerHeight > window.innerWidth) {
        void tryLockLandscape();
      }
    }, delay);
    landscapeRetryTimers.push(id);
  }
}

function isCanvasOrTouchControlTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  if (target.tagName === 'CANVAS') return true;
  if (target.closest('[data-touch-control="true"], [data-joystick="true"]')) return true;
  return false;
}

function isTextInputTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.tagName === 'INPUT' ||
    target.tagName === 'TEXTAREA' ||
    target.tagName === 'SELECT' ||
    target.isContentEditable
  );
}

/**
 * Enters true DOM Immersive Fullscreen ({ navigationUI: 'hide' }) cleanly with single-flight
 * deduplication so rapid touchend + click + button onClick events NEVER collide or abort
 * Chromium's Android WindowInsetsController transition!
 */
export function enterFullscreen(lockLandscapeOnTouch = true): Promise<boolean> {
  if (typeof document === 'undefined') return Promise.resolve(false);

  const isTouch = isTouchOrMobileDevice();

  // Already in true DOM fullscreen: lock Escape & landscape only if currently portrait
  if (syncDomFullscreenAttr()) {
    tryLockEscapeKey();
    if ((lockLandscapeOnTouch || isTouch) && window.innerHeight > window.innerWidth) {
      scheduleLandscapeLockRetries();
    }
    syncAutoLandscapeStage(autoLandscapeEnabled);
    return Promise.resolve(true);
  }

  // CRITICAL: Single-flight coalescing prevents touchend + click + onClick from firing 3 overlapping
  // requestFullscreen() IPCs within 15ms (which caused Android Chrome / One UI to drop fullscreen!).
  const now = performance.now();
  if (fsRequestInFlight) {
    return fsRequestInFlight;
  }
  if (now - lastFsAttemptMs < 320) {
    return Promise.resolve(isDomFullscreen());
  }
  lastFsAttemptMs = now;

  if (!isFullscreenApiSupported()) {
    if ((lockLandscapeOnTouch || isTouch) && window.innerHeight > window.innerWidth) {
      void tryLockLandscape();
    }
    syncAutoLandscapeStage(autoLandscapeEnabled);
    return Promise.resolve(isFullscreenActive());
  }

  const req = requestFullscreenWithFallback()
    .then(async (entered) => {
      const domFs = syncDomFullscreenAttr() || entered;
      if (domFs) {
        tryLockEscapeKey();
        if ((lockLandscapeOnTouch || isTouch) && window.innerHeight > window.innerWidth) {
          await tryLockLandscape();
          scheduleLandscapeLockRetries();
        }
      }
      syncAutoLandscapeStage(autoLandscapeEnabled);
      return domFs;
    })
    .finally(() => {
      if (fsRequestInFlight === req) {
        fsRequestInFlight = null;
      }
    });

  fsRequestInFlight = req;
  return req;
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
  } finally {
    syncDomFullscreenAttr();
  }
}

export async function toggleFullscreen(lockLandscapeOnTouch = true): Promise<boolean> {
  return enterFullscreen(lockLandscapeOnTouch);
}

/**
 * Subscribes to live true DOM fullscreen state changes (used by mobile UI to hide
 * any manual "Tela Cheia" helper button the instant Android system icons disappear).
 */
export function subscribeDomFullscreen(onChange: (domFs: boolean) => void): () => void {
  if (typeof document === 'undefined') return () => {};
  const emit = () => onChange(syncDomFullscreenAttr());
  emit();
  document.addEventListener('fullscreenchange', emit);
  document.addEventListener('webkitfullscreenchange', emit);
  document.addEventListener('mozfullscreenchange', emit);
  document.addEventListener('MSFullscreenChange', emit);
  document.addEventListener('visibilitychange', emit);
  window.addEventListener('focus', emit);
  window.addEventListener('pageshow', emit);
  return () => {
    document.removeEventListener('fullscreenchange', emit);
    document.removeEventListener('webkitfullscreenchange', emit);
    document.removeEventListener('mozfullscreenchange', emit);
    document.removeEventListener('MSFullscreenChange', emit);
    document.removeEventListener('visibilitychange', emit);
    window.removeEventListener('focus', emit);
    window.removeEventListener('pageshow', emit);
  };
}

/**
 * Installs permanent immersive DOM fullscreen (hiding Android status & navigation bars)
 * and automatic landscape orientation lock across the entire app:
 * - Zero race conditions: normal UI taps trigger ONCE via trusted `click` (never consumed early by `touchend`).
 * - In-game canvas/joystick touches (where `touchstart` calls preventDefault and suppresses `click`) trigger cleanly via `touchend`.
 * - Never calls requestFullscreen without user activation (avoids Chrome fullscreen permission throttling).
 */
export function installPermanentFullscreen(
  onChange?: (active: boolean) => void,
): () => void {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return () => {};
  }

  const isTouch = isTouchOrMobileDevice();

  const notify = () => {
    const domFs = syncDomFullscreenAttr();
    syncAutoLandscapeStage(autoLandscapeEnabled);
    const active = domFs || isFullscreenActive();
    if (domFs) {
      tryLockEscapeKey();
      if (isTouch && window.innerHeight > window.innerWidth) {
        scheduleLandscapeLockRetries();
      }
    }
    onChange?.(active);
  };

  const triggerSyncFullscreenFromGesture = () => {
    syncAutoLandscapeStage(autoLandscapeEnabled);
    const isPortraitNow = isTouch && window.innerHeight > window.innerWidth;

    if (syncDomFullscreenAttr()) {
      tryLockEscapeKey();
      if (isPortraitNow) {
        scheduleLandscapeLockRetries();
      }
      return;
    }

    if (!isFullscreenApiSupported()) {
      if (isPortraitNow) {
        void tryLockLandscape();
      }
      return;
    }

    void enterFullscreen(isTouch || isPortraitNow).then(() => {
      syncDomFullscreenAttr();
      syncAutoLandscapeStage(autoLandscapeEnabled);
      onChange?.(isDomFullscreen() || isFullscreenActive());
    });
  };

  // Primary universal trusted gesture: `click` (capture) — works 100% reliably on Android Chrome,
  // Samsung Internet, One UI 7 WebAPKs, Edge & Desktop without colliding with `touchend`!
  const onClickCapture = (e: MouseEvent) => {
    if (isTextInputTarget(e.target)) return;
    if (!isDomFullscreen() || (isTouch && window.innerHeight > window.innerWidth)) {
      triggerSyncFullscreenFromGesture();
    }
  };

  // Secondary gesture ONLY for 3D canvas & touch-controls where `touchstart` suppresses `click`
  const onTouchEndCapture = (e: TouchEvent) => {
    if (isTextInputTarget(e.target)) return;
    if (!isCanvasOrTouchControlTarget(e.target)) return;
    if (!isDomFullscreen() || (isTouch && window.innerHeight > window.innerWidth)) {
      triggerSyncFullscreenFromGesture();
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
    if (isTextInputTarget(e.target)) return;
    if (!isDomFullscreen()) {
      triggerSyncFullscreenFromGesture();
    }
  };

  const onVisibilityOrFocus = () => {
    notify();
    if (document.visibilityState === 'visible' && !isDomFullscreen() && hasTransientUserActivation()) {
      triggerSyncFullscreenFromGesture();
    }
  };

  const onOrientation = () => {
    syncDomFullscreenAttr();
    syncAutoLandscapeStage(autoLandscapeEnabled);
    notify();
  };

  const onVisualViewportResize = () => {
    syncDomFullscreenAttr();
    syncAutoLandscapeStage(autoLandscapeEnabled);
  };

  document.addEventListener('fullscreenchange', notify);
  document.addEventListener('webkitfullscreenchange', notify);
  document.addEventListener('mozfullscreenchange', notify);
  document.addEventListener('MSFullscreenChange', notify);
  document.addEventListener('visibilitychange', onVisibilityOrFocus);
  window.addEventListener('focus', onVisibilityOrFocus);
  window.addEventListener('pageshow', onVisibilityOrFocus);
  window.addEventListener('resize', notify);
  window.addEventListener('orientationchange', onOrientation);
  window.visualViewport?.addEventListener('resize', onVisualViewportResize);

  const screenOri = typeof screen !== 'undefined' ? screen.orientation : undefined;
  try {
    screenOri?.addEventListener?.('change', onOrientation);
  } catch {
    // ignore unsupported ScreenOrientation event listener
  }

  document.addEventListener('click', onClickCapture, { capture: true });
  document.addEventListener('touchend', onTouchEndCapture, { capture: true, passive: true });
  document.addEventListener('keydown', onKeyDown, { capture: true, passive: true });

  syncDomFullscreenAttr();
  syncAutoLandscapeStage(autoLandscapeEnabled);
  notify();

  return () => {
    clearLandscapeRetryTimers();
    document.removeEventListener('fullscreenchange', notify);
    document.removeEventListener('webkitfullscreenchange', notify);
    document.removeEventListener('mozfullscreenchange', notify);
    document.removeEventListener('MSFullscreenChange', notify);
    document.removeEventListener('visibilitychange', onVisibilityOrFocus);
    window.removeEventListener('focus', onVisibilityOrFocus);
    window.removeEventListener('pageshow', onVisibilityOrFocus);
    window.removeEventListener('resize', notify);
    window.removeEventListener('orientationchange', onOrientation);
    window.visualViewport?.removeEventListener('resize', onVisualViewportResize);
    try {
      screenOri?.removeEventListener?.('change', onOrientation);
    } catch {
      // ignore
    }

    document.removeEventListener('click', onClickCapture, { capture: true });
    document.removeEventListener('touchend', onTouchEndCapture, { capture: true });
    document.removeEventListener('keydown', onKeyDown, { capture: true });
  };
}
