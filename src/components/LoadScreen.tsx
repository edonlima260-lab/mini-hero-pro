import React, { useEffect, useState } from 'react';
import { Download, Globe, RefreshCw, Shield, Smartphone, Wifi } from 'lucide-react';
import { APP_VERSION, TOTAL_MATCH_PLAYERS } from '../game/constants';
import {
  type AppUpdateState,
  checkForAppUpdate,
  reopenAppUpdatePrompt,
} from '../game/pwaUpdater';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { EntryAuthCard } from './EntryAuthCard';
import { ChristmasProgressBar, ChristmasSunsetBackdrop } from './ChristmasSunsetBackdrop';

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
  'Natal 2027: Explore a ilha iluminada com postes realistas, pisca-pisca coloridos e praças decoradas.',
  'Dica: Pressione [TAB] ou [I] na partida para gerenciar sua mochila, equipar miras e descartar itens.',
  'Dica: Use Deslize Tático [Shift + C], Flashbang [Y] e Molotov [U] para dominar confrontos.',
  'Dica: Paredes de gelo bloqueiam disparos inimigos imediatamente durante trocas em campo aberto.',
  'Prepare-se para a diversão! Entre com sua conta para salvar skins, clã e ranking na nuvem.',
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
  const [progress, setProgress] = useState(18);
  const [tipIndex, setTipIndex] = useState(0);

  // Fallback timer if image decode event is delayed
  useEffect(() => {
    const fallback = window.setTimeout(() => setImageReady(true), 600);
    return () => window.clearTimeout(fallback);
  }, []);

  // Smooth fast live progress ramp to 100%
  useEffect(() => {
    const iv = window.setInterval(() => {
      setProgress((prev) => {
        const cap = engineReady && imageReady ? 100 : engineReady ? 96 : 86;
        if (prev >= cap) return prev;
        return Math.min(cap, prev + (engineReady ? 14 : 6));
      });
    }, 45);
    return () => window.clearInterval(iv);
  }, [engineReady, imageReady]);

  // Rotate tactical tips
  useEffect(() => {
    const iv = window.setInterval(() => {
      setTipIndex((i) => (i + 1) % LOADING_TIPS.length);
    }, 4500);
    return () => window.clearInterval(iv);
  }, []);

  const isReady = progress >= 100 && engineReady;

  const statusText =
    progress < 40
      ? 'Iluminando ruas, postes natalinos e decoração 2027…'
      : progress < 78
        ? 'Preparando heróis 3D, arsenal PBR e arenas festivas…'
        : progress < 100
          ? 'Sincronizando esquadrão, clãs e salas personalizadas…'
          : 'Prepare-se para a diversão!';

  return (
    <div className="fixed inset-0 z-40 bg-[#050a14] text-white flex flex-col justify-between overflow-hidden select-none">
      <ChristmasSunsetBackdrop
        intensity="full"
        showStringLights
        showGiftDrops
        scrimStrength="medium"
        onImageReady={() => setImageReady(true)}
      />

      {/* Compact Top Navigation / Quick Actions Bar (100% silent loading screen) */}
      <header className="relative z-10 flex items-center justify-between gap-2 mhp-safe-top mhp-safe-x pt-2.5 pb-1 sm:px-6 sm:pt-3">
        <div className="flex items-center gap-1.5 text-[11px] sm:text-xs text-amber-200 font-semibold min-w-0">
          <span className="font-display font-bold tracking-wide text-white whitespace-nowrap">
            Mini Hero Pro
          </span>
          <span className="text-white/35" aria-hidden="true">·</span>
          <span className="text-amber-300/95 truncate">{APP_VERSION}</span>
        </div>

        <div className="flex items-center gap-1.5 text-[11px] text-slate-200 font-semibold shrink-0">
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
              className="h-7 px-2 rounded-lg bg-[#08101f]/88 border border-white/15 hover:border-sky-400/60 text-[11px] font-bold text-slate-200 hover:text-white flex items-center gap-1 whitespace-nowrap cursor-pointer transition-colors"
              title="Verificar novas atualizações do jogo"
            >
              <RefreshCw className={`w-3 h-3 text-sky-400 ${appUpdateState?.checking ? 'animate-spin' : ''}`} />
              <span className="hidden lg:inline">Atualizações</span>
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
              className="h-7 px-2 rounded-lg bg-[#08101f]/88 border border-white/15 hover:border-amber-400/70 text-[11px] font-bold text-slate-200 hover:text-white flex items-center gap-1 whitespace-nowrap cursor-pointer transition-colors"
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

      {/* Center Ultra-Compact Entry Auth Card */}
      <main className="relative z-10 flex-1 flex flex-col items-center justify-end text-center px-3 overflow-y-auto py-1">
        <div className="max-w-[300px] w-full flex flex-col items-center mt-auto">
          <EntryAuthCard
            isReady={isReady}
            progress={progress}
            playerName={playerName}
            playerId={playerId}
            onApplyNickname={onApplyNickname}
            onEnterLobby={onEnterLobby}
          />

          <div className="mt-1 text-[9px] text-slate-200/85 font-medium drop-shadow">
            BR {TOTAL_MATCH_PLAYERS}P · 5 Arenas 4v4 · Treino · Salas X1
          </div>
        </div>
      </main>

      {/* Bottom Ultra-Compact Loading Bar Dock */}
      <footer className="relative z-10 mhp-safe-x mhp-safe-bottom pb-2 sm:px-6 sm:pb-3">
        <div className="max-w-[290px] sm:max-w-sm mx-auto rounded-xl bg-[#070d1a]/92 border border-amber-400/35 px-3 py-1.5 shadow-[0_8px_24px_rgba(0,0,0,0.6)]">
          <ChristmasProgressBar
            progress={progress}
            label={isReady ? 'PRONTO PARA BATALHA' : 'CARREGANDO…'}
            sublabel={statusText}
            rightText={`${progress}%`}
            tip={LOADING_TIPS[tipIndex]}
          />
        </div>
      </footer>
    </div>
  );
};
