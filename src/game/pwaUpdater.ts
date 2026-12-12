import { registerSW } from 'virtual:pwa-register';
import { APP_VERSION, LATEST_GAME_UPDATE } from './constants';
import {
  notifyGameUpdateAvailable,
  registerPeriodicUpdateCheck,
  syncVersionWithServiceWorker,
} from './updateNotifications';

export interface UpdateManifestFile {
  path: string;
  fileName?: string;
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

export interface UpdateFileProgressItem {
  path: string;
  fileName: string;
  label: string;
  sizeBytes: number;
  category: 'core' | 'engine' | 'assets' | 'manifest';
  status: 'pending' | 'downloading' | 'done';
}

export interface AppUpdateProgress {
  stage: 'checking' | 'downloading' | 'clearing_cache' | 'activating' | 'reloading';
  percent: number;
  currentFileName: string;
  currentFileLabel: string;
  completedFiles: number;
  totalFiles: number;
  downloadedBytes: number;
  totalBytes: number;
  files: UpdateFileProgressItem[];
}

export function extractUpdateFileName(file: Pick<UpdateManifestFile, 'path' | 'fileName'>): string {
  if (file.fileName && file.fileName.trim()) return file.fileName.trim();
  const clean = (file.path || '').split('?')[0].split('#')[0];
  if (!clean || clean === '/') return 'index.html';
  const parts = clean.split('/').filter(Boolean);
  return parts[parts.length - 1] || 'index.html';
}

export function getDefaultUpdateFiles(): UpdateManifestFile[] {
  return [
    { path: '/manifest.webmanifest', fileName: 'manifest.webmanifest', label: 'Manifesto do Aplicativo PWA', sizeBytes: 2048, category: 'manifest' },
    { path: '/', fileName: 'index.html', label: 'Núcleo do Jogo & Tela Cheia', sizeBytes: 48000, category: 'core' },
    { path: '/pwa-192x192.png', fileName: 'pwa-192x192.png', label: 'Ícone HD do App (192x192)', sizeBytes: 42000, category: 'assets' },
    { path: '/pwa-512x512.png', fileName: 'pwa-512x512.png', label: 'Ícone Ultra HD do App (512x512)', sizeBytes: 165000, category: 'assets' },
    { path: '/src/game/world.ts', fileName: 'world.ts', label: 'Mapa A Ilha, Píer & Árvores UE5', sizeBytes: 380000, category: 'engine' },
    { path: '/src/game/engine.ts', fileName: 'engine.ts', label: 'Motor 3D Ultra-Leve & Física', sizeBytes: 640000, category: 'engine' },
  ];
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

export interface PostUpdateLaunchInfo {
  version: string;
  buildId: string | null;
}

const INSTALLED_VERSION_KEY = 'mhp_installed_app_version';
const INSTALLED_BUILD_KEY = 'mhp_installed_build_id';
const APPLIED_STAMP_KEY = 'mhp_auto_applied_build';
const APPLIED_VERSION_KEY = 'mhp_auto_applied_version';
const APPLIED_BUILD_KEY = 'mhp_auto_applied_build_id';
const APPLIED_TS_KEY = 'mhp_auto_applied_ts';
const POST_UPDATE_LAUNCH_KEY = 'mhp_post_update_launch';

const RECENTLY_APPLIED_WINDOW_MS = 120_000;
const SW_COOLDOWN_WINDOW_MS = 20_000;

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

function getRecentlyAppliedInfo(): {
  ts: number;
  stamp: string | null;
  version: string | null;
  buildId: string | null;
} | null {
  if (typeof window === 'undefined') return null;
  try {
    const rawTs = sessionStorage.getItem(APPLIED_TS_KEY);
    if (!rawTs) return null;
    const ts = Number(rawTs);
    if (!Number.isFinite(ts) || Date.now() - ts > RECENTLY_APPLIED_WINDOW_MS) {
      return null;
    }
    return {
      ts,
      stamp: sessionStorage.getItem(APPLIED_STAMP_KEY),
      version: sessionStorage.getItem(APPLIED_VERSION_KEY),
      buildId: sessionStorage.getItem(APPLIED_BUILD_KEY),
    };
  } catch {
    return null;
  }
}

function wasRecentlyApplied(candidateVersion: string | null | undefined, candidateBuildId: string | null | undefined): boolean {
  const info = getRecentlyAppliedInfo();
  if (!info) return false;

  const cleanVer = candidateVersion?.trim() || null;
  const cleanBuild = candidateBuildId?.trim() || null;

  // Within the first 20s immediately after permitting an update, avoid re-opening the modal
  // for the same update package so the game always boots cleanly.
  if (Date.now() - info.ts < SW_COOLDOWN_WINDOW_MS) {
    if (!cleanVer && !cleanBuild) return true;
  }
  if (cleanBuild && info.buildId && cleanBuild === info.buildId) {
    return true;
  }
  if (cleanVer && info.version && cleanVer === info.version) {
    return true;
  }
  if (cleanVer && cleanBuild && info.stamp === `ver_${cleanVer}_${cleanBuild}`) {
    return true;
  }
  return false;
}

export function consumePostUpdateLaunch(): PostUpdateLaunchInfo | null {
  if (typeof window === 'undefined') return null;
  try {
    const url = new URL(window.location.href);
    if (url.searchParams.has('_v')) {
      url.searchParams.delete('_v');
      window.history.replaceState({}, '', url.pathname + url.search + url.hash);
    }
  } catch {
    // ignore URL cleanup errors
  }

  try {
    const raw = sessionStorage.getItem(POST_UPDATE_LAUNCH_KEY);
    if (!raw) return null;
    sessionStorage.removeItem(POST_UPDATE_LAUNCH_KEY);
    const parsed = JSON.parse(raw) as { version?: string; buildId?: string | null; ts?: number };
    if (typeof parsed?.ts === 'number' && Date.now() - parsed.ts > RECENTLY_APPLIED_WINDOW_MS) {
      return null;
    }
    return {
      version: typeof parsed?.version === 'string' && parsed.version.trim() ? parsed.version.trim() : APP_VERSION,
      buildId: typeof parsed?.buildId === 'string' && parsed.buildId.trim() ? parsed.buildId.trim() : null,
    };
  } catch {
    try {
      sessionStorage.removeItem(POST_UPDATE_LAUNCH_KEY);
    } catch {
      // ignore
    }
    return null;
  }
}

let updateSwCallback: ((reloadPage?: boolean) => Promise<void>) | null = null;
let swRegistrationRef: ServiceWorkerRegistration | null = null;
let initialized = false;
let userPermittedActivation = false;
let reloadTriggered = false;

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

function dispatchUpdateSystemNotification(manifestOverride?: UpdateManifestPayload | null): void {
  const m = manifestOverride || state.manifest;
  const version = m?.appVersion || state.latestVersion || null;
  const buildId = m?.buildId || state.latestBuildId || null;
  void notifyGameUpdateAvailable({
    version,
    buildId,
    releaseTitle: m?.releaseTitle || null,
    releaseSummary: m?.releaseSummary || null,
    highlight: m?.highlights?.[0] || null,
    filesCount: m?.files?.length,
  });
}

function triggerSinglePostUpdateReload(targetVersion: string): void {
  if (reloadTriggered || typeof window === 'undefined') return;
  reloadTriggered = true;
  try {
    const nextUrl = new URL(window.location.href);
    // Always land on root '/' so static/CDN hosts (Vercel, Netlify, PWA) never 404 on SPA subpaths
    nextUrl.pathname = '/';
    nextUrl.searchParams.delete('site');
    nextUrl.searchParams.set('_v', `${targetVersion}_${Date.now()}`);
    window.location.replace(nextUrl.toString());
  } catch {
    window.location.replace('/');
  }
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
  if (!state.manifest) {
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
  }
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

  if (wasRecentlyApplied(nextVer, nextBuildId)) {
    state = {
      ...state,
      latestVersion: nextVer || state.latestVersion,
      latestBuildId: nextBuildId || state.latestBuildId,
      updateAvailable: false,
      promptOpen: false,
      lastCheckedAt: Date.now(),
    };
    emit();
    return;
  }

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

  if (hasUpdate) {
    if (state.manifest) {
      dispatchUpdateSystemNotification(state.manifest);
    } else {
      void fetchUpdateManifest().then((manifest) => {
        if (manifest) {
          state = { ...state, manifest };
          emit();
        }
        dispatchUpdateSystemNotification(manifest);
      });
    }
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
      const suppressed = wasRecentlyApplied(manifest.appVersion, manifest.buildId);
      const semverOutdated = !suppressed && isVersionNewer(APP_VERSION, manifest.appVersion);
      const hasUpdate = !suppressed && Boolean(state.swUpdateReady || semverOutdated);
      state = {
        ...state,
        checking: false,
        latestVersion: manifest.appVersion,
        latestBuildId: manifest.buildId,
        manifest,
        updateAvailable: hasUpdate,
        promptOpen: hasUpdate && (options?.openPromptIfAvailable || !state.dismissed) ? true : false,
        lastCheckedAt: Date.now(),
      };
      emit();
      if (hasUpdate) {
        dispatchUpdateSystemNotification(manifest);
      }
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
        // Avoid re-prompting immediately after the user just allowed and applied an update
        if (wasRecentlyApplied(state.latestVersion, state.latestBuildId)) {
          return;
        }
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
            if (wasRecentlyApplied(manifest.appVersion, manifest.buildId)) {
              state = {
                ...state,
                manifest,
                latestVersion: manifest.appVersion || state.latestVersion,
                latestBuildId: manifest.buildId || state.latestBuildId,
                swUpdateReady: false,
                updateAvailable: false,
                promptOpen: false,
              };
              emit();
              return;
            }
            state = {
              ...state,
              manifest,
              latestVersion: manifest.appVersion || state.latestVersion,
              latestBuildId: manifest.buildId || state.latestBuildId,
            };
            emit();
            dispatchUpdateSystemNotification(manifest);
          } else {
            dispatchUpdateSystemNotification(null);
          }
        });
      },
      onRegisteredSW(_swUrl, registration) {
        if (!registration) return;
        swRegistrationRef = registration;
        void syncVersionWithServiceWorker(APP_VERSION);
        void registerPeriodicUpdateCheck();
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
      triggerSinglePostUpdateReload(state.latestVersion || APP_VERSION);
    });
    navigator.serviceWorker.addEventListener('message', (event) => {
      if (event.data && event.data.type === 'MHP_OPEN_UPDATE_PROMPT') {
        reopenAppUpdatePrompt();
      }
    });
  }

  window.addEventListener('mhp:open-update-prompt', () => {
    reopenAppUpdatePrompt();
  });

  window.addEventListener('online', () => {
    void checkForAppUpdate({ openPromptIfAvailable: false });
  });

  // Periodic background check while app/tab is open so update notifications arrive automatically
  window.setInterval(() => {
    if (navigator.onLine) {
      void checkForAppUpdate({ openPromptIfAvailable: false });
    }
  }, 90_000);

  void syncVersionWithServiceWorker(APP_VERSION);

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

  const initialFiles = (state.manifest?.files && state.manifest.files.length > 0
    ? state.manifest.files
    : getDefaultUpdateFiles()
  ).map((f): UpdateFileProgressItem => ({
    path: f.path,
    fileName: extractUpdateFileName(f),
    label: f.label,
    sizeBytes: Math.max(1024, f.sizeBytes || 1024),
    category: f.category,
    status: 'pending',
  }));

  emitProgress({
    stage: 'checking',
    percent: 6,
    currentFileName: 'update-manifest.json',
    currentFileLabel: 'Verificando pacote oficial da atualização…',
    completedFiles: 0,
    totalFiles: initialFiles.length,
    downloadedBytes: 0,
    totalBytes: initialFiles.reduce((s, f) => s + f.sizeBytes, 0),
    files: initialFiles,
  });

  const manifest = state.manifest || (await fetchUpdateManifest());
  const rawFiles: UpdateManifestFile[] =
    manifest?.files && manifest.files.length > 0 ? manifest.files : getDefaultUpdateFiles();
  const fileItems: UpdateFileProgressItem[] = rawFiles.map((f) => ({
    path: f.path,
    fileName: extractUpdateFileName(f),
    label: f.label,
    sizeBytes: Math.max(1024, f.sizeBytes || 1024),
    category: f.category,
    status: 'pending',
  }));
  const snapshotFiles = () => fileItems.map((item) => ({ ...item }));

  const totalBytes = Math.max(
    1,
    fileItems.reduce((sum, f) => sum + f.sizeBytes, 0),
  );
  let downloadedBytes = 0;
  const totalFiles = fileItems.length;

  for (let i = 0; i < totalFiles; i++) {
    const file = fileItems[i];
    file.status = 'downloading';
    const basePct = 10 + Math.round((i / totalFiles) * 72);
    emitProgress({
      stage: 'downloading',
      percent: basePct,
      currentFileName: file.fileName,
      currentFileLabel: `Atualizando ${file.fileName} — ${file.label}`,
      completedFiles: i,
      totalFiles,
      downloadedBytes,
      totalBytes,
      files: snapshotFiles(),
    });

    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = window.setTimeout(() => controller?.abort(), 4500);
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

    file.status = 'done';
    const donePct = 10 + Math.round(((i + 1) / totalFiles) * 72);
    emitProgress({
      stage: 'downloading',
      percent: donePct,
      currentFileName: file.fileName,
      currentFileLabel: `Atualizado: ${file.fileName}`,
      completedFiles: i + 1,
      totalFiles,
      downloadedBytes: Math.min(totalBytes, downloadedBytes),
      totalBytes,
      files: snapshotFiles(),
    });
  }

  emitProgress({
    stage: 'clearing_cache',
    percent: 88,
    currentFileName: 'sw.js',
    currentFileLabel: 'Limpando cache antigo e preparando arquivos novos…',
    completedFiles: totalFiles,
    totalFiles,
    downloadedBytes: totalBytes,
    totalBytes,
    files: snapshotFiles(),
  });

  const targetVersion = manifest?.appVersion || state.latestVersion || APP_VERSION;
  const targetBuildId = manifest?.buildId || state.latestBuildId || `ts_${Date.now()}`;
  const stamp = `ver_${targetVersion}_${targetBuildId}`;
  const nowTs = Date.now();

  try {
    localStorage.setItem(INSTALLED_VERSION_KEY, targetVersion);
    localStorage.setItem(INSTALLED_BUILD_KEY, targetBuildId);
    sessionStorage.setItem(APPLIED_STAMP_KEY, stamp);
    sessionStorage.setItem(APPLIED_VERSION_KEY, targetVersion);
    sessionStorage.setItem(APPLIED_BUILD_KEY, targetBuildId);
    sessionStorage.setItem(APPLIED_TS_KEY, String(nowTs));
    sessionStorage.setItem(
      POST_UPDATE_LAUNCH_KEY,
      JSON.stringify({ version: targetVersion, buildId: targetBuildId, ts: nowTs }),
    );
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
    currentFileName: 'manifest.webmanifest',
    currentFileLabel: `Ativando Mini Hero Pro ${targetVersion}…`,
    completedFiles: totalFiles,
    totalFiles,
    downloadedBytes: totalBytes,
    totalBytes,
    files: snapshotFiles(),
  });

  // Activate waiting service worker without forcing duplicate reload inside registerSW
  if (updateSwCallback && state.swUpdateReady) {
    try {
      await updateSwCallback(false);
    } catch {
      // continue to explicit navigation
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
    currentFileName: 'index.html',
    currentFileLabel: 'Atualização concluída! Iniciando o jogo normalmente…',
    completedFiles: totalFiles,
    totalFiles,
    downloadedBytes: totalBytes,
    totalBytes,
    files: snapshotFiles(),
  });

  await new Promise((resolve) => window.setTimeout(resolve, 260));

  // Trigger one clean reload so the freshly downloaded assets take effect immediately
  triggerSinglePostUpdateReload(targetVersion);

  // Fallback safeguard: if a sandboxed WebView delays or blocks navigation, close modal and boot normally
  await new Promise((resolve) => window.setTimeout(resolve, 900));
  state = {
    ...state,
    currentVersion: targetVersion,
    latestVersion: targetVersion,
    latestBuildId: targetBuildId,
    swUpdateReady: false,
    updateAvailable: false,
    promptOpen: false,
    dismissed: false,
  };
  emit();
}

export function getFallbackHighlights(): string[] {
  return [...LATEST_GAME_UPDATE.highlights];
}
