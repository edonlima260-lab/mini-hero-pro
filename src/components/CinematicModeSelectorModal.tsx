import React, { useState } from 'react';
import {
  Check,
  CloudSun,
  Compass,
  Play,
  Shield,
  Swords,
  Users,
  X,
} from 'lucide-react';
import {
  CLASH_MAP_LIST,
  MAP_LIST,
  TIME_PRESETS,
  WEATHER_PRESETS,
  getMapMeta,
  getModeTotalPlayers,
  isClashFormat,
} from '../game/constants';
import type { GameFormat, LoadoutConfig, MapId } from '../game/types';
import lobbyNewsUpdateImg from '../assets/images/lobby_news_update_villa_1795876482860.jpg';
import lobbyNewsOutfitsImg from '../assets/images/lobby_news_new_outfits_1795876484709.jpg';
import lobbyNewsPassImg from '../assets/images/lobby_news_tactical_pass_1795876485295.jpg';
import storeEventHeroesWarImg from '../assets/images/store_event_heroes_war_1795875658966.jpg';
import storeEventLimitedEdImg from '../assets/images/store_event_limited_edition_1795875659708.jpg';
import storeEventTacticalPassImg from '../assets/images/store_event_tactical_pass_1795875660879.jpg';

interface CinematicModeSelectorModalProps {
  loadout: LoadoutConfig;
  rankLabel: string;
  onlinePlayersCount: number;
  mpConnected: boolean;
  mpLatencyMs: number | null;
  onUpdateLoadout: (patch: Partial<LoadoutConfig>) => void;
  onStartMatch: () => void;
  onClose: () => void;
  onUiClick: () => void;
}

const MODE_OPTIONS: {
  format: GameFormat;
  title: string;
  shortMeta: string;
  players: string;
}[] = [
  {
    format: 'br',
    title: 'Battle Royale',
    shortMeta: 'Ilha aberta · Veículos · Drops aéreos',
    players: '50P',
  },
  {
    format: 'clash4v4',
    title: '4v4 Contra Squad',
    shortMeta: '7 Rounds · Loja tática · 8 Jogadores',
    players: '4v4',
  },
  {
    format: 'clash2v2',
    title: '2v2 Bermuda',
    shortMeta: '7 Rounds · Duplas competitivas',
    players: '2v2',
  },
  {
    format: 'clash1v1',
    title: '1v1 Duelo X1',
    shortMeta: '7 Rounds · 5 Gelos · Arena direta',
    players: '1v1',
  },
];

const MAP_VISUALS: Record<
  MapId,
  {
    image: string;
    tintClass: string;
    fallbackGradient: string;
    terrainMeta: string;
  }
