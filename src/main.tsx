import { Component, type ErrorInfo, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import { APP_VERSION } from './game/constants';
import { FirebaseProvider } from './contexts/FirebaseContext';
import './index.css';

class AppErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean; message: string }
> {
  public state = { hasError: false, message: '' };

  public static getDerivedStateFromError(error: Error): { hasError: boolean; message: string } {
    return { hasError: true, message: error?.message || 'Erro inesperado' };
  }

  public componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('[MiniHeroPro] Uncaught UI error:', error, info);
  }

  public render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div className="fixed inset-0 bg-[#080d14] text-slate-100 flex flex-col items-center justify-center p-6 text-center gap-3">
          <div className="font-display text-xl font-bold text-amber-400">
            Mini Hero Pro · Recuperação Automática
          </div>
          <p className="text-xs sm:text-sm text-slate-300 max-w-md">
            Ocorreu um erro temporário ({this.state.message}). Toque no botão abaixo para recarregar o jogo atualizado.
          </p>
          <button
            type="button"
            onClick={() => {
              try {
                const u = new URL(window.location.href);
                u.searchParams.set('_v', String(Date.now()));
                window.location.replace(u.toString());
              } catch (_e) {
                window.location.reload();
              }
            }}
            className="px-5 py-2.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-bold text-sm cursor-pointer"
          >
            Recarregar Jogo
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

const SW_RELOAD_KEY = `mhp_sw_reloaded_${APP_VERSION}`;
const VERSION_STORAGE_KEY = 'mhp_client_app_version';

// Strip one-time cache-bust query parameter cleanly after forced update
try {
  const url = new URL(window.location.href);
  if (url.searchParams.has('_v')) {
    url.searchParams.delete('_v');
    window.history.replaceState({}, '', url.pathname + url.search + url.hash);
  }
} catch (_e) {
  // ignore URL edge cases
}

// Clear any stale CacheStorage entries when client boots a newer version
try {
  const prevVersion = localStorage.getItem(VERSION_STORAGE_KEY);
  if (prevVersion !== APP_VERSION) {
    localStorage.setItem(VERSION_STORAGE_KEY, APP_VERSION);
    if ('caches' in window) {
      void window.caches
        .keys()
        .then((keys) => Promise.all(keys.map((k) => window.caches.delete(k))))
        .catch(() => {});
    }
  }
} catch (_e) {
  // ignore iOS private mode storage restriction
}

const triggerSingleReload = () => {
  try {
    if (sessionStorage.getItem(SW_RELOAD_KEY) === '1') return;
    sessionStorage.setItem(SW_RELOAD_KEY, '1');
  } catch (_e) {
    // ignore storage errors
  }
  const nextUrl = new URL(window.location.href);
  nextUrl.searchParams.set('_v', String(Date.now()));
  window.location.replace(nextUrl.toString());
};

registerSW({
  immediate: true,
  onRegisteredSW(_swUrl, registration) {
    if (!registration) return;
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

if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
  let hadController = Boolean(navigator.serviceWorker.controller);
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController) {
      hadController = true;
      return;
    }
    triggerSingleReload();
  });
  navigator.serviceWorker.addEventListener('message', (ev) => {
    if (ev.data && ev.data.type === 'MHP_SW_CLEARED') {
      triggerSingleReload();
    }
  });
}

createRoot(document.getElementById('root')!).render(
  <AppErrorBoundary>
    <FirebaseProvider>
      <App />
    </FirebaseProvider>
  </AppErrorBoundary>,
);
