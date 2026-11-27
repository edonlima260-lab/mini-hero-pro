import React, { useState } from 'react';
import { Coins, Diamond, Home, RotateCcw, Shield, Skull, ThumbsUp, Trophy } from 'lucide-react';
import { CLASH_2V2_PLAYERS, CLASH_MATCH_PLAYERS, resolveRankTier } from '../game/constants';
import {
  CLASSIC_MODE_EMBLEM_URL,
  HUD_TACTICAL_CREST_URL,
  getRankEmblemImage,
} from '../game/rankAssets';
import { MatchSummary } from '../game/types';

interface MatchSummaryModalProps {
  summary: MatchSummary;
  hasElitePass?: boolean;
  killerLiked?: boolean;
  onGiveKillerLike?: (killerId: string, killerNick: string, killerIsReal: boolean) => void;
  onPlayAgain: () => void;
  onReturnLobby: () => void;
}

export const MatchSummaryModal: React.FC<MatchSummaryModalProps> = ({
  summary,
  hasElitePass = false,
  killerLiked = false,
  onGiveKillerLike,
  onPlayAgain,
  onReturnLobby,
}) => {
  const [emblemBroken, setEmblemBroken] = useState(false);

  const mins = Math.floor(summary.survivalSeconds / 60);
  const secs = String(summary.survivalSeconds % 60).padStart(2, '0');
  const isClash2v2 = summary.totalPlayers === CLASH_2V2_PLAYERS;
  const isClash = isClash2v2 || summary.totalPlayers === CLASH_MATCH_PLAYERS;
  const squadLabel = isClash2v2
    ? 'Bermuda 2v2'
    : isClash
      ? 'Squad 4v4'
      : summary.squadSize <= 1
        ? 'Solo'
        : summary.squadSize === 2
          ? 'Duo'
          : summary.squadSize === 3
            ? 'Trio'
            : 'Esquadrão';
  const isRanked = summary.matchMode === 'ranked';
  const rankInfo = resolveRankTier(summary.newRankedPoints);
  const emblemSrc = isRanked
    ? getRankEmblemImage(rankInfo.badgeTier)
    : CLASSIC_MODE_EMBLEM_URL || HUD_TACTICAL_CREST_URL;

  return (
    <div className="fixed inset-0 z-40 bg-black/80 flex items-center justify-center p-4">
      <div className="w-full max-w-lg bg-[#0b1320] border border-white/15 rounded-2xl p-6 sm:p-7 space-y-5 shadow-2xl">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            {!emblemBroken ? (
              <img
                src={emblemSrc}
                alt={isRanked ? rankInfo.fullLabel : 'Modo Clássico'}
                referrerPolicy="no-referrer"
                onError={() => setEmblemBroken(true)}
                className="w-12 h-12 rounded-lg object-cover border border-amber-400/50 shrink-0"
              />
            ) : (
              <div className="w-12 h-12 rounded-lg bg-slate-900 border border-amber-400/40 flex items-center justify-center shrink-0">
                <Shield className="w-6 h-6 text-amber-400" />
              </div>
            )}
            <div>
              <div className="text-xs font-mono-num font-bold text-slate-400">
                {isRanked ? 'RANKEADA' : 'CLÁSSICA'} · {squadLabel} · #{summary.placement} de {summary.totalPlayers}
              </div>
              <h2
                className={`font-display text-3xl sm:text-4xl font-bold tracking-wide mt-0.5 flex items-center gap-3 ${
                  summary.victory ? 'text-amber-400' : 'text-rose-400'
                }`}
              >
                {summary.victory ? <Trophy className="w-8 h-8" /> : <Skull className="w-8 h-8" />}
                {summary.victory ? 'BOOYAH!' : 'ELIMINADO'}
              </h2>
            </div>
          </div>
          <div className="text-right font-mono-num shrink-0">
            <div className="text-xs text-slate-400">Tempo Vivo</div>
            <div className="text-xl font-bold text-white">
              {mins}:{secs}
            </div>
          </div>
        </div>

        {isRanked && (
          <div className="bg-slate-950/85 border border-amber-400/35 rounded-xl p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Patente Atualizada
                </div>
                <div className="font-display text-lg font-bold" style={{ color: rankInfo.color }}>
                  {rankInfo.fullLabel} · {summary.newRankedPoints} RP
                </div>
              </div>
              <div
                className={`px-3 py-1 rounded-md font-mono-num text-sm font-bold border ${
                  summary.rpDelta >= 0
                    ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
                    : 'bg-rose-500/20 border-rose-400/50 text-rose-300'
                }`}
              >
                {summary.rpDelta >= 0 ? `+${summary.rpDelta} RP` : `${summary.rpDelta} RP`}
              </div>
            </div>
            <div className="h-2 rounded-full bg-slate-900 overflow-hidden">
              <div
                className="h-full transition-all duration-300"
                style={{ width: `${rankInfo.progressPct}%`, backgroundColor: rankInfo.color }}
              />
            </div>
          </div>
        )}

        <div className="grid grid-cols-3 gap-3">
          <div className="bg-slate-950/80 border border-white/10 rounded-lg p-3.5 text-center">
            <div className="text-xs text-slate-400">Abates</div>
            <div className="font-mono-num text-2xl font-bold text-white mt-0.5">{summary.kills}</div>
          </div>
          <div className="bg-slate-950/80 border border-white/10 rounded-lg p-3.5 text-center">
            <div className="text-xs text-slate-400">Na Cabeça</div>
            <div className="font-mono-num text-2xl font-bold text-amber-300 mt-0.5">{summary.headshots}</div>
          </div>
          <div className="bg-slate-950/80 border border-white/10 rounded-lg p-3.5 text-center">
            <div className="text-xs text-slate-400">Dano Total</div>
            <div className="font-mono-num text-2xl font-bold text-sky-300 mt-0.5">{summary.damageDealt}</div>
          </div>
        </div>

        {!summary.victory && summary.killerNick && (
          <div className="bg-slate-950/85 border border-red-500/35 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                Abatido Por
              </div>
              <div className="flex items-center gap-2 text-sm font-bold truncate">
                <span className={summary.killerElitePass ? 'elite-pass-name' : 'text-white'}>
                  {summary.killerNick}
                </span>
                {summary.killerHero && (
                  <span className="text-xs font-normal text-amber-300">· {summary.killerHero}</span>
                )}
              </div>
            </div>
            {onGiveKillerLike && summary.killerId && (
              <button
                type="button"
                disabled={killerLiked}
                onClick={() =>
                  onGiveKillerLike(
                    summary.killerId!,
                    summary.killerNick!,
                    Boolean(summary.killerIsReal),
                  )
                }
                className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                  killerLiked
                    ? 'bg-emerald-500/20 border border-emerald-400/50 text-emerald-300 cursor-default'
                    : 'bg-rose-600 hover:bg-rose-500 text-white border border-amber-300/50'
                }`}
              >
                <ThumbsUp className="w-3.5 h-3.5" />
                <span>{killerLiked ? 'Like Enviado 👍' : 'Dar Like 👍'}</span>
              </button>
            )}
          </div>
        )}

        <div className="bg-slate-950/70 border border-white/10 rounded-lg p-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-slate-300">Recompensas da Partida</span>
            {hasElitePass && (
              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-red-600/25 border border-red-400/40 elite-pass-name">
                Passe Tático Elite
              </span>
            )}
          </div>
          <div className="flex items-center gap-3 sm:gap-4 font-mono-num text-sm font-bold">
            <span className="flex items-center gap-1 text-amber-300">
              <Coins className="w-4 h-4" /> +{summary.coinsEarned}
            </span>
            {summary.diamondsEarned > 0 && (
              <span className="flex items-center gap-1 text-sky-300">
                <Diamond className="w-4 h-4" /> +{summary.diamondsEarned}
              </span>
            )}
            <span className="text-emerald-300">+{summary.xpEarned} XP</span>
            {(summary.likesReceived ?? 0) > 0 && (
              <span className="flex items-center gap-1 text-rose-300">
                <ThumbsUp className="w-4 h-4" /> +{summary.likesReceived}
              </span>
            )}
          </div>
        </div>

        <div className="flex gap-3">
          <button
            onClick={onPlayAgain}
            className="flex-1 py-3 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-bold text-base tracking-wide flex items-center justify-center gap-2 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" /> Jogar de Novo
          </button>
          <button
            onClick={onReturnLobby}
            className="px-5 py-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
          >
            <Home className="w-4 h-4" /> Lobby
          </button>
        </div>
      </div>
    </div>
  );
};
