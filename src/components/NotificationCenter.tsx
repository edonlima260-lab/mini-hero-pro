import React from 'react';
import {
  Bell,
  Check,
  Play,
  Shield,
  ThumbsUp,
  Trophy,
  UserPlus,
  Users,
  Wifi,
  X,
} from 'lucide-react';
import { getFormatDisplayLabel, getMapMeta, isClashFormat, normalizeMapId } from '../game/constants';
import {
  AppNotificationItem,
  IncomingFriendRequest,
  IncomingSquadInvite,
  OnlinePlayerSummary,
  SquadMatchLaunchEvent,
} from '../game/types';

interface NotificationCenterProps {
  toastMessage: string | null;
  onDismissToast: () => void;
  urlInviterId: string | null;
  onlinePlayers: OnlinePlayerSummary[];
  incomingFriendReqs: IncomingFriendRequest[];
  incomingSquadInvites: IncomingSquadInvite[];
  pendingLaunch: SquadMatchLaunchEvent | null;
  feedItems: AppNotificationItem[];
  inboxOpen: boolean;
  onToggleInbox: (open: boolean) => void;
  onAcceptUrlInvite: () => void;
  onDismissUrlInvite: () => void;
  onRespondFriendRequest: (fromPlayerId: string, accept: boolean) => void;
  onRespondSquadInvite: (inv: IncomingSquadInvite, accept: boolean) => void;
  onJoinSquadLaunch: (ev: SquadMatchLaunchEvent) => void;
  onDismissSquadLaunch: () => void;
  onInviteFriendById: (playerId: string) => void;
  onDismissFeedItem: (id: string) => void;
  onClearFeed: () => void;
  onUiClick: () => void;
}

const ACCENT_MAP: Record<AppNotificationItem['accent'], { border: string; bar: string; icon: string }> = {
  red: { border: 'border-rose-400/50', bar: 'bg-rose-400', icon: 'text-rose-300' },
  amber: { border: 'border-amber-400/55', bar: 'bg-amber-400', icon: 'text-amber-300' },
  cyan: { border: 'border-sky-400/50', bar: 'bg-sky-400', icon: 'text-sky-300' },
  emerald: { border: 'border-emerald-400/50', bar: 'bg-emerald-400', icon: 'text-emerald-300' },
  pink: { border: 'border-pink-400/50', bar: 'bg-pink-400', icon: 'text-pink-300' },
};

function NotificationKindIcon({ kind, className }: { kind: AppNotificationItem['kind']; className?: string }) {
  if (kind === 'squad') return <Users className={className} />;
  if (kind === 'friend') return <Wifi className={className} />;
  if (kind === 'match') return <Play className={className} />;
  if (kind === 'rank') return <Trophy className={className} />;
  if (kind === 'like') return <ThumbsUp className={className} />;
  return <Shield className={className} />;
}

