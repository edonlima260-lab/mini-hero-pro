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

  // Already signed in (Google/Gmail or Email/Password) -> show compact verified account card + Enter Lobby CTA
  if (authReady && user) {
    return (
      <div className="mt-1.5 w-full max-w-[265px] sm:max-w-[295px] mx-auto flex flex-col items-center gap-1.5">
        <div className="w-full rounded-xl bg-slate-950/85 backdrop-blur-md border border-emerald-400/35 px-2.5 py-1.5 flex items-center justify-between gap-2 text-left shadow-xl">
          <div className="flex items-center gap-2 min-w-0">
            {user.photoURL ? (
              <img
                src={user.photoURL}
                alt={user.displayName || 'Jogador'}
                referrerPolicy="no-referrer"
                className="w-7 h-7 rounded-md object-cover border border-emerald-400/50 shrink-0"
              />
            ) : (
              <div className="w-7 h-7 rounded-md bg-emerald-500/20 border border-emerald-400/50 flex items-center justify-center font-display text-xs font-black text-emerald-200 shrink-0">
                {(user.displayName || user.email || 'P').slice(0, 1).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-1">
                <span className="font-display text-[11px] font-extrabold text-white truncate">
                  {user.displayName || playerName}
                </span>
                <span className="inline-flex items-center gap-0.5 text-[9px] font-bold text-emerald-300 shrink-0">
                  <ShieldCheck className="w-2.5 h-2.5" />
                  Beta
                </span>
              </div>
              <div className="text-[9px] text-slate-400 truncate">
                {user.email} {playerId ? `· ${playerId}` : ''}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void signOutGoogle()}
            className="h-6 px-2 rounded-md bg-white/5 hover:bg-rose-500/20 border border-white/10 hover:border-rose-400/40 text-[10px] font-bold text-slate-300 hover:text-rose-200 flex items-center gap-1 shrink-0 cursor-pointer transition-colors"
            title="Trocar de conta"
          >
            <LogOut className="w-3 h-3" />
            <span className="hidden sm:inline">Trocar</span>
          </button>
        </div>

        <button
          type="button"
          disabled={!isReady}
          onClick={onEnterLobby}
          className={`group relative w-full h-9 sm:h-10 px-4 rounded-xl font-display font-black text-xs sm:text-sm tracking-[0.1em] uppercase flex items-center justify-center gap-1.5 whitespace-nowrap transition-all ${
            isReady
              ? 'bg-gradient-to-b from-amber-300 via-amber-400 to-amber-500 hover:from-amber-200 hover:to-amber-400 active:scale-[0.98] text-slate-950 border border-amber-100/90 shadow-[0_0_24px_rgba(251,191,36,0.55)] cursor-pointer'
              : 'bg-slate-900/90 text-slate-300 border border-white/20 cursor-not-allowed'
          }`}
        >
          <span>{isReady ? 'ENTRAR NO LOBBY' : `CARREGANDO ${progress}%`}</span>
          {isReady && <ChevronRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />}
        </button>
      </div>
    );
  }

  // Not signed in -> compact Gmail login + Create Account / Register + Play Beta as Guest
  return (
    <div className="mt-1.5 w-full max-w-[265px] sm:max-w-[295px] mx-auto rounded-xl bg-slate-950/86 backdrop-blur-md border border-white/15 p-2.5 shadow-[0_14px_40px_rgba(0,0,0,0.72)] text-left space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="font-display text-[10px] sm:text-[11px] font-black uppercase tracking-wider text-amber-300 leading-tight truncate">
            Acesso Beta · Entrar ou Criar Conta
          </div>
          <p className="text-[9px] text-slate-400 truncate">
            Salve skins, Dimas e patentes na nuvem
          </p>
        </div>
        {showEmailForm && (
          <button
            type="button"
            onClick={() => {
              clearAuthError();
              setShowEmailForm(false);
            }}
            className="text-[10px] font-bold text-slate-400 hover:text-white cursor-pointer shrink-0"
          >
            Voltar
          </button>
        )}
      </div>

      {authError && (
        <div className="rounded-md bg-rose-500/15 border border-rose-400/40 px-2 py-1 text-[10px] text-rose-200 flex items-start justify-between gap-1.5">
          <span>{authError}</span>
          <button type="button" onClick={clearAuthError} className="text-rose-300 hover:text-white shrink-0 cursor-pointer">
            <X className="w-3 h-3" />
          </button>
        </div>
      )}

      {authNotice && (
        <div className="rounded-md bg-emerald-500/15 border border-emerald-400/40 px-2 py-1 text-[10px] text-emerald-200 flex items-start gap-1.5">
          <CheckCircle2 className="w-3 h-3 text-emerald-400 shrink-0 mt-0.5" />
          <span>{authNotice}</span>
        </div>
      )}

      {/* Primary Google / Gmail Login */}
      <button
        type="button"
        disabled={signingIn}
        onClick={() => void handleGoogleLogin()}
        className="w-full h-7 sm:h-8 px-3 rounded-lg bg-white hover:bg-slate-100 disabled:opacity-60 text-slate-900 font-bold text-[11px] flex items-center justify-center gap-2 shadow cursor-pointer transition-colors"
      >
        {signingIn ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin text-slate-700" />
        ) : (
          <GoogleLogoSvg className="w-3.5 h-3.5" />
        )}
        <span>{signingIn ? 'Conectando...' : 'Entrar com Google (Gmail)'}</span>
      </button>

      {!showEmailForm ? (
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => {
              clearAuthError();
              setTab('register');
              setShowEmailForm(true);
            }}
            className="h-7 px-2 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/45 text-sky-200 font-bold text-[10px] flex items-center justify-center gap-1 cursor-pointer transition-colors"
          >
            <UserPlus className="w-3 h-3" />
            <span>Criar Conta</span>
          </button>
          <button
            type="button"
            onClick={() => {
              clearAuthError();
              setTab('login');
              setShowEmailForm(true);
            }}
            className="h-7 px-2 rounded-lg bg-white/8 hover:bg-white/14 border border-white/15 text-slate-200 font-bold text-[10px] flex items-center justify-center gap-1 cursor-pointer transition-colors"
          >
            <Mail className="w-3 h-3" />
            <span>Entrar c/ Email</span>
          </button>
        </div>
      ) : (
        <form onSubmit={(e) => void handleEmailSubmit(e)} className="space-y-1.5 pt-0.5">
          <div className="grid grid-cols-2 gap-1 p-0.5 rounded-md bg-slate-900 border border-white/10">
            <button
              type="button"
              onClick={() => {
                clearAuthError();
                setTab('register');
              }}
              className={`h-6 rounded text-[10px] font-bold cursor-pointer transition-colors ${
                tab === 'register' ? 'bg-amber-400 text-slate-950' : 'text-slate-300 hover:text-white'
              }`}
            >
              Registrar
            </button>
            <button
              type="button"
              onClick={() => {
                clearAuthError();
                setTab('login');
              }}
              className={`h-6 rounded text-[10px] font-bold cursor-pointer transition-colors ${
                tab === 'login' ? 'bg-amber-400 text-slate-950' : 'text-slate-300 hover:text-white'
              }`}
            >
              Entrar
            </button>
          </div>

          {tab === 'register' && (
            <div className="relative">
              <UserIcon className="w-3 h-3 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                placeholder="Nickname (ex: ProBR)"
                maxLength={20}
                required
                className="w-full h-7 pl-7 pr-2 rounded-md bg-slate-900/95 border border-white/15 focus:border-amber-400/70 outline-none text-[10px] text-white placeholder:text-slate-500"
              />
            </div>
          )}

          <div className="grid grid-cols-2 gap-1.5">
            <div className="relative">
              <Mail className="w-3 h-3 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="seu@gmail.com"
                required
                className="w-full h-7 pl-6 pr-2 rounded-md bg-slate-900/95 border border-white/15 focus:border-amber-400/70 outline-none text-[10px] text-white placeholder:text-slate-500"
              />
            </div>
            <div className="relative">
              <KeyRound className="w-3 h-3 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Senha (6+)"
                minLength={6}
                required
                className="w-full h-7 pl-6 pr-2 rounded-md bg-slate-900/95 border border-white/15 focus:border-amber-400/70 outline-none text-[10px] text-white placeholder:text-slate-500"
              />
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="submit"
              disabled={signingIn}
              className="flex-1 h-7 rounded-md bg-sky-500 hover:bg-sky-400 disabled:opacity-60 text-slate-950 font-display font-black text-[10px] uppercase tracking-wider flex items-center justify-center gap-1 cursor-pointer transition-colors"
            >
              {signingIn ? <Loader2 className="w-3 h-3 animate-spin" /> : null}
              <span>{tab === 'register' ? 'Criar & Entrar' : 'Entrar'}</span>
            </button>
            {tab === 'login' && (
              <button
                type="button"
                disabled={signingIn}
                onClick={() => void resetPasswordWithEmail(email)}
                className="h-7 px-2 rounded-md bg-white/5 hover:bg-white/10 text-[10px] font-semibold text-sky-300 cursor-pointer whitespace-nowrap"
              >
                Esqueci
              </button>
            )}
          </div>
        </form>
      )}

      {/* Direct Guest Beta Entry Button */}
      <div className="pt-1 border-t border-white/10 flex items-center justify-between gap-1.5">
        <button
          type="button"
          disabled={!isReady}
          onClick={onEnterLobby}
          className={`w-full h-8 px-3 rounded-lg font-display font-black text-[11px] tracking-[0.08em] uppercase flex items-center justify-center gap-1.5 transition-all ${
            isReady
              ? 'bg-gradient-to-b from-amber-300 via-amber-400 to-amber-500 hover:from-amber-200 hover:to-amber-400 active:scale-[0.98] text-slate-950 border border-amber-100/80 shadow-[0_0_18px_rgba(251,191,36,0.4)] cursor-pointer'
              : 'bg-slate-900/90 text-slate-400 border border-white/15 cursor-not-allowed'
          }`}
        >
          <span>{isReady ? 'ENTRAR NO LOBBY (BETA)' : `CARREGANDO ${progress}%`}</span>
          {isReady && <ChevronRight className="w-3.5 h-3.5" />}
        </button>
      </div>
    </div>
  );
};
