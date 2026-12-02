import React, { useEffect, useRef, useState } from 'react';
import { ChevronRight, Map, Sparkles, Trophy } from 'lucide-react';
import natalGuerraLobbyImg from '../assets/images/loadscreen_natal_guerra_lobby_1796175383347.jpg';
import natalPapaiNoelDropImg from '../assets/images/loadscreen_natal_papai_noel_guerra_1796175383519.jpg';
import natalNeveBatalhaImg from '../assets/images/loadscreen_natal_neve_batalha_1796175384654.jpg';
import squadCombatImg from '../assets/images/loadscreen_squad_combat_1794673143371.jpg';
import batjetDropImg from '../assets/images/loadscreen_batjet_drop_1794673573768.jpg';
import mhpBatjetTowersImg from '../assets/images/loadscreen_mhp_batjet_towers_1796010037390.jpg';
import mhpSniperRidgeImg from '../assets/images/loadscreen_mhp_sniper_ridge_1796010038613.jpg';
import mhpTacticalClashImg from '../assets/images/loadscreen_mhp_tactical_clash_1796010038429.jpg';
import mhpHeroHangarImg from '../assets/images/loadscreen_mhp_hero_hangar_1796010057196.jpg';
import { CLASH_MATCH_PLAYERS, TOTAL_MATCH_PLAYERS, getMapMeta, hexCss, isClashMapId } from '../game/constants';
import { CharacterLook, MapId, MatchMode } from '../game/types';
import { CharacterAvatarSvg } from './WeaponIcons';
import { AnimatedGameLogo } from './AnimatedGameLogo';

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

const RETURN_GALLERY = [
  natalGuerraLobbyImg,
  natalPapaiNoelDropImg,
  natalNeveBatalhaImg,
  mhpHeroHangarImg,
  mhpBatjetTowersImg,
  mhpSniperRidgeImg,
  mhpTacticalClashImg,
];

