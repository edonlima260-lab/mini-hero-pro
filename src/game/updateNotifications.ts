import { APP_VERSION } from './constants';

export type GameNotificationPermission = 'default' | 'granted' | 'denied' | 'unsupported';

export interface UpdateNotificationState {
  supported: boolean;
  permission: GameNotificationPermission;
  enabled: boolean;
  iosRequiresInstall: boolean;
  lastNotifiedVersion: string | null;
}

const PREF_ENABLED_KEY = 'mhp_update_notif_enabled';
const LAST_NOTIFIED_KEY = 'mhp_update_notif_last_key';
const PERIODIC_SYNC_TAG = 'mhp-check-updates';

const listeners = new Set<(state: UpdateNotificationState) => void>();

function isNotificationApiSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

function detectIosNeedsStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent.toLowerCase();
  const isIos = /iphone|ipad|ipod/.test(ua);
  if (!isIos) return false;
  const standalone =
    window.matchMedia?.('(display-mode: standalone)').matches ||
    window.matchMedia?.('(display-mode: fullscreen)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true;
  return !standalone;
}

function readPermission(): GameNotificationPermission {
  if (!isNotificationApiSupported()) return 'unsupported';
  const raw = window.Notification.permission;
  if (raw === 'granted' || raw === 'denied' || raw === 'default') return raw;
  return 'default';
}

function readEnabledPref(permission: GameNotificationPermission): boolean {
  if (permission !== 'granted') return false;
  try {
    const raw = localStorage.getItem(PREF_ENABLED_KEY);
    if (raw === '0') return false;
    return true;
  } catch {
    return true;
  }
}

function readLastNotified(): string | null {
  try {
    return localStorage.getItem(LAST_NOTIFIED_KEY);
  } catch {
    return null;
  }
}

function buildSnapshot(): UpdateNotificationState {
  const supported = isNotificationApiSupported();
  const permission = readPermission();
  return {
    supported,
    permission,
    enabled: readEnabledPref(permission),
    iosRequiresInstall: detectIosNeedsStandalone(),
    lastNotifiedVersion: readLastNotified(),
  };
}

let currentState: UpdateNotificationState = buildSnapshot();

function emit(): void {
  currentState = buildSnapshot();
  const snap = { ...currentState };
  listeners.forEach((cb) => {
    try {
      cb(snap);
    } catch {
      // ignore subscriber errors
    }
  });
}

export function getUpdateNotificationState(): UpdateNotificationState {
  currentState = buildSnapshot();
  return { ...currentState };
}

export function subscribeUpdateNotificationState(
  cb: (state: UpdateNotificationState) => void,
): () => void {
  listeners.add(cb);
  cb(getUpdateNotificationState());
  return () => {
    listeners.delete(cb);
  };
}

async function getActiveSwRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }
  try {
    const existing = await navigator.serviceWorker.getRegistration();
    if (existing) return existing;
    return await Promise.race([
      navigator.serviceWorker.ready,
      new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 1500)),
    ]);
  } catch {
    return null;
  }
}

export async function syncVersionWithServiceWorker(version = APP_VERSION): Promise<void> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  try {
    const reg = await getActiveSwRegistration();
    const target = reg?.active || navigator.serviceWorker.controller;
    target?.postMessage({ type: 'MHP_SYNC_VERSION', version });
  } catch {
    // ignore SW messaging errors
  }
}

export async function registerPeriodicUpdateCheck(): Promise<void> {
  try {
    const reg = await getActiveSwRegistration();
    if (!reg) return;
    const periodicSync = (
      reg as ServiceWorkerRegistration & {
        periodicSync?: {
          register: (tag: string, options: { minInterval: number }) => Promise<void>;
        };
      }
    ).periodicSync;
    if (!periodicSync) return;

    if ('permissions' in navigator) {
      try {
        const status = await navigator.permissions.query({
          name: 'periodic-background-sync' as PermissionName,
        });
        if (status.state !== 'granted') return;
      } catch {
        // continue attempt if browser does not expose periodic-background-sync in permissions API
      }
    }

    await periodicSync.register(PERIODIC_SYNC_TAG, {
      minInterval: 60 * 60 * 1000, // check every hour when installed as PWA
    });
  } catch {
    // Periodic Background Sync is optional and only available on installed Chromium PWAs
  }
}

async function displaySystemNotification(options: {
  title: string;
  body: string;
  tag: string;
  requireInteraction?: boolean;
  action?: 'open_update' | 'open_app';
}): Promise<boolean> {
  if (!isNotificationApiSupported() || window.Notification.permission !== 'granted') {
    return false;
  }

  const notifOptions: NotificationOptions & {
    renotify?: boolean;
    vibrate?: number[];
  } = {
    body: options.body,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag: options.tag,
    renotify: true,
    requireInteraction: Boolean(options.requireInteraction),
    vibrate: [120, 60, 140],
    data: {
      url: '/',
      action: options.action ?? 'open_app',
    },
  };

  // Prefer ServiceWorkerRegistration.showNotification (required on Android Chrome / PWA)
  const reg = await getActiveSwRegistration();
  if (reg && typeof reg.showNotification === 'function') {
    try {
      await reg.showNotification(options.title, notifOptions);
      return true;
    } catch {
      // Fallback to Window Notification below
    }
  }

  try {
    const n = new window.Notification(options.title, notifOptions);
    n.onclick = () => {
      try {
        window.focus();
        n.close();
        if (options.action === 'open_update') {
          window.dispatchEvent(new CustomEvent('mhp:open-update-prompt'));
        }
      } catch {
        // ignore focus errors
      }
    };
    return true;
  } catch {
    return false;
  }
}