> = {
  a_ilha: {
    image: storeEventHeroesWarImg,
    tintClass: 'from-emerald-950/35 via-teal-950/25 to-[#050912]',
    fallbackGradient: 'from-emerald-900 via-teal-950 to-slate-950',
    terrainMeta: 'Cidade · 3 Favelas · Floresta & Serra · Porto c/ Galpões · 6 Piers · Ponte Suspensa',
  },
  novo_recomeco: {
    image: storeEventTacticalPassImg,
    tintClass: 'from-sky-950/35 via-slate-950/25 to-[#050912]',
    fallbackGradient: 'from-sky-900 via-cyan-950 to-slate-950',
    terrainMeta: 'Cidade Central · Favela do Morro · Delegacia & Heliponto · Fazendas · Porto',
  },
  bermuda: {
    image: lobbyNewsUpdateImg,
    tintClass: 'from-amber-950/35 via-slate-950/30 to-[#050912]',
    fallbackGradient: 'from-amber-900 via-slate-900 to-slate-950',
    terrainMeta: 'Ilha Clássica · 1.4 km² · Veículos & Tirolesas',
  },
  ilha_tropical: {
    image: storeEventHeroesWarImg,
    tintClass: 'from-teal-950/35 via-slate-950/25 to-[#050912]',
    fallbackGradient: 'from-teal-900 via-emerald-950 to-slate-950',
    terrainMeta: 'Vilas Costeiras · Rio & Pontes · Combate Urbano',
  },
  cs_ilha: {
    image: storeEventLimitedEdImg,
    tintClass: 'from-cyan-950/40 via-slate-950/30 to-[#050912]',
    fallbackGradient: 'from-cyan-900 via-slate-900 to-slate-950',
    terrainMeta: 'Docas & Contêineres · Curta/Média Distância',
  },
  cs_favela: {
    image: lobbyNewsOutfitsImg,
    tintClass: 'from-orange-950/40 via-slate-950/30 to-[#050912]',
    fallbackGradient: 'from-orange-900 via-slate-900 to-slate-950',
    terrainMeta: 'Lajes & Becos · Verticalidade Alta',
  },
  cs_cidade: {
    image: storeEventTacticalPassImg,
    tintClass: 'from-blue-950/45 via-slate-950/30 to-[#050912]',
    fallbackGradient: 'from-blue-900 via-slate-900 to-slate-950',
    terrainMeta: 'Avenida & Ônibus Blindado · Flancos Rápidos',
  },
  cs_floresta: {
    image: storeEventHeroesWarImg,
    tintClass: 'from-emerald-950/45 via-slate-950/30 to-[#050912]',
    fallbackGradient: 'from-emerald-900 via-slate-900 to-slate-950',
    terrainMeta: 'Pinheiros & Cabanas · Emboscadas Táticas',
  },
  cs_arena: {
    image: lobbyNewsPassImg,
    tintClass: 'from-rose-950/45 via-slate-950/30 to-[#050912]',
    fallbackGradient: 'from-rose-950 via-slate-900 to-slate-950',
    terrainMeta: 'Galpão Simétrico · Competitivo Puro',
  },
};