const TRANSITION_TIPS: string[] = [
  'Dica: Pressione [TAB] ou [I] durante a partida para gerenciar sua mochila, equipar miras e descartar itens no chão.',
  'Dica: Tiros distantes soam abafados pelo ar — escute os ecos dos disparos nos morros para planejar rotações.',
  'Dica: Colete silenciadores no mapa e pressione [N] para atirar sem revelar sua posição no minimapa.',
  'Dica: Granadas de fumaça [Y] criam cortina densa que bloqueia a linha de visão dos inimigos.',
  'Dica: Confira a Loja de Dimas para desbloquear novos Heróis 3D com animações exclusivas.',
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
  const [bgFailed, setBgFailed] = useState(false);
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
    const stepMs = 45;
    const iv = window.setInterval(() => {
      setProgress((prev) => {
        if (prev >= 100) {
          window.clearInterval(iv);
          return 100;
        }
        return Math.min(100, prev + 3.4);
      });
    }, stepMs);

    const doneTimer = window.setTimeout(() => {
      triggerComplete();
    }, 1550);

    return () => {
      window.clearInterval(iv);
      window.clearTimeout(doneTimer);
    };
  }, []);

  const [bgIdx] = useState(() => Math.floor(Math.random() * RETURN_GALLERY.length));
  const bgSrc = RETURN_GALLERY[bgIdx] || (variant === 'match_ending' ? squadCombatImg : batjetDropImg);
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
    <div className="fixed inset-0 z-[45] bg-[#070b12] text-white flex flex-col justify-between overflow-hidden">
      {/* Themed Backdrop Artwork with Smooth GPU Ken Burns Motion */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        {!bgFailed ? (
          <img
            src={bgSrc}
            alt="Mini Hero Pro Natal em Guerra"
            referrerPolicy="no-referrer"
            onError={() => setBgFailed(true)}
            className="mhp-ken-burns w-full h-full object-cover object-center opacity-60"
          />
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-slate-950 via-[#0d192b] to-[#1a2234]" />
        )}
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 50% 42%, rgba(15,23,42,0.45) 0%, rgba(7,11,18,0.92) 72%, rgba(7,11,18,0.98) 100%)',
          }}
        />
      </div>

      {/* Top Header with Custom Animated Logo + iOS/Android Safe Area */}
      <header className="relative z-10 flex items-center justify-between gap-3 mhp-safe-top mhp-safe-x pb-2 sm:px-10 sm:py-5">
        <AnimatedGameLogo variant="header" />

        <div className="flex items-center gap-3 text-xs sm:text-sm text-slate-200 font-semibold">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-slate-900/90 border border-white/10">
            <Map className="w-3.5 h-3.5 text-emerald-400" />
            {mapName}
          </span>
          <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-slate-900/90 border border-white/10">
            <Trophy className="w-3.5 h-3.5 text-amber-400" />
            {modeLabel} · {isClashMapId(mapId) ? 'Squad 4v4' : `${totalForMode}P`}
          </span>
        </div>
      </header>

      {/* Center Themed Hero Showcase */}
      <section className="relative z-10 flex flex-col items-center justify-center px-6 my-auto">
        <div className="w-full max-w-2xl bg-[#0b1320]/92 border border-white/15 rounded-2xl p-6 sm:p-8 shadow-2xl flex flex-col sm:flex-row items-center gap-6">
          {/* Equipped Hero Portrait with Theme Frame */}
          <div
            className="relative w-32 h-40 sm:w-36 sm:h-44 rounded-xl bg-slate-950/90 border-2 flex items-center justify-center shrink-0 overflow-hidden"
            style={{
              borderColor: accentHex,
              boxShadow: `0 0 28px ${accentHex}44`,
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
              className="relative z-10 w-24 h-36 sm:w-28 sm:h-40 drop-shadow-[0_6px_14px_rgba(0,0,0,0.85)]"
            />
          </div>

          {/* Match / Lobby Status & Hero Info */}
          <div className="flex-1 min-w-0 text-center sm:text-left space-y-2.5">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-300">
              <Sparkles className="w-3.5 h-3.5" />
              <span>{variant === 'match_ending' ? 'Relatório de Combate' : 'Retorno à Base'}</span>
            </div>

            <h1 className="font-display text-2xl sm:text-4xl font-bold text-white leading-tight">
              {headline}
            </h1>

            <div className="text-sm text-slate-200 font-medium">
              <span className={`font-bold ${hasElitePass ? 'elite-pass-name' : 'text-white'}`}>{playerName}</span>
              <span className="text-white/30 mx-2">·</span>
              <span className="text-amber-300 font-semibold">{heroLabel}</span>
              {heroLook.subtitle && (
                <span className="text-slate-400 text-xs ml-1.5">({heroLook.subtitle})</span>
              )}
            </div>

            {heroAbility && (
              <div className="text-xs text-sky-300 font-semibold bg-sky-500/10 border border-sky-400/25 rounded-md px-3 py-1.5 inline-block">
                Habilidade: {heroAbility}
              </div>
            )}

            {variant === 'match_ending' && typeof placement === 'number' && (
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-1 text-xs font-mono-num">
                <span className="px-2.5 py-1 rounded bg-slate-900 border border-white/15 text-amber-300 font-bold">
                  Posição #{placement}/{totalForMode}
                </span>
                <span className="px-2.5 py-1 rounded bg-slate-900 border border-white/15 text-rose-300 font-bold">
                  {kills ?? 0} Abate{(kills ?? 0) === 1 ? '' : 's'}
                </span>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Bottom Progress Dock with iOS/Android Safe Area */}
      <footer className="relative z-10 mhp-safe-x mhp-safe-bottom sm:px-10 sm:pb-8 max-w-5xl w-full mx-auto">
        <div className="bg-[#0b1320]/92 border border-white/15 rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
          <div className="flex-1 min-w-0 space-y-2">
            <div className="flex items-center justify-between gap-3 text-xs sm:text-sm">
              <span className="font-semibold text-slate-100 truncate">{statusText}</span>
              <span className="font-mono-num font-bold text-amber-300 shrink-0">{roundedProgress}%</span>
            </div>
            <div className="h-2.5 rounded-full bg-slate-950 overflow-hidden border border-white/10">
              <div
                className="mhp-bar-shimmer h-full bg-gradient-to-r from-amber-500 via-amber-300 to-sky-400 transition-all duration-100"
                style={{ width: `${roundedProgress}%` }}
              />
            </div>
            <div className="text-xs text-slate-400 truncate">{TRANSITION_TIPS[tipIndex]}</div>
          </div>

          <button
            type="button"
            onClick={triggerComplete}
            className="px-6 py-3 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-bold text-sm sm:text-base tracking-wider flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>{variant === 'match_ending' ? 'VER RESULTADO' : 'IR PARA O LOBBY'}</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </footer>
    </div>
  );
};
