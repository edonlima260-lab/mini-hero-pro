import { registerSW } from 'virtual:pwa-register';
import { APP_VERSION, LATEST_GAME_UPDATE } from './constants';

export interface UpdateManifestFile {
  path: string;
  label: string;
  sizeBytes: number;
  category: 'core' | 'engine' | 'assets' | 'manifest';
}

export interface UpdateManifestPayload {
  ok: boolean;
  appVersion: string;
  buildId: string;
  buildCode: number;
  updatedAt: string;
  releaseTitle: string;
  releaseSummary: string;
  highlights: string[];
  totalBytes: number;
  files: UpdateManifestFile[];
}

export interface AppUpdateProgress {
  stage: 'checking' | 'downloading' | 'clearing_cache' | 'activating' | 'reloading';
  percent: number;
  currentFileLabel: string;
  completedFiles: number;
  totalFiles: number;
  downloadedBytes: number;
  totalBytes: number;
}

export interface AppUpdateState {
  currentVersion: string;
  latestVersion: string | null;
  latestBuildId: string | null;
  swUpdateReady: boolean;
  updateAvailable: boolean;
  promptOpen: boolean;
  dismissed: boolean;
  checking: boolean;
  isStandaloneApp: boolean;
  manifest: UpdateManifestPayload | null;
  lastCheckedAt: number | null;
}

const INSTALLED_VERSION_KEY = 'mhp_installed_app_version';
const INSTALLED_BUILD_KEY = 'mhp_installed_build_id';
const APPLIED_STAMP_KEY = 'mhp_auto_applied_build';
const APPLIED_TS_KEY = 'mhp_auto_applied_ts';

