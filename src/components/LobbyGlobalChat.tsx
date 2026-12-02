import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Globe,
  Loader2,
  MessageSquare,
  Send,
  Shield,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { useFirebase } from '../contexts/FirebaseContext';
import {
  CloudChatMessage,
  deleteRegionChatMessage,
  sendRegionChatMessage,
  subscribeRegionChat,
} from '../firebase';
import {
  CHAT_CHANNELS,
  CHAT_MAX_LENGTH,
  ChatRegionChannel,
  censorDisplayText,
  detectPlayerRegionChannel,
  filterChatMessage,
  loadChatStrictFilterPref,
  saveChatStrictFilterPref,
  savePreferredChatChannel,
} from '../game/chatFilter';
import { resolveRankTier } from '../game/constants';
import { ElitePassEmblemSvg } from '../game/partnershipPass';
import { GoogleLogoSvg } from './CloudAccountModal';
import { VerifiedVBadge } from './VerifiedVBadge';

interface LobbyGlobalChatProps {
  playerId: string;
  playerNick: string;
  playerLevel: number;
  playerRankPoints: number;
  playerVerified: boolean;
  playerElitePass: boolean;
  onUiClick: () => void;
}

const QUICK_PHRASES: Record<ChatRegionChannel, string[]> = {
  BR: ['Bora Squad!', 'Alguém X1?', 'Partiu Rankeada!', 'GG Booyah!'],
  LATAM: ['¡Vamos Squad!', '¿Alguien PVP?', '¡Vamos Clasificatoria!', '¡GG Booyah!'],
  NA: ['Squad up!', 'Anyone 1v1?', 'Ranked push!', 'GG Booyah!'],
  EU: ['Squad up!', '1v1 Clash?', 'Ranked match!', 'GG!'],
  GLOBAL: ['Bora Squad!', '1v1 Clash?', 'Ranked?', 'GG Booyah!'],
};

const SEND_COOLDOWN_MS = 2500;

