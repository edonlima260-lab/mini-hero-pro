import React, { useCallback, useEffect, useState } from 'react';
import {
  Bell,
  BellRing,
  CheckCircle2,
  ChevronRight,
  Download,
  Maximize2,
  Mic,
  MicOff,
  RefreshCw,
  Shield,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { APP_VERSION, TOTAL_MATCH_PLAYERS } from '../game/constants';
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
import { ChristmasProgressBar, ChristmasSunsetBackdrop } from './ChristmasSunsetBackdrop';
import { CodmCornerLoadingBadge } from './CodmLoadingEmblem';
import { EntryAuthCard } from './EntryAuthCard';

export type BootScreenStep = 'permissions' | 'loading_screen';

interface LoadScreenProps {
  step: BootScreenStep;
  engineReady: boolean;
  playerName: string;
  playerId?: string;
  hasElitePass?: boolean;
  appUpdateState?: AppUpdateState;
  onProceedToLoading: () => void;
  onEnterLobby: () => void;
  onApplyNickname?: (nick: string) => void;
}

type MicPermStatus = 'prompt' | 'granted' | 'denied' | 'unsupported';

const MIC_PERM_STORAGE_KEY = 'mhp_mic_perm_granted_v1';

const LOADING_TIPS: string[] = [
  'Mapas realistas Unreal Engine 5.9: casas, hangares, ruas e materiais de vida real.',
  'Dica: Pressione [TAB] ou [I] na partida para gerenciar sua mochila e equipar miras.',
  'Dica: Use Deslize Tático [Shift + C], Flashbang [Y] e Molotov [U] nos confrontos.',
  'Dica: Paredes de gelo bloqueiam disparos inimigos imediatamente em campo aberto.',
  'Entre com sua conta para salvar skins, clã, Dimas e patente na nuvem.',
];

export const LoadScreen: React.FC<LoadScreenProps> = ({
  step,
  engineReady,
  playerName,
  playerId,
  hasElitePass = false,
  appUpdateState,
  onProceedToLoading,
  onEnterLobby,
  onApplyNickname,
}) => {
  const { isInstallable, isInstalled, install } = usePWAInstall();

  const [imageReady, setImageReady] = useState(false);
  const [progress, setProgress] = useState(6);
  const [tipIndex, setTipIndex] = useState(0);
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
        // Safari/iOS fallback handled on click
      });
    return () => {
      active = false;
    };
  }, []);

  // Smooth rAF loading progress when on Stage 2 ('loading_screen')
  useEffect(() => {
    if (step !== 'loading_screen') return;
    setProgress(6);
    const imgFallback = window.setTimeout(() => setImageReady(true), 420);
    const startAt = performance.now();
    const minRampMs = 1550;
    let rafId = 0;

    const tick = (now: number) => {
      const elapsed = now - startAt;
      const t = Math.min(1, elapsed / minRampMs);
      const eased = 1 - Math.pow(1 - t, 2.2);
      const cap = engineReady && imageReady ? 100 : engineReady ? 95 : 88;
      const nextPct = Math.min(cap, Math.max(6, Math.round(6 + eased * (cap - 6))));
      setProgress(nextPct);
      if (nextPct < 100) {
        rafId = window.requestAnimationFrame(tick);
      }
    };
    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.clearTimeout(imgFallback);
      window.cancelAnimationFrame(rafId);
    };
  }, [step, engineReady, imageReady]);

  // Rotate tactical tips on loading screen
  useEffect(() => {
    if (step !== 'loading_screen') return;
    const iv = window.setInterval(() => {
      setTipIndex((i) => (i + 1) % LOADING_TIPS.length);
    }, 4000);
    return () => window.clearInterval(iv);
  }, [step]);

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

  const notifGranted = notifState.permission === 'granted' && notifState.enabled;
  const fsSupported = isFullscreenApiSupported();
  const hasUpdate = Boolean(appUpdateState?.updateAvailable);

  const handleContinueToLoading = () => {
    if (fsSupported && !domFullscreen) {
      void enterFullscreen(true);
    }
    onProceedToLoading();
  };

  // STAGE 2: Full-Art Loading Screen (shown cleanly right after the Permissions / Update screen!)
  if (step === 'loading_screen') {
    const isReady = progress >= 100 && engineReady;
    const statusText =
      progress < 42
        ? 'Carregando mapas realistas UE 5.9, casas e hangares…'
        : progress < 78
          ? 'Preparando heróis 3D, arsenal PBR e iluminação…'
          : progress < 100
            ? 'Sincronizando conta, esquadrão e servidores…'
            : 'Tudo pronto · Toque em Entrar para abrir o Lobby!';

    return (
      <div className="fixed inset-0 z-[95] bg-[#060b14] text-white flex flex-col justify-between overflow-hidden select-none">
        <ChristmasSunsetBackdrop
          intensity="full"
          showStringLights
          showGiftDrops
          scrimStrength="light"
          onImageReady={() => setImageReady(true)}
        />

        {/* Compact Top Branding Bar */}
        <header className="relative z-10 flex items-center justify-between gap-2 mhp-safe-top mhp-safe-x pt-2.5 pb-1 sm:px-6 sm:pt-3">
          <div className="aaa-glass-hud rounded-lg px-2.5 py-1 flex items-center gap-2 text-[11px] sm:text-xs font-semibold min-w-0">
            <img
              src="/pwa-512x512.png"
              alt="Miniheropro"
              className="w-5 h-5 rounded object-cover border border-amber-400/50 shrink-0"
            />
            <span className="font-display font-bold tracking-wide text-white whitespace-nowrap">
              Miniheropro
            </span>
            <span className="text-white/35" aria-hidden="true">·</span>
            <span className="text-amber-300/95 truncate">{APP_VERSION}</span>
          </div>

          <div className="flex items-center gap-2 text-[11px] text-slate-100 font-semibold shrink-0">
            <span className="aaa-glass-hud rounded-lg px-2.5 py-1 inline-flex items-center gap-1.5 whitespace-nowrap">
              <Shield className="w-3 h-3 text-amber-400" />
              <span className={hasElitePass ? 'elite-pass-name font-bold' : ''}>{playerName}</span>
            </span>
          </div>
        </header>

        {/* Bottom Dock: Entry Auth / Enter Lobby + CODM Segmented Loading Bar */}
        <footer className="relative z-10 mhp-safe-x mhp-safe-bottom pb-2 sm:px-6 sm:pb-3.5 mt-auto">
          {!isReady && (
            <div className="hidden sm:flex justify-end mb-2">
              <CodmCornerLoadingBadge label="CARREGANDO" progress={progress} />
            </div>
          )}
          <div className="max-w-3xl mx-auto flex flex-col sm:flex-row items-center sm:items-end justify-center gap-2 sm:gap-3">
            <div className="codm-panel-in w-full max-w-[290px] sm:max-w-[305px] shrink-0">
              <EntryAuthCard
                isReady={isReady}
                progress={progress}
                playerName={playerName}
                playerId={playerId}
                onApplyNickname={onApplyNickname}
                onEnterLobby={onEnterLobby}
              />
            </div>

            <div className="codm-panel-in aaa-glass-hud w-full max-w-[290px] sm:max-w-[330px] rounded-xl px-3.5 py-2 space-y-1 border border-amber-400/25">
              <ChristmasProgressBar
                progress={progress}
                label={isReady ? 'PRONTO PARA BATALHA' : 'CARREGANDO…'}
                sublabel={statusText}
                rightText={`${progress}%`}
                tip={LOADING_TIPS[tipIndex]}
              />
              <div className="text-[9px] text-slate-300/80 font-medium text-center tracking-wide">
                BR {TOTAL_MATCH_PLAYERS}P · Arenas 4v4 · Treino · Salas X1
              </div>
            </div>
          </div>
        </footer>
      </div>
    );
  }

  // STAGE 1: First Entry Screen — Miniheropro Logo + All Permissions + Updates ONLY here
  return (
    <div className="fixed inset-0 z-[95] bg-[#060b14] text-slate-100 flex flex-col items-center justify-center overflow-y-auto select-none">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_at_top,rgba(245,158,11,0.12)_0%,rgba(14,24,42,0.55)_42%,rgba(6,11,20,1)_100%)]"
      />

      <div className="relative z-10 w-full max-w-[780px] mhp-safe-top mhp-safe-bottom mhp-safe-x px-3 py-2.5 sm:px-6 sm:py-4 flex flex-col gap-2.5 sm:gap-3.5">
        {/* Top Row: Official Game Logo + Miniheropro Name + Updates Control (Updates ONLY on this screen) */}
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

          {/* Update Check / Install Area */}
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

        {/* Bottom Continue Bar -> Advances cleanly into the Full-Art Loading Screen */}
        <section className="rounded-xl bg-[#0b1322] border border-white/12 p-3 sm:p-4 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div className="text-xs text-slate-300 leading-relaxed">
            {hasUpdate
              ? 'Há uma nova atualização disponível acima. Você pode atualizar agora ou continuar para o carregamento do jogo.'
              : 'Configure as permissões acima quando desejar e toque em Continuar para carregar o jogo.'}
          </div>

          <button
            type="button"
            onClick={handleContinueToLoading}
            className="h-11 px-6 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-extrabold text-sm tracking-wider uppercase flex items-center justify-center gap-1.5 shrink-0 cursor-pointer shadow-[0_0_24px_rgba(251,191,36,0.3)] transition-colors"
          >
            <span>Continuar</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </section>
      </div>
    </div>
  );
};
