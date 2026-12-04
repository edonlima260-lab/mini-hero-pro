import React, { useEffect, useRef, useState } from 'react';
import { ChevronRight, Map, Trophy } from 'lucide-react';
import { CLASH_MATCH_PLAYERS, TOTAL_MATCH_PLAYERS, getMapMeta, hexCss, isClashMapId } from '../game/constants';
import { CharacterLook, MapId, MatchMode } from '../game/types';
import { CharacterAvatarSvg } from './WeaponIcons';
import { ChristmasProgressBar, ChristmasSunsetBackdrop } from './ChristmasSunsetBackdrop';

export interface ReturnLoadScreenProps {
  variant: 'match_ending' | 'returning';
  playerName: string;
  hasElitePass?: boolean;
  heroLook: CharacterLook;
  heroLabel: string;
  heroAbility?: string;
  matchMode: MatchMode;
  mapId: MapId;
  victory?: boolean;
  placement?: number;
  kills?: number;
  onComplete: () => void;
}

const TRANSITION_TIPS: string[] = [
  'Dica: Pressione [TAB] ou [I] durante a partida para gerenciar sua mochila, equipar miras e descartar itens.',
  'Dica: Use Deslize Tático [Shift + C], Flashbang [Y] e Molotov [U] para surpreender adversários.',
  'Dica: Treine sua mira na Ilha de Treinamento Livre ou crie uma Sala X1 personalizada com amigos.',
  'Dica: Entre ou crie um Clã no lobby para exibir sua [TAG] e conversar com sua guilda.',
  'Dica: Confira a Loja de Dimas para desbloquear novos Heróis 3D e skins de armas exclusivas.',
];

export const ReturnLoadScreen: React.FC<ReturnLoadScreenProps> = ({
  variant,
  playerName,
  hasElitePass = false,
  heroLook,
  heroLabel,
  heroAbility,
  matchMode,
  mapId,
  victory,
  placement,
  kills,
  onComplete,
}) => {
  const [progress, setProgress] = useState(8);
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
    const stepMs = 36;
    const iv = window.setInterval(() => {
      setProgress((prev) => {
        if (prev >= 100) {
          window.clearInterval(iv);
          return 100;
        }
        return Math.min(100, prev + 5.5);
      });
    }, stepMs);

    const doneTimer = window.setTimeout(() => {
      triggerComplete();
    }, 820);

    return () => {
      window.clearInterval(iv);
      window.clearTimeout(doneTimer);
    };
  }, []);

  const mapName = getMapMeta(mapId).name;
  const totalForMode = isClashMapId(mapId) ? CLASH_MATCH_PLAYERS : TOTAL_MATCH_PLAYERS;
  const modeLabel = matchMode === 'ranked' ? 'Partida Rankeada' : 'Partida Clássica';
  const accentHex = heroLook.glow ? hexCss(heroLook.glow) : '#fbbf24';

  const headline =
    variant === 'match_ending'
      ? victory
        ? 'BOOYAH! Vitória Tática'
        : 'Missão Finalizada'
      : 'Voltando à Base Tática';

  const statusText =
    variant === 'match_ending'
      ? progress < 50
        ? 'Computando abates, dano causado e recompensas…'
        : 'Preparando relatório final da partida…'
      : progress < 50
        ? 'Encerrando combate e salvando inventário…'
        : 'Carregando esquadrão e heróis 3D no lobby…';

  const roundedProgress = Math.round(progress);

  return (
    <div className="fixed inset-0 z-[45] bg-[#050a14] text-white flex flex-col justify-between overflow-hidden select-none">
      <ChristmasSunsetBackdrop
        intensity="full"
        showStringLights
        showGiftDrops
        scrimStrength="medium"
      />

      {/* Compact Top Header */}
      <header className="relative z-10 flex items-center justify-between gap-2 mhp-safe-top mhp-safe-x pt-2.5 pb-1 sm:px-6 sm:pt-3">
        <div className="font-display text-xs font-bold text-white whitespace-nowrap drop-shadow">
          Mini Hero Pro
        </div>

        <div className="flex items-center gap-2 text-[11px] text-slate-100 font-semibold">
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

      {/* Center Ultra-Compact Hero Showcase */}
      <section className="relative z-10 flex flex-col items-center justify-center px-4 my-auto">
        <div className="w-full max-w-[300px] sm:max-w-xs bg-[#070d1a]/92 border border-amber-400/35 rounded-xl p-2.5 sm:p-3 shadow-xl flex items-center gap-3">
          <div
            className="relative w-14 h-18 sm:w-16 sm:h-20 rounded-lg bg-slate-950/90 border flex items-center justify-center shrink-0 overflow-hidden"
            style={{
              borderColor: accentHex,
              boxShadow: `0 0 14px ${accentHex}44`,
            }}
          >
            <div
              className="absolute inset-0 opacity-20"
              style={{
                background: `radial-gradient(circle at 50% 45%, ${accentHex}, transparent 72%)`,
              }}
            />
            <CharacterAvatarSvg
              look={heroLook}
              className="relative z-10 w-12 h-16 sm:w-14 sm:h-18 drop-shadow-[0_4px_10px_rgba(0,0,0,0.85)]"
            />
          </div>

          <div className="flex-1 min-w-0 text-left space-y-0.5">
            <div className="text-[9px] font-bold uppercase tracking-wider text-amber-300">
              {variant === 'match_ending' ? 'Relatório' : 'Retorno à Base'}
            </div>

            <h1 className="font-display text-sm sm:text-base font-bold text-white leading-tight truncate">
              {headline}
            </h1>

            <div className="text-[11px] text-slate-200 font-medium truncate">
              <span className={`font-bold ${hasElitePass ? 'elite-pass-name' : 'text-white'}`}>
                {playerName}
              </span>
              <span className="text-white/30 mx-1">·</span>
              <span className="text-amber-300 font-semibold">{heroLabel}</span>
            </div>

            {heroAbility && (
              <div className="text-[10px] text-sky-200 font-medium truncate">
                {heroAbility}
              </div>
            )}

            {variant === 'match_ending' && typeof placement === 'number' && (
              <div className="flex items-center gap-2 pt-0.5 text-[10px] font-mono-num text-amber-300 font-bold">
                <span>#{placement}/{totalForMode}</span>
                <span className="text-white/30" aria-hidden="true">·</span>
                <span className="text-rose-300">
                  {kills ?? 0} Abate{(kills ?? 0) === 1 ? '' : 's'}
                </span>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Bottom Ultra-Compact Progress Dock */}
      <footer className="relative z-10 mhp-safe-x mhp-safe-bottom pb-2.5 sm:px-6 sm:pb-4 max-w-sm sm:max-w-md w-full mx-auto">
        <div className="bg-[#070d1a]/92 border border-amber-400/40 rounded-xl px-3 py-2 flex items-center justify-between gap-2.5 shadow-[0_8px_24px_rgba(0,0,0,0.65)]">
          <div className="flex-1 min-w-0">
            <ChristmasProgressBar
              progress={roundedProgress}
              label="CARREGANDO…"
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
