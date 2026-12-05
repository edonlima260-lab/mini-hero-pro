import React, { useEffect, useRef, useState } from 'react';
import { ChevronRight, Map, Trophy } from 'lucide-react';
import { APP_VERSION, CLASH_MATCH_PLAYERS, TOTAL_MATCH_PLAYERS, getMapMeta, isClashMapId } from '../game/constants';
import { MapId, MatchMode } from '../game/types';
import { ChristmasProgressBar, ChristmasSunsetBackdrop } from './ChristmasSunsetBackdrop';

export interface ReturnLoadScreenProps {
  variant?: 'match_ending' | 'returning';
  playerName: string;
  hasElitePass?: boolean;
  matchMode: MatchMode;
  mapId: MapId;
  onComplete: () => void;
}

const TRANSITION_TIPS: string[] = [
  'Colete armas, coletes e miras dentro das casas, favelas, galpões e lajes.',
  'Use Deslize Tático [Shift + C], Flashbang [Y] e Molotov [U] nos confrontos.',
  'Pressione [TAB] ou [I] durante a partida para organizar mochila e acessórios.',
  'Use veículos para rotacionar rápido para a Zona Segura em A Ilha e Ilha Tropical.',
  'Personalize seus Heróis 3D e skins de armas no Lobby antes da próxima partida.',
];

export const ReturnLoadScreen: React.FC<ReturnLoadScreenProps> = ({
  variant = 'returning',
  playerName,
  hasElitePass = false,
  matchMode,
  mapId,
  onComplete,
}) => {
  const [progress, setProgress] = useState(12);
  const [tipIndex] = useState(() => Math.floor(Math.random() * TRANSITION_TIPS.length));
  const completedRef = useRef(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const triggerComplete = () => {
    if (completedRef.current) return;
    completedRef.current = true;
    onCompleteRef.current();
  };

  useEffect(() => {
    const stepMs = 34;
    const iv = window.setInterval(() => {
      setProgress((prev) => {
        if (prev >= 100) {
          window.clearInterval(iv);
          return 100;
        }
        return Math.min(100, prev + 6);
      });
    }, stepMs);

    const doneTimer = window.setTimeout(() => {
      setProgress(100);
      triggerComplete();
    }, 780);

    return () => {
      window.clearInterval(iv);
      window.clearTimeout(doneTimer);
    };
  }, []);

  const mapName = getMapMeta(mapId).name;
  const totalForMode = isClashMapId(mapId) ? CLASH_MATCH_PLAYERS : TOTAL_MATCH_PLAYERS;
  const modeLabel = matchMode === 'ranked' ? 'Rankeada' : 'Clássica';
  const roundedProgress = Math.round(progress);

  const label = variant === 'match_ending' ? 'FINALIZANDO PARTIDA…' : 'VOLTANDO AO LOBBY…';
  const statusText =
    variant === 'match_ending'
      ? roundedProgress < 55
        ? 'Computando abates e recompensas…'
        : 'Preparando relatório final…'
      : roundedProgress < 50
        ? 'Salvando progresso e liberando arena…'
        : 'Carregando esquadrão e lobby 3D…';

  return (
    <div className="fixed inset-0 z-[45] bg-[#050a14] text-white flex flex-col justify-between overflow-hidden select-none">
      <ChristmasSunsetBackdrop
        intensity="full"
        showStringLights
        showGiftDrops
        scrimStrength="light"
      />

      {/* Compact Top Header — identical style to all other game loading screens */}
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

      {/* Bottom Ultra-Compact Unified Progress Dock (clean open center — zero blocky cards) */}
      <footer className="relative z-10 mhp-safe-x mhp-safe-bottom pb-2.5 sm:px-6 sm:pb-4">
        <div className="max-w-sm sm:max-w-md mx-auto rounded-xl bg-[#070d1a]/92 border border-amber-400/40 px-3 py-2 flex items-center justify-between gap-2.5 shadow-[0_10px_28px_rgba(0,0,0,0.68)]">
          <div className="flex-1 min-w-0">
            <ChristmasProgressBar
              progress={roundedProgress}
              label={label}
              sublabel={statusText}
              rightText={`${roundedProgress}%`}
              tip={TRANSITION_TIPS[tipIndex]}
            />
          </div>

          <button
            type="button"
            onClick={triggerComplete}
            className="h-7 px-3 rounded-md bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-bold text-[10px] tracking-wider flex items-center justify-center gap-1 whitespace-nowrap shrink-0 cursor-pointer shadow-[0_0_14px_rgba(251,191,36,0.28)]"
          >
            <span>{variant === 'match_ending' ? 'RESULTADO' : 'LOBBY'}</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </footer>
    </div>
  );
};