export const CinematicModeSelectorModal: React.FC<CinematicModeSelectorModalProps> = ({
  loadout,
  rankLabel,
  onlinePlayersCount,
  mpConnected,
  mpLatencyMs,
  onUpdateLoadout,
  onStartMatch,
  onClose,
  onUiClick,
}) => {
  const [brokenImgs, setBrokenImgs] = useState<Record<string, boolean>>({});
  const activeFormat: GameFormat = loadout.gameFormat || 'br';
  const clashSelected = isClashFormat(activeFormat);
  const mapsToDisplay = clashSelected ? CLASH_MAP_LIST : MAP_LIST;
  const activeMapMeta = getMapMeta(loadout.mapId);
  const totalPlayers = getModeTotalPlayers(activeFormat, loadout.mapId);

  const handleSelectFormat = (fmt: GameFormat) => {
    onUiClick();
    const nextMap: MapId =
      fmt === 'br'
        ? loadout.mapId === 'a_ilha' || loadout.mapId === 'ilha_tropical'
          ? loadout.mapId
          : 'a_ilha'
        : loadout.mapId || 'a_ilha';
    onUpdateLoadout({ gameFormat: fmt, mapId: nextMap });
  };

  const handleSelectMap = (mapId: MapId) => {
    onUiClick();
    onUpdateLoadout({
      gameFormat: activeFormat,
      mapId,
    });
  };

  return (
    <div
      className="fixed inset-0 z-40 pointer-events-auto bg-[#04070f]/92 flex items-center justify-center p-2.5 sm:p-5"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl max-h-[92dvh] bg-[#080f1d]/96 border border-white/14 rounded-2xl shadow-[0_24px_80px_rgba(0,0,0,0.75)] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3.5 border-b border-white/10 bg-[#060b16]">
          <div className="flex items-center gap-2.5 min-w-0">
            <Compass className="w-5 h-5 text-amber-400 shrink-0" />
            <div className="min-w-0">
              <h2 className="font-display text-base sm:text-lg font-extrabold tracking-wider text-white uppercase leading-none">
                Seleção de Modo &amp; Mapa
              </h2>
              <p className="text-[11px] text-slate-400 mt-1 truncate">
                {mpConnected ? `${onlinePlayersCount} jogadores online` : 'Modo local disponível'}
                {typeof mpLatencyMs === 'number' ? ` · ${mpLatencyMs}ms` : ''} · {activeMapMeta.name}
              </p>
            </div>
          </div>

          {/* Segmented Classic vs Ranked Switch */}
          <div className="flex items-center gap-2">
            <div className="inline-flex items-center rounded-lg bg-[#0d1526] border border-white/12 p-0.5 text-xs font-bold">
              <button
                type="button"
                onClick={() => {
                  onUiClick();
                  onUpdateLoadout({ matchMode: 'classic' });
                }}
                className={`px-3 py-1.5 rounded-md transition-colors cursor-pointer ${
                  loadout.matchMode !== 'ranked'
                    ? 'bg-sky-500 text-slate-950 font-extrabold'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Clássica
              </button>
              <button
                type="button"
                onClick={() => {
                  onUiClick();
                  onUpdateLoadout({ matchMode: 'ranked' });
                }}
                className={`px-3 py-1.5 rounded-md transition-colors cursor-pointer flex items-center gap-1.5 ${
                  loadout.matchMode === 'ranked'
                    ? 'bg-amber-400 text-slate-950 font-extrabold'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Shield className="w-3.5 h-3.5" />
                <span>Rankeada · {rankLabel}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                onUiClick();
                onClose();
              }}
              aria-label="Fechar seleção de mapa"
              className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 min-h-0 overflow-y-auto game-scroll p-4 sm:p-6 space-y-5">
          {/* Row 1: Game Format Selector */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
            {MODE_OPTIONS.map((mode) => {
              const selected = activeFormat === mode.format;
              return (
                <button
                  key={mode.format}
                  type="button"
                  onClick={() => handleSelectFormat(mode.format)}
                  className={`group relative text-left px-3.5 py-3 rounded-xl border transition-all cursor-pointer ${
                    selected
                      ? 'bg-amber-400/14 border-amber-400 shadow-[0_0_24px_rgba(251,191,36,0.14)]'
                      : 'bg-[#0c1424]/85 border-white/10 hover:border-white/25 hover:bg-[#111c32]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`font-display text-sm font-extrabold tracking-wide ${
                        selected ? 'text-amber-300' : 'text-white group-hover:text-amber-200'
                      }`}
                    >
                      {mode.title}
                    </span>
                    <span
                      className={`font-mono-num text-[11px] font-bold ${
                        selected ? 'text-amber-200' : 'text-slate-400'
                      }`}
                    >
                      {mode.players}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1 leading-snug">{mode.shortMeta}</div>
                </button>
              );
            })}
          </div>

          {/* Row 2: Widescreen Cinematic 16:9 Map Cards */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Swords className="w-4 h-4 text-amber-400" />
                <h3 className="font-display text-sm font-bold tracking-wider uppercase text-slate-100">
                  {clashSelected ? 'Arenas Contra Squad' : 'Ilhas Battle Royale'}
                </h3>
              </div>
              <span className="text-[11px] text-slate-400 font-mono-num">
                {mapsToDisplay.length} {mapsToDisplay.length === 1 ? 'mapa' : 'mapas'} disponíveis
              </span>
            </div>

            <div
              className={`grid gap-3.5 ${
                clashSelected ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3' : 'grid-cols-1 md:grid-cols-2'
              }`}
            >
              {mapsToDisplay.map((mp) => {
                const selected = loadout.mapId === mp.id;
                const visual = MAP_VISUALS[mp.id] || MAP_VISUALS.bermuda;
                const imgBroken = Boolean(brokenImgs[mp.id]);
                return (
                  <button
                    key={mp.id}
                    type="button"
                    onClick={() => handleSelectMap(mp.id)}
                    className={`group relative w-full aspect-[16/9] rounded-xl overflow-hidden text-left border-2 transition-all cursor-pointer bg-slate-950 ${
                      selected
                        ? 'border-amber-400 shadow-[0_0_28px_rgba(251,191,36,0.28)] scale-[1.005]'
                        : 'border-white/12 hover:border-white/35'
                    }`}
                  >
                    {!imgBroken ? (
                      <img
                        src={visual.image}
                        alt={`Mapa ${mp.name} — ${mp.subtitle}`}
                        referrerPolicy="no-referrer"
                        onError={() => setBrokenImgs((prev) => ({ ...prev, [mp.id]: true }))}
                        className="absolute inset-0 w-full h-full object-cover object-center group-hover:scale-[1.04] transition-transform duration-300"
                      />
                    ) : (
                      <div className={`absolute inset-0 bg-gradient-to-br ${visual.fallbackGradient}`} />
                    )}

                    {/* Cinematic color grade + readability vignette */}
                    <div className={`absolute inset-0 bg-gradient-to-t ${visual.tintClass}`} />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#050912] via-[#050912]/55 to-transparent" />

                    {/* Top corner status */}
                    <div className="absolute top-3 inset-x-3 flex items-center justify-between gap-2">
                      <span
                        className="text-[10px] font-mono-num font-extrabold uppercase tracking-[0.14em]"
                        style={{ color: mp.accent }}
                      >
                        {mp.badge}
                      </span>
                      {selected && (
                        <span className="w-6 h-6 rounded-full bg-amber-400 text-slate-950 flex items-center justify-center shadow-lg">
                          <Check className="w-3.5 h-3.5 stroke-[3]" />
                        </span>
                      )}
                    </div>

                    {/* Bottom map typography (clean, unboxed metadata) */}
                    <div className="absolute inset-x-0 bottom-0 p-3.5 sm:p-4">
                      <div className="font-display text-lg sm:text-xl font-extrabold text-white tracking-wide leading-tight drop-shadow">
                        {mp.name}
                      </div>
                      <div className="text-xs text-slate-200/90 mt-1 line-clamp-1">{mp.subtitle}</div>
                      <div className="text-[11px] font-mono-num text-slate-400 mt-1.5">
                        {visual.terrainMeta}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Row 3: Live Atmosphere & Time-of-Day Controls */}
          <div className="rounded-xl bg-[#0c1424]/90 border border-white/10 p-4 grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                  <CloudSun className="w-4 h-4 text-amber-400" />
                  Horário da Partida
                </span>
                <span className="text-[11px] font-mono-num text-amber-300">
                  {TIME_PRESETS[loadout.tm]?.[0] || 'Dia'}
                </span>
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {TIME_PRESETS.map(([label], idx) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => {
                      onUiClick();
                      onUpdateLoadout({ tm: idx });
                    }}
                    className={`py-2 px-2 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                      loadout.tm === idx
                        ? 'bg-amber-400/20 border-amber-400 text-amber-200'
                        : 'bg-slate-950/80 border-white/10 text-slate-300 hover:border-white/25'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
                  Clima da Ilha (MAX)
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      onUiClick();
                      onUpdateLoadout({ maxGraphics: loadout.maxGraphics === false });
                    }}
                    className={`text-[11px] font-bold px-2.5 py-0.5 rounded border transition-colors cursor-pointer ${
                      loadout.maxGraphics !== false
                        ? 'bg-amber-500/20 border-amber-400/70 text-amber-200'
                        : 'bg-slate-950 border-white/10 text-slate-400'
                    }`}
                  >
                    Gráficos MAX: {loadout.maxGraphics !== false ? 'ON' : 'OFF'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onUiClick();
                      onUpdateLoadout({ dynamicWeather: !loadout.dynamicWeather });
                    }}
                    className={`text-[11px] font-bold px-2.5 py-0.5 rounded border transition-colors cursor-pointer ${
                      loadout.dynamicWeather
                        ? 'bg-sky-500/20 border-sky-400/60 text-sky-200'
                        : 'bg-slate-950 border-white/10 text-slate-400'
                    }`}
                  >
                    Dinâmico: {loadout.dynamicWeather ? 'Ativo' : 'Fixo'}
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                {WEATHER_PRESETS.map((label, idx) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => {
                      onUiClick();
                      onUpdateLoadout({ wx: idx });
                    }}
                    className={`py-2 px-2 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer truncate ${
                      loadout.wx === idx
                        ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                        : 'bg-slate-950/80 border-white/10 text-slate-300 hover:border-white/25'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {!isClashFormat(activeFormat) && (
            <div className="rounded-xl bg-[#091224]/95 border border-amber-400/25 p-3.5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs font-display font-bold uppercase tracking-wider text-amber-300">
                  Formação Global Battle Royale (Todos na Mesma Sala)
                </div>
                <div className="text-[11px] text-slate-300 mt-0.5">
                  Todos os jogadores online caem na mesma partida real em Solo, Duo ou Squad.
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {(['solo', 'duo', 'squad'] as const).map((sz) => {
                  const active = (loadout.brTeamSize || 'squad') === sz;
                  return (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => {
                        onUiClick();
                        onUpdateLoadout({ brTeamSize: sz });
                      }}
                      className={`px-3.5 py-1.5 rounded-lg text-xs font-display font-extrabold uppercase tracking-wider border transition-colors cursor-pointer ${
                        active
                          ? 'bg-gradient-to-b from-amber-400 to-orange-500 border-amber-200 text-slate-950 shadow'
                          : 'bg-slate-950/85 border-white/15 text-slate-300 hover:border-amber-400/50 hover:text-white'
                      }`}
                    >
                      {sz === 'solo' ? 'Solo (1P)' : sz === 'duo' ? 'Duo (2P)' : 'Squad (4P)'}
                    </button>
                  );
                })}
                {(loadout.brTeamSize || 'squad') !== 'solo' && (
                  <button
                    type="button"
                    onClick={() => {
                      onUiClick();
                      onUpdateLoadout({ autoFillTeam: loadout.autoFillTeam === false });
                    }}
                    className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                      loadout.autoFillTeam !== false
                        ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-200'
                        : 'bg-slate-950/85 border-white/15 text-slate-400'
                    }`}
                  >
                    Auto-Preencher: {loadout.autoFillTeam !== false ? 'ON' : 'OFF'}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer Action Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3.5 border-t border-white/10 bg-[#060b16]">
          <div className="flex items-center gap-2.5 text-xs text-slate-300 min-w-0">
            <Users className="w-4 h-4 text-amber-400 shrink-0" />
            <span className="truncate">
              <strong className="text-white">{activeMapMeta.name}</strong> ·{' '}
              {MODE_OPTIONS.find((m) => m.format === activeFormat)?.title || 'Battle Royale'}
              {!isClashFormat(activeFormat)
                ? ` (${(loadout.brTeamSize || 'squad').toUpperCase()})`
                : ''}{' '}
              · {loadout.matchMode === 'ranked' ? 'Rankeada' : 'Clássica'} · {totalPlayers}P
            </span>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                onUiClick();
                onClose();
              }}
              className="px-4 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-white/12 text-slate-100 text-xs font-bold tracking-wide cursor-pointer transition-colors"
            >
              Confirmar
            </button>
            <button
              type="button"
              onClick={() => {
                onUiClick();
                onClose();
                onStartMatch();
              }}
              className="px-5 py-2.5 rounded-lg bg-gradient-to-b from-amber-400 to-orange-500 hover:brightness-110 text-slate-950 font-display font-black text-xs sm:text-sm tracking-wider uppercase flex items-center gap-1.5 shadow-[0_0_20px_rgba(245,158,11,0.35)] cursor-pointer transition-all"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Iniciar Partida</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
