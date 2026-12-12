import React, { useEffect, useState } from 'react';
import { ChevronRight, Play, Shield, Users, X } from 'lucide-react';
import { APP_VERSION, TOTAL_MATCH_PLAYERS, formatKeyLabel } from '../game/constants';
import { ChristmasProgressBar, ChristmasSunsetBackdrop } from './ChristmasSunsetBackdrop';
import { CodmCornerLoadingBadge } from './CodmLoadingEmblem';

interface LobbyVideoLoadScreenProps {
  mode: 'matchmaking' | 'preview' | 'backdrop';
  playerName: string;
  hasElitePass?: boolean;
  squadCount: number;
  playersReady: number;
  totalPlayers?: number;
  realPlayersCount?: number;
  roomId?: string;
  soundEnabled: boolean;
  iceWallKey: string;
  onLaunchNow?: () => void;
  onCancelMatchmaking?: () => void;
  onClosePreview?: () => void;
  onStartMatchFromPreview?: () => void;
}

const MATCHMAKING_TIPS = [
  'Salto desarmado · Colete armas e munições logo ao pousar.',
  'Use Slide Tático [Shift + C], Flashbang [Y] e Molotov [U] nos confrontos.',
  'O ciclo dinâmico alterna Dia, Pôr do Sol e Noite durante a partida.',
  'Fique atento aos ecos de disparos e passos direcionais em 3D.',
];