export interface RequestNotificationResult {
  granted: boolean;
  permission: GameNotificationPermission;
  message: string;
}

export async function requestGameNotificationsPermission(): Promise<RequestNotificationResult> {
  if (!isNotificationApiSupported()) {
    const iosNeedsApp = detectIosNeedsStandalone();
    emit();
    return {
      granted: false,
      permission: 'unsupported',
      message: iosNeedsApp
        ? 'No iPhone/iPad, adicione o jogo à Tela de Início para ativar as notificações do sistema.'
        : 'Este navegador não suporta notificações do sistema.',
    };
  }

  if (window.Notification.permission === 'denied') {
    emit();
    return {
      granted: false,
      permission: 'denied',
      message:
        'As notificações foram bloqueadas nas configurações do navegador ou do celular. Libere o acesso para Mini Hero Pro e tente novamente.',
    };
  }

  let result: NotificationPermission = window.Notification.permission;
  if (result === 'default') {
    try {
      result = await window.Notification.requestPermission();
    } catch {
      result = readPermission() === 'granted' ? 'granted' : 'denied';
    }
  }

  if (result === 'granted') {
    try {
      localStorage.setItem(PREF_ENABLED_KEY, '1');
    } catch {
      // ignore storage errors
    }
    emit();
    void syncVersionWithServiceWorker(APP_VERSION);
    void registerPeriodicUpdateCheck();
    await displaySystemNotification({
      title: 'Mini Hero Pro · Notificações Ativadas',
      body: 'Você será avisado assim que novas atualizações, armas, skins ou mapas do jogo forem liberados.',
      tag: 'mhp-notif-enabled',
      action: 'open_app',
    });
    return {
      granted: true,
      permission: 'granted',
      message: 'Notificações ativadas! Você receberá alertas sempre que houver uma nova atualização do jogo.',
    };
  }

  emit();
  return {
    granted: false,
    permission: result === 'denied' ? 'denied' : 'default',
    message:
      result === 'denied'
        ? 'Permissão negada. Você pode liberar as notificações depois nas configurações do navegador.'
        : 'Permissão de notificações não confirmada.',
  };
}

export function setGameNotificationsEnabled(enabled: boolean): UpdateNotificationState {
  try {
    localStorage.setItem(PREF_ENABLED_KEY, enabled ? '1' : '0');
  } catch {
    // ignore storage errors
  }
  emit();
  return getUpdateNotificationState();
}

export async function sendTestUpdateNotification(): Promise<boolean> {
  const st = getUpdateNotificationState();
  if (st.permission !== 'granted' || !st.enabled) return false;
  return displaySystemNotification({
    title: `Mini Hero Pro ${APP_VERSION} · Teste de Notificação`,
    body: 'Tudo certo! Quando sair uma nova atualização do jogo, o aviso chegará aqui automaticamente.',
    tag: 'mhp-notif-test',
    action: 'open_app',
  });
}

export async function notifyGameUpdateAvailable(payload: {
  version?: string | null;
  buildId?: string | null;
  releaseTitle?: string | null;
  releaseSummary?: string | null;
  highlight?: string | null;
  filesCount?: number;
}): Promise<boolean> {
  const st = getUpdateNotificationState();
  if (!st.supported || st.permission !== 'granted' || !st.enabled) {
    return false;
  }

  const versionLabel = payload.version?.trim() || 'Nova Versão';
  const dedupeKey = `${versionLabel}::${payload.buildId?.trim() || 'sw'}`;
  try {
    if (localStorage.getItem(LAST_NOTIFIED_KEY) === dedupeKey) {
      return false;
    }
    localStorage.setItem(LAST_NOTIFIED_KEY, dedupeKey);
  } catch {
    // ignore storage errors
  }

  const title =
    payload.releaseTitle?.trim() ||
    (versionLabel !== 'Nova Versão'
      ? `Nova atualização ${versionLabel} — Mini Hero Pro`
      : 'Nova atualização disponível — Mini Hero Pro');

  const detailText =
    payload.highlight?.trim() ||
    payload.releaseSummary?.trim() ||
    'Novos arquivos, melhorias e novidades do jogo estão prontos para carregar.';

  const filesSuffix =
    typeof payload.filesCount === 'number' && payload.filesCount > 0
      ? ` (${payload.filesCount} arquivos)`
      : '';

  const shown = await displaySystemNotification({
    title,
    body: `${detailText}${filesSuffix} Toque para atualizar agora.`,
    tag: 'mhp-game-update',
    requireInteraction: true,
    action: 'open_update',
  });

  emit();
  return shown;
}

// Keep state in sync if the user changes permission in browser settings and returns to the game
if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      emit();
    }
  });
}
