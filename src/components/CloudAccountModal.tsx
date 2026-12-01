import React from 'react';
import { CheckCircle2, Cloud, CloudOff, Loader2, LogOut, RefreshCw, ShieldCheck, X } from 'lucide-react';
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
    signInWithGoogle,
    signOutGoogle,
    clearAuthError,
  } = useFirebase();

  if (!open) return null;

  const formattedTime = lastSyncedAt
    ? new Date(lastSyncedAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    : null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/80 flex items-center justify-center p-4 pointer-events-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl bg-[#0b1220] border border-white/15 shadow-2xl overflow-hidden text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10 bg-[#0f172a]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-sky-500/20 border border-sky-400/40 flex items-center justify-center text-sky-300">
              <Cloud className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-display text-base font-extrabold tracking-wide text-white leading-none">
                Conta Google & Nuvem
              </h2>
              <p className="text-[11px] text-slate-400 mt-1">
                Sincronização segura via Firebase Auth + Firestore
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-white/5 hover:bg-white/15 flex items-center justify-center text-slate-300 hover:text-white cursor-pointer transition-colors"
            aria-label="Fechar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {authError && (
            <div className="rounded-xl bg-rose-500/15 border border-rose-400/40 px-3.5 py-2.5 text-xs text-rose-200 flex items-start justify-between gap-2">
              <span>{authError}</span>
              <button
                type="button"
                onClick={clearAuthError}
                className="text-rose-300 hover:text-white shrink-0 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {user ? (
            <>
              <div className="flex items-center gap-3.5 p-3.5 rounded-xl bg-slate-900/90 border border-white/10">
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={user.displayName || 'Jogador'}
                    referrerPolicy="no-referrer"
                    className="w-12 h-12 rounded-xl object-cover border border-sky-400/50 shrink-0"
                  />
                ) : (
                  <div className="w-12 h-12 rounded-xl bg-sky-500/25 border border-sky-400/50 flex items-center justify-center font-display text-lg font-extrabold text-sky-200 shrink-0">
                    {(user.displayName || user.email || 'P').slice(0, 1).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="font-display text-sm font-extrabold text-white truncate">
                    {user.displayName || 'Operador'}
                  </div>
                  <div className="text-xs text-slate-400 truncate">{user.email}</div>
                  <div className="flex items-center gap-2 mt-1.5 text-[11px] font-mono-num">
                    <span className="px-2 py-0.5 rounded bg-slate-800 border border-white/10 text-amber-300 font-bold">
                      ID: {localPlayerId}
                    </span>
                    <span className="inline-flex items-center gap-1 text-emerald-300 font-semibold">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      Verificada
                    </span>
                  </div>
                </div>
              </div>

              <div className="rounded-xl bg-slate-900/75 border border-white/10 p-3.5 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-400 font-semibold">Progresso na Nuvem</span>
                  <span className="inline-flex items-center gap-1.5 font-bold">
                    {syncStatus === 'syncing' ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 text-sky-400 animate-spin" />
                        <span className="text-sky-300">Sincronizando...</span>
                      </>
                    ) : syncStatus === 'error' ? (
                      <>
                        <CloudOff className="w-3.5 h-3.5 text-rose-400" />
                        <span className="text-rose-300">Falha ao sincronizar</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                        <span className="text-emerald-300">
                          {formattedTime ? `Salvo às ${formattedTime}` : 'Conectado'}
                        </span>
                      </>
                    )}
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  Dimas, moedas, skins, heróis, emotes, layouts de HUD salvos, amigos, passe e histórico de partidas são salvos automaticamente na sua conta Google.
                </p>
              </div>

              <div className="flex items-center gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={syncStatus === 'syncing'}
                  onClick={() => void onManualSync()}
                  className="flex-1 h-10 px-4 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-60 text-slate-950 font-display font-extrabold text-xs uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`} />
                  Sincronizar Agora
                </button>
                <button
                  type="button"
                  onClick={() => void signOutGoogle()}
                  className="h-10 px-4 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/35 text-rose-200 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Sair
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="rounded-xl bg-slate-900/80 border border-white/10 p-4 space-y-2.5">
                <div className="font-display text-sm font-extrabold text-amber-300">
                  Salve seu progresso para sempre
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Entre com sua conta Google para proteger seus Dimas, skins lendárias, heróis, emotes, HUDs personalizados, amigos e ranking global em qualquer dispositivo.
                </p>
                <ul className="text-[11px] text-slate-400 space-y-1 pt-1">
                  <li>• Login seguro com Google (Firebase Authentication)</li>
                  <li>• Backup automático no banco Firestore em tempo real</li>
                  <li>• Seu progresso local atual será transferido automaticamente</li>
                </ul>
              </div>

              <button
                type="button"
                disabled={signingIn}
                onClick={() => void signInWithGoogle()}
                className="w-full h-11 px-4 rounded-xl bg-white hover:bg-slate-100 disabled:opacity-60 text-slate-900 font-bold text-sm flex items-center justify-center gap-2.5 shadow-lg cursor-pointer transition-colors"
              >
                {signingIn ? (
                  <Loader2 className="w-4 h-4 animate-spin text-slate-700" />
                ) : (
                  <GoogleLogoSvg className="w-4 h-4" />
                )}
                <span>{signingIn ? 'Conectando...' : 'Entrar com Google'}</span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
