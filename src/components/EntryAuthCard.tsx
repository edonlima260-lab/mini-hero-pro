import React, { useState } from 'react';
import {
  CheckCircle2,
  ChevronRight,
  KeyRound,
  Loader2,
  LogOut,
  Mail,
  ShieldCheck,
  User as UserIcon,
  UserPlus,
  X,
} from 'lucide-react';
import { useFirebase } from '../contexts/FirebaseContext';
import { GoogleLogoSvg } from './CloudAccountModal';

interface EntryAuthCardProps {
  isReady: boolean;
  progress: number;
  playerName: string;
  playerId?: string;
  onEnterLobby: () => void;
  onApplyNickname?: (nick: string) => void;
}

export const EntryAuthCard: React.FC<EntryAuthCardProps> = ({
  isReady,
  progress,
  playerName,
  playerId,
  onEnterLobby,
  onApplyNickname,
}) => {
  const {
    user,
    authReady,
    signingIn,
    authError,
    authNotice,
    signInWithGoogle,
    registerWithEmail,
    signInWithEmail,
    resetPasswordWithEmail,
    signOutGoogle,
    clearAuthError,
  } = useFirebase();

  const [tab, setTab] = useState<'register' | 'login'>('register');
  const [showEmailForm, setShowEmailForm] = useState(false);
  const [nickname, setNickname] = useState(playerName && playerName !== 'Jogador' ? playerName : '');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const handleGoogleLogin = async () => {
    const signed = await signInWithGoogle();
    if (signed?.displayName && onApplyNickname) {
      onApplyNickname(signed.displayName.slice(0, 20));
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (tab === 'register') {
      const created = await registerWithEmail(email, password, nickname);
      if (created && nickname.trim() && onApplyNickname) {
        onApplyNickname(nickname.trim().slice(0, 20));
      }
    } else {
      const signed = await signInWithEmail(email, password);
      if (signed?.displayName && onApplyNickname) {
        onApplyNickname(signed.displayName.slice(0, 20));
      }
    }
  };

  // Already signed in (Google/Gmail or Email/Password) -> show compact verified account card + big Enter Lobby CTA
  if (authReady && user) {
    return (
      <div className="mt-4 sm:mt-6 w-full max-w-md mx-auto flex flex-col items-center gap-3">
        <div className="w-full rounded-xl bg-slate-950/85 backdrop-blur-md border border-emerald-400/35 px-3.5 py-2.5 flex items-center justify-between gap-3 text-left shadow-xl">
          <div className="flex items-center gap-2.5 min-w-0">
            {user.photoURL ? (
              <img
                src={user.photoURL}
                alt={user.displayName || 'Jogador'}
                referrerPolicy="no-referrer"
                className="w-9 h-9 rounded-lg object-cover border border-emerald-400/50 shrink-0"
              />
            ) : (
              <div className="w-9 h-9 rounded-lg bg-emerald-500/20 border border-emerald-400/50 flex items-center justify-center font-display text-sm font-black text-emerald-200 shrink-0">
                {(user.displayName || user.email || 'P').slice(0, 1).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="font-display text-xs sm:text-sm font-extrabold text-white truncate">
                  {user.displayName || playerName}
                </span>
                <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-emerald-300 shrink-0">
                  <ShieldCheck className="w-3 h-3" />
                  Beta Ativo
                </span>
              </div>
              <div className="text-[11px] text-slate-400 truncate">
                {user.email} {playerId ? `· ${playerId}` : ''}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void signOutGoogle()}
            className="h-8 px-2.5 rounded-lg bg-white/5 hover:bg-rose-500/20 border border-white/10 hover:border-rose-400/40 text-[11px] font-bold text-slate-300 hover:text-rose-200 flex items-center gap-1 shrink-0 cursor-pointer transition-colors"
            title="Trocar de conta"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Trocar</span>
          </button>
        </div>

        <button
          type="button"
          disabled={!isReady}
          onClick={onEnterLobby}
          className={`group relative w-full h-13 sm:h-14 px-8 rounded-xl font-display font-black text-base sm:text-xl tracking-[0.12em] uppercase flex items-center justify-center gap-2.5 whitespace-nowrap transition-all ${
            isReady
              ? 'bg-gradient-to-b from-amber-300 via-amber-400 to-amber-500 hover:from-amber-200 hover:to-amber-400 active:scale-[0.98] text-slate-950 border-2 border-amber-100/90 shadow-[0_0_42px_rgba(251,191,36,0.65)] cursor-pointer'
              : 'bg-slate-900/90 text-slate-300 border border-white/20 cursor-not-allowed'
          }`}
        >
          <span>{isReady ? 'ENTRAR NO LOBBY' : `CARREGANDO ${progress}%`}</span>
          {isReady && <ChevronRight className="w-6 h-6 transition-transform group-hover:translate-x-0.5" />}
        </button>
      </div>
    );
  }

  // Not signed in -> show Gmail login + Create Account / Register + Play Beta as Guest
  return (
    <div className="mt-4 sm:mt-5 w-full max-w-md mx-auto rounded-2xl bg-slate-950/88 backdrop-blur-md border border-white/15 p-3.5 sm:p-4 shadow-[0_20px_60px_rgba(0,0,0,0.75)] text-left space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div>
          <div className="font-display text-xs sm:text-sm font-black uppercase tracking-wider text-amber-300">
            Acesso Beta · Entre ou Crie sua Conta
          </div>
          <p className="text-[11px] text-slate-400">
            Salve skins, Dimas, patentes e amigos na nuvem
          </p>
        </div>
        {showEmailForm && (
          <button
            type="button"
            onClick={() => {
              clearAuthError();
              setShowEmailForm(false);
            }}
            className="text-[11px] font-bold text-slate-400 hover:text-white cursor-pointer"
          >
            Voltar
          </button>
        )}
      </div>

      {authError && (
        <div className="rounded-lg bg-rose-500/15 border border-rose-400/40 px-3 py-2 text-[11px] text-rose-200 flex items-start justify-between gap-2">
          <span>{authError}</span>
          <button type="button" onClick={clearAuthError} className="text-rose-300 hover:text-white shrink-0 cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {authNotice && (
        <div className="rounded-lg bg-emerald-500/15 border border-emerald-400/40 px-3 py-2 text-[11px] text-emerald-200 flex items-start gap-2">
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
          <span>{authNotice}</span>
        </div>
      )}

      {/* Primary Google / Gmail Login */}
      <button
        type="button"
        disabled={signingIn}
        onClick={() => void handleGoogleLogin()}
        className="w-full h-10 sm:h-11 px-4 rounded-xl bg-white hover:bg-slate-100 disabled:opacity-60 text-slate-900 font-bold text-xs sm:text-sm flex items-center justify-center gap-2.5 shadow-md cursor-pointer transition-colors"
      >
        {signingIn ? (
          <Loader2 className="w-4 h-4 animate-spin text-slate-700" />
        ) : (
          <GoogleLogoSvg className="w-4 h-4" />
        )}
        <span>{signingIn ? 'Conectando...' : 'Entrar com Google (Gmail)'}</span>
      </button>

      {!showEmailForm ? (
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => {
              clearAuthError();
              setTab('register');
              setShowEmailForm(true);
            }}
            className="h-9 sm:h-10 px-3 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/45 text-sky-200 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>Criar Conta</span>
          </button>
          <button
            type="button"
            onClick={() => {
              clearAuthError();
              setTab('login');
              setShowEmailForm(true);
            }}
            className="h-9 sm:h-10 px-3 rounded-xl bg-white/8 hover:bg-white/14 border border-white/15 text-slate-200 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
          >
            <Mail className="w-3.5 h-3.5" />
            <span>Entrar c/ Email</span>
          </button>
        </div>
      ) : (
        <form onSubmit={(e) => void handleEmailSubmit(e)} className="space-y-2 pt-0.5">
          <div className="grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-slate-900 border border-white/10">
            <button
              type="button"
              onClick={() => {
                clearAuthError();
                setTab('register');
              }}
              className={`h-7 rounded-md text-[11px] font-bold cursor-pointer transition-colors ${
                tab === 'register' ? 'bg-amber-400 text-slate-950' : 'text-slate-300 hover:text-white'
              }`}
            >
              Registrar Conta
            </button>
            <button
              type="button"
              onClick={() => {
                clearAuthError();
                setTab('login');
              }}
              className={`h-7 rounded-md text-[11px] font-bold cursor-pointer transition-colors ${
                tab === 'login' ? 'bg-amber-400 text-slate-950' : 'text-slate-300 hover:text-white'
              }`}
            >
              Já Tenho Conta
            </button>
          </div>

          {tab === 'register' && (
            <div className="relative">
              <UserIcon className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                placeholder="Seu Nickname no jogo (ex: ProBR)"
                maxLength={20}
                required
                className="w-full h-9 pl-8 pr-3 rounded-lg bg-slate-900/95 border border-white/15 focus:border-amber-400/70 outline-none text-xs text-white placeholder:text-slate-500"
              />
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div className="relative">
              <Mail className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="seuemail@gmail.com"
                required
                className="w-full h-9 pl-8 pr-2.5 rounded-lg bg-slate-900/95 border border-white/15 focus:border-amber-400/70 outline-none text-xs text-white placeholder:text-slate-500"
              />
            </div>
            <div className="relative">
              <KeyRound className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Senha (6+ dígitos)"
                minLength={6}
                required
                className="w-full h-9 pl-8 pr-2.5 rounded-lg bg-slate-900/95 border border-white/15 focus:border-amber-400/70 outline-none text-xs text-white placeholder:text-slate-500"
              />
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="submit"
              disabled={signingIn}
              className="flex-1 h-9 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-60 text-slate-950 font-display font-black text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
            >
              {signingIn ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
              <span>{tab === 'register' ? 'Criar Conta & Entrar' : 'Entrar na Conta'}</span>
            </button>
            {tab === 'login' && (
              <button
                type="button"
                disabled={signingIn}
                onClick={() => void resetPasswordWithEmail(email)}
                className="h-9 px-2.5 rounded-lg bg-white/5 hover:bg-white/10 text-[11px] font-semibold text-sky-300 cursor-pointer whitespace-nowrap"
              >
                Esqueci
              </button>
            )}
          </div>
        </form>
      )}

      {/* Direct Guest Beta Entry Button */}
      <div className="pt-1 border-t border-white/10 flex items-center justify-between gap-2">
        <button
          type="button"
          disabled={!isReady}
          onClick={onEnterLobby}
          className={`w-full h-10 sm:h-11 px-4 rounded-xl font-display font-black text-xs sm:text-sm tracking-[0.1em] uppercase flex items-center justify-center gap-2 transition-all ${
            isReady
              ? 'bg-gradient-to-b from-amber-300 via-amber-400 to-amber-500 hover:from-amber-200 hover:to-amber-400 active:scale-[0.98] text-slate-950 border border-amber-100/80 shadow-[0_0_24px_rgba(251,191,36,0.45)] cursor-pointer'
              : 'bg-slate-900/90 text-slate-400 border border-white/15 cursor-not-allowed'
          }`}
        >
          <span>{isReady ? 'ENTRAR NO LOBBY (CONVIDADO BETA)' : `CARREGANDO JOGO ${progress}%`}</span>
          {isReady && <ChevronRight className="w-4 h-4" />}
        </button>
      </div>
    </div>
  );
};
