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

      {/* Top Header */}
      <header className="relative z-10 flex items-center justify-between gap-3 mhp-safe-top mhp-safe-x pt-7 pb-2 sm:px-10 sm:pt-7">
        <div className="font-display text-sm sm:text-base font-bold text-white whitespace-nowrap drop-shadow">
          Mini Hero Pro · Natal
        </div>

        <div className="flex items-center gap-3 text-xs sm:text-sm text-slate-100 font-semibold">
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <Map className="w-3.5 h-3.5 text-emerald-400" />
            {mapName}
          </span>
          <span className="hidden sm:inline text-white/35" aria-hidden="true">·</span>
          <span className="hidden sm:inline-flex items-center gap-1.5 whitespace-nowrap">
            <Trophy className="w-3.5 h-3.5 text-amber-400" />
            {modeLabel} · {isClashMapId(mapId) ? 'Squad 4v4' : `${totalForMode}P`}
          </span>
        </div>
      </header>

      {/* Center Compact Hero Showcase */}
      <section className="relative z-10 flex flex-col items-center justify-center px-6 my-auto">
        <div className="w-full max-w-xl bg-[#070d1a]/94 border border-amber-400/35 rounded-2xl p-5 sm:p-6 shadow-2xl flex flex-col sm:flex-row items-center gap-5">
          <div
            className="relative w-28 h-36 sm:w-32 sm:h-40 rounded-xl bg-slate-950/90 border-2 flex items-center justify-center shrink-0 overflow-hidden"
            style={{
              borderColor: accentHex,
              boxShadow: `0 0 24px ${accentHex}44`,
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
              className="relative z-10 w-24 h-34 sm:w-26 sm:h-36 drop-shadow-[0_6px_14px_rgba(0,0,0,0.85)]"
            />
          </div>

          <div className="flex-1 min-w-0 text-center sm:text-left space-y-2">
            <div className="text-xs font-bold uppercase tracking-wider text-amber-300">
              {variant === 'match_ending' ? 'Relatório de Combate' : 'Retorno à Base'}
            </div>

            <h1 className="font-display text-2xl sm:text-3xl font-bold text-white leading-tight text-balance">
              {headline}
            </h1>

            <div className="text-sm text-slate-200 font-medium">
              <span className={`font-bold ${hasElitePass ? 'elite-pass-name' : 'text-white'}`}>
                {playerName}
              </span>
              <span className="text-white/30 mx-2">·</span>
              <span className="text-amber-300 font-semibold">{heroLabel}</span>
            </div>

            {heroAbility && (
              <div className="text-xs text-sky-200 font-medium">
                Habilidade: {heroAbility}
              </div>
            )}

            {variant === 'match_ending' && typeof placement === 'number' && (
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-3 pt-1 text-xs font-mono-num text-amber-300 font-bold">
                <span>Posição #{placement}/{totalForMode}</span>
                <span className="text-white/30" aria-hidden="true">·</span>
                <span className="text-rose-300">
                  {kills ?? 0} Abate{(kills ?? 0) === 1 ? '' : 's'}
                </span>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Bottom Animated Christmas Progress Dock */}
      <footer className="relative z-10 mhp-safe-x mhp-safe-bottom pb-6 sm:px-10 sm:pb-8 max-w-4xl w-full mx-auto">
        <div className="bg-[#070d1a]/95 border border-amber-400/40 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 shadow-[0_12px_40px_rgba(0,0,0,0.7)]">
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
            className="px-6 py-3 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-bold text-sm sm:text-base tracking-wider flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer shadow-[0_0_20px_rgba(251,191,36,0.3)]"
          >
            <span>{variant === 'match_ending' ? 'VER RESULTADO' : 'IR PARA O LOBBY'}</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </footer>
    </div>
  );
};