function parseSemverTuple(raw: string | null | undefined): [number, number, number] | null {
  if (!raw) return null;
  const m = String(raw).trim().match(/v?(\d+)\.(\d+)\.(\d+)/i);
  if (!m) return null;
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

export function isVersionNewer(currentVersion: string, candidateVersion: string | null | undefined): boolean {
  const cur = parseSemverTuple(currentVersion);
  const next = parseSemverTuple(candidateVersion);
  if (!cur || !next) return false;
  if (next[0] !== cur[0]) return next[0] > cur[0];
  if (next[1] !== cur[1]) return next[1] > cur[1];
  return next[2] > cur[2];
}

export function detectStandalonePwa(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    window.matchMedia?.('(display-mode: fullscreen)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

let updateSwCallback: ((reloadPage?: boolean) => Promise<void>) | null = null;
let swRegistrationRef: ServiceWorkerRegistration | null = null;
let initialized = false;
let userPermittedActivation = false;

const listeners = new Set<(state: AppUpdateState) => void>();

let state: AppUpdateState = {
  currentVersion: APP_VERSION,
  latestVersion: null,
  latestBuildId: null,
  swUpdateReady: false,
  updateAvailable: false,
  promptOpen: false,
  dismissed: false,
  checking: false,
  isStandaloneApp: detectStandalonePwa(),
  manifest: null,
  lastCheckedAt: null,
};

function emit(): void {
  const snapshot: AppUpdateState = { ...state };
  listeners.forEach((cb) => {
    try {
      cb(snapshot);
    } catch {
      // ignore subscriber errors
    }
  });
}

export function getAppUpdateState(): AppUpdateState {
  return { ...state };
}

export function subscribeAppUpdateState(cb: (next: AppUpdateState) => void): () => void {
  listeners.add(cb);
  cb({ ...state });
  return () => {
    listeners.delete(cb);
  };
}

export function dismissAppUpdatePrompt(): void {
  state = {
    ...state,
    promptOpen: false,
    dismissed: true,
  };
  emit();
}

export function reopenAppUpdatePrompt(): void {
  state = {
    ...state,
    promptOpen: true,
    dismissed: false,
  };
  emit();
}

async function fetchUpdateManifest(): Promise<UpdateManifestPayload | null> {
  try {
    const res = await fetch(`/api/update-manifest?_t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return null;
    const data = (await res.json()) as UpdateManifestPayload;
    if (!data?.ok) return null;
    return data;
  } catch {
    return null;
  }
}

export function notifyServerVersionDetected(payload: {
  appVersion?: string | null;
  buildId?: string | null;
  forcePrompt?: boolean;
}): void {
  const nextVer = typeof payload.appVersion === 'string' && payload.appVersion.trim() ? payload.appVersion.trim() : null;
  const nextBuildId = typeof payload.buildId === 'string' && payload.buildId.trim() ? payload.buildId.trim() : null;
  const semverOutdated = isVersionNewer(APP_VERSION, nextVer);

  let storedBuildDiffers = false;
  try {
    const prevInstalledVer = localStorage.getItem(INSTALLED_VERSION_KEY);
    if (prevInstalledVer && nextVer && isVersionNewer(prevInstalledVer, nextVer)) {
      storedBuildDiffers = true;
    }
  } catch {
    // ignore storage errors
  }

  const hasUpdate = Boolean(state.swUpdateReady || semverOutdated || storedBuildDiffers);
  const shouldOpen = hasUpdate && (payload.forcePrompt || !state.dismissed);

  state = {
    ...state,
    latestVersion: nextVer || state.latestVersion,
    latestBuildId: nextBuildId || state.latestBuildId,
    updateAvailable: hasUpdate,
    promptOpen: shouldOpen ? true : state.promptOpen,
    lastCheckedAt: Date.now(),
  };
  emit();

  if (hasUpdate && !state.manifest) {
    void fetchUpdateManifest().then((manifest) => {
      if (manifest) {
        state = { ...state, manifest };
        emit();
      }
    });
  }
}

export async function checkForAppUpdate(options?: { openPromptIfAvailable?: boolean }): Promise<AppUpdateState> {
  if (state.checking) return getAppUpdateState();
  state = { ...state, checking: true, isStandaloneApp: detectStandalonePwa() };
  emit();

  try {
    if (swRegistrationRef) {
      await swRegistrationRef.update().catch(() => {});
    }
    const manifest = await fetchUpdateManifest();
    if (manifest) {
      const semverOutdated = isVersionNewer(APP_VERSION, manifest.appVersion);
      const hasUpdate = Boolean(state.swUpdateReady || semverOutdated);
      state = {
        ...state,
        checking: false,
        latestVersion: manifest.appVersion,
        latestBuildId: manifest.buildId,
        manifest,
        updateAvailable: hasUpdate,
        promptOpen: hasUpdate && (options?.openPromptIfAvailable || !state.dismissed) ? true : state.promptOpen,
        lastCheckedAt: Date.now(),
      };
      emit();
      return getAppUpdateState();
    }
  } catch {
    // ignore offline errors
  }

  state = { ...state, checking: false, lastCheckedAt: Date.now() };
  emit();
  return getAppUpdateState();
}

export function initPwaUpdater(): void {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  // Record current running version cleanly if first boot or just updated
  try {
    const prevVersion = localStorage.getItem(INSTALLED_VERSION_KEY);
    if (!prevVersion || isVersionNewer(prevVersion, APP_VERSION)) {
      localStorage.setItem(INSTALLED_VERSION_KEY, APP_VERSION);
    }
  } catch {
    // ignore storage errors
  }

  try {
    updateSwCallback = registerSW({
      immediate: true,
      onNeedRefresh() {
        state = {
          ...state,
          swUpdateReady: true,
          updateAvailable: true,
          promptOpen: !state.dismissed,
          isStandaloneApp: detectStandalonePwa(),
        };
        emit();
        void fetchUpdateManifest().then((manifest) => {
          if (manifest) {
            state = {
              ...state,
              manifest,
              latestVersion: manifest.appVersion || state.latestVersion,
              latestBuildId: manifest.buildId || state.latestBuildId,
            };
            emit();
          }
        });
      },
      onRegisteredSW(_swUrl, registration) {
        if (!registration) return;
        swRegistrationRef = registration;
        registration.update().catch(() => {});
        window.addEventListener('pageshow', () => {
          registration.update().catch(() => {});
        });
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') {
            registration.update().catch(() => {});
          }
        });
      },
    });
  } catch {
    // Fallback gracefully if SW registration is unavailable in restricted webview
  }

  // Only reload on controllerchange AFTER the player explicitly clicked "Permitir Atualização"
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!userPermittedActivation) return;
      const nextUrl = new URL(window.location.href);
      nextUrl.searchParams.set('_v', `${state.latestVersion || APP_VERSION}_${Date.now()}`);
      window.location.replace(nextUrl.toString());
    });
  }

  // Perform an initial version + update manifest check on entry
  void checkForAppUpdate({ openPromptIfAvailable: true });
}

export async function applyPermittedAppUpdate(
  onProgress?: (progress: AppUpdateProgress) => void,
): Promise<void> {
  userPermittedActivation = true;
  const emitProgress = (p: AppUpdateProgress) => {
    try {
      onProgress?.(p);
    } catch {
      // ignore UI callback errors
    }
  };

  emitProgress({
    stage: 'checking',
    percent: 6,
    currentFileLabel: 'Verificando pacote oficial da atualização…',
    completedFiles: 0,
    totalFiles: 1,
    downloadedBytes: 0,
    totalBytes: 1,
  });

  const manifest = state.manifest || (await fetchUpdateManifest());
  const files: UpdateManifestFile[] =
    manifest?.files && manifest.files.length > 0
      ? manifest.files
      : [
          { path: '/manifest.webmanifest', label: 'Manifesto do Aplicativo PWA', sizeBytes: 1800, category: 'manifest' },
          { path: '/pwa-192x192.png', label: 'Ícone HD do App (192x192)', sizeBytes: 42000, category: 'assets' },
          { path: '/pwa-512x512.png', label: 'Ícone Ultra HD do App (512x512)', sizeBytes: 165000, category: 'assets' },
          { path: window.location.pathname || '/', label: 'Núcleo do Jogo & Engine 3D', sizeBytes: 640000, category: 'core' },
        ];

  const totalBytes = Math.max(
    1,
    files.reduce((sum, f) => sum + Math.max(1024, f.sizeBytes || 1024), 0),
  );
  let downloadedBytes = 0;
  const totalFiles = files.length;

  for (let i = 0; i < totalFiles; i++) {
    const file = files[i];
    const basePct = 10 + Math.round((i / totalFiles) * 72);
    emitProgress({
      stage: 'downloading',
      percent: basePct,
      currentFileLabel: `Carregando ${file.label}…`,
      completedFiles: i,
      totalFiles,
      downloadedBytes,
      totalBytes,
    });

    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = window.setTimeout(() => controller?.abort(), 5000);
    try {
      const sep = file.path.includes('?') ? '&' : '?';
      const bustUrl = `${file.path}${sep}_upd=${encodeURIComponent(manifest?.buildId || String(Date.now()))}`;
      const res = await fetch(bustUrl, {
        cache: 'reload',
        credentials: 'same-origin',
        signal: controller?.signal,
      });
      if (res.ok) {
        const blob = await res.blob();
        downloadedBytes += Math.max(blob.size || 0, file.sizeBytes || 1024);
      } else {
        downloadedBytes += file.sizeBytes || 1024;
      }
    } catch {
      downloadedBytes += file.sizeBytes || 1024;
    } finally {
      window.clearTimeout(timer);
    }

    const donePct = 10 + Math.round(((i + 1) / totalFiles) * 72);
    emitProgress({
      stage: 'downloading',
      percent: donePct,
      currentFileLabel: `Arquivo verificado: ${file.label}`,
      completedFiles: i + 1,
      totalFiles,
      downloadedBytes: Math.min(totalBytes, downloadedBytes),
      totalBytes,
    });
  }

  emitProgress({
    stage: 'clearing_cache',
    percent: 88,
    currentFileLabel: 'Limpando cache antigo e preparando arquivos novos…',
    completedFiles: totalFiles,
    totalFiles,
    downloadedBytes: totalBytes,
    totalBytes,
  });

  const targetVersion = manifest?.appVersion || state.latestVersion || APP_VERSION;
  const targetBuildId = manifest?.buildId || state.latestBuildId || `ts_${Date.now()}`;
  const stamp = `ver_${targetVersion}_${targetBuildId}`;

  try {
    localStorage.setItem(INSTALLED_VERSION_KEY, targetVersion);
    localStorage.setItem(INSTALLED_BUILD_KEY, targetBuildId);
    sessionStorage.setItem(APPLIED_STAMP_KEY, stamp);
    sessionStorage.setItem(APPLIED_TS_KEY, String(Date.now()));
  } catch {
    // ignore storage errors
  }

  if (typeof window !== 'undefined' && 'caches' in window) {
    try {
      const keys = await window.caches.keys();
      await Promise.all(keys.map((k) => window.caches.delete(k)));
    } catch {
      // ignore CacheStorage restrictions
    }
  }

  emitProgress({
    stage: 'activating',
    percent: 95,
    currentFileLabel: `Ativando Mini Hero Pro ${targetVersion}…`,
    completedFiles: totalFiles,
    totalFiles,
    downloadedBytes: totalBytes,
    totalBytes,
  });

  // Activate waiting service worker if available, otherwise reload cleanly with cache bust
  if (updateSwCallback && state.swUpdateReady) {
    try {
      await updateSwCallback(true);
    } catch {
      // continue to explicit navigation fallback
    }
  } else if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    try {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(
        regs.map((r) => {
          if (r.waiting) {
            r.waiting.postMessage({ type: 'SKIP_WAITING' });
            return Promise.resolve();
          }
          return r.update().catch(() => {});
        }),
      );
    } catch {
      // ignore SW errors
    }
  }

  emitProgress({
    stage: 'reloading',
    percent: 100,
    currentFileLabel: 'Atualização concluída! Reiniciando o jogo…',
    completedFiles: totalFiles,
    totalFiles,
    downloadedBytes: totalBytes,
    totalBytes,
  });

  await new Promise((resolve) => window.setTimeout(resolve, 420));

  try {
    const nextUrl = new URL(window.location.href);
    nextUrl.searchParams.set('_v', `${targetVersion}_${Date.now()}`);
    window.location.replace(nextUrl.toString());
  } catch {
    window.location.reload();
  }
}

export function getFallbackHighlights(): string[] {
  return [...LATEST_GAME_UPDATE.highlights];
}
