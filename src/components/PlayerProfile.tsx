import React, { useState } from 'react';
import {
  Award,
  Calendar,
  Crosshair,
  Crown,
  Flame,
  Lock,
  Play,
  Skull,
  ThumbsUp,
  TrendingUp,
  Trophy,
} from 'lucide-react';
import {
  BANNERS,
  BASE_CHARACTERS,
  HEROES,
  SEASON_PRESTIGE_MODELS,
  WEEKLY_MISSIONS,
  getPassLevel,
  resolveRankTier,
} from '../game/constants';
import { LoadoutConfig, PlayerInventory } from '../game/types';
import { ElitePassEmblemSvg } from '../game/partnershipPass';
import { PROFILE_AVATARS, getProfileAvatar } from '../game/heroPortraits';
import { AnimatedAvatar } from './AnimatedAvatar';
import { BannerPlate, WarBannerEffect } from './BannerPlate';
import { VerifiedVBadge } from './VerifiedVBadge';

interface PlayerProfileProps {
  loadout: LoadoutConfig;
  inventory: PlayerInventory;
  onUpdateLoadout?: (patch: Partial<LoadoutConfig>) => void;
  onStartMatch: () => void;
  onUiClick: () => void;
}

function getRankTier(kd: number, wins: number, matches: number): { name: string; tone: string } {
  const score = wins * 40 + matches * 6 + kd * 20;
  if (matches === 0) return { name: 'Recruta', tone: 'text-slate-300' };
  if (score >= 420) return { name: 'Desafiante', tone: 'text-amber-300' };
  if (score >= 260) return { name: 'Mestre Tático', tone: 'text-sky-300' };
  if (score >= 150) return { name: 'Veterano', tone: 'text-emerald-300' };
  if (score >= 60) return { name: 'Soldado', tone: 'text-slate-100' };
  return { name: 'Recruta', tone: 'text-slate-300' };
}