export const LobbyVideoLoadScreen: React.FC<LobbyVideoLoadScreenProps> = ({
  mode,
  playerName,
  hasElitePass = false,
  squadCount,
  playersReady,
  totalPlayers = TOTAL_MATCH_PLAYERS,
  realPlayersCount = 1,
  roomId,
  iceWallKey,
  onLaunchNow,
  onCancelMatchmaking,
  onClosePreview,
  onStartMatchFromPreview,
}) => {
  const [tipIdx, setTipIdx] = useState(0);
  const [previewProgress, setPreviewProgress] = useState(18);

  useEffect(() => {
    const tipTimer = window.setInterval(() => {
      setTipIdx((prev) => (prev + 1) % MATCHMAKING_TIPS.length);
    }, 3800);
    return () => window.clearInterval(tipTimer);
  }, []);

  useEffect(() => {
    if (mode !== 'preview') return;
    const iv = window.setInterval(() => {
      setPreviewProgress((prev) => (prev >= 100 ? 12 : prev + 3));
    }, 140);
    return () => window.clearInterval(iv);
  }, [mode]);

  if (mode === 'backdrop') {
    return (
      <div className="fixed inset-0 z-0 pointer-events-none overflow-hidden bg-[#050a14]">
        <ChristmasSunsetBackdrop
          intensity="subtle"
          showStringLights
          showGiftDrops={false}
          scrimStrength="light"
        />
      </div>
    );
  }

  const safeTotal = Math.max(1, totalPlayers);
  const matchmakingPct = Math.min(100, Math.round((playersReady / safeTotal) * 100));
  const barPct = mode === 'matchmaking' ? matchmakingPct : previewProgress;

  return (
    <div className="fixed inset-0 z-[35] bg-[#050a14] text-white flex flex-col justify-between overflow-hidden select-none">
      <ChristmasSunsetBackdrop
        intensity="full"
        showStringLights
        showGiftDrops
        scrimStrength="light"
      />

      {/* Compact Top Header */}
      <header className="relative z-10 flex items-center justify-between gap-2 mhp-safe-top mhp-safe-x pt-2.5 pb-1 sm:px-6 sm:pt-3">
        <div className="flex items-center gap-1.5 text-[11px] sm:text-xs font-semibold text-amber-200 min-w-0">
          <span className="font-display font-bold text-white whitespace-nowrap">
            Mini Hero Pro · {APP_VERSION}
          </span>
          <span className="text-white/35" aria-hidden="true">·</span>
          <span className="truncate text-sky-200">
            {mode === 'matchmaking'
              ? roomId
                ? `Sala ${roomId}`
                : 'Embarque'
              : 'Prévia'}
          </span>
        </div>

        <div className="flex items-center gap-2 text-[11px] text-slate-100 font-semibold shrink-0">
          <span className="hidden sm:inline-flex items-center gap-1 whitespace-nowrap">
            <Shield className="w-3.5 h-3.5 text-amber-400" />
            <span className={hasElitePass ? 'elite-pass-name font-bold' : ''}>{playerName}</span>
          </span>
          <span className="hidden md:inline-flex items-center gap-1 text-sky-300 whitespace-nowrap">
            <Users className="w-3.5 h-3.5" />
            {squadCount > 1 ? `Squad ${squadCount}/4` : 'Solo'}
          </span>

          {mode === 'preview' && onClosePreview && (
            <button
              type="button"
              onClick={onClosePreview}
              className="h-7 px-2.5 rounded-lg bg-[#08101f]/88 border border-white/15 hover:border-white/40 text-[11px] font-semibold text-white flex items-center gap-1 whitespace-nowrap cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>Lobby</span>
            </button>
          )}
        </div>
      </header>

      {/* Bottom Ultra-Compact CODM + AAA Glassmorphism Matchmaking Progress Dock */}
      <footer className="relative z-10 mhp-safe-x mhp-safe-bottom pb-2 sm:px-6 sm:pb-4">
        <div className="hidden sm:flex justify-end mb-2">
          <CodmCornerLoadingBadge
            label={mode === 'matchmaking' ? 'EMBARQUE TÁTICO' : 'CARREGANDO'}
            progress={barPct}
          />
        </div>
        <div className="codm-panel-in aaa-glass-hud max-w-sm sm:max-w-md mx-auto rounded-xl px-3.5 py-2 space-y-1.5 border border-amber-400/25">
          <ChristmasProgressBar
            progress={barPct}
            label={
              mode === 'matchmaking'
                ? roomId
                  ? `SALA ${roomId} · ${realPlayersCount} JOG.`
                  : safeTotal > 8
                    ? 'CARREGANDO ILHA PRÉ-PARTIDA…'
                    : 'PREPARANDO ARENA 4v4…'
                : 'CARREGANDO ARENA…'
            }
            rightText={
              mode === 'matchmaking'
                ? `${playersReady}/${safeTotal} (${matchmakingPct}%)`
                : `${previewProgress}%`
            }
            sublabel={
              mode === 'matchmaking' && safeTotal > 8
                ? `Lobby 1 min com Placar EDON · ${MATCHMAKING_TIPS[tipIdx]}`
                : `Gelo [${formatKeyLabel(iceWallKey)}] · ${MATCHMAKING_TIPS[tipIdx]}`
            }
          />

          {mode === 'matchmaking' ? (
            <div className="flex items-center justify-end gap-1.5 pt-0.5">
              {onCancelMatchmaking && (
                <button
                  type="button"
                  data-codm-sfx="back"
                  onClick={onCancelMatchmaking}
                  className="codm-btn h-7 px-2.5 rounded-md bg-slate-900/90 hover:bg-slate-800 border border-white/15 text-[10px] font-semibold text-slate-200 whitespace-nowrap cursor-pointer"
                >
                  Cancelar
                </button>
              )}
              {onLaunchNow && (
                <button
                  type="button"
                  data-codm-sfx="start"
                  onClick={onLaunchNow}
                  className="codm-btn codm-play-pulse h-7 px-3 rounded-md bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-bold text-[11px] tracking-wide flex items-center gap-1 whitespace-nowrap cursor-pointer shadow-[0_0_16px_rgba(251,191,36,0.3)]"
                >
                  <span>
                    {playersReady >= safeTotal
                      ? safeTotal <= 8
                        ? 'ENTRAR'
                        : 'IR À ILHA'
                      : 'ENTRAR AGORA'}
                  </span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          ) : (
            <div className="flex justify-end pt-0.5">
              {onStartMatchFromPreview && (
                <button
                  type="button"
                  data-codm-sfx="start"
                  onClick={onStartMatchFromPreview}
                  className="codm-btn codm-play-pulse h-7 px-3 rounded-md bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-bold text-[11px] tracking-wide flex items-center gap-1 whitespace-nowrap cursor-pointer"
                >
                  <Play className="w-3 h-3 fill-current" />
                  <span>JOGAR</span>
                </button>
              )}
            </div>
          )}
        </div>
      </footer>
    </div>
  );
};
