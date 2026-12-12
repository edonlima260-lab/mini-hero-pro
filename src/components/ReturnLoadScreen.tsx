import React, { useEffect, useRef, useState } from 'react';
import { Map, Trophy } from 'lucide-react';
import { APP_VERSION, CLASH_MATCH_PLAYERS, TOTAL_MATCH_PLAYERS, getMapMeta, isClashMapId } from '../game/constants';
import { MapId, MatchMode } from '../game/types';
import { ChristmasProgressBar, ChristmasSunsetBackdrop } from './ChristmasSunsetBackdrop';
import { CodmCornerLoadingBadge } from './CodmLoadingEmblem';

export interface ReturnLoadScreenProps {
  variant?: 'match_ending' | 'returning' | 'boarding';
  playerName: string;
  hasElitePass?: boolean;
  matchMode: MatchMode;
  mapId: MapId;
  durationMs?: number;
  onComplete: () => void;
}

const TRANSITION_TIPS: string[] = [
  'Colete armas, coletes e miras dentro das casas, favelas, galpões e lajes.',
  'Use Deslize Tático [Shift + C], Flashbang [Y] e Molotov [U] nos confrontos.',
  'Pressione [TAB] ou [I] durante a partida para organizar mochila e acessórios.',
  'Use veículos para rotacionar rápido para a Zona Segura em A Ilha e Ilha Tropical.',
  'Mini Hero Pro — Em desenvolvimento contínuo por EDON.',
];

export const ReturnLoadScreen: React.FC<ReturnLoadScreenProps> = ({
  variant = 'returning',
  playerName,
  hasElitePass = false,
  matchMode,
  mapId,
  durationMs,
  onComplete,
}) => {
  const [progress, setProgress] = useState(4);
  const [tipIndex] = useState(() => Math.floor(Math.random() * TRANSITION_TIPS.length));
  const completedRef = useRef(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const triggerComplete = () => {
    if (completedRef.current) return;
    completedRef.current = true;
    onCompleteRef.current();
  };

  // Smooth rAF-driven eased loading ramp (feels polished, deliberate, and completely stutter-free)
  useEffect(() => {
    const totalMs =
      durationMs ?? (variant === 'boarding' ? 2350 : variant === 'match_ending' ? 1750 : 2250);
    const startAt = performance.now();
    let rafId = 0;
    let lastPct = 4;

    const step = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - startAt) / totalMs));
      // Smooth ease-out-cubic with realistic midpoint glide
      const eased = t < 0.72 ? (t / 0.72) * 0.78 : 0.78 + Math.pow((t - 0.72) / 0.28, 0.85) * 0.22;
      const pct = Math.min(100, Math.max(4, Math.round(eased * 100)));
      if (pct !== lastPct) {
        lastPct = pct;
        setProgress(pct);
      }
      if (t >= 1) {
        triggerComplete();
        return;
      }
      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [durationMs, variant]);

  const mapName = getMapMeta(mapId).name;
  const totalForMode = isClashMapId(mapId) ? CLASH_MATCH_PLAYERS : TOTAL_MATCH_PLAYERS;
  const modeLabel = matchMode === 'ranked' ? 'Rankeada' : 'Clássica';

  const label =
    variant === 'boarding'
      ? 'EMBARCANDO NA AERONAVE…'
      : variant === 'match_ending'
        ? 'FINALIZANDO PARTIDA…'
        : 'RETORNANDO AO LOBBY…';

  const statusText =
    variant === 'boarding'
      ? progress < 38
        ? 'Todos os jogadores embarcando no avião tático…'
        : progress < 76
          ? `Carregando terreno, casas e loot em ${mapName}…`
          : 'Decolando sobre a ilha · Prepare-se para saltar!'
      : variant === 'match_ending'
        ? progress < 55
          ? 'Computando abates e recompensas…'
          : 'Preparando relatório final…'
        : progress < 45
          ? 'Salvando progresso e liberando memória da partida…'
          : progress < 82
            ? 'Sincronizando esquadrão e inventário…'
            : 'Abrindo Lobby 3D…';

  return (
    <div className="fixed inset-0 z-[45] bg-[#050a14] text-white flex flex-col justify-between overflow-hidden select-none">
      <ChristmasSunsetBackdrop
        intensity="full"
        showStringLights
        showGiftDrops={false}
        scrimStrength="light"
      />

      {/* Compact Top Header — unified style across all loading screens */}
      <header className="relative z-10 flex items-center justify-between gap-2 mhp-safe-top mhp-safe-x pt-2.5 pb-1 sm:px-6 sm:pt-3">
        <div className="flex items-center gap-1.5 text-[11px] sm:text-xs font-semibold text-amber-200 min-w-0">
          <span className="font-display font-bold text-white whitespace-nowrap drop-shadow">
            Mini Hero Pro · {APP_VERSION}
          </span>
          <span className="text-white/35" aria-hidden="true">·</span>
          <span className={`truncate ${hasElitePass ? 'elite-pass-name font-bold' : 'text-sky-200'}`}>
            {playerName}
          </span>
        </div>

        <div className="flex items-center gap-2 text-[11px] text-slate-100 font-semibold shrink-0">
          <span className="inline-flex items-center gap-1 whitespace-nowrap">
            <Map className="w-3 h-3 text-emerald-400" />
            {mapName}
          </span>
          <span className="hidden sm:inline text-white/35" aria-hidden="true">·</span>
          <span className="hidden sm:inline-flex items-center gap-1 whitespace-nowrap">
            <Trophy className="w-3 h-3 text-amber-400" />
            {modeLabel} · {isClashMapId(mapId) ? '4v4' : `${totalForMode}P`}
          </span>
        </div>
      </header>

      {/* Bottom Ultra-Compact Unified CODM + AAA Glassmorphism Progress Dock */}
      <footer className="relative z-10 mhp-safe-x mhp-safe-bottom pb-2 sm:px-6 sm:pb-4">
        <div className="hidden sm:flex justify-end mb-2">
          <CodmCornerLoadingBadge
            label={
              variant === 'boarding'
                ? 'DECOLAGEM'
                : variant === 'match_ending'
                  ? 'EXTRAÇÃO'
                  : 'LOBBY'
            }
            progress={progress}
          />
        </div>
        <div className="codm-panel-in aaa-glass-hud max-w-sm sm:max-w-md mx-auto rounded-xl px-3.5 py-2.5 border border-amber-400/25">
          <ChristmasProgressBar
            progress={progress}
            label={label}
            sublabel={statusText}
            rightText={`${progress}%`}
            tip={TRANSITION_TIPS[tipIndex]}
          />
        </div>
      </footer>
    </div>
  );
};
