import React, { useEffect, useMemo, useState } from 'react';
import { Crown, LogOut, MessageSquare, Plus, Send, Shield, Trophy, Users, X } from 'lucide-react';
import { useFirebase } from '../contexts/FirebaseContext';
import {
  CloudClan,
  CloudClanMessage,
  createCloudClan,
  joinCloudClan,
  leaveCloudClan,
  sanitizeClanTag,
  sendClanChatMessage,
  subscribeClanMessages,
  subscribePublicClans,
} from '../firebase';

interface ClanModalProps {
  open: boolean;
  onClose: () => void;
  playerNick: string;
  rankedPoints: number;
  currentClanId?: string;
  onClanChanged: (clan: { clanId?: string; clanTag?: string; clanName?: string }) => void;
  onOpenCloudAuth: () => void;
  onUiClick: () => void;
}

export const ClanModal: React.FC<ClanModalProps> = ({
  open,
  onClose,
  playerNick,
  rankedPoints,
  currentClanId,
  onClanChanged,
  onOpenCloudAuth,
  onUiClick,
}) => {
  const { user } = useFirebase();
  const [clans, setClans] = useState<CloudClan[]>([]);
  const [tab, setTab] = useState<'my' | 'browse' | 'create'>('browse');
  const [name, setName] = useState('');
  const [tag, setTag] = useState('');
  const [motto, setMotto] = useState('Rumo ao Mestre · Squad ativo todo dia!');
  const [messages, setMessages] = useState<CloudClanMessage[]>([]);
  const [chatText, setChatText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !user) return;
    const unsub = subscribePublicClans(
      (list) => setClans(list),
      () => setError('Não foi possível sincronizar a lista de clãs.'),
    );
    return () => unsub();
  }, [open, user]);

  const myClan = useMemo(() => {
    if (!user) return null;
    return (
      clans.find((c) => c.memberUids.includes(user.uid)) ||
      (currentClanId ? clans.find((c) => c.id === currentClanId) : null) ||
      null
    );
  }, [clans, user, currentClanId]);

  useEffect(() => {
    if (!open) return;
    if (myClan) {
      setTab('my');
      onClanChanged({ clanId: myClan.id, clanTag: myClan.tag, clanName: myClan.name });
    }
  }, [open, myClan?.id]);

  useEffect(() => {
    if (!open || !myClan || !user) {
      setMessages([]);
      return;
    }
    const unsub = subscribeClanMessages(myClan.id, setMessages);
    return () => unsub();
  }, [open, myClan?.id, user]);

  if (!open) return null;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    onUiClick();
    setError(null);
    setBusy(true);
    try {
      const created = await createCloudClan({
        name,
        tag,
        motto,
        leaderNick: playerNick,
        initialPoints: rankedPoints,
      });
      onClanChanged({ clanId: created.id, clanTag: created.tag, clanName: created.name });
      setTab('my');
      setName('');
      setTag('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao criar clã.');
    } finally {
      setBusy(false);
    }
  };

  const handleJoin = async (clan: CloudClan) => {
    onUiClick();
    setError(null);
    setBusy(true);
    try {
      await joinCloudClan(clan, rankedPoints);
      onClanChanged({ clanId: clan.id, clanTag: clan.tag, clanName: clan.name });
      setTab('my');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao entrar no clã.');
    } finally {
      setBusy(false);
    }
  };

  const handleLeave = async () => {
    if (!myClan) return;
    onUiClick();
    setError(null);
    setBusy(true);
    try {
      await leaveCloudClan(myClan);
      onClanChanged({ clanId: undefined, clanTag: undefined, clanName: undefined });
      setTab('browse');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao sair do clã.');
    } finally {
      setBusy(false);
    }
  };

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!myClan || !chatText.trim()) return;
    const textToSend = chatText.trim();
    setChatText('');
    try {
      await sendClanChatMessage(myClan.id, playerNick, textToSend);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao enviar mensagem.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-md p-3"
      data-hud-interactive="true"
    >
      <div className="w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-2xl border border-indigo-400/35 bg-slate-900/95 shadow-2xl">
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 px-5 py-3.5 bg-slate-900/95 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-500/20 border border-indigo-400/40 flex items-center justify-center">
              <Shield className="w-5 h-5 text-indigo-300" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-black text-white tracking-tight">
                CLÃS &amp; GUILDAS OFICIAIS
              </h2>
              <p className="text-[11px] text-slate-400">
                Exiba sua [TAG] no nick, dispute o ranking de guildas e converse no chat privado
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              onUiClick();
              onClose();
            }}
            className="w-8 h-8 rounded-lg border border-white/10 bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {!user ? (
            <div className="rounded-xl border border-indigo-400/30 bg-indigo-500/10 p-6 text-center space-y-3">
              <Shield className="w-10 h-10 text-indigo-300 mx-auto" />
              <div className="text-sm font-black text-white">Conecte sua conta para entrar ou criar um Clã</div>
              <p className="text-xs text-slate-300 max-w-md mx-auto">
                Os Clãs e Guildas são salvos em tempo real na nuvem Firebase com chat exclusivo para membros.
              </p>
              <button
                type="button"
                onClick={() => {
                  onUiClick();
                  onClose();
                  onOpenCloudAuth();
                }}
                className="px-5 py-2.5 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white font-black text-xs cursor-pointer"
              >
                FAZER LOGIN COM GMAIL OU EMAIL
              </button>
            </div>
          ) : (
            <>
              {error && (
                <div className="px-3.5 py-2.5 rounded-lg bg-rose-500/15 border border-rose-400/35 text-xs text-rose-200 font-semibold">
                  {error}
                </div>
              )}

              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onUiClick();
                    setTab('my');
                  }}
                  className={`py-2 rounded-xl border text-xs font-black cursor-pointer ${
                    tab === 'my'
                      ? 'bg-indigo-500/20 border-indigo-400 text-indigo-200'
                      : 'bg-slate-950/70 border-white/10 text-slate-400'
                  }`}
                >
                  Meu Clã {myClan ? `[${myClan.tag}]` : ''}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onUiClick();
                    setTab('browse');
                  }}
                  className={`py-2 rounded-xl border text-xs font-black cursor-pointer ${
                    tab === 'browse'
                      ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                      : 'bg-slate-950/70 border-white/10 text-slate-400'
                  }`}
                >
                  Ranking ({clans.length})
                </button>
                <button
                  type="button"
                  disabled={Boolean(myClan)}
                  onClick={() => {
                    onUiClick();
                    setTab('create');
                  }}
                  className={`py-2 rounded-xl border text-xs font-black cursor-pointer disabled:opacity-40 ${
                    tab === 'create'
                      ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                      : 'bg-slate-950/70 border-white/10 text-slate-400'
                  }`}
                >
                  + Criar Clã
                </button>
              </div>

              {tab === 'my' && (
                myClan ? (
                  <div className="space-y-4">
                    <div className="rounded-xl border border-indigo-400/35 bg-indigo-500/10 p-4 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 rounded bg-indigo-500 text-white font-mono-num font-black text-xs">
                            [{myClan.tag}]
                          </span>
                          <span className="text-base font-black text-white">{myClan.name}</span>
                        </div>
                        <p className="text-xs text-slate-300 mt-1">{myClan.motto}</p>
                        <div className="flex items-center gap-3 mt-2 text-[11px] text-slate-400">
                          <span className="flex items-center gap-1">
                            <Crown className="w-3.5 h-3.5 text-amber-400" />
                            Líder: {myClan.leaderNick}
                          </span>
                          <span className="flex items-center gap-1">
                            <Users className="w-3.5 h-3.5 text-sky-400" />
                            {myClan.memberCount}/30 membros
                          </span>
                          <span className="flex items-center gap-1">
                            <Trophy className="w-3.5 h-3.5 text-amber-400" />
                            {myClan.totalPoints} pts
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleLeave()}
                        className="px-3 py-2 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/40 text-xs font-bold text-rose-200 flex items-center gap-1.5 cursor-pointer"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>{myClan.leaderUid === user.uid ? 'Encerrar Clã' : 'Sair do Clã'}</span>
                      </button>
                    </div>

                    {/* Private Clan Chat */}
                    <div className="rounded-xl border border-white/10 bg-slate-950/80 p-3.5 space-y-3">
                      <div className="text-xs font-bold text-indigo-300 flex items-center gap-1.5">
                        <MessageSquare className="w-3.5 h-3.5" />
                        <span>Chat Exclusivo do Clã [{myClan.tag}]</span>
                      </div>
                      <div className="h-44 overflow-y-auto space-y-2 pr-1">
                        {messages.length === 0 ? (
                          <div className="text-center text-xs text-slate-500 py-10">
                            Nenhuma mensagem ainda. Mande um salve para sua guilda!
                          </div>
                        ) : (
                          messages.map((m) => (
                            <div key={m.id} className="text-xs bg-slate-900/90 border border-white/5 rounded-lg px-3 py-2">
                              <span className="font-bold text-indigo-300">{m.senderNick}: </span>
                              <span className="text-slate-100">{m.text}</span>
                            </div>
                          ))
                        )}
                      </div>
                      <form onSubmit={(e) => void handleSendChat(e)} className="flex gap-2">
                        <input
                          type="text"
                          value={chatText}
                          maxLength={200}
                          onChange={(e) => setChatText(e.target.value)}
                          placeholder="Escreva para o clã..."
                          className="flex-1 px-3 py-2 rounded-lg bg-slate-900 border border-white/15 text-xs text-white focus:outline-none focus:border-indigo-400"
                        />
                        <button
                          type="submit"
                          className="px-3.5 py-2 rounded-lg bg-indigo-500 hover:bg-indigo-400 text-white font-bold text-xs flex items-center gap-1 cursor-pointer"
                        >
                          <Send className="w-3.5 h-3.5" />
                          Enviar
                        </button>
                      </form>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-xl border border-white/10 bg-slate-950/60 p-6 text-center space-y-3">
                    <p className="text-xs text-slate-300">Você ainda não faz parte de nenhuma guilda.</p>
                    <div className="flex justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => setTab('browse')}
                        className="px-4 py-2 rounded-lg bg-amber-500/20 border border-amber-400/40 text-amber-200 text-xs font-bold cursor-pointer"
                      >
                        Explorar Guildas
                      </button>
                      <button
                        type="button"
                        onClick={() => setTab('create')}
                        className="px-4 py-2 rounded-lg bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-xs font-bold cursor-pointer"
                      >
                        Criar Meu Clã
                      </button>
                    </div>
                  </div>
                )
              )}

              {tab === 'browse' && (
                <div className="space-y-2">
                  {clans.length === 0 ? (
                    <div className="rounded-xl border border-white/10 bg-slate-950/60 p-6 text-center text-xs text-slate-400">
                      Nenhum clã registrado ainda. Seja o fundador da primeira guilda oficial!
                    </div>
                  ) : (
                    clans.map((c, idx) => {
                      const isMember = c.memberUids.includes(user.uid);
                      return (
                        <div
                          key={c.id}
                          className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-slate-950/80 border border-white/10"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-black text-white flex items-center gap-1.5">
                              <span className="font-mono-num text-amber-400">#{idx + 1}</span>
                              <span className="px-1.5 py-0.5 rounded bg-indigo-500/30 border border-indigo-400/40 text-indigo-200 font-mono-num text-[10px]">
                                [{c.tag}]
                              </span>
                              <span className="truncate">{c.name}</span>
                            </div>
                            <div className="text-[11px] text-slate-400 truncate mt-0.5">
                              {c.motto} · Líder: {c.leaderNick} · {c.memberCount}/30 · {c.totalPoints} pts
                            </div>
                          </div>
                          {isMember ? (
                            <span className="px-2.5 py-1 rounded-lg bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-[11px] font-bold">
                              SEU CLÃ
                            </span>
                          ) : (
                            <button
                              type="button"
                              disabled={busy || Boolean(myClan) || c.memberCount >= 30}
                              onClick={() => void handleJoin(c)}
                              className="px-3 py-1.5 rounded-lg bg-indigo-500 hover:bg-indigo-400 text-white text-xs font-bold cursor-pointer disabled:opacity-40"
                            >
                              Entrar
                            </button>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              )}

              {tab === 'create' && (
                <form onSubmit={(e) => void handleCreate(e)} className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-bold text-slate-300 mb-1">Nome do Clã</label>
                      <input
                        type="text"
                        required
                        minLength={2}
                        maxLength={32}
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Ex: Tropa do Capa Pro"
                        className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-white/15 text-xs text-white focus:outline-none focus:border-emerald-400"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-300 mb-1">TAG (2–5 letras)</label>
                      <input
                        type="text"
                        required
                        minLength={2}
                        maxLength={5}
                        value={tag}
                        onChange={(e) => setTag(sanitizeClanTag(e.target.value))}
                        placeholder="Ex: PRO"
                        className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-white/15 text-xs font-mono-num uppercase text-white focus:outline-none focus:border-emerald-400"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-300 mb-1">Lema da Guilda</label>
                    <input
                      type="text"
                      maxLength={120}
                      value={motto}
                      onChange={(e) => setMotto(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-white/15 text-xs text-white focus:outline-none focus:border-emerald-400"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Plus className="w-4 h-4" />
                    <span>{busy ? 'CRIANDO CLÃ...' : 'FUNDAR CLÃ OFICIAL NA NUVEM'}</span>
                  </button>
                </form>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
