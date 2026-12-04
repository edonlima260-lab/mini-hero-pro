import React, { useEffect, useState } from 'react';
import { ArrowUpCircle, RefreshCw, X } from 'lucide-react';
import { APP_VERSION } from '../game/constants';

function parseSemverParts(version: string): number[] {
  const cleaned = version.trim().replace(/^[vV]/, '').split('-')[0];
  const parts = cleaned.split('.').map((segment) => {
    const num = Number.parseInt(segment, 10);
    return Number.isFinite(num) && num >= 0 ? num : 0;
  });
  return parts.length > 0 ? parts : [0];
}

/**
 * Compares two semver-like strings (e.g. "v2.7.0" vs "v2.8.0").
 * Returns -1 when a < b, 0 when equal, 1 when a > b.
 */
export function compareSemver(a: string, b: string): number {
  const pa = parseSemverParts(a);
  const pb = parseSemverParts(b);
  const maxLen = Math.max(pa.length, pb.length);
  for (let i = 0; i < maxLen; i += 1) {
    const va = pa[i] ?? 0;
    const vb = pb[i] ?? 0;
    if (va < vb) return -1;
    if (va > vb) return 1;
  }
  return 0;
}

/**
 * Returns true strictly when the client's appVersion is lower than the server's version.
 */
export function isClientVersionOutdated(
  clientVersion: string,
  serverVersion?: string | null,
): boolean {
  if (!serverVersion || !serverVersion.trim()) return false;
  return compareSemver(clientVersion, serverVersion) < 0;
}

export interface UpdateBannerProps {
  clientVersion?: string;
  serverVersion?: string | null;
  onReload?: () => void;
  onUiClick?: () => void;
}

export const UpdateBanner: React.FC<UpdateBannerProps> = ({
  clientVersion = APP_VERSION,
  serverVersion,
  onReload,
  onUiClick,
}) => {
  const [polledVersion, setPolledVersion] = useState<string | null>(null);
  const [dismissedVersion, setDismissedVersion] = useState<string | null>(null);
  const [reloading, setReloading] = useState(false);

  // Self-poll /api/version only if parent didn't pass serverVersion
  useEffect(() => {
    if (serverVersion !== undefined) return;
    let active = true;

    const checkServerVersion = async () => {
      try {
        const res = await fetch(`/api/version?_t=${Date.now()}`, { cache: 'no-store' });
        if (!res.ok) return;
        const data = (await res.json()) as { ok?: boolean; appVersion?: string };
        if (active && data?.ok && typeof data.appVersion === 'string') {
          setPolledVersion(data.appVersion);
        }
      } catch {
        // Ignore transient network errors
      }
    };

    void checkServerVersion();
    const timer = window.setInterval(() => {
      void checkServerVersion();
    }, 25_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [serverVersion]);

  const detectedVersion = serverVersion !== undefined ? serverVersion : polledVersion;
  const hasUpdate = isClientVersionOutdated(clientVersion, detectedVersion);

  if (!hasUpdate || !detectedVersion || dismissedVersion === detectedVersion) {
    return null;
  }

  const handleReloadClick = () => {
    onUiClick?.();
    setReloading(true);
    if (onReload) {
      onReload();
      return;
    }

    const doHardReload = () => {
      try {
        const nextUrl = new URL(window.location.href);
        nextUrl.pathname = '/';
        nextUrl.searchParams.delete('site');
        nextUrl.searchParams.set('_v', String(Date.now()));
        window.location.replace(nextUrl.toString());
      } catch {
        window.location.replace('/');
      }
    };

    const cleanup: Promise<unknown>[] = [];
    if (typeof window !== 'undefined' && 'caches' in window) {
      cleanup.push(
        window.caches
          .keys()
          .then((keys) => Promise.all(keys.map((k) => window.caches.delete(k))))
          .catch(() => {}),
      );
    }
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      cleanup.push(
        navigator.serviceWorker
          .getRegistrations()
          .then((regs) => Promise.all(regs.map((r) => r.unregister())))
          .catch(() => {}),
      );
    }
    void Promise.all(cleanup).finally(doHardReload);
  };

  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-auto shrink-0 z-20 px-3 sm:px-6 pt-2"
    >
      <div className="max-w-4xl mx-auto rounded-lg bg-[#121a29]/95 border border-amber-400/50 shadow-lg shadow-amber-500/10 px-3.5 py-2 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-md bg-amber-400/15 border border-amber-400/40 flex items-center justify-center shrink-0">
            <ArrowUpCircle className="w-4 h-4 text-amber-300" />
          </div>
          <div className="min-w-0">
            <div className="text-xs sm:text-sm font-display font-bold text-white leading-tight truncate">
              Nova versão disponível ({detectedVersion})
            </div>
            <div className="text-[11px] text-slate-300 font-mono-num truncate">
              Versão atual {clientVersion} · Recarregue para aplicar as novidades e correções
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 ml-auto shrink-0">
          <button
            type="button"
            disabled={reloading}
            onClick={handleReloadClick}
            className="px-3.5 py-1.5 rounded-md bg-amber-400 hover:bg-amber-300 disabled:opacity-70 text-slate-950 font-display text-xs font-bold tracking-wide inline-flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${reloading ? 'animate-spin' : ''}`} />
            <span>{reloading ? 'Recarregando…' : 'Recarregar Agora'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onUiClick?.();
              setDismissedVersion(detectedVersion);
            }}
            aria-label="Fechar aviso de atualização"
            title="Fechar por enquanto"
            className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
