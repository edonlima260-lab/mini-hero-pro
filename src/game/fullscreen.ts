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

let rawDomRequestInFlight = false;
let landscapeRetryTimers: number[] = [];

function clearLandscapeRetryTimers(): void {
  if (typeof window === 'undefined') return;
  for (let i = 0; i < landscapeRetryTimers.length; i++) {
    window.clearTimeout(landscapeRetryTimers[i]);
  }
  landscapeRetryTimers = [];
}

function scheduleLandscapeLockRetries(): void {
  if (typeof window === 'undefined') return;
  clearLandscapeRetryTimers();
  void tryLockLandscape();
  // Android Chrome & Samsung One UI commit immersive fullscreen 1-3 frames after fullscreenchange;
  // staggered retries guarantee hardware landscape rotation locks as soon as the window accepts it.
  for (const delay of [120, 320, 700]) {
    const id = window.setTimeout(() => {
      syncAutoLandscapeStage(autoLandscapeEnabled);
      if (isDomFullscreen() || isTouchOrMobileDevice()) {
        if (window.innerHeight > window.innerWidth) {
          void tryLockLandscape();
        }
      }
    }, delay);
    landscapeRetryTimers.push(id);
  }
}

/**
 * Optimistically tries to enter/restore DOM fullscreen on boot or when returning from background.
 * Never sets rawDomRequestInFlight so a browser gesture-required rejection NEVER blocks a real tap!
 */
function tryPassiveFullscreenRestore(): void {
  if (typeof document === 'undefined') return;
  if (isDomFullscreen() || !isFullscreenApiSupported()) return;
  const rootEl = document.documentElement as FullscreenCapableElement;
  try {
    void invokeRequestFullscreenSync(rootEl).catch(() => {});
  } catch {
    // Expected on strict Chrome when no user gesture is active yet
  }
}

/**
 * Enters true DOM Immersive Fullscreen ({ navigationUI: 'hide' }) synchronously within the caller's
 * user-activation stack (`touchend` / `click` / `keydown`) and locks hardware landscape orientation.
 * Only deduplicates while the raw native requestFullscreen() promise is actively pending, clearing
 * immediately on resolve or reject so a subsequent `click` on the SAME tap always succeeds if needed.
 */
