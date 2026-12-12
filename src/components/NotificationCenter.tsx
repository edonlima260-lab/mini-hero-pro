import React, { useEffect, useMemo, useState } from 'react';
import {
  BellOff,
  BellRing,
  Check,
  Play,
  Send,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { getFormatDisplayLabel, getMapMeta, isClashFormat, normalizeMapId } from '../game/constants';
import {
  type UpdateNotificationState,
  getUpdateNotificationState,
  requestGameNotificationsPermission,
  sendTestUpdateNotification,
  setGameNotificationsEnabled,
  subscribeUpdateNotificationState,
} from '../game/updateNotifications';
import {
  AppNotificationItem,
  IncomingFriendRequest,
  IncomingSquadInvite,
  OnlinePlayerSummary,
  SquadMatchLaunchEvent,
} from '../game/types';
import {
  GameNotificationEmblem,
  MiniHeroProOfficialLogo,
  SocialFriendCrest,
  SquadTacticalCrest,
} from './GameEventLogos';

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
  onOpenUpdatePrompt?: () => void;
  onDismissFeedItem: (id: string) => void;
  onClearFeed: () => void;
  onUiClick: () => void;
}

type InboxFilter = 'all' | 'squad' | 'social' | 'combat' | 'system';

const THEME_BY_ACCENT: Record<
  AppNotificationItem['accent'],
  { border: string; topRim: string; kicker: string; bar: string }
> = {
  red: {
    border: 'border-rose-500/45',
    topRim: 'from-transparent via-rose-400/80 to-transparent',
    kicker: 'text-rose-300',
    bar: 'bg-rose-400',
  },
  amber: {
    border: 'border-amber-400/50',
    topRim: 'from-transparent via-amber-400/85 to-transparent',
    kicker: 'text-amber-300',
    bar: 'bg-amber-400',
  },
  cyan: {
    border: 'border-sky-400/45',
    topRim: 'from-transparent via-sky-400/80 to-transparent',
    kicker: 'text-sky-300',
    bar: 'bg-sky-400',
  },
  emerald: {
    border: 'border-emerald-400/45',
    topRim: 'from-transparent via-emerald-400/80 to-transparent',
    kicker: 'text-emerald-300',
    bar: 'bg-emerald-400',
  },
  pink: {
    border: 'border-pink-400/45',
    topRim: 'from-transparent via-pink-400/80 to-transparent',
    kicker: 'text-pink-300',
    bar: 'bg-pink-400',
  },
};

function getKindKicker(kind: AppNotificationItem['kind']): string {
  switch (kind) {
    case 'squad':
      return 'COMANDO DE SQUAD';
    case 'friend':
      return 'REDE DE AMIGOS';
    case 'match':
      return 'DESPACHO DE PARTIDA';
    case 'rank':
      return 'PRESTÍGIO & PATENTE';
    case 'like':
      return 'HONRA EM COMBATE';
    case 'system':
    default:
      return 'MINI HERO PRO · OFICIAL';
  }
}

