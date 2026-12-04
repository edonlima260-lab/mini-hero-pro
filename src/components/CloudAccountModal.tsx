import React, { useState } from 'react';
import {
  CheckCircle2,
  Cloud,
  CloudOff,
  KeyRound,
  Loader2,
  LogOut,
  Mail,
  RefreshCw,
  ShieldCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { useFirebase } from '../contexts/FirebaseContext';

interface CloudAccountModalProps {
  open: boolean;
  localPlayerId: string;
  onClose: () => void;
  onManualSync: () => Promise<void>;
}

export const GoogleLogoSvg: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <path
      fill="#4285F4"
      d="M23.49 12.27c0-.82-.07-1.61-.21-2.36H12v4.47h6.44a5.51 5.51 0 0 1-2.39 3.62v3.01h3.87c2.26-2.08 3.57-5.15 3.57-8.74Z"
    />
    <path
      fill="#34A853"
      d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3.01c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.71-4.95H1.29v3.1A12 12 0 0 0 12 24Z"
    />
    <path
      fill="#FBBC05"
      d="M5.29 14.28A7.2 7.2 0 0 1 4.91 12c0-.79.14-1.56.38-2.28v-3.1H1.29A12 12 0 0 0 0 12c0 1.94.46 3.77 1.29 5.38l4-3.1Z"
    />
    <path
      fill="#EA4335"
      d="M12 4.77c1.76 0 3.34.61 4.59 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.29 6.62l4 3.1C6.23 6.88 8.88 4.77 12 4.77Z"
    />
  </svg>
);

