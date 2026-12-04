import React, { useMemo, useState } from 'react';
import { Crown, Flame, Medal, Skull, Trophy, Users, X } from 'lucide-react';
import { useFirebase } from '../contexts/FirebaseContext';
import { resolveRankTier } from '../game/constants';
import { getRankEmblemImage } from '../game/rankAssets';
import type { OnlinePlayerSummary } from '../game/types';

type LeaderboardSortKey = 'rp' | 'wins' | 'kills';

interface UnifiedRankRow {
  id: string;
  nick: string;
  level: number;
  rankedPoints: number;
  wins: number;
  kills: number;
  matches: number;
  isMe: boolean;
  isOnline: boolean;
  verified?: boolean;
}

interface LobbyLeaderboardModalProps {
  localPlayerId: string;
  localNick: string;
  localLevel: number;
  localRp: number;
  localWins: number;
  localKills: number;
  localMatches: number;
  localVerified?: boolean;
  onlinePlayers: OnlinePlayerSummary[];
  onOpenCloudLogin: () => void;
  onClose: () => void;
  onUiClick: () => void;
}

export const LobbyLeaderboardModal: React.FC<LobbyLeaderboardModalProps> = ({
  localPlayerId,
  localNick,
  localLevel,
  localRp,
  localWins,
  localKills,
  localMatches,
  localVerified,
  onlinePlayers,
  onOpenCloudLogin,
  onClose,
  onUiClick,
}) => {
  const { user, leaderboard } = useFirebase();
  const [sortBy, setSortBy] = useState<LeaderboardSortKey>('rp');

  const rows = useMemo<UnifiedRankRow[]>(() => {
    const byId = new Map<string, UnifiedRankRow>();

    // 1. Live Firestore cloud leaderboard entries
    for (const entry of leaderboard) {
      const id = entry.playerId || entry.uid;
      if (!id) continue;
      byId.set(id, {
        id,
        nick: entry.nick || 'Operador',
        level: Math.max(1, entry.level || 1),
        rankedPoints: Math.max(0, entry.rankedPoints || 0),
        wins: Math.max(0, entry.wins || 0),
        kills: Math.max(0, entry.kills || 0),
        matches: Math.max(entry.wins || 0, Math.ceil((entry.kills || 0) / 3)),
        isMe: id === localPlayerId || (Boolean(user?.uid) && entry.uid === user?.uid),
        isOnline: onlinePlayers.some((op) => op.playerId === id),
        verified: false,
      });
    }

    // 2. Include live online players not yet in cloud leaderboard
    for (const op of onlinePlayers) {
      if (!op.playerId || byId.has(op.playerId)) continue;
      byId.set(op.playerId, {
        id: op.playerId,
        nick: op.nick || 'Operador',
        level: Math.max(1, op.level || 1),
        rankedPoints: Math.max(300, op.level * 95),
        wins: Math.max(0, Math.floor(op.level / 2)),
        kills: Math.max(0, op.level * 4),
        matches: Math.max(1, op.level * 2),
        isMe: op.playerId === localPlayerId,
        isOnline: true,
        verified: Boolean(op.look?.verified),
      });
    }

    // 3. Ensure current local player is always accurately reflected with up-to-date live stats
    const existingMe = Array.from(byId.values()).find((r) => r.isMe);
    const myKey = existingMe?.id || localPlayerId;
    byId.set(myKey, {
      id: myKey,
      nick: localNick || 'Operador',
      level: Math.max(1, localLevel),
      rankedPoints: Math.max(0, localRp),
      wins: Math.max(0, localWins),
      kills: Math.max(0, localKills),
      matches: Math.max(0, localMatches),
      isMe: true,
      isOnline: true,
      verified: Boolean(localVerified),
    });

    const list = Array.from(byId.values());
    list.sort((a, b) => {
      if (sortBy === 'wins') {
        return b.wins - a.wins || b.rankedPoints - a.rankedPoints || b.kills - a.kills;
      }
      if (sortBy === 'kills') {
        return b.kills - a.kills || b.rankedPoints - a.rankedPoints || b.wins - a.wins;
      }
      return b.rankedPoints - a.rankedPoints || b.wins - a.wins || b.kills - a.kills;
    });
    return list;
  }, [
    leaderboard,
    onlinePlayers,
    localPlayerId,
    localNick,
    localLevel,
    localRp,
    localWins,
    localKills,
    localMatches,
    localVerified,
    user?.uid,
    sortBy,
  ]);

  const myIndex = rows.findIndex((r) => r.isMe);
  const myRow = myIndex >= 0 ? rows[myIndex] : null;
  const myRankTier = resolveRankTier(localRp);

  return (
    <div className="fixed inset-0 z-[110] bg-slate-950/90 flex items-center justify-center p-3 sm:p-5 pointer-events-auto">
      <div className="w-full max-w-3xl rounded-2xl bg-[#0b1322] border border-amber-400/40 shadow-[0_24px_80px_rgba(0,0,0,0.85)] overflow-hidden text-slate-100 flex flex-col max-h-[90dvh]">
        {/* Header */}
        <header className="px-5 py-4 bg-[#101b30] border-b border-white/10 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-amber-400/18 border border-amber-300/45 flex items-center justify-center text-amber-300 shrink-0">
              <Trophy className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-base sm:text-lg font-black text-white truncate">
                Placar Global de Líderes
              </h2>
              <div className="text-xs text-slate-400 flex items-center gap-2 font-mono-num">
                <span>{rows.length} jogadores classificados</span>
                <span aria-hidden="true">·</span>
                <span>{user ? 'Sincronizado na Nuvem' : 'Modo Local + Online'}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Interactive Sort Tabs */}
            <div className="flex items-center gap-1 p-1 rounded-lg bg-[#080e1a] border border-white/10">
              {(
                [
                  { id: 'rp', label: 'Patente', icon: Crown },
                  { id: 'wins', label: 'Vitórias', icon: Flame },
                  { id: 'kills', label: 'Abates', icon: Skull },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const active = sortBy === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      onUiClick();
                      setSortBy(tab.id);
                    }}
                    className={`px-2.5 py-1.5 rounded-md text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
                      active
                        ? 'bg-amber-400 text-slate-950'
                        : 'text-slate-300 hover:text-white hover:bg-white/5'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => {
                onUiClick();
                onClose();
              }}
              className="w-9 h-9 rounded-lg bg-white/5 hover:bg-white/15 flex items-center justify-center text-slate-300 hover:text-white cursor-pointer transition-colors shrink-0"
              aria-label="Fechar Placar Global"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Cloud sync invite banner if guest */}
        {!user && (
          <div className="px-5 py-2.5 bg-sky-950/50 border-b border-sky-400/25 flex flex-wrap items-center justify-between gap-2 text-xs text-sky-200 shrink-0">
            <span>Entre com sua conta Google para publicar sua pontuação no Ranking Mundial em tempo real.</span>
            <button
              type="button"
              onClick={() => {
                onUiClick();
                onClose();
                onOpenCloudLogin();
              }}
              className="px-3 py-1 rounded-md bg-sky-400 hover:bg-sky-300 text-slate-950 font-bold text-xs cursor-pointer transition-colors whitespace-nowrap"
            >
              Conectar Conta
            </button>
          </div>
        )}

        {/* Leaderboard Table */}
        <div className="flex-1 overflow-y-auto game-scroll p-4 sm:p-5 space-y-2">
          <div className="grid grid-cols-[44px_1fr_110px_70px_70px] sm:grid-cols-[52px_1fr_140px_84px_84px] items-center px-3 py-1.5 text-[11px] font-bold text-slate-400 border-b border-white/10">
            <span>#</span>
            <span>Jogador</span>
            <span>Patente</span>
            <span className="text-right">Vitórias</span>
            <span className="text-right">Abates</span>
          </div>

          {rows.slice(0, 50).map((row, index) => {
            const rankNum = index + 1;
            const tier = resolveRankTier(row.rankedPoints);
            const emblem = getRankEmblemImage(tier.badgeTier);
            const isTop3 = rankNum <= 3;
            return (
              <div
                key={row.id}
                className={`grid grid-cols-[44px_1fr_110px_70px_70px] sm:grid-cols-[52px_1fr_140px_84px_84px] items-center px-3 py-2.5 rounded-xl border transition-colors ${
                  row.isMe
                    ? 'bg-amber-500/15 border-amber-400/70'
                    : isTop3
                      ? 'bg-[#111c32] border-amber-400/25'
                      : 'bg-[#0e1627] border-white/8'
                }`}
              >
                <div className="font-mono-num font-black text-sm flex items-center gap-1">
                  {rankNum === 1 ? (
                    <Crown className="w-4 h-4 text-amber-300" />
                  ) : rankNum === 2 ? (
                    <Medal className="w-4 h-4 text-slate-300" />
                  ) : rankNum === 3 ? (
                    <Medal className="w-4 h-4 text-amber-600" />
                  ) : null}
                  <span
                    className={
                      rankNum === 1
                        ? 'text-amber-300'
                        : rankNum === 2
                          ? 'text-slate-200'
                          : rankNum === 3
                            ? 'text-amber-500'
                            : 'text-slate-400'
                    }
                  >
                    {rankNum}
                  </span>
                </div>

                <div className="min-w-0 pr-2">
                  <div className="flex items-center gap-1.5">
                    <span className={`font-display text-xs sm:text-sm font-extrabold truncate ${row.isMe ? 'text-amber-200' : 'text-white'}`}>
                      {row.nick}
                    </span>
                    {row.isMe && (
                      <span className="text-[10px] font-bold text-amber-300 shrink-0">(Você)</span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-400 font-mono-num">
                    Nível {row.level} · {row.isOnline ? 'Online' : `${row.matches} partidas`}
                  </div>
                </div>

                <div className="flex items-center gap-2 min-w-0">
                  <img
                    src={emblem}
                    alt={tier.fullLabel}
                    referrerPolicy="no-referrer"
                    className="w-6 h-6 object-contain shrink-0"
                  />
                  <div className="min-w-0 leading-tight">
                    <div className="text-[11px] font-bold truncate" style={{ color: tier.color }}>
                      {tier.fullLabel}
                    </div>
                    <div className="text-[11px] font-mono-num font-bold text-slate-200">
                      {row.rankedPoints} RP
                    </div>
                  </div>
                </div>

                <div className="text-right font-mono-num text-xs sm:text-sm font-bold text-emerald-300">
                  {row.wins}
                </div>
                <div className="text-right font-mono-num text-xs sm:text-sm font-bold text-rose-300">
                  {row.kills}
                </div>
              </div>
            );
          })}
        </div>

        {/* Pinned Local Player Summary Bar */}
        {myRow && (
          <footer className="px-5 py-3 bg-[#0e1728] border-t border-white/10 flex flex-wrap items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2.5 text-xs">
              <Users className="w-4 h-4 text-amber-300 shrink-0" />
              <span className="text-slate-300">
                Sua posição atual:{' '}
                <strong className="font-mono-num text-amber-300">#{myIndex + 1}</strong>
              </span>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span className="font-bold" style={{ color: myRankTier.color }}>
                {myRankTier.fullLabel} ({localRp} RP)
              </span>
            </div>
            <div className="font-mono-num text-xs text-slate-300">
              {localWins} vitórias · {localKills} abates
            </div>
          </footer>
        )}
      </div>
    </div>
  );
};