function formatRelativeTime(ts: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 45) return 'agora';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m`;
  const diffHr = Math.floor(diffMin / 60);
  return `${diffHr}h`;
}

function loadMutedPref(): boolean {
  try {
    return localStorage.getItem('mhp_notif_muted') === '1';
  } catch {
    return false;
  }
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
  onOpenUpdatePrompt,
  onDismissFeedItem,
  onClearFeed,
  onUiClick,
}) => {
  const [filter, setFilter] = useState<InboxFilter>('all');
  const [muted, setMuted] = useState<boolean>(loadMutedPref);
  const [sysNotif, setSysNotif] = useState<UpdateNotificationState>(() =>
    getUpdateNotificationState(),
  );
  const [sysFeedback, setSysFeedback] = useState<string | null>(null);
  const [requestingSys, setRequestingSys] = useState(false);

  useEffect(() => subscribeUpdateNotificationState(setSysNotif), []);

  const handleRequestSystemNotifs = async () => {
    if (requestingSys) return;
    onUiClick();
    setRequestingSys(true);
    setSysFeedback(null);
    const res = await requestGameNotificationsPermission();
    setRequestingSys(false);
    setSysFeedback(res.message);
  };

  const handleToggleSystemNotifs = () => {
    onUiClick();
    const next = setGameNotificationsEnabled(!sysNotif.enabled);
    setSysFeedback(
      next.enabled
        ? 'Avisos de atualização do jogo ativados.'
        : 'Avisos de atualização do jogo pausados.',
    );
  };

  const handleTestSystemNotif = async () => {
    onUiClick();
    const sent = await sendTestUpdateNotification();
    setSysFeedback(
      sent
        ? 'Notificação de teste enviada! Verifique a barra do seu dispositivo.'
        : 'Ative a permissão de notificações primeiro para testar.',
    );
  };

  const toggleMute = () => {
    onUiClick();
    setMuted((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('mhp_notif_muted', next ? '1' : '0');
      } catch {
        // ignore storage quota errors
      }
      return next;
    });
  };

  const activeToastQueue = muted ? [] : feedItems.slice(0, 3);
  const hasVisibleStack =
    Boolean(pendingLaunch) ||
    Boolean(urlInviterId) ||
    incomingFriendReqs.length > 0 ||
    incomingSquadInvites.length > 0 ||
    (!muted && Boolean(toastMessage)) ||
    activeToastQueue.length > 0;

  const totalPendingCount =
    (pendingLaunch ? 1 : 0) +
    incomingSquadInvites.length +
    incomingFriendReqs.length +
    feedItems.length;

  const filteredFeedItems = useMemo(() => {
    if (filter === 'all') return feedItems;
    if (filter === 'squad') return feedItems.filter((i) => i.kind === 'squad' || i.kind === 'match');
    if (filter === 'social') return feedItems.filter((i) => i.kind === 'friend' || i.kind === 'like');
    if (filter === 'combat') return feedItems.filter((i) => i.kind === 'rank' || i.kind === 'match');
    return feedItems.filter((i) => i.kind === 'system');
  }, [feedItems, filter]);

  const showPendingLaunchInTab = filter === 'all' || filter === 'squad' || filter === 'combat';
  const showSquadInvitesInTab = filter === 'all' || filter === 'squad';
  const showFriendReqsInTab = filter === 'all' || filter === 'social';

  const tabCounts: Record<InboxFilter, number> = {
    all: totalPendingCount,
    squad:
      (pendingLaunch ? 1 : 0) +
      incomingSquadInvites.length +
      feedItems.filter((i) => i.kind === 'squad' || i.kind === 'match').length,
    social:
      incomingFriendReqs.length +
      feedItems.filter((i) => i.kind === 'friend' || i.kind === 'like').length,
    combat:
      (pendingLaunch ? 1 : 0) +
      feedItems.filter((i) => i.kind === 'rank' || i.kind === 'match').length,
    system: feedItems.filter((i) => i.kind === 'system').length,
  };

  return (
    <>
      {/* Advanced Live Tactical Notification Stack (Original Mini Hero Pro Emblems) */}
      {hasVisibleStack && (
        <div className="fixed top-[calc(var(--sat)+62px)] right-3 sm:right-4 z-50 flex flex-col gap-2 w-[332px] max-w-[calc(100vw-1.5rem)] pointer-events-auto">
          {pendingLaunch && (
            <div className="animate-notif-in relative overflow-hidden rounded-lg bg-[#080e1a] border border-amber-400/75 shadow-[0_14px_34px_rgba(0,0,0,0.68)] p-3 space-y-2.5">
              <div className="absolute top-0 inset-x-0 h-[2px] bg-gradient-to-r from-transparent via-amber-400 to-transparent" />
              <div className="flex items-start justify-between gap-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-md bg-amber-500/12 border border-amber-400/35 flex items-center justify-center shrink-0">
                    <SquadTacticalCrest className="w-7 h-7" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[10px] font-mono-num font-bold uppercase tracking-widest text-amber-300">
                      DESPACHO DE SQUAD · PRIORIDADE
                    </div>
                    <div className="text-xs font-display font-bold text-white truncate">
                      {pendingLaunch.leaderNick} iniciou partida
                    </div>
                  </div>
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
              <div className="px-2.5 py-1.5 rounded bg-slate-950/85 border border-white/10 text-[11px] font-medium text-slate-200 flex items-center justify-between gap-2">
                <span className="truncate">
                  {getFormatDisplayLabel(pendingLaunch.gameFormat)} ·{' '}
                  {getMapMeta(normalizeMapId(pendingLaunch.mapId)).name}
                </span>
                <span className="text-[10px] font-bold uppercase text-amber-300 shrink-0">
                  {pendingLaunch.matchMode === 'ranked' ? 'Rankeada' : 'Clássica'}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onUiClick();
                    onJoinSquadLaunch(pendingLaunch);
                  }}
                  className="flex-1 min-h-[40px] px-3 rounded-md bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold uppercase tracking-wide flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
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
                  className="min-h-[40px] px-3 rounded-md bg-slate-900 hover:bg-slate-800 border border-white/15 text-xs font-semibold text-slate-200 whitespace-nowrap cursor-pointer"
                >
                  Depois
                </button>
              </div>
            </div>
          )}

          {!muted && toastMessage && (
            <div className="animate-notif-in relative overflow-hidden rounded-lg bg-[#080e1a] border border-amber-400/55 shadow-[0_12px_30px_rgba(0,0,0,0.62)] px-3 py-2.5 flex items-center justify-between gap-2.5">
              <div className="absolute top-0 inset-x-0 h-[1.5px] bg-gradient-to-r from-transparent via-amber-400/85 to-transparent" />
              <div className="flex items-center gap-2.5 min-w-0">
                <MiniHeroProOfficialLogo className="w-7 h-7 shrink-0" />
                <div className="min-w-0">
                  <div className="text-[9px] font-mono-num font-bold uppercase tracking-widest text-amber-300/90">
                    MINI HERO PRO · COMANDO
                  </div>
                  <div className="text-xs font-semibold text-white truncate">{toastMessage}</div>
                </div>
              </div>
              <button
                type="button"
                onClick={onDismissToast}
                className="text-slate-400 hover:text-white cursor-pointer shrink-0 p-1"
                aria-label="Fechar aviso"
              >
                <X className="w-3.5 h-3.5" />
              </button>
              <div className="animate-notif-progress absolute bottom-0 left-0 right-0 h-0.5 bg-amber-400/85" />
            </div>
          )}

          {urlInviterId && (() => {
            const liveInviter = onlinePlayers.find((p) => p.playerId === urlInviterId);
            return (
              <div className="animate-notif-in relative overflow-hidden p-3 rounded-lg bg-[#080e1a] border border-amber-400/55 shadow-[0_12px_30px_rgba(0,0,0,0.62)] space-y-2.5">
                <div className="absolute top-0 inset-x-0 h-[1.5px] bg-gradient-to-r from-transparent via-amber-400/85 to-transparent" />
                <div className="flex items-center gap-2.5">
                  <SocialFriendCrest className="w-8 h-8 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-[10px] font-mono-num font-bold uppercase tracking-widest text-amber-300">
                      CONVITE DIRETO OFICIAL
                    </div>
                    <div className="text-xs font-bold text-white truncate">
                      {liveInviter ? liveInviter.nick : urlInviterId}
                    </div>
                    <div className="text-[11px] text-slate-300 truncate">
                      ID <span className="font-mono-num text-sky-300">{urlInviterId}</span>{' '}
                      {liveInviter ? 'está online no hangar' : 'enviou um convite de combate'}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onAcceptUrlInvite}
                    className="flex-1 min-h-[40px] px-2.5 rounded-md bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold flex items-center justify-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Adicionar &amp; Jogar</span>
                  </button>
                  <button
                    type="button"
                    onClick={onDismissUrlInvite}
                    className="min-h-[40px] px-3 rounded-md bg-slate-900 hover:bg-slate-800 border border-white/15 text-xs font-semibold text-slate-200 whitespace-nowrap shrink-0 cursor-pointer"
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
              className="animate-notif-in relative overflow-hidden p-3 rounded-lg bg-[#080e1a] border border-emerald-400/50 shadow-[0_12px_30px_rgba(0,0,0,0.62)] space-y-2.5"
            >
              <div className="absolute top-0 inset-x-0 h-[1.5px] bg-gradient-to-r from-transparent via-emerald-400/85 to-transparent" />
              <div className="flex items-center gap-2.5">
                <SocialFriendCrest className="w-8 h-8 shrink-0" />
                <div className="min-w-0">
                  <div className="text-[10px] font-mono-num font-bold uppercase tracking-widest text-emerald-300">
                    SOLICITAÇÃO DE AMIZADE
                  </div>
                  <div className="text-xs font-bold text-white truncate">{req.fromNick}</div>
                  <div className="text-[11px] font-mono-num text-slate-300">
                    ID <span className="text-sky-300">{req.fromPlayerId}</span> · Nv. {req.fromLevel}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onRespondFriendRequest(req.fromPlayerId, true)}
                  className="flex-1 min-h-[40px] px-2.5 rounded-md bg-emerald-400 hover:bg-emerald-300 text-slate-950 text-xs font-extrabold flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Aceitar</span>
                </button>
                <button
                  type="button"
                  onClick={() => onRespondFriendRequest(req.fromPlayerId, false)}
                  className="min-h-[40px] px-3 rounded-md bg-slate-900 hover:bg-slate-800 border border-white/15 text-xs font-semibold text-slate-200 whitespace-nowrap cursor-pointer"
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
                className="animate-notif-in relative overflow-hidden p-3 rounded-lg bg-[#080e1a] border border-sky-400/55 shadow-[0_12px_30px_rgba(0,0,0,0.62)] space-y-2.5"
              >
                <div className="absolute top-0 inset-x-0 h-[1.5px] bg-gradient-to-r from-transparent via-sky-400/85 to-transparent" />
                <div className="flex items-center gap-2.5">
                  <SquadTacticalCrest className="w-8 h-8 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-[10px] font-mono-num font-bold uppercase tracking-widest text-sky-300">
                      {isClash ? `CONVITE ${getFormatDisplayLabel(inv.gameFormat ?? 'clash4v4')}` : 'CONVITE DE ESQUADRÃO'}
                    </div>
                    <div className="text-xs font-bold text-white truncate">{inv.fromNick}</div>
                    <div className="text-[11px] text-slate-300 truncate">
                      ID <span className="font-mono-num text-sky-300">{inv.fromPlayerId}</span> · Nv. {inv.fromLevel}
                      {mapLabel ? ` · ${mapLabel}` : ''}
                      {inv.matchMode === 'ranked' ? ' · Rankeada' : ''}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onRespondSquadInvite(inv, true)}
                    className="flex-1 min-h-[40px] px-2.5 rounded-md bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Entrar no Squad</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onRespondSquadInvite(inv, false)}
                    className="min-h-[40px] px-3 rounded-md bg-slate-900 hover:bg-slate-800 border border-white/15 text-xs font-semibold text-slate-200 whitespace-nowrap cursor-pointer"
                  >
                    Recusar
                  </button>
                </div>
              </div>
            );
          })}

          {activeToastQueue.map((item) => {
            const theme = THEME_BY_ACCENT[item.accent];
            return (
              <div
                key={item.id}
                className={`animate-notif-in relative overflow-hidden p-3 rounded-lg bg-[#080e1a] border ${theme.border} shadow-[0_12px_30px_rgba(0,0,0,0.62)] space-y-2`}
              >
                <div className={`absolute top-0 inset-x-0 h-[1.5px] bg-gradient-to-r ${theme.topRim}`} />
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <GameNotificationEmblem kind={item.kind} className="w-8 h-8 shrink-0" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className={`text-[9px] font-mono-num font-bold uppercase tracking-widest truncate ${theme.kicker}`}>
                          {getKindKicker(item.kind)}
                        </span>
                        <span className="text-[10px] font-mono-num text-slate-500 shrink-0">
                          {formatRelativeTime(item.createdAt)}
                        </span>
                      </div>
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
                {item.actionLabel && (item.meta?.playerId || item.meta?.openUpdate) && (
                  <button
                    type="button"
                    onClick={() => {
                      onUiClick();
                      if (item.meta?.openUpdate) {
                        onOpenUpdatePrompt?.();
                      } else if (item.meta?.playerId) {
                        onInviteFriendById(item.meta.playerId);
                      }
                      onDismissFeedItem(item.id);
                    }}
                    className={`w-full min-h-[40px] px-2.5 rounded-md border text-xs font-bold cursor-pointer ${
                      item.meta?.openUpdate
                        ? 'bg-amber-400 hover:bg-amber-300 border-amber-300 text-slate-950'
                        : 'bg-sky-500/20 hover:bg-sky-500/35 border-sky-400/45 text-sky-200'
                    }`}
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

      {/* Advanced Command Notification Center Modal Drawer */}
      {inboxOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-3 sm:p-4 pointer-events-auto"
          onClick={() => onToggleInbox(false)}
        >
          <div
            className="relative w-full max-w-xl max-h-[84dvh] bg-[#080e1a] border border-white/15 rounded-xl flex flex-col overflow-hidden shadow-[0_24px_60px_rgba(0,0,0,0.8)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="absolute top-0 inset-x-0 h-[2px] bg-gradient-to-r from-transparent via-amber-400/90 to-transparent" />

            {/* Header with Official Mini Hero Pro Crest */}
            <div className="flex items-center justify-between px-4 py-3 border-b border-white/10 bg-[#0b1322]">
              <div className="flex items-center gap-3 min-w-0">
                <MiniHeroProOfficialLogo className="w-9 h-9 shrink-0" />
                <div className="min-w-0">
                  <div className="text-[10px] font-mono-num font-bold uppercase tracking-widest text-amber-300">
                    MINI HERO PRO · COMUNICAÇÕES
                  </div>
                  <h2 className="font-display text-base font-bold text-white tracking-wide flex items-center gap-2">
                    <span>Central de Notificações</span>
                    {totalPendingCount > 0 && (
                      <span className="font-mono-num text-[11px] font-bold px-1.5 py-0.5 rounded bg-amber-400/15 border border-amber-400/40 text-amber-300">
                        {totalPendingCount}
                      </span>
                    )}
                  </h2>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={toggleMute}
                  title={muted ? 'Reativar alertas flutuantes' : 'Silenciar alertas flutuantes'}
                  className={`min-h-[36px] px-2.5 rounded-md border text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                    muted
                      ? 'bg-rose-950/60 border-rose-400/45 text-rose-200'
                      : 'bg-slate-900 hover:bg-slate-800 border-white/10 text-slate-300'
                  }`}
                >
                  {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5 text-emerald-400" />}
                  <span className="hidden sm:inline">{muted ? 'Silenciado' : 'Ativo'}</span>
                </button>
                {feedItems.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      onUiClick();
                      onClearFeed();
                    }}
                    className="min-h-[36px] px-2.5 rounded-md bg-slate-900 hover:bg-slate-800 border border-white/10 text-[11px] font-semibold text-slate-300 flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Limpar</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    onUiClick();
                    onToggleInbox(false);
                  }}
                  className="w-9 h-9 rounded-md text-slate-400 hover:text-white hover:bg-white/10 flex items-center justify-center cursor-pointer"
                  aria-label="Fechar central de notificações"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* System Push / Game Update Notifications Permission Bar */}
            <div className="px-4 py-2.5 border-b border-white/10 bg-[#0d1628] space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 ${
                      sysNotif.permission === 'granted' && sysNotif.enabled
                        ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-300'
                        : sysNotif.permission === 'denied'
                          ? 'bg-rose-500/15 border-rose-400/45 text-rose-300'
                          : 'bg-amber-400/15 border-amber-400/45 text-amber-300'
                    }`}
                  >
                    {sysNotif.permission === 'denied' || (sysNotif.permission === 'granted' && !sysNotif.enabled) ? (
                      <BellOff className="w-4 h-4" />
                    ) : (
                      <BellRing className="w-4 h-4" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-white leading-tight">
                      Notificações de Atualizações do Jogo
                    </div>
                    <div className="text-[11px] text-slate-300 leading-snug">
                      {sysNotif.permission === 'granted' && sysNotif.enabled
                        ? 'Ativadas · Você será avisado quando saírem novas versões, armas e mapas.'
                        : sysNotif.permission === 'granted'
                          ? 'Pausadas · Reative para voltar a receber avisos de atualizações.'
                          : sysNotif.permission === 'denied'
                            ? 'Bloqueadas no navegador/celular · Libere nas configurações do app.'
                            : sysNotif.iosRequiresInstall
                              ? 'No iPhone/iPad, adicione à Tela de Início para receber avisos.'
                              : 'Permita acesso para receber alertas no dispositivo quando o jogo atualizar.'}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0 ml-auto">
                  {sysNotif.permission === 'granted' ? (
                    <>
                      {sysNotif.enabled && (
                        <button
                          type="button"
                          onClick={() => void handleTestSystemNotif()}
                          className="min-h-[32px] px-2.5 rounded-md bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/45 text-sky-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <Send className="w-3 h-3" />
                          <span>Testar</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={handleToggleSystemNotifs}
                        className={`min-h-[32px] px-2.5 rounded-md border text-[11px] font-bold cursor-pointer transition-colors ${
                          sysNotif.enabled
                            ? 'bg-emerald-500/20 hover:bg-emerald-500/30 border-emerald-400/60 text-emerald-200'
                            : 'bg-slate-800 hover:bg-slate-700 border-white/15 text-slate-200'
                        }`}
                      >
                        {sysNotif.enabled ? 'Ativadas' : 'Reativar'}
                      </button>
                    </>
                  ) : sysNotif.supported ? (
                    <button
                      type="button"
                      disabled={requestingSys}
                      onClick={() => void handleRequestSystemNotifs()}
                      className="min-h-[34px] px-3 rounded-md bg-amber-400 hover:bg-amber-300 disabled:opacity-60 text-slate-950 text-xs font-extrabold uppercase tracking-wide flex items-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <BellRing className="w-3.5 h-3.5" />
                      <span>
                        {requestingSys
                          ? 'Solicitando…'
                          : sysNotif.permission === 'denied'
                            ? 'Verificar Acesso'
                            : 'Permitir Notificações'}
                      </span>
                    </button>
                  ) : null}
                </div>
              </div>
              {sysFeedback && (
                <div className="text-[11px] font-medium text-amber-200 bg-amber-400/10 border border-amber-400/30 rounded-md px-2.5 py-1.5">
                  {sysFeedback}
                </div>
              )}
            </div>

            {/* Category Filter Bar */}
            <div className="px-4 py-2 border-b border-white/10 bg-[#0a111e] flex items-center gap-1.5 overflow-x-auto">
              {(
                [
                  { id: 'all', label: 'Todas' },
                  { id: 'squad', label: 'Squad' },
                  { id: 'social', label: 'Amigos' },
                  { id: 'combat', label: 'Combate' },
                  { id: 'system', label: 'Sistema' },
                ] as const
              ).map((tab) => {
                const active = filter === tab.id;
                const count = tabCounts[tab.id];
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      onUiClick();
                      setFilter(tab.id);
                    }}
                    className={`min-h-[34px] px-3 rounded-md text-xs font-bold whitespace-nowrap flex items-center gap-1.5 transition-colors cursor-pointer ${
                      active
                        ? 'bg-amber-400 text-slate-950'
                        : 'bg-slate-900/90 text-slate-300 hover:text-white border border-white/10'
                    }`}
                  >
                    <span>{tab.label}</span>
                    {count > 0 && (
                      <span
                        className={`font-mono-num text-[10px] px-1.5 py-0.2 rounded ${
                          active ? 'bg-slate-950/20 text-slate-950' : 'bg-white/10 text-slate-200'
                        }`}
                      >
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Scrollable Inbox Feed */}
            <div className="p-4 overflow-y-auto game-scroll space-y-2.5 flex-1">
              {!(showPendingLaunchInTab && pendingLaunch) &&
              !(showSquadInvitesInTab && incomingSquadInvites.length > 0) &&
              !(showFriendReqsInTab && incomingFriendReqs.length > 0) &&
              filteredFeedItems.length === 0 ? (
                <div className="py-10 flex flex-col items-center justify-center text-center gap-3">
                  <MiniHeroProOfficialLogo className="w-14 h-14 opacity-55" />
                  <div className="space-y-1 max-w-xs">
                    <div className="text-xs font-bold uppercase tracking-wider text-slate-200">
                      Nenhuma comunicação pendente
                    </div>
                    <p className="text-[11px] text-slate-400">
                      Convites de Squad, despachos de partida, amigos online e conquistas de patente aparecem aqui em tempo real.
                    </p>
                  </div>
                </div>
              ) : (
                <>
                  {showPendingLaunchInTab && pendingLaunch && (
                    <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-400/55 space-y-2.5">
                      <div className="flex items-center gap-2.5">
                        <SquadTacticalCrest className="w-9 h-9 shrink-0" />
                        <div className="min-w-0">
                          <div className="text-[10px] font-mono-num font-bold uppercase tracking-widest text-amber-300">
                            PARTIDA DE SQUAD ATIVA
                          </div>
                          <div className="text-xs font-bold text-white truncate">
                            Líder {pendingLaunch.leaderNick} iniciou o combate
                          </div>
                          <div className="text-[11px] text-slate-300">
                            {getFormatDisplayLabel(pendingLaunch.gameFormat)} ·{' '}
                            {getMapMeta(normalizeMapId(pendingLaunch.mapId)).name}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          onUiClick();
                          onToggleInbox(false);
                          onJoinSquadLaunch(pendingLaunch);
                        }}
                        className="w-full min-h-[40px] rounded-md bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold uppercase tracking-wide flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>Entrar na Partida do Squad</span>
                      </button>
                    </div>
                  )}

                  {showSquadInvitesInTab &&
                    incomingSquadInvites.map((inv) => (
                      <div
                        key={`drawer-${inv.squadId}-${inv.fromPlayerId}`}
                        className="p-3 rounded-lg bg-sky-950/30 border border-sky-400/45 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <SquadTacticalCrest className="w-8 h-8 shrink-0" />
                          <div className="min-w-0">
                            <div className="text-[10px] font-mono-num font-bold uppercase tracking-widest text-sky-300">
                              CONVITE DE ESQUADRÃO
                            </div>
                            <div className="text-xs font-bold text-white truncate">{inv.fromNick}</div>
                            <div className="text-[11px] text-slate-300">
                              {getFormatDisplayLabel(inv.gameFormat ?? 'br')} · Nv. {inv.fromLevel}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => onRespondSquadInvite(inv, true)}
                            className="min-h-[36px] px-3 rounded-md bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold cursor-pointer"
                          >
                            Aceitar
                          </button>
                          <button
                            type="button"
                            onClick={() => onRespondSquadInvite(inv, false)}
                            className="min-h-[36px] px-2.5 rounded-md bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 cursor-pointer"
                          >
                            Recusar
                          </button>
                        </div>
                      </div>
                    ))}

                  {showFriendReqsInTab &&
                    incomingFriendReqs.map((req) => (
                      <div
                        key={`drawer-req-${req.fromPlayerId}`}
                        className="p-3 rounded-lg bg-emerald-950/30 border border-emerald-400/45 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <SocialFriendCrest className="w-8 h-8 shrink-0" />
                          <div className="min-w-0">
                            <div className="text-[10px] font-mono-num font-bold uppercase tracking-widest text-emerald-300">
                              PEDIDO DE AMIZADE
                            </div>
                            <div className="text-xs font-bold text-white truncate">{req.fromNick}</div>
                            <div className="text-[11px] font-mono-num text-slate-300">
                              ID {req.fromPlayerId} · Nv. {req.fromLevel}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => onRespondFriendRequest(req.fromPlayerId, true)}
                            className="min-h-[36px] px-3 rounded-md bg-emerald-400 hover:bg-emerald-300 text-slate-950 text-xs font-bold cursor-pointer"
                          >
                            Aceitar
                          </button>
                          <button
                            type="button"
                            onClick={() => onRespondFriendRequest(req.fromPlayerId, false)}
                            className="min-h-[36px] px-2.5 rounded-md bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 cursor-pointer"
                          >
                            Recusar
                          </button>
                        </div>
                      </div>
                    ))}

                  {filteredFeedItems.map((item) => {
                    const theme = THEME_BY_ACCENT[item.accent];
                    return (
                      <div
                        key={`drawer-${item.id}`}
                        className={`p-3 rounded-lg bg-[#0d1526] border ${theme.border} flex items-center justify-between gap-3`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <GameNotificationEmblem kind={item.kind} className="w-8 h-8 shrink-0" />
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className={`text-[9px] font-mono-num font-bold uppercase tracking-widest truncate ${theme.kicker}`}>
                                {getKindKicker(item.kind)}
                              </span>
                              <span className="text-[10px] font-mono-num text-slate-500 shrink-0">
                                {formatRelativeTime(item.createdAt)}
                              </span>
                            </div>
                            <div className="text-xs font-bold text-white truncate">{item.title}</div>
                            <div className="text-[11px] text-slate-300 truncate">{item.detail}</div>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {item.actionLabel && (item.meta?.playerId || item.meta?.openUpdate) && (
                            <button
                              type="button"
                              onClick={() => {
                                onUiClick();
                                if (item.meta?.openUpdate) {
                                  onToggleInbox(false);
                                  onOpenUpdatePrompt?.();
                                } else if (item.meta?.playerId) {
                                  onInviteFriendById(item.meta.playerId);
                                }
                                onDismissFeedItem(item.id);
                              }}
                              className={`min-h-[36px] px-2.5 rounded-md border text-xs font-bold cursor-pointer ${
                                item.meta?.openUpdate
                                  ? 'bg-amber-400 hover:bg-amber-300 border-amber-300 text-slate-950'
                                  : 'bg-sky-500/20 hover:bg-sky-500/35 border-sky-400/40 text-sky-200'
                              }`}
                            >
                              {item.actionLabel}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onDismissFeedItem(item.id)}
                            className="p-1.5 text-slate-400 hover:text-white cursor-pointer"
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
