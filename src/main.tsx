import { Component, type ErrorInfo, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { initPwaUpdater } from './game/pwaUpdater';
import { syncAutoLandscapeStage } from './game/fullscreen';
import { FirebaseProvider } from './contexts/FirebaseContext';
import './index.css';

// Enforce instant horizontal landscape orientation on mobile devices before the very first frame mounts
try {
  const bootUrl = new URL(window.location.href);
  const wantsWebsiteOnly =
    bootUrl.searchParams.get('site') === '1' ||
    bootUrl.pathname.startsWith('/site');
  syncAutoLandscapeStage(!wantsWebsiteOnly);
} catch (_e) {
  syncAutoLandscapeStage(true);
}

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
                u.pathname = '/';
                u.searchParams.set('_v', String(Date.now()));
                window.location.replace(u.toString());
              } catch (_e) {
                window.location.replace('/');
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

// Strip one-time cache-bust query parameter cleanly after user-permitted update reload
try {
  const url = new URL(window.location.href);
  if (url.searchParams.has('_v')) {
    url.searchParams.delete('_v');
    window.history.replaceState({}, '', url.pathname + url.search + url.hash);
  }
} catch (_e) {
  // ignore URL edge cases
}

// Initialize live PWA & server update detection (prompts player for permission before loading new files)
initPwaUpdater();

createRoot(document.getElementById('root')!).render(
  <AppErrorBoundary>
    <FirebaseProvider>
      <App />
    </FirebaseProvider>
  </AppErrorBoundary>,
);