export const LobbyGlobalChat: React.FC<LobbyGlobalChatProps> = ({
  playerId,
  playerNick,
  playerLevel,
  playerRankPoints,
  playerVerified,
  playerElitePass,
  onUiClick,
}) => {
  const { user, authReady, signingIn, signInWithGoogle } = useFirebase();
  const [open, setOpen] = useState(false);
  const [channel, setChannel] = useState<ChatRegionChannel>(() => detectPlayerRegionChannel());
  const detectedRegion = useMemo(() => detectPlayerRegionChannel(), []);
  const [strictFilter, setStrictFilter] = useState<boolean>(() => loadChatStrictFilterPref());
  const [messages, setMessages] = useState<CloudChatMessage[]>([]);
  const [loadingChannel, setLoadingChannel] = useState(false);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'warn' | 'info' | 'err'; text: string } | null>(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const [cooldownLeftSec, setCooldownLeftSec] = useState(0);

  const lastSentAtRef = useRef<number>(0);
  const lastSentTextRef = useRef<string>('');
  const lastSeenMsgIdRef = useRef<string | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const openRef = useRef(open);
  openRef.current = open;

  const activeChannelMeta = useMemo(
    () => CHAT_CHANNELS.find((c) => c.id === channel) || CHAT_CHANNELS[0],
    [channel],
  );

  // Subscribe to the active regional Firestore channel only when authenticated
  useEffect(() => {
    if (!authReady || !user) {
      setMessages([]);
      setLoadingChannel(false);
      setUnreadCount(0);
      return;
    }

    setLoadingChannel(true);
    lastSeenMsgIdRef.current = null;
    let firstSnap = true;
    const unsub = subscribeRegionChat(
      channel,
      (nextMsgs) => {
        setMessages(nextMsgs);
        setLoadingChannel(false);
        const latest = nextMsgs[nextMsgs.length - 1];
        if (firstSnap) {
          firstSnap = false;
          lastSeenMsgIdRef.current = latest?.id ?? null;
          setUnreadCount(0);
        } else if (latest && latest.id !== lastSeenMsgIdRef.current) {
          lastSeenMsgIdRef.current = latest.id;
          if (!openRef.current && latest.senderUid !== user.uid) {
            setUnreadCount((c) => Math.min(99, c + 1));
          }
        }
      },
      () => {
        setLoadingChannel(false);
        setNotice({ kind: 'err', text: 'Não foi possível carregar o chat regional agora.' });
      },
    );

    return () => {
      unsub();
    };
  }, [authReady, user, channel]);

  // Auto-scroll to newest message when open or new messages arrive
  useEffect(() => {
    if (!open) return;
    setUnreadCount(0);
    const el = scrollRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [open, messages]);

  // Cooldown tick display
  useEffect(() => {
    if (cooldownLeftSec <= 0) return;
    const id = window.setInterval(() => {
      const rem = Math.max(0, Math.ceil((lastSentAtRef.current + SEND_COOLDOWN_MS - Date.now()) / 1000));
      setCooldownLeftSec(rem);
    }, 250);
    return () => window.clearInterval(id);
  }, [cooldownLeftSec]);

  // Clear notice after 3.5s
  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(null), 3600);
    return () => window.clearTimeout(t);
  }, [notice]);

  const handleSelectChannel = (nextCh: ChatRegionChannel) => {
    if (nextCh === channel) return;
    onUiClick();
    setChannel(nextCh);
    savePreferredChatChannel(nextCh);
    setUnreadCount(0);
    setNotice(null);
  };

  const handleToggleStrictFilter = () => {
    onUiClick();
    setStrictFilter((prev) => {
      const next = !prev;
      saveChatStrictFilterPref(next);
      setNotice({
        kind: 'info',
        text: next
          ? 'Filtro rigoroso ativado: bloqueia envio com palavras proibidas.'
          : 'Filtro automático ativado: substitui palavras proibidas por ***.',
      });
      return next;
    });
  };

  const handleSendText = async (rawText: string) => {
    if (!user) return;
    const now = Date.now();
    if (now - lastSentAtRef.current < SEND_COOLDOWN_MS) {
      const rem = Math.max(1, Math.ceil((lastSentAtRef.current + SEND_COOLDOWN_MS - now) / 1000));
      setCooldownLeftSec(rem);
      setNotice({ kind: 'warn', text: `Aguarde ${rem}s antes de enviar outra mensagem.` });
      return;
    }

    const filtered = filterChatMessage(rawText, strictFilter);
    if (!filtered.ok) {
      setNotice({ kind: 'warn', text: filtered.blockedReason || 'Mensagem bloqueada pelo filtro.' });
      return;
    }

    if (
      filtered.sanitizedText.toLowerCase() === lastSentTextRef.current.toLowerCase() &&
      now - lastSentAtRef.current < 12000
    ) {
      setNotice({ kind: 'warn', text: 'Evite repetir a mesma mensagem em seguida.' });
      return;
    }

    setSending(true);
    try {
      await sendRegionChatMessage({
        channel,
        playerId,
        senderNick: playerNick,
        senderLevel: playerLevel,
        senderRankPoints: playerRankPoints,
        senderVerified: playerVerified,
        senderElitePass: playerElitePass,
        text: filtered.sanitizedText,
      });
      lastSentAtRef.current = Date.now();
      lastSentTextRef.current = filtered.sanitizedText;
      setCooldownLeftSec(Math.ceil(SEND_COOLDOWN_MS / 1000));
      setDraft('');
      if (filtered.censored) {
        setNotice({ kind: 'info', text: 'Palavras proibidas foram censuradas automaticamente.' });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('Quota exceeded')) {
        setNotice({ kind: 'err', text: 'Cota diária do Firestore excedida.' });
      } else {
        setNotice({ kind: 'err', text: 'Erro ao enviar mensagem. Tente novamente.' });
      }
    } finally {
      setSending(false);
    }
  };

  const handleDeleteMessage = async (msgId: string) => {
    onUiClick();
    try {
      await deleteRegionChatMessage(channel, msgId);
    } catch {
      setNotice({ kind: 'err', text: 'Não foi possível apagar a mensagem.' });
    }
  };

  const latestMsg = messages.length > 0 ? messages[messages.length - 1] : null;

  return (
    <div className="pointer-events-auto relative">
      {/* Collapsed Free Fire-style Global Chat Preview Ticker */}
      {!open && (
        <button
          type="button"
          onClick={() => {
            onUiClick();
            setOpen(true);
            setUnreadCount(0);
          }}
          className="group flex items-center gap-2 max-w-[230px] sm:max-w-[310px] h-9 px-2.5 rounded-lg bg-[#090f1d]/92 hover:bg-[#111b30] border border-white/15 hover:border-amber-400/60 shadow-lg text-left transition-colors cursor-pointer"
          title="Abrir Chat Global do Lobby"
        >
          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-400/45 text-[10px] font-black text-amber-200 shrink-0">
            <span>{activeChannelMeta.flag}</span>
            <span>{activeChannelMeta.shortLabel}</span>
          </span>
          <MessageSquare className="w-3.5 h-3.5 text-sky-300 shrink-0" />
          <span className="text-[11px] text-slate-200 truncate flex-1">
            {!user ? (
              <span className="text-slate-300">Chat Global · Entrar com Google</span>
            ) : latestMsg ? (
              <>
                <span className="font-bold text-amber-200">{latestMsg.senderNick}: </span>
                <span className="text-slate-200">{censorDisplayText(latestMsg.text)}</span>
              </>
            ) : (
              <span className="text-slate-400">Chat {activeChannelMeta.label} · Clique para falar</span>
            )}
          </span>
          {unreadCount > 0 && (
            <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-mono-num font-bold flex items-center justify-center shrink-0">
              {unreadCount > 9 ? '9+' : unreadCount}
            </span>
          )}
        </button>
      )}

      {/* Expanded Tactical Regional Chat Drawer */}
      {open && (
        <div
          className="fixed left-2.5 sm:left-5 bottom-16 sm:bottom-20 z-40 w-[min(94vw,405px)] h-[min(66dvh,460px)] rounded-xl bg-[#090f1d]/96 border border-white/18 shadow-2xl flex flex-col overflow-hidden text-slate-100"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 bg-[#0d1629] border-b border-white/10">
            <div className="flex items-center gap-2 min-w-0">
              <Globe className="w-4 h-4 text-amber-400 shrink-0" />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="font-display text-xs font-extrabold tracking-wider text-white uppercase">
                    Chat Global
                  </span>
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-sky-500/20 border border-sky-400/40 text-sky-200">
                    {activeChannelMeta.flag} {activeChannelMeta.label}
                  </span>
                </div>
                <div className="text-[10px] text-slate-400 truncate">
                  {channel === detectedRegion ? 'Região detectada automaticamente' : activeChannelMeta.description}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={handleToggleStrictFilter}
                title={
                  strictFilter
                    ? 'Filtro de palavras proibidas: Bloqueio Rigoroso (clique para alternar para Censura ***)'
                    : 'Filtro de palavras proibidas: Censura Automática *** (clique para Bloqueio Rigoroso)'
                }
                className={`h-7 px-2 rounded-md border text-[10px] font-bold flex items-center gap-1 cursor-pointer transition-colors ${
                  strictFilter
                    ? 'bg-emerald-500/18 border-emerald-400/50 text-emerald-200'
                    : 'bg-amber-500/18 border-amber-400/50 text-amber-200'
                }`}
              >
                {strictFilter ? <ShieldCheck className="w-3.5 h-3.5" /> : <Shield className="w-3.5 h-3.5" />}
                <span className="hidden sm:inline">{strictFilter ? 'Bloqueio' : 'Censura'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onUiClick();
                  setOpen(false);
                }}
                aria-label="Fechar chat"
                className="w-7 h-7 rounded-md bg-white/8 hover:bg-white/16 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Regional Channel Tabs */}
          <div className="flex items-center gap-1 px-2.5 py-2 bg-[#0b1324] border-b border-white/10 overflow-x-auto">
            {CHAT_CHANNELS.map((ch) => {
              const active = ch.id === channel;
              const isAuto = ch.id === detectedRegion;
              return (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => handleSelectChannel(ch.id)}
                  className={`px-2 py-1 rounded-md text-[11px] font-bold flex items-center gap-1 whitespace-nowrap shrink-0 border transition-colors cursor-pointer ${
                    active
                      ? 'bg-amber-400 text-slate-950 border-amber-200'
                      : 'bg-slate-900/90 text-slate-300 border-white/10 hover:border-amber-400/40 hover:text-white'
                  }`}
                  title={isAuto ? `${ch.label} (Sua região)` : ch.label}
                >
                  <span>{ch.flag}</span>
                  <span>{ch.shortLabel}</span>
                  {isAuto && !active && (
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                  )}
                </button>
              );
            })}
          </div>

          {/* Live Feed */}
          <div
            ref={scrollRef}
            className="flex-1 min-h-0 overflow-y-auto px-3 py-2.5 space-y-2"
          >
            {!user ? (
              <div className="h-full flex flex-col items-center justify-center text-center px-4 gap-3">
                <div className="w-11 h-11 rounded-xl bg-sky-500/18 border border-sky-400/40 flex items-center justify-center text-sky-300">
                  <MessageSquare className="w-5 h-5" />
                </div>
                <div className="space-y-1">
                  <div className="font-display text-sm font-extrabold text-white">
                    Conecte-se ao Chat Regional
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Entre com sua conta Google para ler e enviar mensagens no canal{' '}
                    <span className="text-amber-300 font-bold">{activeChannelMeta.label}</span> com proteção anti-spam e filtro de palavras proibidas.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={signingIn}
                  onClick={() => void signInWithGoogle()}
                  className="h-9 px-4 rounded-lg bg-white hover:bg-slate-100 disabled:opacity-60 text-slate-900 font-bold text-xs flex items-center gap-2 shadow cursor-pointer"
                >
                  {signingIn ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-slate-700" />
                  ) : (
                    <GoogleLogoSvg className="w-3.5 h-3.5" />
                  )}
                  <span>{signingIn ? 'Conectando...' : 'Entrar com Google'}</span>
                </button>
              </div>
            ) : loadingChannel ? (
              <div className="h-full flex items-center justify-center gap-2 text-xs text-slate-400">
                <Loader2 className="w-4 h-4 animate-spin text-amber-400" />
                <span>Conectando ao canal {activeChannelMeta.label}...</span>
              </div>
            ) : messages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center px-4 gap-2 text-slate-400">
                <Globe className="w-6 h-6 text-slate-500" />
                <div className="text-xs font-semibold text-slate-300">
                  Nenhuma mensagem em {activeChannelMeta.label} ainda
                </div>
                <div className="text-[11px] text-slate-500">
                  Envie a primeira mensagem ou chame jogadores para o Squad!
                </div>
              </div>
            ) : (
              messages.map((m) => {
                const isMine = user.uid === m.senderUid;
                const tier = resolveRankTier(m.senderRankPoints);
                const timeStr = new Date(m.createdAtMs).toLocaleTimeString('pt-BR', {
                  hour: '2-digit',
                  minute: '2-digit',
                });
                return (
                  <div
                    key={m.id}
                    className={`rounded-lg px-2.5 py-2 border text-xs ${
                      isMine
                        ? 'bg-amber-500/12 border-amber-400/35'
                        : 'bg-slate-900/85 border-white/8'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-0.5">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span
                          className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-slate-950/90 border border-white/10 shrink-0"
                          style={{ color: tier.color }}
                        >
                          {tier.name}
                        </span>
                        {m.senderVerified && <VerifiedVBadge size="xs" />}
                        {m.senderElitePass && <ElitePassEmblemSvg className="w-3.5 h-3.5 shrink-0" />}
                        <span
                          className={`font-bold truncate ${
                            isMine ? 'text-amber-300' : 'text-sky-200'
                          }`}
                        >
                          {m.senderNick}
                        </span>
                        <span className="text-[10px] font-mono-num text-slate-500 shrink-0">
                          NV.{m.senderLevel}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="text-[10px] font-mono-num text-slate-500">{timeStr}</span>
                        {isMine && (
                          <button
                            type="button"
                            onClick={() => void handleDeleteMessage(m.id)}
                            title="Apagar minha mensagem"
                            className="text-slate-500 hover:text-rose-400 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>
                    <p className="text-slate-100 break-words leading-snug">
                      {censorDisplayText(m.text)}
                    </p>
                  </div>
                );
              })
            )}
          </div>

          {/* Moderation Notice */}
          {notice && (
            <div
              className={`mx-2.5 mb-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold flex items-center gap-1.5 ${
                notice.kind === 'err'
                  ? 'bg-rose-500/18 border-rose-400/45 text-rose-200'
                  : notice.kind === 'warn'
                    ? 'bg-amber-500/18 border-amber-400/45 text-amber-200'
                    : 'bg-sky-500/18 border-sky-400/45 text-sky-200'
              }`}
            >
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span className="leading-tight">{notice.text}</span>
            </div>
          )}

          {/* Quick-Chat Phrases + Composer */}
          {user && (
            <div className="px-2.5 pb-2.5 pt-1.5 bg-[#0d1629] border-t border-white/10 space-y-1.5">
              <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
                {QUICK_PHRASES[channel].map((phrase) => (
                  <button
                    key={phrase}
                    type="button"
                    disabled={sending}
                    onClick={() => void handleSendText(phrase)}
                    className="px-2 py-0.5 rounded bg-slate-900 hover:bg-slate-800 border border-white/10 hover:border-amber-400/45 text-[10px] font-semibold text-slate-300 hover:text-amber-200 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                  >
                    {phrase}
                  </button>
                ))}
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleSendText(draft);
                }}
                className="flex items-center gap-1.5"
              >
                <div className="relative flex-1 min-w-0">
                  <input
                    type="text"
                    value={draft}
                    maxLength={CHAT_MAX_LENGTH}
                    onChange={(e) => setDraft(e.target.value)}
                    placeholder={`Falar em ${activeChannelMeta.label}...`}
                    className="w-full h-9 pl-3 pr-11 rounded-lg bg-slate-950 border border-white/15 focus:border-amber-400/70 focus:outline-none text-xs text-white placeholder:text-slate-500"
                  />
                  <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[9px] font-mono-num text-slate-500 pointer-events-none">
                    {draft.length}/{CHAT_MAX_LENGTH}
                  </span>
                </div>
                <button
                  type="submit"
                  disabled={sending || !draft.trim() || cooldownLeftSec > 0}
                  className="h-9 px-3 rounded-lg bg-amber-400 hover:bg-amber-300 disabled:opacity-45 text-slate-950 font-extrabold text-xs flex items-center justify-center gap-1 cursor-pointer transition-colors shrink-0"
                  title="Enviar mensagem"
                >
                  {sending ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : cooldownLeftSec > 0 ? (
                    <span className="font-mono-num text-[11px]">{cooldownLeftSec}s</span>
                  ) : (
                    <Send className="w-3.5 h-3.5" />
                  )}
                </button>
              </form>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
