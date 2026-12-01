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
  saveCloudSave,
  signInWithGooglePopup,
  signOutFirebase,
  subscribeLeaderboard,
  syncLeaderboardEntry,
} from '../firebase';
import type { PartnershipPassState } from '../game/partnershipPass';
import type { FriendItem, GameFormat, LoadoutConfig, MatchMode, PlayerInventory } from '../game/types';

export type CloudSyncStatus = 'idle' | 'syncing' | 'synced' | 'error';

export interface FirebaseContextValue {
  user: User | null;
  authReady: boolean;
  signingIn: boolean;
  syncStatus: CloudSyncStatus;
  lastSyncedAt: number | null;
  authError: string | null;
  leaderboard: CloudLeaderboardEntry[];
  cloudMatches: CloudMatchRecord[];
  signInWithGoogle: () => Promise<User | null>;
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
    try {
      const signedUser = await signInWithGooglePopup();
      return signedUser;
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setAuthError(null);
      } else if (code === 'auth/popup-blocked') {
        setAuthError('Pop-up bloqueado pelo navegador. Permita pop-ups para entrar com Google.');
      } else {
        const msg = err instanceof Error ? err.message : 'Falha ao entrar com Google.';
        setAuthError(msg);
      }
      return null;
    } finally {
      setSigningIn(false);
    }
  }, []);

  const signOutGoogle = useCallback(async (): Promise<void> => {
    setAuthError(null);
    try {
      await signOutFirebase();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao sair da conta Google.';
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

  const clearAuthError = useCallback(() => setAuthError(null), []);

  return (
    <FirebaseContext.Provider
      value={{
        user,
        authReady,
        signingIn,
        syncStatus,
        lastSyncedAt,
        authError,
        leaderboard,
        cloudMatches,
        signInWithGoogle,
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
