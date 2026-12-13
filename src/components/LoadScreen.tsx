import React, { useEffect, useState } from 'react';
import { Bell, BellRing, Download, Globe, Maximize2, RefreshCw, Shield, Smartphone, Wifi } from 'lucide-react';
import { APP_VERSION, TOTAL_MATCH_PLAYERS } from '../game/constants';
import {
  enterFullscreen,
  isFullscreenApiSupported,
  isTouchOrMobileDevice,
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
  sendTestUpdateNotification,
  subscribeUpdateNotificationState,
} from '../game/updateNotifications';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { EntryAuthCard } from './EntryAuthCard';
import { ChristmasProgressBar, ChristmasSunsetBackdrop } from './ChristmasSunsetBackdrop';
import { CodmCornerLoadingBadge } from './CodmLoadingEmblem';

interface LoadScreenProps {
  engineReady: boolean;
  playerName: string;
  playerId?: string;
  onlineCount?: number;
  mpConnected?: boolean;
  hasElitePass?: boolean;
  appUpdateState?: AppUpdateState;
  onEnterLobby: () => void;
  onOpenWebsite?: () => void;
  onApplyNickname?: (nick: string) => void;
}

const LOADING_TIPS: string[] = [
  'Unreal Engine 5.9 · 120 FPS: Lumen-Lite PBR, microfone global e partidas Solo, Duo ou Squad.',
  'Dica: Pressione [TAB] ou [I] na partida para gerenciar sua mochila e equipar miras.',
  'Dica: Use Deslize Tático [Shift + C], Flashbang [Y] e Molotov [U] nos confrontos.',
  'Dica: Paredes de gelo bloqueiam disparos inimigos imediatamente em campo aberto.',
  'Entre com sua conta para salvar skins, clã, Dimas e patente na nuvem.',
];

