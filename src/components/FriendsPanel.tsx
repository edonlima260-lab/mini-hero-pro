import React, { useMemo, useState } from 'react';
import { Check, Copy, Crown, Search, ThumbsUp, Trash2, UserPlus, Users, Wifi, X } from 'lucide-react';
import { getFormatDisplayLabel, getMapMeta, isClashFormat, isClashMapId, normalizeMapId, resolveFriendLook, resolveLookSummary } from '../game/constants';
import { FriendItem, FriendStatus, GameFormat, IncomingFriendRequest, IncomingSquadInvite, MapId, OnlinePlayerSummary } from '../game/types';
import { BannerPlate } from './BannerPlate';
import { VerifiedVBadge } from './VerifiedVBadge';
import { CharacterAvatarSvg } from './WeaponIcons';

interface FriendsPanelProps {
  friends: FriendItem[];
  onlinePlayers: OnlinePlayerSummary[];
  incomingFriendReqs?: IncomingFriendRequest[];
  incomingSquadInvites?: IncomingSquadInvite[];
  localPlayerId: string;
  squadLeaderId?: string | null;
  activeGameFormat?: GameFormat;
  activeMapId?: MapId;
  mpConnected: boolean;
  squadIds: string[];
  pendingInviteIds: string[];
  playerNick: string;
  playerVerified?: boolean;
  hasElitePass?: boolean;
  likedIds?: string[];
  shareInviteUrl?: string;
  onCopyInviteLink?: () => void;
  onClose: () => void;
  onAddFriend: (nickOrId: string) => Promise<{ ok: boolean; message: string }> | { ok: boolean; message: string };
  onAddOnlinePlayer: (player: OnlinePlayerSummary) => void;
  onRespondFriendRequest?: (fromPlayerId: string, accept: boolean) => void;
  onRespondSquadInvite?: (inv: IncomingSquadInvite, accept: boolean) => void;
  onRemoveFriend: (id: string) => void;
  onInviteFriend: (id: string) => void;
  onInviteOnlinePlayer: (player: OnlinePlayerSummary) => void;
  onCancelInvite: (id: string) => void;
  onKickSquadMember: (id: string) => void;
  onGiveLike?: (targetId: string, targetNick: string, isReal: boolean) => void;
  onUiClick: () => void;
}

const STATUS_META: Record<FriendStatus, { label: string; dotClass: string; textClass: string }> = {
  online: { label: 'Online', dotClass: 'bg-emerald-400', textClass: 'text-emerald-300' },
  ingame: { label: 'Em partida', dotClass: 'bg-amber-400', textClass: 'text-amber-300' },
  offline: { label: 'Offline', dotClass: 'bg-slate-500', textClass: 'text-slate-400' },
};

const STATUS_ORDER: Record<FriendStatus, number> = {
  online: 0,
  ingame: 1,
  offline: 2,
};