function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const min = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(min).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export const PlayerProfile: React.FC<PlayerProfileProps> = ({
  loadout,
  inventory,
  onUpdateLoadout,
  onStartMatch,
  onUiClick,
}) => {
  const [chartMetric, setChartMetric] = useState<'kd' | 'winRate'>('kd');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const activeAvatar = getProfileAvatar(loadout.avatarId);

  const displayNick = loadout.nick || BASE_CHARACTERS[loadout.sel]?.n || 'Jogador';
  const activeHero = loadout.hr ? HEROES[loadout.hr - 1] : null;
  const passLevel = getPassLevel(inventory.xp);

  const matches = inventory.st.p;
  const kills = inventory.st.k;
  const wins = inventory.st.w;
  const deaths = Math.max(1, matches - wins);
  const kdRatio = matches > 0 ? kills / deaths : 0;
  const winRate = matches > 0 ? (wins / matches) * 100 : 0;
  const hsRate = kills > 0 ? (inventory.st.hs / kills) * 100 : 0;
  const avgDmg = matches > 0 ? Math.round(inventory.st.dmg / matches) : 0;
  const currentRp = inventory.rankedPoints ?? 300;
  const rankInfo = resolveRankTier(currentRp);
  const bestRankInfo = resolveRankTier(inventory.bestRankedPoints ?? currentRp);

  const history = inventory.history || [];
  const weekly = inventory.weekly;
  const weeklyCompletedCount = WEEKLY_MISSIONS.filter((m) => weekly[m.metric] >= m.target).length;

  // Chart calculations (chronological order left -> right)
  const chartPoints = history.map((entry, idx) => ({
    idx,
    entry,
    val: chartMetric === 'kd' ? entry.kdAtMatch : entry.winRateAtMatch,
  }));
  const maxVal =
    chartMetric === 'kd'
      ? Math.max(2.0, ...chartPoints.map((p) => p.val * 1.15))
      : 100;

  const svgW = 540;
  const svgH = 148;
  const padX = 18;
  const padY = 18;
  const innerW = svgW - padX * 2;
  const innerH = svgH - padY * 2;

  const coords = chartPoints.map((p, i) => {
    const x =
      chartPoints.length <= 1
        ? padX + innerW / 2
        : padX + (i / (chartPoints.length - 1)) * innerW;
    const y = padY + innerH - Math.min(1, Math.max(0, p.val / maxVal)) * innerH;
    return { ...p, x, y };
  });

  const polylinePts = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
  const areaPath =
    coords.length >= 2
      ? `M ${coords[0].x.toFixed(1)},${(padY + innerH).toFixed(1)} ` +
        coords.map((c) => `L ${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ') +
        ` L ${coords[coords.length - 1].x.toFixed(1)},${(padY + innerH).toFixed(1)} Z`
      : '';

  const activePoint =
    hoveredIdx !== null && coords[hoveredIdx]
      ? coords[hoveredIdx]
      : coords.length > 0
        ? coords[coords.length - 1]
        : null;

  return (
    <div className="space-y-6">
      {/* Player Identity Banner */}
      <div className="bg-slate-950/80 border border-white/15 rounded-xl overflow-hidden">
        <BannerPlate
          bannerIndex={loadout.bn}
          className="px-5 py-4 border-b border-white/10"
        >
          <div className="w-full flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <AnimatedAvatar
              avatarId={loadout.avatarId}
              className="w-16 h-16 shadow-[0_6px_20px_rgba(0,0,0,0.65)]"
              roundedClass="rounded-xl"
              showRarityTag
            />
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                {loadout.vf && <VerifiedVBadge size="sm" showLabel />}
                {inventory.vipPlan && (
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-purple-600 text-white text-[10px] font-black uppercase tracking-wider shrink-0">
                    <Crown className="w-3 h-3" />
                    VIP {inventory.vipPlan}
                  </span>
                )}
                {inventory.prem && (
                  <ElitePassEmblemSvg className="w-6 h-6 shrink-0 drop-shadow-[0_0_8px_rgba(251,191,36,0.55)]" />
                )}
                <h3
                  className={`font-display text-xl font-bold tracking-wide drop-shadow ${
                    inventory.prem ? 'elite-pass-name' : 'text-white'
                  }`}
                >
                  {displayNick}
                </h3>
              </div>
              <div className="text-xs text-white/90 font-medium drop-shadow mt-0.5">
                {loadout.customGlbId
                  ? `${loadout.customGlbName || 'Mod Personagem 3D'} · Permissão Total${activeHero ? ` · ${activeHero.ab}` : ''}`
                  : activeHero
                    ? `${activeHero.n} · ${activeHero.ab}`
                    : BASE_CHARACTERS[loadout.sel]?.n}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3 bg-[#0b1320]/85 border border-white/15 rounded-lg px-4 py-2">
            <div className="text-right">
              <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                Patente ({currentRp} RP)
              </div>
              <div className="font-display text-base font-bold" style={{ color: rankInfo.color }}>
                {rankInfo.fullLabel}
              </div>
            </div>
            <div className="h-7 w-px bg-white/15" />
            <div className="text-right">
              <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                Passe
              </div>
              <div className={`font-mono-num text-base font-bold ${inventory.prem ? 'elite-pass-name' : 'text-amber-300'}`}>
                Nv {passLevel}
              </div>
            </div>
            <div className="h-7 w-px bg-white/15" />
            <div className="text-right">
              <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold flex items-center justify-end gap-1">
                <ThumbsUp className="w-3 h-3 text-rose-400" /> Likes
              </div>
              <div className="font-mono-num text-base font-bold text-rose-300">{inventory.likes ?? 0}</div>
            </div>
          </div>
          </div>
        </BannerPlate>

        {/* Core KPI Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-white/10">
          <div className="p-3.5">
            <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
              <Skull className="w-3.5 h-3.5 text-rose-400" />
              K/D Ratio
            </div>
            <div className="font-mono-num text-2xl font-bold text-white mt-0.5">
              {kdRatio.toFixed(2)}
            </div>
            <div className="text-[11px] font-mono-num text-slate-400">
              {kills} abates · {matches - wins} derrotas
            </div>
          </div>

          <div className="p-3.5">
            <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
              <Trophy className="w-3.5 h-3.5 text-amber-400" />
              Taxa de Vitória
            </div>
            <div className="font-mono-num text-2xl font-bold text-amber-300 mt-0.5">
              {winRate.toFixed(1)}%
            </div>
            <div className="text-[11px] font-mono-num text-slate-400">
              {wins} Booyah! em {matches} partidas
            </div>
          </div>

          <div className="p-3.5">
            <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
              <Crosshair className="w-3.5 h-3.5 text-sky-400" />
              Precisão de Headshot
            </div>
            <div className="font-mono-num text-2xl font-bold text-sky-300 mt-0.5">
              {hsRate.toFixed(1)}%
            </div>
            <div className="text-[11px] font-mono-num text-slate-400">
              {inventory.st.hs} tiros na cabeça
            </div>
          </div>

          <div className="p-3.5">
            <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
              <Flame className="w-3.5 h-3.5 text-emerald-400" />
              Dano Médio
            </div>
            <div className="font-mono-num text-2xl font-bold text-emerald-300 mt-0.5">
              {avgDmg}
            </div>
            <div className="text-[11px] font-mono-num text-slate-400">
              {inventory.st.dmg} de dano total
            </div>
          </div>
        </div>
      </div>

      {/* Interactive Profile Avatar & Banner Customizer */}
      {onUpdateLoadout && (
        <div className="bg-slate-950/80 border border-sky-400/25 rounded-xl p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-sm font-bold text-white">
                Avatar Realista &amp; Banner do Perfil no Lobby
              </h4>
              <p className="text-xs text-slate-400">
                Escolha sua foto de operador em alta definição e o banner exibidos no topo do Lobby e no Perfil
              </p>
            </div>
            <span className="text-[11px] font-bold text-sky-300">
              Equipado: {activeAvatar.name} · {BANNERS[loadout.bn]?.n || 'Padrão'}
            </span>
          </div>

          {/* 30 Animated Profile Avatars */}
          <div className="space-y-1.5">
            <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
              Avatares Animados ({PROFILE_AVATARS.filter((av) => av.id === 0 || inventory.own.includes(`av${av.id}`)).length}/{PROFILE_AVATARS.length} desbloqueados · desbloqueie mais na Loja)
            </div>
            <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-10 gap-2 max-h-56 overflow-y-auto game-scroll pr-1">
              {PROFILE_AVATARS.map((av) => {
                const owned = av.id === 0 || inventory.own.includes(`av${av.id}`);
                const selected = (loadout.avatarId ?? 0) === av.id;
                return (
                  <button
                    key={av.id}
                    type="button"
                    disabled={!owned}
                    onClick={() => {
                      if (!owned) return;
                      onUiClick();
                      onUpdateLoadout({ avatarId: av.id });
                    }}
                    className={`group relative rounded-xl transition-all aspect-square p-0.5 ${
                      !owned
                        ? 'opacity-50 cursor-not-allowed'
                        : selected
                          ? 'ring-2 ring-amber-400 scale-[1.03] cursor-pointer'
                          : 'hover:scale-[1.03] cursor-pointer'
                    }`}
                    title={owned ? `${av.name} · ${av.title}` : `${av.name} (Disponível na Loja · Avatares)`}
                  >
                    <AnimatedAvatar
                      avatar={av}
                      className="w-full h-full"
                      roundedClass="rounded-xl"
                    />
                    {!owned && (
                      <div className="absolute inset-0 rounded-xl bg-slate-950/60 flex items-center justify-center">
                        <Lock className="w-4 h-4 text-amber-300" />
                      </div>
                    )}
                    <div className="absolute inset-x-0.5 bottom-0.5 rounded-b-lg bg-gradient-to-t from-black/95 via-black/55 to-transparent px-1 py-0.5 text-[8px] font-extrabold text-white truncate text-center">
                      {av.name}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Unlocked Banners Quick Picker */}
          <div className="space-y-1.5">
            <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
              Seus Banners Desbloqueados (clique para equipar no Lobby)
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 max-h-40 overflow-y-auto game-scroll pr-1">
              {BANNERS.map((banner, idx) => {
                const owned = idx === 0 || inventory.own.includes(`bn${idx}`);
                if (!owned) return null;
                const active = loadout.bn === idx;
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      onUiClick();
                      onUpdateLoadout({ bn: idx });
                    }}
                    className={`rounded-lg overflow-hidden border-2 text-left transition-all cursor-pointer ${
                      active
                        ? 'border-amber-400 ring-1 ring-amber-400/60'
                        : 'border-white/15 hover:border-white/40'
                    }`}
                  >
                    <BannerPlate bannerIndex={idx} className="w-full h-11 px-2.5">
                      <span className="text-[10px] font-extrabold text-white drop-shadow truncate">
                        {banner.n}
                      </span>
                    </BannerPlate>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Season Master & Challenger Prestige Models */}
      <div className="bg-slate-950/75 border border-amber-400/25 rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-sm font-bold text-white flex items-center gap-2">
              <Crown className="w-4 h-4 text-amber-400" />
              Prestígio de Temporada · Mestre &amp; Desafiante
            </h4>
            <p className="text-xs text-slate-400">
              Melhor marca: {bestRankInfo.fullLabel} ({inventory.bestRankedPoints ?? currentRp} RP) · Rumo ao Mestre (3.000 RP) e Desafiante (3.800 RP)
            </p>
          </div>
          <span className="font-mono-num text-xs font-bold text-amber-300">
            {rankInfo.progressPct}% da divisão
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {SEASON_PRESTIGE_MODELS.map((model) => {
            const owned = inventory.own.includes(model.bannerKey);
            const active = loadout.bn === model.bannerIndex;
            return (
              <div
                key={model.bannerKey}
                className={`relative overflow-hidden rounded-lg border p-2.5 space-y-2 ${
                  active
                    ? 'border-amber-400 bg-amber-500/10'
                    : 'border-white/10 bg-slate-900/75'
                }`}
              >
                <WarBannerEffect
                  variant={model.warTheme === 'challenger' ? 'challenger' : model.warTheme === 'elite_war' ? 'elite' : 'season_master'}
                  className="opacity-55"
                />
                <div className="relative z-10 space-y-1.5">
                  <BannerPlate
                    bannerIndex={model.bannerIndex}
                    className="w-full h-9 rounded border border-white/25 px-2.5"
                  >
                    <span className="text-[10px] font-display font-bold tracking-wider text-white drop-shadow">
                      {model.tierLabel}
                    </span>
                  </BannerPlate>
                  <div className="text-xs font-bold text-white truncate">{model.title}</div>
                  <div className="text-[10px] text-slate-300 truncate">{model.rpHint}</div>
                  <div className="text-[10px] font-semibold text-amber-300">
                    {active ? 'Equipado no Perfil' : owned ? 'Desbloqueado no Armário' : 'Disponível na Loja'}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Detailed K/D Ratio & Win Rate Evolution */}
      <div className="bg-slate-950/75 border border-white/10 rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-sm font-bold text-white flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-amber-400" />
              Histórico de Desempenho ({history.length}/20 partidas recentes)
            </h4>
            <p className="text-xs text-slate-400">
              Acompanhe a evolução do seu K/D ratio e da taxa de vitória partida a partida
            </p>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              onClick={() => {
                onUiClick();
                setChartMetric('kd');
              }}
              className={`px-3 py-1.5 rounded-md border text-xs font-semibold cursor-pointer ${
                chartMetric === 'kd'
                  ? 'bg-sky-400/20 border-sky-400 text-sky-200'
                  : 'bg-slate-900 border-white/10 text-slate-300 hover:border-white/25'
              }`}
            >
              K/D Ratio
            </button>
            <button
              onClick={() => {
                onUiClick();
                setChartMetric('winRate');
              }}
              className={`px-3 py-1.5 rounded-md border text-xs font-semibold cursor-pointer ${
                chartMetric === 'winRate'
                  ? 'bg-amber-400/20 border-amber-400 text-amber-200'
                  : 'bg-slate-900 border-white/10 text-slate-300 hover:border-white/25'
              }`}
            >
              Taxa de Vitória (%)
            </button>
          </div>
        </div>

        {history.length === 0 ? (
          <div className="bg-slate-900/60 border border-dashed border-white/15 rounded-lg p-6 text-center space-y-3">
            <p className="text-xs text-slate-300">
              Nenhuma partida registrada ainda neste navegador. Jogue sua primeira partida para gerar o gráfico detalhado de K/D e taxa de vitória.
            </p>
            <button
              onClick={() => {
                onUiClick();
                onStartMatch();
              }}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              Jogar Primeira Partida
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {/* Trend Chart + Active Point Summary */}
            <div className="bg-slate-900/70 border border-white/10 rounded-lg p-3">
              {activePoint && (
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs mb-2 pb-2 border-b border-white/10">
                  <span className="font-mono-num text-slate-300">
                    Partida #{activePoint.idx + 1} · Posição #{activePoint.entry.placement}/{activePoint.entry.totalPlayers}
                  </span>
                  <div className="flex items-center gap-3 font-mono-num">
                    <span className="text-slate-200">{activePoint.entry.kills} abates</span>
                    <span className="text-sky-300 font-bold">K/D: {activePoint.entry.kdAtMatch.toFixed(2)}</span>
                    <span className="text-amber-300 font-bold">Vitória: {activePoint.entry.winRateAtMatch.toFixed(1)}%</span>
                  </div>
                </div>
              )}

              <svg
                viewBox={`0 0 ${svgW} ${svgH}`}
                className="w-full h-36 overflow-visible"
                role="img"
                aria-label="Gráfico de histórico de desempenho"
              >
                <defs>
                  <linearGradient id="profileChartGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop
                      offset="0%"
                      stopColor={chartMetric === 'kd' ? '#38bdf8' : '#fbbf24'}
                      stopOpacity="0.35"
                    />
                    <stop
                      offset="100%"
                      stopColor={chartMetric === 'kd' ? '#38bdf8' : '#fbbf24'}
                      stopOpacity="0.02"
                    />
                  </linearGradient>
                </defs>

                {/* Horizontal Guide Lines */}
                {[0, 0.5, 1].map((frac) => {
                  const y = padY + innerH - frac * innerH;
                  const labelVal =
                    chartMetric === 'kd'
                      ? (maxVal * frac).toFixed(1)
                      : `${Math.round(maxVal * frac)}%`;
                  return (
                    <g key={frac}>
                      <line
                        x1={padX}
                        y1={y}
                        x2={svgW - padX}
                        y2={y}
                        stroke="rgba(255,255,255,0.08)"
                        strokeDasharray="4 4"
                      />
                      <text
                        x={padX}
                        y={y - 4}
                        fill="rgba(148,163,184,0.8)"
                        fontSize="10"
                        fontFamily="monospace"
                      >
                        {labelVal}
                      </text>
                    </g>
                  );
                })}

                {areaPath && <path d={areaPath} fill="url(#profileChartGrad)" />}
                {coords.length >= 2 && (
                  <polyline
                    fill="none"
                    stroke={chartMetric === 'kd' ? '#38bdf8' : '#fbbf24'}
                    strokeWidth="2.5"
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    points={polylinePts}
                  />
                )}

                {coords.map((c) => {
                  const isActive = activePoint?.idx === c.idx;
                  return (
                    <g
                      key={c.entry.id}
                      className="cursor-pointer"
                      onMouseEnter={() => setHoveredIdx(c.idx)}
                      onClick={() => setHoveredIdx(c.idx)}
                    >
                      <circle cx={c.x} cy={c.y} r={12} fill="transparent" />
                      <circle
                        cx={c.x}
                        cy={c.y}
                        r={isActive ? 5.5 : 3.5}
                        fill={c.entry.victory ? '#34d399' : chartMetric === 'kd' ? '#38bdf8' : '#fbbf24'}
                        stroke="#0b1320"
                        strokeWidth="2"
                      />
                    </g>
                  );
                })}
              </svg>
            </div>

            {/* Recent Matches Breakdown Table */}
            <div className="space-y-1.5 max-h-52 overflow-y-auto game-scroll pr-1">
              {history
                .slice()
                .reverse()
                .map((m, revIdx) => {
                  const origIdx = history.length - 1 - revIdx;
                  return (
                    <div
                      key={m.id}
                      onMouseEnter={() => setHoveredIdx(origIdx)}
                      className={`flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg border text-xs transition-colors ${
                        m.victory
                          ? 'bg-emerald-500/10 border-emerald-400/35'
                          : 'bg-slate-900/75 border-white/10'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <span
                          className={`font-mono-num font-bold px-2 py-0.5 rounded ${
                            m.victory
                              ? 'bg-amber-400 text-slate-950'
                              : 'bg-slate-800 text-slate-200'
                          }`}
                        >
                          {m.victory ? 'BOOYAH!' : `#${m.placement}/${m.totalPlayers}`}
                        </span>
                        <span className="text-slate-300 font-mono-num">
                          {formatDuration(m.survivalSeconds)}
                        </span>
                        <span className="text-slate-400 hidden sm:inline">
                          · {m.squadSize > 1 ? `Esquadrão (${m.squadSize})` : 'Solo'}
                        </span>
                      </div>

                      <div className="flex items-center gap-4 font-mono-num">
                        <span className="text-white font-semibold">{m.kills} abates</span>
                        <span className="text-slate-400 hidden sm:inline">{m.headshots} HS</span>
                        <span className="text-slate-400 hidden sm:inline">{m.damageDealt} dano</span>
                        <span className="text-sky-300">K/D {m.kdAtMatch.toFixed(2)}</span>
                        <span className="text-amber-300">Vit {m.winRateAtMatch.toFixed(1)}%</span>
                      </div>
                    </div>
                  );
                })}
            </div>
          </div>
        )}
      </div>

      {/* Weekly Missions Progress */}
      <div className="bg-slate-950/75 border border-white/10 rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-sm font-bold text-white flex items-center gap-2">
              <Calendar className="w-4 h-4 text-sky-400" />
              Progresso de Missões Semanais
            </h4>
            <p className="text-xs text-slate-400">
              Semana {weekly.weekKey} · Recompensas creditadas automaticamente ao concluir
            </p>
          </div>
          <span className="font-mono-num text-xs font-bold text-sky-300 bg-sky-500/15 border border-sky-400/30 px-2.5 py-1 rounded">
            {weeklyCompletedCount}/{WEEKLY_MISSIONS.length} Concluídas
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {WEEKLY_MISSIONS.map((mission) => {
            const cur = Math.min(mission.target, weekly[mission.metric] || 0);
            const pct = Math.min(100, (cur / mission.target) * 100);
            const done = cur >= mission.target || weekly.claimed[mission.index];
            return (
              <div
                key={mission.index}
                className={`rounded-lg border p-3.5 space-y-2 ${
                  done
                    ? 'bg-emerald-500/10 border-emerald-400/40'
                    : 'bg-slate-900/75 border-white/10'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold text-white flex items-center gap-1.5">
                      <Award className={`w-3.5 h-3.5 ${done ? 'text-emerald-400' : 'text-amber-400'}`} />
                      <span>{mission.title}</span>
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5">{mission.description}</div>
                  </div>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded whitespace-nowrap shrink-0 ${
                      done
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    {done ? 'Concluída' : 'Ativa'}
                  </span>
                </div>

                <div className="h-2 rounded-full bg-slate-950 overflow-hidden">
                  <div
                    className={`h-full transition-all duration-300 ${done ? 'bg-emerald-400' : 'bg-sky-400'}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>

                <div className="flex items-center justify-between text-[11px] font-mono-num">
                  <span className="text-slate-300">
                    {cur} / {mission.target}
                  </span>
                  <span className="text-amber-300 font-semibold">{mission.rewardLabel}</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