export const LoadScreen: React.FC<LoadScreenProps> = ({
  engineReady,
  playerName,
  playerId,
  onlineCount = 1,
  mpConnected = false,
  hasElitePass = false,
  appUpdateState,
  onEnterLobby,
  onOpenWebsite,
  onApplyNickname,
}) => {
  const { isInstallable, isInstalled, install } = usePWAInstall();

  const [imageReady, setImageReady] = useState(false);
  const [progress, setProgress] = useState(() => (engineReady ? 84 : 24));
  const [tipIndex, setTipIndex] = useState(0);
  const [domFullscreen, setDomFullscreen] = useState(false);
  const [notifState, setNotifState] = useState<UpdateNotificationState>(() =>
    getUpdateNotificationState(),
  );
  const [notifFeedback, setNotifFeedback] = useState<string | null>(null);

  const showMobileFsBtn =
    isTouchOrMobileDevice() && isFullscreenApiSupported() && !domFullscreen;

  useEffect(() => subscribeDomFullscreen(setDomFullscreen), []);
  useEffect(() => subscribeUpdateNotificationState(setNotifState), []);

  const handleNotificationBtn = async () => {
    if (notifState.permission === 'granted' && notifState.enabled) {
      const ok = await sendTestUpdateNotification();
      setNotifFeedback(ok ? 'Avisos de atualização ativos!' : 'Notificações já permitidas.');
    } else {
      const res = await requestGameNotificationsPermission();
      setNotifFeedback(res.message);
    }
    window.setTimeout(() => setNotifFeedback(null), 4200);
  };

  // Fallback timer if image decode event is delayed
  useEffect(() => {
    const fallback = window.setTimeout(() => setImageReady(true), 450);
    return () => window.clearTimeout(fallback);
  }, []);

  // Smooth fast live progress ramp to 100%
  useEffect(() => {
    const iv = window.setInterval(() => {
      setProgress((prev) => {
        const cap = engineReady && imageReady ? 100 : engineReady ? 96 : 88;
        if (prev >= cap) return prev;
        return Math.min(cap, prev + (engineReady ? 16 : 8));
      });
    }, 40);
    return () => window.clearInterval(iv);
  }, [engineReady, imageReady]);

  // Rotate tactical tips
  useEffect(() => {
    const iv = window.setInterval(() => {
      setTipIndex((i) => (i + 1) % LOADING_TIPS.length);
    }, 4200);
    return () => window.clearInterval(iv);
  }, []);

  const isReady = progress >= 100 && engineReady;

  const statusText =
    progress < 45
      ? 'Carregando estradas, postes natalinos e iluminação Unreal Engine 5.9…'
      : progress < 82
        ? 'Preparando heróis 3D, arsenal PBR e 120 FPS…'
        : progress < 100
          ? 'Sincronizando esquadrão, clãs e servidores…'
          : 'Tudo pronto · Toque em Entrar para jogar!';

  return (
    <div
      onClick={() => {
        if (showMobileFsBtn) {
          void enterFullscreen(true);
        }
      }}
      className="fixed inset-0 z-40 bg-[#050a14] text-white flex flex-col justify-between overflow-hidden select-none"
    >
      <ChristmasSunsetBackdrop
        intensity="full"
        showStringLights
        showGiftDrops
        scrimStrength="light"
        onImageReady={() => setImageReady(true)}
      />

      {showMobileFsBtn && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-x-0 top-0 z-[12] h-7 bg-gradient-to-b from-[#050a14] via-[#050a14]/75 to-transparent"
        />
      )}

      {/* Compact Top Navigation / Quick Actions Bar */}
      <header
        className={`relative z-10 flex items-center justify-between gap-2 mhp-safe-top mhp-safe-x pb-1 sm:px-6 sm:pt-3 ${
          showMobileFsBtn ? 'pt-7' : 'pt-2'
        }`}
      >
        <div className="aaa-glass-hud rounded-lg px-2.5 py-1 flex items-center gap-1.5 text-[11px] sm:text-xs text-amber-200 font-semibold min-w-0">
          <span className="font-display font-bold tracking-wide text-white whitespace-nowrap">
            Mini Hero Pro
          </span>
          <span className="text-white/35" aria-hidden="true">·</span>
          <span className="text-amber-300/95 truncate">{APP_VERSION}</span>
        </div>

        <div className="flex items-center gap-1.5 text-[11px] text-slate-200 font-semibold shrink-0">
          {showMobileFsBtn && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                void enterFullscreen(true);
              }}
              className="h-7 px-2.5 rounded-lg bg-emerald-500/30 hover:bg-emerald-500/45 border border-emerald-400/75 text-emerald-100 text-[10.5px] font-bold flex items-center gap-1 whitespace-nowrap cursor-pointer transition-colors shadow-[0_0_14px_rgba(16,185,129,0.35)]"
              title="Ocultar ícones do celular e travar tela na horizontal"
            >
              <Maximize2 className="w-3 h-3 text-emerald-300" />
              <span>Ocultar Barras</span>
            </button>
          )}

          {appUpdateState?.updateAvailable ? (
            <button
              type="button"
              onClick={reopenAppUpdatePrompt}
              className="h-7 px-2.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-[11px] font-extrabold flex items-center gap-1 whitespace-nowrap cursor-pointer shadow-[0_0_14px_rgba(251,191,36,0.45)] transition-colors"
              title="Permitir atualização e carregar novos arquivos"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Atualizar</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void checkForAppUpdate({ openPromptIfAvailable: true })}
              className="h-7 px-2 rounded-lg aaa-glass-hud hover:border-sky-400/60 text-[11px] font-bold text-slate-200 hover:text-white flex items-center gap-1 whitespace-nowrap cursor-pointer transition-colors"
              title="Verificar novas atualizações do jogo"
            >
              <RefreshCw className={`w-3 h-3 text-sky-400 ${appUpdateState?.checking ? 'animate-spin' : ''}`} />
              <span className="hidden lg:inline">Atualizações</span>
            </button>
          )}

          {notifState.supported && (
            <button
              type="button"
              onClick={() => void handleNotificationBtn()}
              className={`h-7 px-2 rounded-lg text-[10.5px] font-bold flex items-center gap-1 whitespace-nowrap cursor-pointer transition-colors ${
                notifState.permission === 'granted' && notifState.enabled
                  ? 'bg-emerald-500/20 border border-emerald-400/55 text-emerald-200 hover:bg-emerald-500/30'
                  : 'bg-amber-400/20 border border-amber-400/60 text-amber-200 hover:bg-amber-400/30'
              }`}
              title={
                notifState.permission === 'granted' && notifState.enabled
                  ? 'Notificações de atualizações ativadas (toque para testar)'
                  : 'Permitir notificações para receber avisos de atualizações do jogo'
              }
            >
              {notifState.permission === 'granted' && notifState.enabled ? (
                <Bell className="w-3 h-3 text-emerald-300" />
              ) : (
                <BellRing className="w-3 h-3 text-amber-300" />
              )}
              <span className="hidden sm:inline">
                {notifState.permission === 'granted' && notifState.enabled ? 'Avisos ON' : 'Ativar Avisos'}
              </span>
            </button>
          )}

          {isInstallable && !isInstalled && (
            <button
              type="button"
              onClick={() => void install()}
              className="h-7 px-2.5 rounded-lg bg-emerald-500/20 border border-emerald-400/55 hover:bg-emerald-500/30 text-[11px] font-bold text-emerald-200 flex items-center gap-1 whitespace-nowrap cursor-pointer transition-colors"
              title="Baixar e instalar o aplicativo Mini Hero Pro no seu aparelho"
            >
              <Smartphone className="w-3.5 h-3.5 text-emerald-300" />
              <span className="hidden sm:inline">Instalar</span>
            </button>
          )}

          {onOpenWebsite && (
            <button
              type="button"
              onClick={onOpenWebsite}
              className="h-7 px-2 rounded-lg aaa-glass-hud hover:border-amber-400/70 text-[11px] font-bold text-slate-200 hover:text-white flex items-center gap-1 whitespace-nowrap cursor-pointer transition-colors"
              title="Abrir site oficial e download Beta Android/iOS"
            >
              <Globe className="w-3.5 h-3.5 text-amber-400" />
              <span className="hidden md:inline">Site Beta</span>
            </button>
          )}

          <span className="hidden lg:inline-flex items-center gap-1 text-emerald-300 whitespace-nowrap">
            <Wifi className="w-3 h-3" />
            {mpConnected ? `${onlineCount} online` : 'Local'}
          </span>

          <span className="hidden sm:inline-flex items-center gap-1 text-slate-100 whitespace-nowrap">
            <Shield className="w-3 h-3 text-amber-400" />
            <span className={hasElitePass ? 'elite-pass-name font-bold' : ''}>{playerName}</span>
            {playerId && (
              <span className="hidden xl:inline font-mono-num text-[10px] text-sky-300">{playerId}</span>
            )}
          </span>
        </div>
      </header>

      {notifFeedback && (
        <div className="relative z-20 mx-auto mt-1.5 px-3 py-1.5 rounded-lg bg-[#0b1424]/92 border border-amber-400/50 text-[11px] font-semibold text-amber-100 shadow-lg max-w-[92vw] text-center">
          {notifFeedback}
        </div>
      )}

      {/* Balanced Lower-Docked Entry Auth Card & Progress Bar (zero clipping on short 360px landscape phones!) */}
      <footer className="relative z-10 mhp-safe-x mhp-safe-bottom pb-2 sm:px-6 sm:pb-3.5 mt-auto">
        {!isReady && (
          <div className="hidden sm:flex justify-end mb-2">
            <CodmCornerLoadingBadge label="CARREGANDO" progress={progress} />
          </div>
        )}
        <div className="max-w-3xl mx-auto flex flex-col sm:flex-row items-center sm:items-end justify-center gap-2 sm:gap-3">
          {/* Entry Auth / Enter Lobby Card */}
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

          {/* CODM + AAA Glassmorphism Progress & Mode Dock */}
          <div className="codm-panel-in aaa-glass-hud w-full max-w-[290px] sm:max-w-[330px] rounded-xl px-3.5 py-2 space-y-1 border border-amber-400/25">
            <ChristmasProgressBar
              progress={progress}
              label={isReady ? 'PRONTO PARA BATALHA' : 'CARREGANDO…'}
              sublabel={statusText}
              rightText={`${progress}%`}
              tip={LOADING_TIPS[tipIndex]}
            />
            <div className="text-[9px] text-slate-300/80 font-medium text-center tracking-wide">
              BR {TOTAL_MATCH_PLAYERS}P · 5 Arenas 4v4 · Treino · Salas X1
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
};