export function enterFullscreen(lockLandscapeOnTouch = true): Promise<boolean> {
  if (typeof document === 'undefined') return Promise.resolve(false);

  const isTouch = isTouchOrMobileDevice();

  // Already in true DOM fullscreen: ensure landscape lock & escape lock stay active
  if (isDomFullscreen()) {
    tryLockEscapeKey();
    if ((lockLandscapeOnTouch || isTouch) && window.innerHeight > window.innerWidth) {
      scheduleLandscapeLockRetries();
    }
    syncAutoLandscapeStage(autoLandscapeEnabled);
    return Promise.resolve(true);
  }

  const rootEl = document.documentElement as FullscreenCapableElement;
  const stageEl = document.getElementById('mhp-landscape-stage') as FullscreenCapableElement | null;
  const bodyEl = document.body as FullscreenCapableElement | null;

  // CRITICAL FOR ANDROID PWA / SAMSUNG ONE UI 7:
  // Always invoke true DOM requestFullscreen({ navigationUI: 'hide' }) whenever !isDomFullscreen(),
  // even inside an installed standalone/fullscreen WebAPK, because DOM fullscreen is what hides
  // Android's top status icons (clock/5G/battery) & bottom gesture bar and unlocks orientation.lock!
  const shouldRequestDomFs = !isDomFullscreen() && isFullscreenApiSupported() && !rawDomRequestInFlight;

  let fsPromise: Promise<void> = Promise.resolve();
  if (shouldRequestDomFs) {
    rawDomRequestInFlight = true;
    // Call SYNCHRONOUSLY before any await so Chromium honors the user gesture on the VERY FIRST tap!
    fsPromise = invokeRequestFullscreenSync(rootEl)
      .catch(() => {
        if (stageEl && stageEl !== rootEl) {
          return invokeRequestFullscreenSync(stageEl);
        }
        return Promise.reject(new Error('No stage fallback'));
      })
      .catch(() => {
        if (bodyEl && bodyEl !== rootEl) {
          return invokeRequestFullscreenSync(bodyEl);
        }
        return Promise.reject(new Error('No body fallback'));
      })
      .then(() => {
        rawDomRequestInFlight = false;
      })
      .catch(() => {
        rawDomRequestInFlight = false;
      });
  }

  return fsPromise.then(async () => {
    const domFs = isDomFullscreen();
    if (domFs || isFullscreenActive()) {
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
    return domFs || isFullscreenActive();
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
 * Subscribes to live true DOM fullscreen state changes (used by mobile UI to hide
 * any manual "Tela Cheia" helper button the instant Android system icons disappear).
 */
export function subscribeDomFullscreen(onChange: (domFs: boolean) => void): () => void {
  if (typeof document === 'undefined') return () => {};
  const emit = () => onChange(isDomFullscreen());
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
 * - Immediately activates the zero-latency CSS landscape stage when opened in portrait.
 * - Uses ONLY trusted activation events (`touchend` & `click` & `keydown`) — never `pointerup` —
 *   so Android Chrome & Samsung One UI 7 never drop or sabotage the very first tap.
 * - Re-enforces DOM fullscreen & landscape on every resume from background or status-bar pull.
 */
export function installPermanentFullscreen(
  onChange?: (active: boolean) => void,
): () => void {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return () => {};
  }

  const isTouch = isTouchOrMobileDevice();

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

  const triggerSyncFullscreenFromGesture = () => {
    syncAutoLandscapeStage(autoLandscapeEnabled);
    const isPortraitNow = isTouch && window.innerHeight > window.innerWidth;

    if (isDomFullscreen()) {
      tryLockEscapeKey();
      if (isPortraitNow) {
        scheduleLandscapeLockRetries();
      }
      return;
    }

    if (!isFullscreenApiSupported()) {
      if (isTouch || isPortraitNow) {
        void tryLockLandscape();
      }
      return;
    }

    void enterFullscreen(isTouch || isPortraitNow).then(() => {
      syncAutoLandscapeStage(autoLandscapeEnabled);
      onChange?.(isDomFullscreen() || isFullscreenActive());
    });
  };

  const onTouchEndCapture = () => {
    if (!isDomFullscreen() || (isTouch && window.innerHeight > window.innerWidth)) {
      triggerSyncFullscreenFromGesture();
    }
  };

  const onClickCapture = () => {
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
    triggerSyncFullscreenFromGesture();
  };

  const onVisibilityOrFocus = () => {
    rawDomRequestInFlight = false;
    notify();
    if (document.visibilityState === 'visible') {
      if (isTouch) {
        void tryLockLandscape();
      }
      if (!isDomFullscreen()) {
        tryPassiveFullscreenRestore();
      }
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

  // Capture-phase trusted activation listeners ONLY (touchend + click + keydown).
  // Deliberately omits pointerup so Android Chrome never drops the trusted click/touchend gesture!
  document.addEventListener('touchend', onTouchEndCapture, { capture: true, passive: true });
  document.addEventListener('click', onClickCapture, { capture: true, passive: true });
  document.addEventListener('keydown', onKeyDown, { capture: true, passive: true });

  // Activate instant CSS landscape stage + optimistic fullscreen/orientation restore on mount
  syncAutoLandscapeStage(autoLandscapeEnabled);
  if (isTouch) {
    void tryLockLandscape();
  }
  tryPassiveFullscreenRestore();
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

    document.removeEventListener('touchend', onTouchEndCapture, { capture: true });
    document.removeEventListener('click', onClickCapture, { capture: true });
    document.removeEventListener('keydown', onKeyDown, { capture: true });
  };
}