export const FriendsPanel: React.FC<FriendsPanelProps> = ({
  friends,
  onlinePlayers,
  incomingFriendReqs = [],
  incomingSquadInvites = [],
  localPlayerId,
  squadLeaderId,
  activeGameFormat = 'br',
  activeMapId = 'bermuda',
  mpConnected,
  squadIds,
  pendingInviteIds,
  playerNick,
  playerVerified = false,
  hasElitePass = false,
  likedIds = [],
  shareInviteUrl,
  onCopyInviteLink,
  onClose,
  onAddFriend,
  onAddOnlinePlayer,
  onRespondFriendRequest,
  onRespondSquadInvite,
  onRemoveFriend,
  onInviteFriend,
  onInviteOnlinePlayer,
  onCancelInvite,
  onKickSquadMember,
  onGiveLike,
  onUiClick,
}) => {
  const [filter, setFilter] = useState<'all' | 'online' | 'offline'>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [newNick, setNewNick] = useState('');
  const [adding, setAdding] = useState(false);
  const [copiedId, setCopiedId] = useState(false);
  const [copiedShareLink, setCopiedShareLink] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; message: string } | null>(null);

  const otherOnlinePlayers = useMemo(
    () => onlinePlayers.filter((p) => p.playerId !== localPlayerId),
    [onlinePlayers, localPlayerId],
  );

  const onlineCount = useMemo(
    () => friends.filter((f) => f.status === 'online').length,
    [friends],
  );

  const squadFriends = useMemo(
    () => squadIds.map((id) => friends.find((f) => f.id === id || f.playerId === id)).filter(Boolean) as FriendItem[],
    [friends, squadIds],
  );

  const visibleFriends = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return friends
      .filter((f) => {
        if (filter === 'online' && f.status === 'offline') return false;
        if (filter === 'offline' && f.status !== 'offline') return false;
        if (
          q &&
          !f.nick.toLowerCase().includes(q) &&
          !(f.playerId || '').toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        const inA = squadIds.includes(a.id) || (a.playerId && squadIds.includes(a.playerId)) ? -1 : 0;
        const inB = squadIds.includes(b.id) || (b.playerId && squadIds.includes(b.playerId)) ? -1 : 0;
        if (inA !== inB) return inA - inB;
        const realA = a.isReal ? -1 : 0;
        const realB = b.isReal ? -1 : 0;
        if (realA !== realB) return realA - realB;
        return STATUS_ORDER[a.status] - STATUS_ORDER[b.status];
      });
  }, [friends, filter, searchTerm, squadIds]);

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (adding) return;
    onUiClick();
    setAdding(true);
    try {
      const res = await onAddFriend(newNick);
      setFeedback(res);
      if (res.ok) setNewNick('');
      window.setTimeout(() => setFeedback((cur) => (cur?.message === res.message ? null : cur)), 3800);
    } finally {
      setAdding(false);
    }
  };

  const handleCopyId = () => {
    onUiClick();
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(localPlayerId).catch(() => {});
    }
    setCopiedId(true);
    window.setTimeout(() => setCopiedId(false), 1800);
  };

  const squadFull = squadIds.length >= 3;

  return (
    <div className="fixed inset-0 z-30 bg-black/75 flex items-center justify-center p-4 pointer-events-auto">
      <div className="w-full max-w-2xl max-h-[calc(100vh-72px)] bg-[#0b1320] border border-white/15 rounded-xl flex flex-col overflow-hidden shadow-2xl">
        {/* Header + Player ID */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <Users className="w-5 h-5 text-sky-400" />
            <h2 className="font-display text-lg font-bold text-white tracking-wide">
              Amigos & Jogadores Reais
            </h2>
            <span className="text-xs font-mono-num font-semibold text-emerald-300 bg-emerald-500/15 border border-emerald-400/30 px-2 py-0.5 rounded whitespace-nowrap">
              {onlineCount} amigos on
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopyId}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-slate-900 border border-sky-400/35 hover:border-sky-400 text-xs font-mono-num font-bold text-sky-200 cursor-pointer whitespace-nowrap"
              title="Copiar seu ID para compartilhar com amigos"
            >
              <span>Seu ID: {localPlayerId}</span>
              {copiedId ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5 text-sky-300" />}
            </button>
            <button
              onClick={() => {
                onUiClick();
                onClose();
              }}
              className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              aria-label="Fechar lista de amigos"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Squad Summary Strip */}
        <div className="px-5 py-3 bg-slate-950/70 border-b border-white/10">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400 font-semibold mb-2">
            <span>
              Esquadrão Atual ·{' '}
              <strong className={isClashFormat(activeGameFormat) || isClashMapId(activeMapId) ? 'text-cyan-300' : 'text-amber-300'}>
                {getFormatDisplayLabel(activeGameFormat)} · {getMapMeta(activeMapId).name}
              </strong>
            </span>
            <span className="font-mono-num text-sky-300">{1 + squadFriends.length} / 4 jogadores</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-amber-400/10 border border-amber-400/40">
              <span className="w-2 h-2 rounded-full bg-amber-400 shrink-0" />
              {playerVerified && <VerifiedVBadge size="xs" />}
              <span className={`text-xs font-bold truncate ${hasElitePass ? 'elite-pass-name' : 'text-white'}`}>
                {playerNick}
              </span>
              <span className="text-[10px] text-amber-300 ml-auto shrink-0 inline-flex items-center gap-0.5">
                {(!squadLeaderId || squadLeaderId === localPlayerId) && <Crown className="w-3 h-3" />}
                {!squadLeaderId || squadLeaderId === localPlayerId ? 'Líder' : 'Você'}
              </span>
            </div>
            {[0, 1, 2].map((slotIdx) => {
              const member = squadFriends[slotIdx];
              if (!member) {
                return (
                  <div
                    key={slotIdx}
                    className="flex items-center justify-center px-2.5 py-1.5 rounded-md bg-slate-900/60 border border-dashed border-white/15 text-[11px] text-slate-500"
                  >
                    Vaga livre
                  </div>
                );
              }
              const isLeader = Boolean(squadLeaderId && (member.playerId === squadLeaderId || member.id === squadLeaderId));
              return (
                <div
                  key={member.id}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-sky-500/15 border border-sky-400/40"
                >
                  <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
                  {member.verified && <VerifiedVBadge size="xs" />}
                  <span
                    className={`text-xs font-semibold truncate ${
                      member.hasElitePass ? 'elite-pass-name font-bold' : 'text-white'
                    }`}
                  >
                    {member.nick}
                  </span>
                  {isLeader && <Crown className="w-3 h-3 text-amber-300 shrink-0" />}
                  <button
                    onClick={() => {
                      onUiClick();
                      onKickSquadMember(member.playerId || member.id);
                    }}
                    title="Remover do esquadrão"
                    className="ml-auto p-0.5 text-slate-300 hover:text-rose-300 cursor-pointer shrink-0"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
          </div>

          {shareInviteUrl && (
            <div className="mt-3 pt-2.5 border-t border-white/10 flex flex-col sm:flex-row sm:items-center gap-2">
              <div className="flex-1 min-w-0">
                <div className="text-[11px] font-semibold text-emerald-300 mb-1">
                  Link Público Online (envie para qualquer pessoa jogar e cair no mapa)
                </div>
                <input
                  type="text"
                  readOnly
                  value={shareInviteUrl}
                  onFocus={(e) => e.currentTarget.select()}
                  className="w-full px-2.5 py-1.5 rounded bg-slate-900 border border-emerald-400/30 text-[11px] font-mono-num text-slate-200 focus:outline-none"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  onUiClick();
                  if (onCopyInviteLink) {
                    onCopyInviteLink();
                  } else if (navigator.clipboard?.writeText) {
                    void navigator.clipboard.writeText(shareInviteUrl).catch(() => {});
                  }
                  setCopiedShareLink(true);
                  window.setTimeout(() => setCopiedShareLink(false), 1800);
                }}
                className="px-3.5 py-2 rounded-md bg-emerald-400 hover:bg-emerald-300 text-slate-950 text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer sm:mt-4"
              >
                {copiedShareLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedShareLink ? 'Link Copiado!' : 'Copiar Link'}</span>
              </button>
            </div>
          )}
        </div>

        {/* Add Real Player by Nick, ID or Invite Link + Search/Filter */}
        <div className="px-5 py-3 border-b border-white/10 space-y-2.5 bg-[#0e1726]">
          <form onSubmit={handleAddSubmit} className="flex items-center gap-2">
            <div className="relative flex-1 min-w-0">
              <UserPlus className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                maxLength={240}
                value={newNick}
                onChange={(e) => setNewNick(e.target.value)}
                placeholder="Nick, ID (MHP-XXXX) ou cole o link de convite..."
                className="w-full pl-9 pr-3 py-2 rounded-md bg-slate-950 border border-white/15 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
              />
            </div>
            <button
              type="submit"
              disabled={!newNick.trim() || adding}
              className="px-4 py-2 rounded-md bg-amber-400 hover:bg-amber-300 disabled:opacity-45 disabled:hover:bg-amber-400 text-slate-950 text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
            >
              {adding ? 'Adicionando…' : 'Adicionar'}
            </button>
          </form>

          {feedback && (
            <div
              className={`text-xs font-semibold rounded px-3 py-1.5 border ${
                feedback.ok
                  ? 'text-emerald-200 bg-emerald-500/15 border-emerald-400/35'
                  : 'text-amber-300 bg-amber-500/15 border-amber-400/30'
              }`}
            >
              {feedback.message}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              {(
                [
                  { id: 'all', label: `Todos (${friends.length})` },
                  { id: 'online', label: `Disponíveis (${friends.filter((f) => f.status !== 'offline').length})` },
                  { id: 'offline', label: `Offline (${friends.filter((f) => f.status === 'offline').length})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => {
                    onUiClick();
                    setFilter(tab.id);
                  }}
                  className={`px-2.5 py-1 rounded text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                    filter === tab.id
                      ? 'bg-sky-400 text-slate-950'
                      : 'bg-slate-900 text-slate-300 hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-48">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Filtrar amigos..."
                className="w-full pl-8 pr-2.5 py-1 rounded bg-slate-950 border border-white/10 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
              />
            </div>
          </div>
        </div>

        {/* Scrollable Content: Incoming Requests + Real Online Players + Friends List */}
        <div className="p-4 overflow-y-auto game-scroll space-y-4 flex-1">
          {(incomingFriendReqs.length > 0 || incomingSquadInvites.length > 0) && (
            <div className="space-y-2">
              <div className="text-xs font-bold uppercase tracking-wider text-amber-300">
                Pedidos &amp; Convites Recebidos ({incomingFriendReqs.length + incomingSquadInvites.length})
              </div>
              {incomingFriendReqs.map((req) => (
                <div
                  key={req.fromPlayerId}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-2.5 rounded-lg border border-emerald-400/45 bg-emerald-950/25"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-emerald-300 flex items-center gap-1.5 flex-wrap">
                      <span>Pedido de Amizade ·</span>
                      {req.fromLook.verified && <VerifiedVBadge size="xs" />}
                      <span className={req.fromLook.hasElitePass ? 'elite-pass-name' : 'text-white'}>
                        {req.fromNick}
                      </span>
                    </div>
                    <div className="text-[11px] font-mono-num text-slate-300">
                      ID {req.fromPlayerId} · Nv. {req.fromLevel}
                    </div>
                  </div>
                  {onRespondFriendRequest && (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          onUiClick();
                          onRespondFriendRequest(req.fromPlayerId, true);
                        }}
                        className="px-3 py-1.5 rounded-md bg-emerald-400 hover:bg-emerald-300 text-slate-950 text-xs font-bold whitespace-nowrap cursor-pointer"
                      >
                        Aceitar
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onUiClick();
                          onRespondFriendRequest(req.fromPlayerId, false);
                        }}
                        className="px-3 py-1.5 rounded-md bg-slate-800 hover:bg-slate-700 border border-white/15 text-xs font-semibold text-slate-200 whitespace-nowrap cursor-pointer"
                      >
                        Recusar
                      </button>
                    </div>
                  )}
                </div>
              ))}

              {incomingSquadInvites.map((inv) => (
                <div
                  key={`${inv.squadId}-${inv.fromPlayerId}`}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-2.5 rounded-lg border border-sky-400/45 bg-sky-950/25"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-sky-300 flex items-center gap-1.5 flex-wrap">
                      <span>Convite de Esquadrão ·</span>
                      {inv.fromLook.verified && <VerifiedVBadge size="xs" />}
                      <span className={inv.fromLook.hasElitePass ? 'elite-pass-name' : 'text-white'}>
                        {inv.fromNick}
                      </span>
                    </div>
                    <div className="text-[11px] font-mono-num text-slate-300">
                      ID {inv.fromPlayerId} · Nv. {inv.fromLevel}
                    </div>
                  </div>
                  {onRespondSquadInvite && (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          onUiClick();
                          onRespondSquadInvite(inv, true);
                        }}
                        className="px-3 py-1.5 rounded-md bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold whitespace-nowrap cursor-pointer"
                      >
                        Entrar no Squad
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onUiClick();
                          onRespondSquadInvite(inv, false);
                        }}
                        className="px-3 py-1.5 rounded-md bg-slate-800 hover:bg-slate-700 border border-white/15 text-xs font-semibold text-slate-200 whitespace-nowrap cursor-pointer"
                      >
                        Recusar
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Live Online Real Players Section */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-emerald-300">
              <span className="flex items-center gap-1.5">
                <Wifi className="w-3.5 h-3.5" />
                Jogadores Reais Online Agora ({otherOnlinePlayers.length})
              </span>
              <span className="text-[11px] font-normal normal-case text-slate-400">
                {mpConnected ? 'Servidor conectado' : 'Reconectando…'}
              </span>
            </div>

            {otherOnlinePlayers.length === 0 ? (
              <div className="px-3 py-3 rounded-lg bg-slate-950/60 border border-white/10 text-xs text-slate-400">
                Nenhum outro jogador conectado no momento. Você já pode adicionar amigos acima pelo Nick, ID{' '}
                <strong className="text-sky-300 font-mono-num">MHP-XXXX</strong> ou link de convite — eles serão sincronizados assim que entrarem!
              </div>
            ) : (
              <div className="space-y-2">
                {otherOnlinePlayers.map((op) => {
                  const alreadyFriend = friends.some(
                    (f) => f.playerId === op.playerId || f.id === op.playerId,
                  );
                  const inSquad = squadIds.includes(op.playerId);
                  const statusLabel =
                    op.status === 'ingame'
                      ? `Em partida · ${getMapMeta(normalizeMapId(op.mapId)).name}`
                      : op.status === 'matchmaking'
                        ? 'Buscando partida'
                        : 'Online no Lobby';
                  return (
                    <div
                      key={op.playerId}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-2.5 rounded-lg border border-emerald-400/35 bg-emerald-950/20"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <BannerPlate
                          bannerIndex={op.look.bn}
                          className="w-10 h-11 rounded-md border border-white/15 shrink-0"
                        >
                          <div className="w-full h-full flex items-center justify-center">
                            <CharacterAvatarSvg
                              look={resolveLookSummary(op.look)}
                              baseIndex={op.look.sel}
                              className="w-7 h-10"
                            />
                          </div>
                        </BannerPlate>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            {op.look.verified && <VerifiedVBadge size="xs" />}
                            <span
                              className={`text-sm font-bold truncate ${
                                op.look.hasElitePass ? 'elite-pass-name' : 'text-white'
                              }`}
                            >
                              {op.nick}
                            </span>
                            <span className="text-[10px] font-mono-num px-1.5 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 shrink-0">
                              {op.playerId}
                            </span>
                          </div>
                          <div className="text-xs text-emerald-300/90 truncate">
                            {statusLabel} · Nv. {op.level}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        {onGiveLike && (
                          <button
                            type="button"
                            disabled={likedIds.includes(op.playerId)}
                            onClick={() => {
                              onUiClick();
                              onGiveLike(op.playerId, op.nick, true);
                            }}
                            className={`px-2 py-1.5 rounded-md border text-xs font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                              likedIds.includes(op.playerId)
                                ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-300 cursor-default'
                                : 'bg-rose-600/25 hover:bg-rose-600/40 border-rose-400/45 text-rose-200'
                            }`}
                            title="Dar Like"
                          >
                            <ThumbsUp className="w-3.5 h-3.5" />
                            <span>{likedIds.includes(op.playerId) ? 'Curtiu' : 'Like'}</span>
                          </button>
                        )}
                        {alreadyFriend ? (
                          <span className="px-2.5 py-1.5 rounded-md bg-emerald-500/15 border border-emerald-400/35 text-xs font-semibold text-emerald-300 flex items-center gap-1 whitespace-nowrap">
                            <Check className="w-3.5 h-3.5" /> Adicionado
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              onUiClick();
                              onAddOnlinePlayer(op);
                            }}
                            className="px-2.5 py-1.5 rounded-md bg-slate-800 hover:bg-slate-700 border border-white/15 text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
                          >
                            + Amigo
                          </button>
                        )}
                        {inSquad ? (
                          <span className="px-2.5 py-1.5 rounded-md bg-sky-500/20 border border-sky-400/40 text-xs font-semibold text-sky-200 whitespace-nowrap">
                            No esquadrão
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={squadFull || op.status === 'ingame'}
                            onClick={() => {
                              onUiClick();
                              onInviteOnlinePlayer(op);
                            }}
                            className="px-3 py-1.5 rounded-md bg-amber-400 hover:bg-amber-300 disabled:opacity-45 text-slate-950 text-xs font-bold cursor-pointer whitespace-nowrap"
                          >
                            {activeGameFormat === 'clash1v1'
                              ? 'Chamar p/ X1'
                              : activeGameFormat === 'clash2v2'
                                ? 'Chamar p/ 2v2'
                                : isClashFormat(activeGameFormat) || isClashMapId(activeMapId)
                                  ? 'Chamar p/ 4v4'
                                  : 'Chamar p/ Squad'}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Saved Friends List */}
          <div className="space-y-2">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Sua Lista de Amigos ({visibleFriends.length})
            </div>

            {visibleFriends.length === 0 ? (
              <div className="text-center py-6 text-xs text-slate-400">
                Nenhum amigo encontrado com esse filtro.
              </div>
            ) : (
              visibleFriends.map((friend) => {
                const meta = STATUS_META[friend.status];
                const matchId = friend.playerId || friend.id;
                const inSquad = squadIds.includes(matchId) || squadIds.includes(friend.id);
                const isPending = pendingInviteIds.includes(matchId) || pendingInviteIds.includes(friend.id);

                return (
                  <div
                    key={friend.id}
                    className={`flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-2.5 rounded-lg border ${
                      inSquad
                        ? 'bg-sky-950/35 border-sky-400/40'
                        : 'bg-slate-950/75 border-white/10'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <BannerPlate
                        bannerIndex={friend.bn}
                        className="w-10 h-11 rounded-md border border-white/15 shrink-0"
                      >
                        <div className="w-full h-full flex items-center justify-center">
                          <CharacterAvatarSvg
                            look={resolveFriendLook(friend)}
                            baseIndex={friend.sel}
                            className="w-7 h-10"
                          />
                        </div>
                      </BannerPlate>

                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          {friend.verified && <VerifiedVBadge size="xs" />}
                          <span
                            className={`text-sm font-bold truncate ${
                              friend.hasElitePass ? 'elite-pass-name' : 'text-white'
                            }`}
                          >
                            {friend.nick}
                          </span>
                          {friend.isReal && (
                            <span className="text-[10px] font-mono-num px-1.5 py-0.5 rounded bg-sky-500/20 border border-sky-400/40 text-sky-200 shrink-0">
                              {friend.playerId || 'REAL'}
                            </span>
                          )}
                          <span className="text-[11px] font-mono-num text-slate-400 shrink-0">
                            Nv. {friend.level}
                          </span>
                          {(friend.likes ?? 0) > 0 && (
                            <span className="text-[10px] font-mono-num text-rose-300 inline-flex items-center gap-0.5 shrink-0">
                              <ThumbsUp className="w-3 h-3" /> {friend.likes}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 mt-0.5">
                          <span className={`w-2 h-2 rounded-full ${meta.dotClass}`} />
                          <span className={`text-xs font-medium ${meta.textClass}`}>{meta.label}</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {onGiveLike && (
                        <button
                          type="button"
                          disabled={likedIds.includes(matchId)}
                          onClick={() => {
                            onUiClick();
                            onGiveLike(matchId, friend.nick, Boolean(friend.isReal));
                          }}
                          className={`px-2 py-1.5 rounded-md border text-xs font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                            likedIds.includes(matchId)
                              ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-300 cursor-default'
                              : 'bg-rose-600/25 hover:bg-rose-600/40 border-rose-400/45 text-rose-200'
                          }`}
                          title="Dar Like"
                        >
                          <ThumbsUp className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {inSquad ? (
                        <div className="flex items-center gap-1.5">
                          <span className="flex items-center gap-1 text-xs font-semibold text-sky-300 bg-sky-500/15 border border-sky-400/30 px-2.5 py-1.5 rounded-md whitespace-nowrap">
                            <Check className="w-3.5 h-3.5" /> No esquadrão
                          </span>
                          <button
                            onClick={() => {
                              onUiClick();
                              onKickSquadMember(matchId);
                            }}
                            className="px-2.5 py-1.5 rounded-md bg-slate-800 hover:bg-rose-500/25 hover:text-rose-200 border border-white/10 text-xs font-semibold text-slate-300 cursor-pointer"
                          >
                            Remover
                          </button>
                        </div>
                      ) : isPending ? (
                        <button
                          onClick={() => {
                            onUiClick();
                            onCancelInvite(matchId);
                          }}
                          className="px-3 py-1.5 rounded-md bg-amber-500/20 border border-amber-400/40 text-amber-200 hover:bg-amber-500/30 text-xs font-semibold cursor-pointer whitespace-nowrap"
                        >
                          Convidado… (Cancelar)
                        </button>
                      ) : friend.status === 'online' ? (
                        <button
                          onClick={() => {
                            onUiClick();
                            onInviteFriend(matchId);
                          }}
                          disabled={squadFull}
                          className="px-3.5 py-1.5 rounded-md bg-amber-400 hover:bg-amber-300 disabled:opacity-40 disabled:hover:bg-amber-400 text-slate-950 text-xs font-bold cursor-pointer whitespace-nowrap"
                        >
                          {squadFull
                            ? 'Esquadrão cheio'
                            : activeGameFormat === 'clash1v1'
                              ? 'Chamar p/ X1'
                              : activeGameFormat === 'clash2v2'
                                ? 'Chamar p/ 2v2'
                                : isClashFormat(activeGameFormat) || isClashMapId(activeMapId)
                                  ? 'Chamar p/ 4v4'
                                  : 'Chamar p/ Squad'}
                        </button>
                      ) : (
                        <span className="px-3 py-1.5 rounded-md bg-slate-900 border border-white/10 text-xs font-semibold text-slate-500 whitespace-nowrap">
                          {meta.label}
                        </span>
                      )}

                      {!inSquad && (
                        <button
                          onClick={() => {
                            onUiClick();
                            onRemoveFriend(friend.id);
                          }}
                          title="Excluir amigo"
                          className="p-1.5 rounded-md text-slate-500 hover:text-rose-400 hover:bg-white/5 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