export const NotificationCenter: React.FC<NotificationCenterProps> = ({
  toastMessage,
  onDismissToast,
  urlInviterId,
  onlinePlayers,
  incomingFriendReqs,
  incomingSquadInvites,
  pendingLaunch,
  feedItems,
  inboxOpen,
  onToggleInbox,
  onAcceptUrlInvite,
  onDismissUrlInvite,
  onRespondFriendRequest,
  onRespondSquadInvite,
  onJoinSquadLaunch,
  onDismissSquadLaunch,
  onInviteFriendById,
  onDismissFeedItem,
  onClearFeed,
  onUiClick,
}) => {
  const activeToastQueue = feedItems.slice(0, 3);
  const hasVisibleStack =
    Boolean(toastMessage) ||
    Boolean(urlInviterId) ||
    Boolean(pendingLaunch) ||
    incomingFriendReqs.length > 0 ||
    incomingSquadInvites.length > 0 ||
    activeToastQueue.length > 0;

  return (
    <>
      {/* Stacked Live Tactical Notification Cards */}
      {hasVisibleStack && (
        <div className="fixed top-[calc(var(--sat)+62px)] right-3 sm:right-4 z-50 flex flex-col gap-2 w-80 max-w-[calc(100vw-1.5rem)] pointer-events-auto">
          {pendingLaunch && (
            <div className="animate-notif-in relative overflow-hidden rounded-lg bg-[#0d1726] border border-amber-400/70 shadow-2xl p-3 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-amber-300 min-w-0">
                  <Play className="w-4 h-4 shrink-0 fill-current" />
                  <span className="truncate">
                    Squad em Partida · {pendingLaunch.leaderNick}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onUiClick();
                    onDismissSquadLaunch();
                  }}
                  className="text-slate-400 hover:text-white cursor-pointer shrink-0 p-1"
                  aria-label="Fechar alerta de partida"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="text-[11px] text-slate-200 font-medium">
                {getFormatDisplayLabel(pendingLaunch.gameFormat)} ·{' '}
                {getMapMeta(normalizeMapId(pendingLaunch.mapId)).name} ·{' '}
                {pendingLaunch.matchMode === 'ranked' ? 'Rankeada' : 'Clássica'}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onUiClick();
                    onJoinSquadLaunch(pendingLaunch);
                  }}
                  className="flex-1 min-h-[40px] px-3 rounded-md bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>Entrar Agora</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onUiClick();
                    onDismissSquadLaunch();
                  }}
                  className="min-h-[40px] px-3 rounded-md bg-slate-800 hover:bg-slate-700 border border-white/15 text-xs font-semibold text-slate-200 whitespace-nowrap cursor-pointer"
                >
                  Depois
                </button>
              </div>
            </div>
          )}

          {toastMessage && (
            <div className="animate-notif-in relative overflow-hidden rounded-lg bg-[#0d1522] border border-amber-400/50 px-3.5 py-2.5 text-xs font-semibold text-amber-200 shadow-2xl flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Bell className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span className="truncate">{toastMessage}</span>
              </div>
              <button
                type="button"
                onClick={onDismissToast}
                className="text-slate-400 hover:text-white cursor-pointer shrink-0 p-1"
                aria-label="Fechar aviso"
              >
                <X className="w-3.5 h-3.5" />
              </button>
              <div className="animate-notif-progress absolute bottom-0 left-0 right-0 h-0.5 bg-amber-400/80" />
            </div>
          )}

          {urlInviterId && (() => {
            const liveInviter = onlinePlayers.find((p) => p.playerId === urlInviterId);
            return (
              <div className="animate-notif-in p-3 rounded-lg bg-[#0b1320] border border-amber-400/55 shadow-xl space-y-2">
                <div className="flex items-center gap-2 text-xs font-bold text-amber-300">
                  <UserPlus className="w-4 h-4 shrink-0" />
                  <span className="truncate">
                    Convite Direto · {liveInviter ? liveInviter.nick : urlInviterId}
                  </span>
                </div>
                <div className="text-[11px] text-slate-300">
                  ID <span className="font-mono-num text-sky-300">{urlInviterId}</span>{' '}
                  {liveInviter ? 'está online agora!' : 'convidou você para jogar online.'}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onAcceptUrlInvite}
                    className="flex-1 min-h-[40px] px-2.5 rounded bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold flex items-center justify-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Adicionar &amp; Jogar</span>
                  </button>
                  <button
                    type="button"
                    onClick={onDismissUrlInvite}
                    className="min-h-[40px] px-3 rounded bg-slate-800 hover:bg-slate-700 border border-white/15 text-xs font-semibold text-slate-200 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Dispensar
                  </button>
                </div>
              </div>
            );
          })()}

          {incomingFriendReqs.map((req) => (
            <div
              key={req.fromPlayerId}
              className="animate-notif-in p-3 rounded-lg bg-[#0b1320] border border-emerald-400/50 shadow-xl space-y-2"
            >
              <div className="flex items-center gap-2 text-xs font-bold text-emerald-300">
                <UserPlus className="w-4 h-4 shrink-0" />
                <span className="truncate">Pedido de Amizade · {req.fromNick}</span>
              </div>
              <div className="text-[11px] text-slate-300">
                ID <span className="font-mono-num text-sky-300">{req.fromPlayerId}</span> · Nv. {req.fromLevel}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onRespondFriendRequest(req.fromPlayerId, true)}
                  className="flex-1 min-h-[40px] px-2.5 rounded bg-emerald-400 hover:bg-emerald-300 text-slate-950 text-xs font-bold flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Aceitar</span>
                </button>
                <button
                  type="button"
                  onClick={() => onRespondFriendRequest(req.fromPlayerId, false)}
                  className="min-h-[40px] px-3 rounded bg-slate-800 hover:bg-slate-700 border border-white/15 text-xs font-semibold text-slate-200 whitespace-nowrap cursor-pointer"
                >
                  Recusar
                </button>
              </div>
            </div>
          ))}

          {incomingSquadInvites.map((inv) => {
            const isClash = isClashFormat(inv.gameFormat) || (inv.mapId ? inv.mapId.startsWith('cs_') : false);
            const mapLabel = inv.mapId ? getMapMeta(normalizeMapId(inv.mapId)).name : null;
            return (
              <div
                key={`${inv.squadId}-${inv.fromPlayerId}`}
                className="animate-notif-in p-3 rounded-lg bg-[#0b1320] border border-sky-400/55 shadow-xl space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-sky-300 min-w-0">
                    <Users className="w-4 h-4 shrink-0" />
                    <span className="truncate">
                      {isClash ? `Convite ${getFormatDisplayLabel(inv.gameFormat ?? 'clash4v4')}` : 'Convite de Esquadrão'} · {inv.fromNick}
                    </span>
                  </div>
                </div>
                <div className="text-[11px] text-slate-300">
                  ID <span className="font-mono-num text-sky-300">{inv.fromPlayerId}</span> · Nv. {inv.fromLevel}
                  {mapLabel ? ` · ${mapLabel}` : ''}
                  {inv.matchMode === 'ranked' ? ' · Rankeada' : ''}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onRespondSquadInvite(inv, true)}
                    className="flex-1 min-h-[40px] px-2.5 rounded bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Entrar no Squad</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onRespondSquadInvite(inv, false)}
                    className="min-h-[40px] px-3 rounded bg-slate-800 hover:bg-slate-700 border border-white/15 text-xs font-semibold text-slate-200 whitespace-nowrap cursor-pointer"
                  >
                    Recusar
                  </button>
                </div>
              </div>
            );
          })}

          {activeToastQueue.map((item) => {
            const theme = ACCENT_MAP[item.accent];
            return (
              <div
                key={item.id}
                className={`animate-notif-in relative overflow-hidden p-3 rounded-lg bg-[#0b1320]/95 border ${theme.border} shadow-xl space-y-2`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <NotificationKindIcon kind={item.kind} className={`w-4 h-4 shrink-0 ${theme.icon}`} />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white truncate">{item.title}</div>
                      <div className="text-[11px] text-slate-300 truncate">{item.detail}</div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onUiClick();
                      onDismissFeedItem(item.id);
                    }}
                    className="text-slate-400 hover:text-white cursor-pointer shrink-0 p-1"
                    aria-label="Dispensar notificação"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                {item.actionLabel && item.meta?.playerId && (
                  <button
                    type="button"
                    onClick={() => {
                      onUiClick();
                      onInviteFriendById(item.meta!.playerId!);
                      onDismissFeedItem(item.id);
                    }}
                    className="w-full min-h-[38px] px-2.5 rounded bg-sky-500/20 hover:bg-sky-500/35 border border-sky-400/45 text-sky-200 text-xs font-bold cursor-pointer"
                  >
                    {item.actionLabel}
                  </button>
                )}
                <div className={`animate-notif-progress absolute bottom-0 left-0 right-0 h-0.5 ${theme.bar}`} />
              </div>
            );
          })}
        </div>
      )}

      {/* Expandable Notification Center Drawer */}
      {inboxOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4 pointer-events-auto"
          onClick={() => onToggleInbox(false)}
        >
          <div
            className="w-full max-w-lg max-h-[82dvh] bg-[#0b1320] border border-white/15 rounded-xl flex flex-col overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
              <div className="flex items-center gap-2">
                <Bell className="w-4 h-4 text-amber-400" />
                <h2 className="font-display text-base font-bold text-white tracking-wide">
                  Central de Notificações
                </h2>
              </div>
              <div className="flex items-center gap-2">
                {feedItems.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      onUiClick();
                      onClearFeed();
                    }}
                    className="px-2.5 py-1 rounded bg-slate-900 hover:bg-slate-800 border border-white/10 text-[11px] font-semibold text-slate-300 cursor-pointer"
                  >
                    Limpar tudo
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    onUiClick();
                    onToggleInbox(false);
                  }}
                  className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
                  aria-label="Fechar central de notificações"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-4 overflow-y-auto game-scroll space-y-2.5">
              {incomingSquadInvites.length === 0 &&
              incomingFriendReqs.length === 0 &&
              feedItems.length === 0 &&
              !pendingLaunch ? (
                <div className="py-10 text-center text-xs text-slate-400">
                  Nenhuma notificação pendente no momento. Convites de Squad, alertas de amigos online e promoções de patente aparecem aqui.
                </div>
              ) : (
                <>
                  {pendingLaunch && (
                    <div className="p-3 rounded-lg bg-amber-500/15 border border-amber-400/50 space-y-2">
                      <div className="text-xs font-bold text-amber-300">
                        Líder iniciou partida: {pendingLaunch.leaderNick}
                      </div>
                      <div className="text-[11px] text-slate-200">
                        {getFormatDisplayLabel(pendingLaunch.gameFormat)} ·{' '}
                        {getMapMeta(normalizeMapId(pendingLaunch.mapId)).name}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          onUiClick();
                          onToggleInbox(false);
                          onJoinSquadLaunch(pendingLaunch);
                        }}
                        className="w-full min-h-[40px] rounded bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold cursor-pointer"
                      >
                        Entrar na Partida do Squad
                      </button>
                    </div>
                  )}

                  {incomingSquadInvites.map((inv) => (
                    <div
                      key={`drawer-${inv.squadId}-${inv.fromPlayerId}`}
                      className="p-3 rounded-lg bg-sky-950/35 border border-sky-400/45 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-sky-300 truncate">
                          Convite Squad · {inv.fromNick}
                        </div>
                        <div className="text-[11px] text-slate-300">
                          {getFormatDisplayLabel(inv.gameFormat ?? 'br')} · Nv. {inv.fromLevel}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => onRespondSquadInvite(inv, true)}
                          className="px-3 py-1.5 rounded bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold cursor-pointer"
                        >
                          Aceitar
                        </button>
                        <button
                          type="button"
                          onClick={() => onRespondSquadInvite(inv, false)}
                          className="px-2.5 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 cursor-pointer"
                        >
                          Recusar
                        </button>
                      </div>
                    </div>
                  ))}

                  {incomingFriendReqs.map((req) => (
                    <div
                      key={`drawer-req-${req.fromPlayerId}`}
                      className="p-3 rounded-lg bg-emerald-950/35 border border-emerald-400/45 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-emerald-300 truncate">
                          Pedido de Amizade · {req.fromNick}
                        </div>
                        <div className="text-[11px] font-mono-num text-slate-300">
                          ID {req.fromPlayerId} · Nv. {req.fromLevel}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => onRespondFriendRequest(req.fromPlayerId, true)}
                          className="px-3 py-1.5 rounded bg-emerald-400 hover:bg-emerald-300 text-slate-950 text-xs font-bold cursor-pointer"
                        >
                          Aceitar
                        </button>
                        <button
                          type="button"
                          onClick={() => onRespondFriendRequest(req.fromPlayerId, false)}
                          className="px-2.5 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 cursor-pointer"
                        >
                          Recusar
                        </button>
                      </div>
                    </div>
                  ))}

                  {feedItems.map((item) => {
                    const theme = ACCENT_MAP[item.accent];
                    return (
                      <div
                        key={`drawer-${item.id}`}
                        className={`p-3 rounded-lg bg-slate-950/80 border ${theme.border} flex items-center justify-between gap-3`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <NotificationKindIcon kind={item.kind} className={`w-4 h-4 shrink-0 ${theme.icon}`} />
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-white truncate">{item.title}</div>
                            <div className="text-[11px] text-slate-300 truncate">{item.detail}</div>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {item.actionLabel && item.meta?.playerId && (
                            <button
                              type="button"
                              onClick={() => {
                                onUiClick();
                                onInviteFriendById(item.meta!.playerId!);
                                onDismissFeedItem(item.id);
                              }}
                              className="px-2.5 py-1.5 rounded bg-sky-500/20 hover:bg-sky-500/35 border border-sky-400/40 text-sky-200 text-xs font-bold cursor-pointer"
                            >
                              {item.actionLabel}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onDismissFeedItem(item.id)}
                            className="p-1 text-slate-400 hover:text-white cursor-pointer"
                            aria-label="Remover"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