export const CloudAccountModal: React.FC<CloudAccountModalProps> = ({
  open,
  localPlayerId,
  onClose,
  onManualSync,
}) => {
  const {
    user,
    signingIn,
    syncStatus,
    lastSyncedAt,
    authError,
    authNotice,
    signInWithGoogle,
    registerWithEmail,
    signInWithEmail,
    resetPasswordWithEmail,
    signOutGoogle,
    clearAuthError,
  } = useFirebase();

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [nickname, setNickname] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  if (!open) return null;

  const formattedTime = lastSyncedAt
    ? new Date(lastSyncedAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    : null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === 'register') {
      await registerWithEmail(email, password, nickname);
    } else {
      await signInWithEmail(email, password);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/80 flex items-center justify-center p-3 pointer-events-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[310px] sm:max-w-[340px] rounded-xl bg-[#0b1220] border border-white/15 shadow-2xl overflow-hidden text-slate-100 max-h-[90dvh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-white/10 bg-[#0f172a] shrink-0">
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 rounded-md bg-sky-500/20 border border-sky-400/40 flex items-center justify-center text-sky-300">
              <Cloud className="w-3.5 h-3.5" />
            </div>
            <div>
              <h2 className="font-display text-xs sm:text-sm font-extrabold tracking-wide text-white leading-none">
                Conta na Nuvem
              </h2>
              <p className="text-[10px] text-slate-400 mt-0.5">
                Gmail (Google) ou Email e Senha
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-md bg-white/5 hover:bg-white/15 flex items-center justify-center text-slate-300 hover:text-white cursor-pointer transition-colors"
            aria-label="Fechar"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="p-3 space-y-2.5 overflow-y-auto">
          {authError && (
            <div className="rounded-lg bg-rose-500/15 border border-rose-400/40 px-2.5 py-1.5 text-[10px] text-rose-200 flex items-start justify-between gap-2">
              <span>{authError}</span>
              <button
                type="button"
                onClick={clearAuthError}
                className="text-rose-300 hover:text-white shrink-0 cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          )}

          {authNotice && (
            <div className="rounded-lg bg-emerald-500/15 border border-emerald-400/40 px-2.5 py-1.5 text-[10px] text-emerald-200 flex items-start justify-between gap-2">
              <span>{authNotice}</span>
              <button
                type="button"
                onClick={clearAuthError}
                className="text-emerald-300 hover:text-white shrink-0 cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          )}

          {user ? (
            <>
              <div className="flex items-center gap-2.5 p-2.5 rounded-lg bg-slate-900/90 border border-white/10">
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={user.displayName || 'Jogador'}
                    referrerPolicy="no-referrer"
                    className="w-9 h-9 rounded-lg object-cover border border-sky-400/50 shrink-0"
                  />
                ) : (
                  <div className="w-9 h-9 rounded-lg bg-sky-500/25 border border-sky-400/50 flex items-center justify-center font-display text-sm font-extrabold text-sky-200 shrink-0">
                    {(user.displayName || user.email || 'P').slice(0, 1).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="font-display text-xs font-extrabold text-white truncate">
                    {user.displayName || 'Operador'}
                  </div>
                  <div className="text-[10px] text-slate-400 truncate">{user.email}</div>
                  <div className="flex items-center gap-1.5 mt-1 text-[10px] font-mono-num">
                    <span className="px-1.5 py-0.5 rounded bg-slate-800 border border-white/10 text-amber-300 font-bold">
                      ID: {localPlayerId}
                    </span>
                    <span className="inline-flex items-center gap-0.5 text-emerald-300 font-semibold">
                      <ShieldCheck className="w-3 h-3" />
                      Ativa
                    </span>
                  </div>
                </div>
              </div>

              <div className="rounded-lg bg-slate-900/75 border border-white/10 p-2.5 space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-slate-400 font-semibold">Nuvem</span>
                  <span className="inline-flex items-center gap-1 font-bold">
                    {syncStatus === 'syncing' ? (
                      <>
                        <Loader2 className="w-3 h-3 text-sky-400 animate-spin" />
                        <span className="text-sky-300">Sincronizando...</span>
                      </>
                    ) : syncStatus === 'error' ? (
                      <>
                        <CloudOff className="w-3 h-3 text-rose-400" />
                        <span className="text-rose-300">Erro ao sincronizar</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                        <span className="text-emerald-300">
                          {formattedTime ? `Salvo ${formattedTime}` : 'Conectado'}
                        </span>
                      </>
                    )}
                  </span>
                </div>
                <p className="text-[10px] text-slate-400 leading-snug">
                  Dimas, moedas, skins, heróis, amigos e histórico são salvos automaticamente.
                </p>
              </div>

              <div className="flex items-center gap-2 pt-0.5">
                <button
                  type="button"
                  disabled={syncStatus === 'syncing'}
                  onClick={() => void onManualSync()}
                  className="flex-1 h-8 px-3 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-60 text-slate-950 font-display font-extrabold text-[11px] uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <RefreshCw className={`w-3 h-3 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`} />
                  Sincronizar
                </button>
                <button
                  type="button"
                  onClick={() => void signOutGoogle()}
                  className="h-8 px-3 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/35 text-rose-200 font-bold text-[11px] flex items-center justify-center gap-1 cursor-pointer transition-colors"
                >
                  <LogOut className="w-3 h-3" />
                  Sair
                </button>
              </div>
            </>
          ) : (
            <>
              <button
                type="button"
                disabled={signingIn}
                onClick={() => void signInWithGoogle()}
                className="w-full h-8 px-3 rounded-lg bg-white hover:bg-slate-100 disabled:opacity-60 text-slate-900 font-bold text-xs flex items-center justify-center gap-2 shadow cursor-pointer transition-colors"
              >
                {signingIn ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-slate-700" />
                ) : (
                  <GoogleLogoSvg className="w-3.5 h-3.5" />
                )}
                <span>{signingIn ? 'Conectando...' : 'Entrar com Google (Gmail)'}</span>
              </button>

              <div className="flex items-center gap-2 text-[10px] text-slate-400">
                <span className="h-px flex-1 bg-white/10" />
                <span>ou Email e Senha</span>
                <span className="h-px flex-1 bg-white/10" />
              </div>

              <div className="grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-slate-900 border border-white/10">
                <button
                  type="button"
                  onClick={() => {
                    clearAuthError();
                    setMode('login');
                  }}
                  className={`h-7 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                    mode === 'login'
                      ? 'bg-amber-400 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Já tenho conta
                </button>
                <button
                  type="button"
                  onClick={() => {
                    clearAuthError();
                    setMode('register');
                  }}
                  className={`h-7 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                    mode === 'register'
                      ? 'bg-amber-400 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Criar Conta
                </button>
              </div>

              <form onSubmit={(e) => void handleSubmit(e)} className="space-y-2">
                {mode === 'register' && (
                  <input
                    type="text"
                    value={nickname}
                    onChange={(e) => setNickname(e.target.value)}
                    placeholder="Apelido no jogo (ex: SniperBR)"
                    maxLength={24}
                    required
                    className="w-full h-8 px-2.5 rounded-lg bg-slate-900/90 border border-white/15 focus:border-amber-400/70 outline-none text-[11px] text-white placeholder:text-slate-500"
                  />
                )}
                <div className="relative">
                  <Mail className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="seuemail@gmail.com"
                    required
                    className="w-full h-8 pl-8 pr-2.5 rounded-lg bg-slate-900/90 border border-white/15 focus:border-amber-400/70 outline-none text-[11px] text-white placeholder:text-slate-500"
                  />
                </div>
                <div className="relative">
                  <KeyRound className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Senha (mínimo 6 caracteres)"
                    minLength={6}
                    required
                    className="w-full h-8 pl-8 pr-2.5 rounded-lg bg-slate-900/90 border border-white/15 focus:border-amber-400/70 outline-none text-[11px] text-white placeholder:text-slate-500"
                  />
                </div>

                <button
                  type="submit"
                  disabled={signingIn}
                  className="w-full h-8 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-60 text-slate-950 font-display font-extrabold text-[11px] uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  {signingIn ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : mode === 'register' ? (
                    <UserPlus className="w-3.5 h-3.5" />
                  ) : (
                    <Mail className="w-3.5 h-3.5" />
                  )}
                  <span>{mode === 'register' ? 'Criar Conta' : 'Entrar com Email'}</span>
                </button>

                {mode === 'login' && (
                  <button
                    type="button"
                    disabled={signingIn}
                    onClick={() => void resetPasswordWithEmail(email)}
                    className="w-full text-center text-[10px] text-sky-300 hover:text-sky-200 underline underline-offset-2 cursor-pointer"
                  >
                    Esqueci minha senha
                  </button>
                )}
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
