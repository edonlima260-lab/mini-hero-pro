import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { User, onAuthStateChanged } from 'firebase/auth';
import {
  CloudLeaderboardEntry,
  CloudMatchRecord,
  CloudSavePayload,
  auth,
  ensureUserAccountDoc,
  fetchCloudMatches,
  loadCloudSave,
  recordCloudMatch,
  registerWithEmailPassword,
  saveCloudSave,
  sendAccountPasswordReset,
  signInWithEmailPassword,
  signInWithGooglePopup,
  signOutFirebase,
  subscribeLeaderboard,
  syncLeaderboardEntry,
} from '../firebase';
import type { PartnershipPassState } from '../game/partnershipPass';
import type { FriendItem, GameFormat, LoadoutConfig, MatchMode, PlayerInventory } from '../game/types';

export type CloudSyncStatus = 'idle' | 'syncing' | 'synced' | 'error';

function mapFirebaseAuthError(err: unknown, fallback: string): string | null {
  const code = (err as { code?: string })?.code || '';
  switch (code) {
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return null;
    case 'auth/popup-blocked':
      return 'Pop-up bloqueado pelo navegador. Permita pop-ups ou use Email e Senha.';
    case 'auth/invalid-email':
      return 'Digite um endereço de email válido (ex: jogador@gmail.com).';
    case 'auth/email-already-in-use':
      return 'Este email já possui uma conta registrada. Clique em "Entrar" para acessar.';
    case 'auth/weak-password':
      return 'A senha precisa ter pelo menos 6 caracteres.';
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'Email ou senha incorretos. Verifique seus dados ou crie uma conta nova.';
    case 'auth/too-many-requests':
      return 'Muitas tentativas seguidas. Aguarde alguns instantes e tente novamente.';
    case 'auth/network-request-failed':
      return 'Sem conexão com a internet. Verifique sua rede e tente novamente.';
    case 'auth/operation-not-allowed':
      return 'Cadastro por Email/Senha ainda precisa ser ativado no Firebase Console (Authentication → Sign-in method → Email/Password). Enquanto isso, entre com o botão Google (Gmail)!';
    default:
      return err instanceof Error && err.message ? err.message : fallback;
  }
}

export interface FirebaseContextValue {
  user: User | null;
  authReady: boolean;
  signingIn: boolean;
  syncStatus: CloudSyncStatus;
  lastSyncedAt: number | null;
  authError: string | null;
  authNotice: string | null;
  leaderboard: CloudLeaderboardEntry[];
  cloudMatches: CloudMatchRecord[];
  signInWithGoogle: () => Promise<User | null>;
  registerWithEmail: (email: string, password: string, nickname: string) => Promise<User | null>;
  signInWithEmail: (email: string, password: string) => Promise<User | null>;
  resetPasswordWithEmail: (email: string) => Promise<boolean>;
  signOutGoogle: () => Promise<void>;
  ensureAccountAndLoadSave: (playerId: string) => Promise<CloudSavePayload | null>;
  persistCloudState: (params: {
    playerId: string;
    loadout: LoadoutConfig;
    inventory: PlayerInventory;
    partnershipPass: PartnershipPassState;
    friends: FriendItem[];
    level: number;
  }) => Promise<boolean>;
  logCompletedMatch: (record: {
    matchId: string;
    mapId: string;
    mode: GameFormat;
    matchMode: MatchMode;
    placement: number;
    totalPlayers: number;
    kills: number;
    headshots: number;
    damageDealt: number;
    survivalSeconds: number;
    victory: boolean;
    rankedDelta: number;
  }) => Promise<void>;
  clearAuthError: () => void;
}

const FirebaseContext = createContext<FirebaseContextValue | null>(null);

