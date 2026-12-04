import React, { useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Crown,
  Link2,
  ShieldCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { BASE_CHARACTERS, HEROES } from '../game/constants';
import type { FriendItem } from '../game/types';

interface SquadTeamModalProps {
  localPlayerId: string;
  localNick: string;
  localLevel: number;
  localHeroLabel: string;
  localReady: boolean;
  squadFriends: FriendItem[];
  squadLeaderId: string | null;
  onToggleLocalReady: () => void;
  onJoinByTeamCode: (code: string) => { ok: boolean; message: string };
  onKickSquadMember: (id: string) => void;
  onOpenFriends: () => void;
  onCopyInviteLink?: () => void;
  onClose: () => void;
  onUiClick: () => void;
}

export const SquadTeamModal: React.FC<SquadTeamModalProps> = ({
  localPlayerId,
  localNick,
  localLevel,
  localHeroLabel,
  localReady,
  squadFriends,
  squadLeaderId,
  onToggleLocalReady,
  onJoinByTeamCode,
  onKickSquadMember,
  onOpenFriends,
  onCopyInviteLink,
  onClose,
  onUiClick,
}) => {
  const [teamCodeInput, setTeamCodeInput] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [joinFeedback, setJoinFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const isLocalLeader = !squadLeaderId || squadLeaderId === localPlayerId;
  const totalInSquad = 1 + squadFriends.length;

  const handleCopyCode = () => {
    onUiClick();
    try {
      void navigator.clipboard?.writeText(localPlayerId);
    } catch {
      // ignore clipboard errors
    }
    setCopiedCode(true);
    window.setTimeout(() => setCopiedCode(false), 1800);
  };

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onUiClick();
    const res = onJoinByTeamCode(teamCodeInput);
    setJoinFeedback({ ok: res.ok, text: res.message });
    if (res.ok) {
      setTeamCodeInput('');
    }
  };

  const emptySlotsCount = Math.max(0, 3 - squadFriends.length);

  return (
    <div className="fixed inset-0 z-[110] bg-slate-950/90 flex items-center justify-center p-3 sm:p-5 pointer-events-auto">
      <div className="w-full max-w-2xl rounded-2xl bg-[#0b1322] border border-sky-400/40 shadow-[0_24px_80px_rgba(0,0,0,0.85)] overflow-hidden text-slate-100 flex flex-col max-h-[90dvh]">
        {/* Header */}
        <header className="px-5 py-4 bg-[#101b30] border-b border-white/10 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-sky-500/20 border border-sky-400/45 flex items-center justify-center text-sky-300 shrink-0">
              <Users className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-base sm:text-lg font-black text-white truncate">
                Esquadrão &amp; Código de Equipe
              </h2>
              <div className="text-xs text-slate-400 font-mono-num">
                {totalInSquad}/4 jogadores na equipe · {localReady ? 'Você está Pronto' : 'Aguardando confirmação'}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              onUiClick();
              onClose();
            }}
            className="w-9 h-9 rounded-lg bg-white/5 hover:bg-white/15 flex items-center justify-center text-slate-300 hover:text-white cursor-pointer transition-colors shrink-0"
            aria-label="Fechar Painel de Esquadrão"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        {/* Body */}
        <div className="p-4 sm:p-5 space-y-4 overflow-y-auto game-scroll">
          {/* 4-Slot Squad Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {/* Local Player Slot */}
            <div
              className={`rounded-xl p-3.5 border flex items-center justify-between gap-3 ${
                localReady
                  ? 'bg-emerald-950/35 border-emerald-400/60'
                  : 'bg-[#101c33] border-amber-400/45'
              }`}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  {isLocalLeader && <Crown className="w-3.5 h-3.5 text-amber-300 shrink-0" />}
                  <span className="font-display text-sm font-extrabold text-white truncate">
                    {localNick} (Você)
                  </span>
                </div>
                <div className="text-xs text-slate-400 font-mono-num mt-0.5 truncate">
                  Nível {localLevel} · {localHeroLabel}
                </div>
              </div>
              <span
                className={`text-xs font-bold shrink-0 inline-flex items-center gap-1 ${
                  localReady ? 'text-emerald-300' : 'text-amber-300'
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{localReady ? 'Pronto' : isLocalLeader ? 'Líder' : 'Preparando'}</span>
              </span>
            </div>

            {/* Active Squad Allies */}
            {squadFriends.slice(0, 3).map((ally) => {
              const allyIsLeader = squadLeaderId === ally.playerId || squadLeaderId === ally.id;
              const allyHeroName =
                (ally.hr ? HEROES[ally.hr - 1]?.n : null) ||
                BASE_CHARACTERS[ally.sel]?.n ||
                'Operador';
              const allyReady = ally.status !== 'offline';
              return (
                <div
                  key={ally.id}
                  className="rounded-xl p-3.5 bg-[#0f192d] border border-sky-400/35 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      {allyIsLeader && <Crown className="w-3.5 h-3.5 text-amber-300 shrink-0" />}
                      <span className="font-display text-sm font-extrabold text-white truncate">
                        {ally.nick}
                      </span>
                    </div>
                    <div className="text-xs text-slate-400 font-mono-num mt-0.5 truncate">
                      Nível {ally.level} · {allyHeroName}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className={`text-xs font-bold ${allyReady ? 'text-emerald-300' : 'text-slate-400'}`}>
                      {ally.status === 'ingame' ? 'Em Partida' : allyReady ? 'Pronto' : 'Offline'}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        onUiClick();
                        onKickSquadMember(ally.playerId || ally.id);
                      }}
                      className="w-7 h-7 rounded-lg bg-white/5 hover:bg-rose-500/25 text-slate-300 hover:text-rose-200 flex items-center justify-center cursor-pointer transition-colors"
                      title="Remover aliado do esquadrão"
                      aria-label={`Remover ${ally.nick}`}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}

            {/* Open Squad Slots */}
            {Array.from({ length: emptySlotsCount }).map((_, idx) => (
              <button
                key={`empty-${idx}`}
                type="button"
                onClick={() => {
                  onUiClick();
                  onClose();
                  onOpenFriends();
                }}
                className="rounded-xl p-3.5 bg-[#0a1222] hover:bg-[#111c32] border border-dashed border-white/15 hover:border-sky-400/50 flex items-center justify-center gap-2 text-xs font-bold text-slate-400 hover:text-sky-200 cursor-pointer transition-colors"
              >
                <UserPlus className="w-4 h-4" />
                <span>Convidar Aliado (Vaga Aberta)</span>
              </button>
            ))}
          </div>

          {/* Share My Team Code */}
          <div className="rounded-xl p-4 bg-[#0f192d] border border-white/10 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-xs font-bold text-slate-200">Seu Código de Equipe</div>
                <div className="text-[11px] text-slate-400">
                  Envie este código para amigos entrarem direto no seu esquadrão
                </div>
              </div>
              <div className="font-mono-num text-sm sm:text-base font-black tracking-widest text-amber-300 bg-[#080f1d] border border-amber-400/35 px-3 py-1.5 rounded-lg">
                {localPlayerId}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={handleCopyCode}
                className="h-10 px-4 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/45 text-sky-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                {copiedCode ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedCode ? 'Código Copiado!' : 'Copiar Código'}</span>
              </button>

              {onCopyInviteLink && (
                <button
                  type="button"
                  onClick={() => {
                    onUiClick();
                    onCopyInviteLink();
                    setCopiedLink(true);
                    window.setTimeout(() => setCopiedLink(false), 1800);
                  }}
                  className="h-10 px-4 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/40 text-emerald-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Link2 className="w-3.5 h-3.5" />}
                  <span>{copiedLink ? 'Link Copiado!' : 'Copiar Link de Convite'}</span>
                </button>
              )}
            </div>
          </div>

          {/* Join by Team Code */}
          <form onSubmit={handleJoinSubmit} className="rounded-xl p-4 bg-[#0f192d] border border-white/10 space-y-2.5">
            <label className="block text-xs font-bold text-slate-200">
              Entrar ou Convidar por Código de Equipe
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={teamCodeInput}
                onChange={(e) => setTeamCodeInput(e.target.value.toUpperCase())}
                placeholder="Ex: MHP-7A4K9"
                maxLength={24}
                className="flex-1 h-11 px-3.5 rounded-lg bg-[#070d18] border border-white/15 focus:border-sky-400 focus:outline-none font-mono-num text-sm font-bold tracking-wider text-white placeholder:text-slate-500 uppercase"
              />
              <button
                type="submit"
                className="h-11 px-5 rounded-lg bg-sky-400 hover:bg-sky-300 text-slate-950 font-display text-xs font-black uppercase tracking-wider cursor-pointer transition-colors whitespace-nowrap shrink-0"
              >
                Conectar Equipe
              </button>
            </div>
            {joinFeedback && (
              <div
                className={`text-xs font-semibold ${
                  joinFeedback.ok ? 'text-emerald-300' : 'text-rose-300'
                }`}
              >
                {joinFeedback.text}
              </div>
            )}
          </form>
        </div>

        {/* Footer Ready Toggle */}
        <footer className="px-5 py-3.5 bg-[#0e1728] border-t border-white/10 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="text-xs text-slate-300">
            Marque <strong className="text-emerald-300">Pronto</strong> para avisar seu esquadrão no hangar.
          </div>
          <button
            type="button"
            onClick={() => {
              onUiClick();
              onToggleLocalReady();
            }}
            className={`h-11 px-6 rounded-xl font-display text-xs sm:text-sm font-black uppercase tracking-wider inline-flex items-center justify-center gap-2 cursor-pointer transition-all whitespace-nowrap ${
              localReady
                ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-[0_0_20px_rgba(16,185,129,0.4)]'
                : 'bg-amber-400 hover:bg-amber-300 text-slate-950'
            }`}
          >
            <ShieldCheck className="w-4 h-4" />
            <span>{localReady ? 'Pronto · Cancelar' : 'Marcar Pronto'}</span>
          </button>
        </footer>
      </div>
    </div>
  );
};
