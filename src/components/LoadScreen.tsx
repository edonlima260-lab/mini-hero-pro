import React, { useCallback, useEffect, useState } from 'react';
import {
  Bell,
  BellRing,
  CheckCircle2,
  Download,
  Maximize2,
  Mic,
  MicOff,
  Play,
  RefreshCw,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { APP_VERSION } from '../game/constants';
import {
  enterFullscreen,
  isFullscreenApiSupported,
  subscribeDomFullscreen,
} from '../game/fullscreen';
import {
  type AppUpdateState,
  checkForAppUpdate,
  reopenAppUpdatePrompt,
} from '../game/pwaUpdater';
import {
  type UpdateNotificationState,
  getUpdateNotificationState,
  requestGameNotificationsPermission,
  subscribeUpdateNotificationState,
} from '../game/updateNotifications';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { CodmLoadingEmblem } from './CodmLoadingEmblem';

interface LoadScreenProps {
  engineReady: boolean;
  playerName: string;
  playerId?: string;
  appUpdateState?: AppUpdateState;
  onEnterLobby: () => void;
  onApplyNickname?: (nick: string) => void;
}

type MicPermStatus = 'prompt' | 'granted' | 'denied' | 'unsupported';

const MIC_PERM_STORAGE_KEY = 'mhp_mic_perm_granted_v1';

export const LoadScreen: React.FC<LoadScreenProps> = ({
  engineReady,
  playerName,
  playerId,
  appUpdateState,
  onEnterLobby,
  onApplyNickname,
}) => {
  const { isInstallable, isInstalled, install } = usePWAInstall();

  const [progress, setProgress] = useState(() => (engineReady ? 86 : 26));
  const [domFullscreen, setDomFullscreen] = useState(false);
  const [notifState, setNotifState] = useState<UpdateNotificationState>(() =>
    getUpdateNotificationState(),
  );
  const [micStatus, setMicStatus] = useState<MicPermStatus>(() => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      return 'unsupported';
    }
    try {
      if (localStorage.getItem(MIC_PERM_STORAGE_KEY) === '1') return 'granted';
    } catch {
      // ignore storage errors
    }
    return 'prompt';
  });
  const [micBusy, setMicBusy] = useState(false);
  const [permFeedback, setPermFeedback] = useState<string | null>(null);
  const [nickInput, setNickInput] = useState(playerName);

  useEffect(() => {
    setNickInput(playerName);
  }, [playerName]);

  useEffect(() => subscribeDomFullscreen(setDomFullscreen), []);
  useEffect(() => subscribeUpdateNotificationState(setNotifState), []);

  // Query real browser microphone permission state if supported
  useEffect(() => {
    let active = true;
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setMicStatus('unsupported');
      return;
    }
    const perms = (navigator as Navigator & {
      permissions?: { query?: (desc: { name: string }) => Promise<{ state: string; onchange: (() => void) | null }> };
    }).permissions;
    if (!perms?.query) return;
    void perms
      .query({ name: 'microphone' })
      .then((res) => {
        if (!active) return;
        const apply = () => {
          if (res.state === 'granted') {
            setMicStatus('granted');
            try {
              localStorage.setItem(MIC_PERM_STORAGE_KEY, '1');
            } catch {
              // ignore
            }
          } else if (res.state === 'denied') {
            setMicStatus('denied');
          } else {
            setMicStatus('prompt');
          }
        };
        apply();
        res.onchange = apply;
      })
      .catch(() => {
        // Safari/iOS may not support permissions.query('microphone') — handled on click
      });
    return () => {
      active = false;
    };
  }, []);

  // Fast, smooth progress ramp to 100%
  useEffect(() => {
    const iv = window.setInterval(() => {
      setProgress((prev) => {
        const cap = engineReady ? 100 : 88;
        if (prev >= cap) return prev;
        return Math.min(cap, prev + (engineReady ? 14 : 6));
      });
    }, 36);
    return () => window.clearInterval(iv);
  }, [engineReady]);

  const showFeedback = useCallback((msg: string) => {
    setPermFeedback(msg);
    window.setTimeout(() => {
      setPermFeedback((cur) => (cur === msg ? null : cur));
    }, 3600);
  }, []);

  const requestNotifications = useCallback(async () => {
    const res = await requestGameNotificationsPermission();
    showFeedback(res.message);
  }, [showFeedback]);

  const requestMicrophone = useCallback(async () => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setMicStatus('unsupported');
      showFeedback('Microfone não disponível neste navegador.');
      return;
    }
    setMicBusy(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      // Immediately release hardware tracks after permission confirmation
      stream.getTracks().forEach((t) => t.stop());
      setMicStatus('granted');
      try {
        localStorage.setItem(MIC_PERM_STORAGE_KEY, '1');
      } catch {
        // ignore
      }
      showFeedback('Microfone permitido! Chat de voz global pronto.');
    } catch {
      setMicStatus('denied');
      showFeedback('Permissão de microfone recusada. Libere nas configurações do aparelho.');
    } finally {
      setMicBusy(false);
    }
  }, [showFeedback]);

  const requestFullscreenMode = useCallback(async () => {
    await enterFullscreen(true);
    showFeedback('Tela cheia imersiva solicitada.');
  }, [showFeedback]);

  const handleAllowAll = useCallback(async () => {
    if (isFullscreenApiSupported() && !domFullscreen) {
      void enterFullscreen(true);
    }
    if (notifState.supported && notifState.permission !== 'granted') {
      await requestGameNotificationsPermission();
    }
    if (micStatus === 'prompt') {
      await requestMicrophone();
    } else {
      showFeedback('Permissões configuradas!');
    }
  }, [domFullscreen, micStatus, notifState.permission, notifState.supported, requestMicrophone, showFeedback]);

  const isReady = progress >= 100 && engineReady;
  const notifGranted = notifState.permission === 'granted' && notifState.enabled;
  const fsSupported = isFullscreenApiSupported();
  const hasUpdate = Boolean(appUpdateState?.updateAvailable);

  const handleEnter = () => {
    if (!isReady) return;
    const cleaned = nickInput.trim().slice(0, 20);
    if (cleaned && cleaned !== playerName && onApplyNickname) {
      onApplyNickname(cleaned);
    }
    if (fsSupported && !domFullscreen) {
      void enterFullscreen(true);
    }
    onEnterLobby();
  };

  return (
    <div className="fixed inset-0 z-[95] bg-[#060b14] text-slate-100 flex flex-col items-center justify-center overflow-y-auto select-none">
      {/* Subtle, zero-cost atmospheric gradient backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_at_top,rgba(245,158,11,0.12)_0%,rgba(14,24,42,0.55)_42%,rgba(6,11,20,1)_100%)]"
      />

      <div className="relative z-10 w-full max-w-[780px] mhp-safe-top mhp-safe-bottom mhp-safe-x px-3 py-2.5 sm:px-6 sm:py-4 flex flex-col gap-2.5 sm:gap-3.5">
        {/* Top Row: Official Game Logo + Miniheropro Name + Updates Control (Updates ONLY on this screen!) */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-white/10 pb-2.5 sm:pb-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="relative w-12 h-12 sm:w-14 sm:h-14 rounded-xl overflow-hidden border border-amber-400/50 bg-[#0c1526] shadow-[0_0_24px_rgba(245,158,11,0.22)] shrink-0">
              <img
                src="/pwa-512x512.png"
                alt="Logo Miniheropro"
                className="w-full h-full object-cover"
                decoding="async"
              />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="font-display font-extrabold text-xl sm:text-2xl tracking-wider text-white leading-none">
                  Miniheropro
                </h1>
                <span className="font-mono-num text-[10px] font-bold text-amber-300/90 bg-amber-400/12 border border-amber-400/30 px-1.5 py-0.5 rounded">
                  {APP_VERSION}
                </span>
              </div>
              <p className="text-[11px] sm:text-xs text-slate-400 mt-1 truncate">
                Battle Royale 3D · Mapas Realistas UE 5.9{playerId ? ` · ID ${playerId}` : ''}
              </p>
            </div>
          </div>

          {/* Update Check / Install Area (ONLY visible on this initial boot screen) */}
          <div className="flex items-center gap-1.5 shrink-0">
            {hasUpdate ? (
              <button
                type="button"
                onClick={reopenAppUpdatePrompt}
                className="h-8 px-3 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-extrabold text-xs tracking-wide flex items-center gap-1.5 cursor-pointer shadow-[0_0_18px_rgba(251,191,36,0.4)] transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Atualizar {appUpdateState?.latestVersion || ''}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void checkForAppUpdate({ openPromptIfAvailable: true })}
                className="h-8 px-2.5 rounded-lg bg-[#0d1627] hover:bg-[#132038] border border-white/15 text-slate-200 text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
                title="Verificar atualizações do jogo"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 text-sky-400 ${appUpdateState?.checking ? 'animate-spin' : ''}`}
                />
                <span>{appUpdateState?.checking ? 'Verificando…' : 'Atualizações'}</span>
              </button>
            )}

            {isInstallable && !isInstalled && (
              <button
                type="button"
                onClick={() => void install()}
                className="h-8 px-2.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/45 text-emerald-200 text-[11px] font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <Smartphone className="w-3.5 h-3.5 text-emerald-300" />
                <span className="hidden sm:inline">Instalar App</span>
              </button>
            )}
          </div>
        </div>

        {/* Permissions Card — All Game Permissions Clearly Presented on First Screen */}
        <section className="rounded-xl bg-[#0b1322] border border-white/12 p-3 sm:p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-amber-400 shrink-0" />
              <h2 className="font-display font-bold text-xs sm:text-sm uppercase tracking-wider text-white">
                Permissões do Jogo
              </h2>
            </div>
            <button
              type="button"
              onClick={() => void handleAllowAll()}
              className="h-7 px-2.5 rounded-md bg-amber-400/18 hover:bg-amber-400/30 border border-amber-400/50 text-amber-200 text-[11px] font-bold cursor-pointer transition-colors"
            >
              Permitir Tudo
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {/* 1. Microphone Permission */}
            <div className="flex sm:flex-col items-center sm:items-stretch justify-between gap-2 rounded-lg bg-[#080e1a] border border-white/10 px-3 py-2">
              <div className="flex items-center gap-2 min-w-0">
                {micStatus === 'granted' ? (
                  <Mic className="w-4 h-4 text-emerald-400 shrink-0" />
                ) : (
                  <MicOff className="w-4 h-4 text-amber-300 shrink-0" />
                )}
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white leading-tight">Microfone</div>
                  <div className="text-[10px] text-slate-400 truncate">
                    {micStatus === 'granted'
                      ? 'Voz global ativa'
                      : micStatus === 'denied'
                        ? 'Bloqueado no navegador'
                        : micStatus === 'unsupported'
                          ? 'Indisponível'
                          : 'Falar com seu squad'}
                  </div>
                </div>
              </div>
              {micStatus === 'granted' ? (
                <span className="inline-flex items-center justify-center gap-1 h-7 px-2.5 rounded-md bg-emerald-500/15 border border-emerald-400/40 text-emerald-300 text-[10.5px] font-bold shrink-0">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Permitido
                </span>
              ) : (
                <button
                  type="button"
                  disabled={micBusy || micStatus === 'unsupported'}
                  onClick={() => void requestMicrophone()}
                  className="h-7 px-2.5 rounded-md bg-sky-500/20 hover:bg-sky-500/35 border border-sky-400/50 text-sky-200 text-[10.5px] font-bold cursor-pointer disabled:opacity-45 shrink-0 transition-colors"
                >
                  {micBusy ? 'Abrindo…' : 'Permitir'}
                </button>
              )}
            </div>

            {/* 2. Notifications Permission */}
            <div className="flex sm:flex-col items-center sm:items-stretch justify-between gap-2 rounded-lg bg-[#080e1a] border border-white/10 px-3 py-2">
              <div className="flex items-center gap-2 min-w-0">
                {notifGranted ? (
                  <Bell className="w-4 h-4 text-emerald-400 shrink-0" />
                ) : (
                  <BellRing className="w-4 h-4 text-amber-300 shrink-0" />
                )}
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white leading-tight">Notificações</div>
                  <div className="text-[10px] text-slate-400 truncate">
                    {notifGranted
                      ? 'Avisos ativados'
                      : !notifState.supported
                        ? 'Indisponível'
                        : 'Atualizações e convites'}
                  </div>
                </div>
              </div>
              {notifGranted ? (
                <span className="inline-flex items-center justify-center gap-1 h-7 px-2.5 rounded-md bg-emerald-500/15 border border-emerald-400/40 text-emerald-300 text-[10.5px] font-bold shrink-0">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Permitido
                </span>
              ) : (
                <button
                  type="button"
                  disabled={!notifState.supported}
                  onClick={() => void requestNotifications()}
                  className="h-7 px-2.5 rounded-md bg-amber-400/20 hover:bg-amber-400/35 border border-amber-400/50 text-amber-200 text-[10.5px] font-bold cursor-pointer disabled:opacity-45 shrink-0 transition-colors"
                >
                  Permitir
                </button>
              )}
            </div>

            {/* 3. Immersive Fullscreen Permission */}
            <div className="flex sm:flex-col items-center sm:items-stretch justify-between gap-2 rounded-lg bg-[#080e1a] border border-white/10 px-3 py-2">
              <div className="flex items-center gap-2 min-w-0">
                <Maximize2
                  className={`w-4 h-4 shrink-0 ${domFullscreen ? 'text-emerald-400' : 'text-amber-300'}`}
                />
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white leading-tight">Tela Cheia</div>
                  <div className="text-[10px] text-slate-400 truncate">
                    {domFullscreen ? 'Modo imersivo ativo' : 'Ocultar barras do sistema'}
                  </div>
                </div>
              </div>
              {domFullscreen ? (
                <span className="inline-flex items-center justify-center gap-1 h-7 px-2.5 rounded-md bg-emerald-500/15 border border-emerald-400/40 text-emerald-300 text-[10.5px] font-bold shrink-0">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Ativo
                </span>
              ) : (
                <button
                  type="button"
                  disabled={!fsSupported}
                  onClick={() => void requestFullscreenMode()}
                  className="h-7 px-2.5 rounded-md bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/50 text-emerald-200 text-[10.5px] font-bold cursor-pointer disabled:opacity-45 shrink-0 transition-colors"
                >
                  Ativar
                </button>
              )}
            </div>
          </div>

          {permFeedback && (
            <div className="text-[11px] font-semibold text-amber-200 bg-amber-500/12 border border-amber-400/35 rounded-md px-2.5 py-1.5 text-center">
              {permFeedback}
            </div>
          )}
        </section>

        {/* Bottom Dock: Nickname + Loading Progress Bar + Enter Game CTA */}
        <section className="rounded-xl bg-[#0b1322] border border-white/12 p-3 sm:p-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <div className="flex-1 min-w-0 space-y-2">
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <div className="flex items-center gap-2 min-w-0">
                {!isReady && <CodmLoadingEmblem size="xs" />}
                <span className="font-display font-bold uppercase tracking-wider text-slate-200 truncate">
                  {isReady
                    ? 'Motor UE 5.9 Pronto · Toque para Entrar'
                    : progress < 55
                      ? 'Carregando mapas realistas, casas e hangares…'
                      : 'Preparando personagens e servidores…'}
                </span>
              </div>
              <span className="font-mono-num font-bold text-amber-300 shrink-0">{progress}%</span>
            </div>
            <div className="h-2 w-full rounded-full bg-slate-900 overflow-hidden border border-white/10">
              <div
                className="h-full bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-300 transition-[width] duration-150"
                style={{ width: `${progress}%` }}
              />
            </div>
            {onApplyNickname && (
              <div className="flex items-center gap-2 pt-0.5">
                <label htmlFor="mhp-boot-nick" className="text-[10.5px] font-semibold text-slate-400 shrink-0">
                  Operador:
                </label>
                <input
                  id="mhp-boot-nick"
                  type="text"
                  maxLength={20}
                  value={nickInput}
                  onChange={(e) => setNickInput(e.target.value)}
                  placeholder="Seu nome no jogo"
                  className="h-7 flex-1 max-w-[210px] px-2 rounded-md bg-[#070c17] border border-white/15 focus:border-amber-400/70 outline-none text-xs font-semibold text-white"
                />
              </div>
            )}
          </div>

          <button
            type="button"
            disabled={!isReady}
            onClick={handleEnter}
            className="h-11 sm:h-12 px-6 rounded-lg bg-amber-400 hover:bg-amber-300 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-display font-extrabold text-sm tracking-wider uppercase flex items-center justify-center gap-2 shrink-0 cursor-pointer disabled:cursor-not-allowed shadow-[0_0_24px_rgba(251,191,36,0.3)] transition-colors"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>{isReady ? 'Entrar no Jogo' : 'Carregando…'}</span>
          </button>
        </section>
      </div>
    </div>
  );
};