export const FirebaseProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [syncStatus, setSyncStatus] = useState<CloudSyncStatus>('idle');
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [leaderboard, setLeaderboard] = useState<CloudLeaderboardEntry[]>([]);
  const [cloudMatches, setCloudMatches] = useState<CloudMatchRecord[]>([]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (!nextUser) {
        setSyncStatus('idle');
        setLastSyncedAt(null);
        setLeaderboard([]);
        setCloudMatches([]);
      }
    });
    return () => unsub();
  }, []);

  // Only attach Firestore listeners when auth is ready AND user is authenticated
  useEffect(() => {
    if (!authReady || !user) return;
    let unsubLb: (() => void) | null = null;
    try {
      unsubLb = subscribeLeaderboard((entries) => {
        setLeaderboard(entries);
      });
    } catch (err) {
      console.error('Failed to subscribe leaderboard:', err);
    }
    return () => {
      if (unsubLb) unsubLb();
    };
  }, [authReady, user]);

  const signInWithGoogle = useCallback(async (): Promise<User | null> => {
    setSigningIn(true);
    setAuthError(null);
    setAuthNotice(null);
    try {
      const signedUser = await signInWithGooglePopup();
      return signedUser;
    } catch (err) {
      setAuthError(mapFirebaseAuthError(err, 'Falha ao entrar com Google (Gmail).'));
      return null;
    } finally {
      setSigningIn(false);
    }
  }, []);

  const registerWithEmail = useCallback(
    async (email: string, password: string, nickname: string): Promise<User | null> => {
      setSigningIn(true);
      setAuthError(null);
      setAuthNotice(null);
      const cleanEmail = String(email || '').trim();
      const cleanNick = String(nickname || '').trim();
      if (!cleanNick || cleanNick.length < 2) {
        setAuthError('Escolha um apelido (Nickname) com pelo menos 2 caracteres.');
        setSigningIn(false);
        return null;
      }
      if (!cleanEmail || !cleanEmail.includes('@')) {
        setAuthError('Digite um endereço de email válido.');
        setSigningIn(false);
        return null;
      }
      if (!password || password.length < 6) {
        setAuthError('A senha precisa ter pelo menos 6 caracteres.');
        setSigningIn(false);
        return null;
      }
      try {
        const createdUser = await registerWithEmailPassword(cleanEmail, password, cleanNick);
        setAuthNotice(`Conta criada com sucesso! Bem-vindo ao Beta, ${cleanNick}.`);
        return createdUser;
      } catch (err) {
        setAuthError(mapFirebaseAuthError(err, 'Não foi possível criar sua conta agora.'));
        return null;
      } finally {
        setSigningIn(false);
      }
    },
    [],
  );

  const signInWithEmail = useCallback(
    async (email: string, password: string): Promise<User | null> => {
      setSigningIn(true);
      setAuthError(null);
      setAuthNotice(null);
      const cleanEmail = String(email || '').trim();
      if (!cleanEmail || !cleanEmail.includes('@')) {
        setAuthError('Digite um endereço de email válido.');
        setSigningIn(false);
        return null;
      }
      if (!password || password.length < 6) {
        setAuthError('Digite sua senha (mínimo 6 caracteres).');
        setSigningIn(false);
        return null;
      }
      try {
        const loggedUser = await signInWithEmailPassword(cleanEmail, password);
        return loggedUser;
      } catch (err) {
        setAuthError(mapFirebaseAuthError(err, 'Falha ao entrar com Email e Senha.'));
        return null;
      } finally {
        setSigningIn(false);
      }
    },
    [],
  );

  const resetPasswordWithEmail = useCallback(async (email: string): Promise<boolean> => {
    setSigningIn(true);
    setAuthError(null);
    setAuthNotice(null);
    const cleanEmail = String(email || '').trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setAuthError('Informe seu email acima para receber o link de redefinição de senha.');
      setSigningIn(false);
      return false;
    }
    try {
      await sendAccountPasswordReset(cleanEmail);
      setAuthNotice(`Link de recuperação enviado para ${cleanEmail}. Verifique sua caixa de entrada e spam.`);
      return true;
    } catch (err) {
      setAuthError(mapFirebaseAuthError(err, 'Não foi possível enviar o email de recuperação.'));
      return false;
    } finally {
      setSigningIn(false);
    }
  }, []);

  const signOutGoogle = useCallback(async (): Promise<void> => {
    setAuthError(null);
    setAuthNotice(null);
    try {
      await signOutFirebase();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao sair da conta.';
      setAuthError(msg);
    }
  }, []);

  const ensureAccountAndLoadSave = useCallback(
    async (playerId: string): Promise<CloudSavePayload | null> => {
      const current = auth.currentUser;
      if (!current) return null;
      setSyncStatus('syncing');
      try {
        await ensureUserAccountDoc(current, playerId);
        const [save, matches] = await Promise.all([
          loadCloudSave(current.uid),
          fetchCloudMatches(current.uid).catch(() => [] as CloudMatchRecord[]),
        ]);
        setCloudMatches(matches);
        setSyncStatus('synced');
        setLastSyncedAt(Date.now());
        return save;
      } catch (err) {
        setSyncStatus('error');
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('Quota exceeded')) {
          setAuthError('Cota diária do Firestore excedida. Ela será redefinida amanhã.');
        } else {
          setAuthError('Erro ao carregar progresso na nuvem.');
        }
        return null;
      }
    },
    [],
  );

  const persistCloudState = useCallback(
    async (params: {
      playerId: string;
      loadout: LoadoutConfig;
      inventory: PlayerInventory;
      partnershipPass: PartnershipPassState;
      friends: FriendItem[];
      level: number;
    }): Promise<boolean> => {
      const current = auth.currentUser;
      if (!current) return false;
      setSyncStatus('syncing');
      try {
        await saveCloudSave(current.uid, {
          playerId: params.playerId,
          loadout: params.loadout,
          inventory: params.inventory,
          partnershipPass: params.partnershipPass,
          friends: params.friends,
        });
        await syncLeaderboardEntry(current.uid, {
          playerId: params.playerId,
          nick: params.loadout.nick,
          level: params.level,
          rankedPoints: params.inventory.rankedPoints,
          kills: params.inventory.st.k,
          wins: params.inventory.st.w,
          heroIndex: params.loadout.hr,
          bannerIndex: params.loadout.bn,
        });
        setSyncStatus('synced');
        setLastSyncedAt(Date.now());
        return true;
      } catch (err) {
        setSyncStatus('error');
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('Quota exceeded')) {
          setAuthError('Cota diária do Firestore excedida. Ela será redefinida amanhã.');
        }
        return false;
      }
    },
    [],
  );

  const logCompletedMatch = useCallback(
    async (record: {
      matchId: string;
      mapId: string;
      mode: GameFormat;
      matchMode: MatchMode;
      placement: number;
      totalPlayers: number;
      kills: number;
      headshots: number;
      damageDealt: number;
      survivalSeconds: number;
      victory: boolean;
      rankedDelta: number;
    }): Promise<void> => {
      const current = auth.currentUser;
      if (!current) return;
      try {
        await recordCloudMatch(current.uid, record);
        const updated = await fetchCloudMatches(current.uid);
        setCloudMatches(updated);
      } catch (err) {
        console.error('Failed to record match to Firestore:', err);
      }
    },
    [],
  );

  const clearAuthError = useCallback(() => {
    setAuthError(null);
    setAuthNotice(null);
  }, []);

  return (
    <FirebaseContext.Provider
      value={{
        user,
        authReady,
        signingIn,
        syncStatus,
        lastSyncedAt,
        authError,
        authNotice,
        leaderboard,
        cloudMatches,
        signInWithGoogle,
        registerWithEmail,
        signInWithEmail,
        resetPasswordWithEmail,
        signOutGoogle,
        ensureAccountAndLoadSave,
        persistCloudState,
        logCompletedMatch,
        clearAuthError,
      }}
    >
      {children}
    </FirebaseContext.Provider>
  );
};

export function useFirebase(): FirebaseContextValue {
  const ctx = useContext(FirebaseContext);
  if (!ctx) {
    throw new Error('useFirebase must be used inside FirebaseProvider');
  }
  return ctx;
}
