import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  User,
  createUserWithEmailAndPassword,
  getAuth,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth';
import {
  Timestamp,
  Unsubscribe,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  initializeFirestore,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import {
  CHAT_MAX_LENGTH,
  ChatRegionChannel,
  isValidChatChannel,
} from './game/chatFilter';
import type { PartnershipPassState } from './game/partnershipPass';
import type {
  FriendItem,
  GameFormat,
  LoadoutConfig,
  MatchMode,
  PlayerInventory,
} from './game/types';

const app = initializeApp(firebaseConfig);
function createFirestoreDb() {
  try {
    return initializeFirestore(
      app,
      {
        experimentalForceLongPolling: true,
      },
      firebaseConfig.firestoreDatabaseId,
    );
  } catch {
    return getFirestore(app, firebaseConfig.firestoreDatabaseId);
  }
}
export const db = createFirestoreDb();
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection(): Promise<void> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return;
  }
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.includes('the client is offline') &&
      (typeof navigator === 'undefined' || navigator.onLine !== false)
    ) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

// ============================================================================
// DEFENSIVE PAYLOAD SANITIZATION (Synchronized verbatim with firebase-blueprint.json)
// ============================================================================
const PLAYER_ID_REGEX = /^MHP-[A-Z0-9]{4,8}$/;
const VALID_MODES = new Set<GameFormat>(['br', 'clash1v1', 'clash2v2', 'clash4v4']);
const VALID_MATCH_MODES = new Set<MatchMode>(['classic', 'ranked']);

export function sanitizePlayerId(raw: string): string {
  const upper = String(raw || '').trim().toUpperCase();
  if (PLAYER_ID_REGEX.test(upper)) return upper;
  const cleaned = upper.replace(/[^A-Z0-9]/g, '').slice(0, 6).padEnd(6, '0');
  return `MHP-${cleaned}`;
}

export function sanitizeNick(raw: string): string {
  const trimmed = String(raw || '').trim().slice(0, 32);
  return trimmed.length > 0 ? trimmed : 'Operador';
}

function clampInt(val: unknown, min: number, max: number, fallback = min): number {
  const n = typeof val === 'number' && Number.isFinite(val) ? Math.round(val) : fallback;
  return Math.max(min, Math.min(max, n));
}

function stripUndefinedDeep<T>(value: T, depth = 0): T {
  if (depth > 8 || value === null || value === undefined) return value;
  if (typeof value === 'number') {
    return (Number.isFinite(value) ? value : 0) as T;
  }
  if (typeof value === 'string') {
    return value.slice(0, 2000) as T;
  }
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== undefined)
      .slice(0, 120)
      .map((item) => stripUndefinedDeep(item, depth + 1)) as T;
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v === undefined || typeof v === 'function') continue;
      out[k] = stripUndefinedDeep(v, depth + 1);
    }
    return out as T;
  }
  return value;
}

export function sanitizeLoadoutForCloud(loadout: LoadoutConfig): Record<string, unknown> {
  const copy: Record<string, unknown> = stripUndefinedDeep({ ...loadout }) as unknown as Record<string, unknown>;
  copy.nick = sanitizeNick(loadout.nick);
  // Keep local IndexedDB binary GLB references out of cloud save if overly long
  if (typeof copy.customGlbName === 'string') {
    copy.customGlbName = copy.customGlbName.slice(0, 80);
  }
  if (typeof copy.customGlbId === 'string') {
    copy.customGlbId = copy.customGlbId.slice(0, 80);
  }
  return copy;
}

export function sanitizeInventoryForCloud(inventory: PlayerInventory): Record<string, unknown> {
  const trimmed: PlayerInventory = {
    ...inventory,
    g: clampInt(inventory.g, 0, 99_999_999, 0),
    d: clampInt(inventory.d, 0, 99_999_999, 0),
    xp: clampInt(inventory.xp, 0, 99_999_999, 0),
    likes: clampInt(inventory.likes, 0, 9_999_999, 0),
    rankedPoints: clampInt(inventory.rankedPoints, 0, 50_000, 0),
    bestRankedPoints: clampInt(inventory.bestRankedPoints, 0, 50_000, 0),
    own: Array.isArray(inventory.own) ? Array.from(new Set(inventory.own)).slice(0, 300) : [],
    likedIds: Array.isArray(inventory.likedIds) ? Array.from(new Set(inventory.likedIds)).slice(0, 120) : [],
    history: Array.isArray(inventory.history) ? inventory.history.slice(0, 30) : [],
  };
  return stripUndefinedDeep(trimmed) as unknown as Record<string, unknown>;
}

export function sanitizePartnershipPassForCloud(pass: PartnershipPassState): Record<string, unknown> {
  return stripUndefinedDeep({ ...pass }) as unknown as Record<string, unknown>;
}

export function sanitizeFriendsForCloud(friends: FriendItem[]): Record<string, unknown>[] {
  return friends.slice(0, 50).map((f) =>
    stripUndefinedDeep({
      id: String(f.id || '').slice(0, 64),
      playerId: f.playerId ? String(f.playerId).slice(0, 32) : '',
      isReal: Boolean(f.isReal),
      nick: sanitizeNick(f.nick),
      level: clampInt(f.level, 1, 500, 1),
      status: f.status === 'ingame' || f.status === 'offline' ? f.status : 'online',
      sel: clampInt(f.sel, 0, 20, 0),
      hr: clampInt(f.hr, 0, 50, 0),
      ou: clampInt(f.ou, 0, 20, 0),
      an: clampInt(f.an, 0, 20, 0),
      bn: clampInt(f.bn, 0, 50, 0),
      pri: clampInt(f.pri, 0, 30, 0),
      ws: clampInt(f.ws, 0, 80, 0),
      hasElitePass: Boolean(f.hasElitePass),
      verified: Boolean(f.verified),
    }),
  );
}

// ============================================================================
// DATA INTERFACES
// ============================================================================
export interface CloudSavePayload {
  ownerUid: string;
  playerId: string;
  nick: string;
  schemaVersion: number;
  loadout: Partial<LoadoutConfig>;
  inventory: Partial<PlayerInventory>;
  partnershipPass: Partial<PartnershipPassState>;
  friends: FriendItem[];
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface CloudMatchRecord {
  id: string;
  ownerUid: string;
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
  createdAtMs: number;
}

export interface CloudLeaderboardEntry {
  uid: string;
  playerId: string;
  nick: string;
  level: number;
  rankedPoints: number;
  kills: number;
  wins: number;
  heroIndex: number;
  bannerIndex: number;
  isPublic: boolean;
}

// ============================================================================
// AUTH ACTIONS
// ============================================================================
export async function signInWithGooglePopup(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function registerWithEmailPassword(
  email: string,
  password: string,
  nickname: string,
): Promise<User> {
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanNick = sanitizeNick(nickname);
  const credential = await createUserWithEmailAndPassword(auth, cleanEmail, password);
  if (cleanNick) {
    try {
      await updateProfile(credential.user, { displayName: cleanNick });
    } catch {
      // ignore non-fatal profile displayName race
    }
  }
  return credential.user;
}

export async function signInWithEmailPassword(
  email: string,
  password: string,
): Promise<User> {
  const cleanEmail = String(email || '').trim().toLowerCase();
  const credential = await signInWithEmailAndPassword(auth, cleanEmail, password);
  return credential.user;
}

export async function sendAccountPasswordReset(email: string): Promise<void> {
  const cleanEmail = String(email || '').trim().toLowerCase();
  await sendPasswordResetEmail(auth, cleanEmail);
}

export async function signOutFirebase(): Promise<void> {
  await signOut(auth);
}

// ============================================================================
// FIRESTORE OPERATIONS (Every call wrapped with handleFirestoreError)
// ============================================================================
export async function ensureUserAccountDoc(user: User, rawPlayerId: string): Promise<void> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  const safePlayerId = sanitizePlayerId(rawPlayerId);
  const safeDisplayName = String(user.displayName || 'Operador').trim().slice(0, 80);
  const safePhotoURL = String(user.photoURL || '').trim().slice(0, 512);
  const safeEmail = String(user.email || '').trim().slice(0, 254);

  let existsDoc = false;
  try {
    const snap = await getDoc(ref);
    existsDoc = snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  if (!existsDoc) {
    try {
      await setDoc(ref, {
        uid: user.uid,
        email: safeEmail,
        displayName: safeDisplayName,
        photoURL: safePhotoURL,
        playerId: safePlayerId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  } else {
    try {
      await updateDoc(ref, {
        displayName: safeDisplayName,
        photoURL: safePhotoURL,
        playerId: safePlayerId,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  }
}

export async function loadCloudSave(uid: string): Promise<CloudSavePayload | null> {
  const path = `users/${uid}/cloudSave/primary`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'cloudSave', 'primary'));
    if (!snap.exists()) return null;
    const data = snap.data() as CloudSavePayload;
    return data;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveCloudSave(
  uid: string,
  params: {
    playerId: string;
    loadout: LoadoutConfig;
    inventory: PlayerInventory;
    partnershipPass: PartnershipPassState;
    friends: FriendItem[];
  },
): Promise<void> {
  const path = `users/${uid}/cloudSave/primary`;
  const ref = doc(db, 'users', uid, 'cloudSave', 'primary');
  const safePlayerId = sanitizePlayerId(params.playerId);
  const safeNick = sanitizeNick(params.loadout.nick);
  const safeLoadout = sanitizeLoadoutForCloud(params.loadout);
  const safeInventory = sanitizeInventoryForCloud(params.inventory);
  const safePass = sanitizePartnershipPassForCloud(params.partnershipPass);
  const safeFriends = sanitizeFriendsForCloud(params.friends);

  let existsDoc = false;
  try {
    const snap = await getDoc(ref);
    existsDoc = snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  if (!existsDoc) {
    try {
      await setDoc(ref, {
        ownerUid: uid,
        playerId: safePlayerId,
        nick: safeNick,
        schemaVersion: 1,
        loadout: safeLoadout,
        inventory: safeInventory,
        partnershipPass: safePass,
        friends: safeFriends,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  } else {
    try {
      await updateDoc(ref, {
        playerId: safePlayerId,
        nick: safeNick,
        schemaVersion: 1,
        loadout: safeLoadout,
        inventory: safeInventory,
        partnershipPass: safePass,
        friends: safeFriends,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  }
}

export async function recordCloudMatch(
  uid: string,
  record: {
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
  },
): Promise<void> {
  const safeMatchId = record.matchId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) || `m_${Date.now()}`;
  const path = `users/${uid}/matches/${safeMatchId}`;
  const safeMode: GameFormat = VALID_MODES.has(record.mode) ? record.mode : 'br';
  const safeMatchMode: MatchMode = VALID_MATCH_MODES.has(record.matchMode) ? record.matchMode : 'classic';
  try {
    await setDoc(doc(db, 'users', uid, 'matches', safeMatchId), {
      ownerUid: uid,
      mapId: String(record.mapId || 'bermuda').slice(0, 32),
      mode: safeMode,
      matchMode: safeMatchMode,
      placement: clampInt(record.placement, 1, 100, 1),
      totalPlayers: clampInt(record.totalPlayers, 2, 100, 50),
      kills: clampInt(record.kills, 0, 100, 0),
      headshots: clampInt(record.headshots, 0, 100, 0),
      damageDealt: clampInt(record.damageDealt, 0, 100000, 0),
      survivalSeconds: clampInt(record.survivalSeconds, 0, 7200, 0),
      victory: Boolean(record.victory),
      rankedDelta: clampInt(record.rankedDelta, -200, 200, 0),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchCloudMatches(uid: string): Promise<CloudMatchRecord[]> {
  const path = `users/${uid}/matches`;
  try {
    const q = query(collection(db, 'users', uid, 'matches'), where('ownerUid', '==', uid), limit(25));
    const snap = await getDocs(q);
    const items: CloudMatchRecord[] = [];
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      const ts = d.createdAt as Timestamp | undefined;
      items.push({
        id: docSnap.id,
        ownerUid: String(d.ownerUid || uid),
        mapId: String(d.mapId || 'bermuda'),
        mode: (VALID_MODES.has(d.mode) ? d.mode : 'br') as GameFormat,
        matchMode: (VALID_MATCH_MODES.has(d.matchMode) ? d.matchMode : 'classic') as MatchMode,
        placement: Number(d.placement || 1),
        totalPlayers: Number(d.totalPlayers || 50),
        kills: Number(d.kills || 0),
        headshots: Number(d.headshots || 0),
        damageDealt: Number(d.damageDealt || 0),
        survivalSeconds: Number(d.survivalSeconds || 0),
        victory: Boolean(d.victory),
        rankedDelta: Number(d.rankedDelta || 0),
        createdAtMs: ts && typeof ts.toMillis === 'function' ? ts.toMillis() : Date.now(),
      });
    });
    items.sort((a, b) => b.createdAtMs - a.createdAtMs);
    return items;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function syncLeaderboardEntry(
  uid: string,
  entry: {
    playerId: string;
    nick: string;
    level: number;
    rankedPoints: number;
    kills: number;
    wins: number;
    heroIndex: number;
    bannerIndex: number;
  },
): Promise<void> {
  const path = `leaderboard/${uid}`;
  const ref = doc(db, 'leaderboard', uid);

  let existsDoc = false;
  try {
    const snap = await getDoc(ref);
    existsDoc = snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  const baseFields = {
    playerId: sanitizePlayerId(entry.playerId),
    nick: sanitizeNick(entry.nick),
    level: clampInt(entry.level, 1, 500, 1),
    rankedPoints: clampInt(entry.rankedPoints, 0, 50000, 0),
    kills: clampInt(entry.kills, 0, 500000, 0),
    wins: clampInt(entry.wins, 0, 100000, 0),
    heroIndex: clampInt(entry.heroIndex, 0, 50, 0),
    bannerIndex: clampInt(entry.bannerIndex, 0, 50, 0),
  };

  if (!existsDoc) {
    try {
      await setDoc(ref, {
        uid,
        ...baseFields,
        isPublic: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  } else {
    try {
      await updateDoc(ref, {
        ...baseFields,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  }
}

export function subscribeLeaderboard(
  onData: (entries: CloudLeaderboardEntry[]) => void,
): Unsubscribe {
  const path = 'leaderboard';
  const q = query(collection(db, 'leaderboard'), where('isPublic', '==', true), limit(50));
  return onSnapshot(
    q,
    (snapshot) => {
      const entries: CloudLeaderboardEntry[] = [];
      snapshot.forEach((docSnap) => {
        const d = docSnap.data();
        entries.push({
          uid: String(d.uid || docSnap.id),
          playerId: String(d.playerId || ''),
          nick: String(d.nick || 'Operador'),
          level: Number(d.level || 1),
          rankedPoints: Number(d.rankedPoints || 0),
          kills: Number(d.kills || 0),
          wins: Number(d.wins || 0),
          heroIndex: Number(d.heroIndex || 0),
          bannerIndex: Number(d.bannerIndex || 0),
          isPublic: Boolean(d.isPublic),
        });
      });
      entries.sort((a, b) => b.rankedPoints - a.rankedPoints || b.wins - a.wins || b.kills - a.kills);
      onData(entries);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

// ============================================================================
// REGIONAL GLOBAL LOBBY CHAT (Firestore /chatChannels/{channelId}/messages)
// ============================================================================
export interface CloudChatMessage {
  id: string;
  senderUid: string;
  playerId: string;
  senderNick: string;
  senderLevel: number;
  senderRankPoints: number;
  senderVerified: boolean;
  senderElitePass: boolean;
  channel: ChatRegionChannel;
  text: string;
  createdAtMs: number;
}

const MAX_REVERSE_TS = 9_999_999_999_999;

export function subscribeRegionChat(
  channel: ChatRegionChannel,
  onData: (messages: CloudChatMessage[]) => void,
  onErrorCallback?: (error: unknown) => void,
): Unsubscribe {
  const safeChannel: ChatRegionChannel = isValidChatChannel(channel) ? channel : 'BR';
  const path = `chatChannels/${safeChannel}/messages`;
  // Lexicographically reverse-chronological doc IDs always yield the 50 newest messages with ZERO composite indexes
  const q = query(
    collection(db, 'chatChannels', safeChannel, 'messages'),
    where('channel', '==', safeChannel),
    where('isPublic', '==', true),
    limit(50),
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const list: CloudChatMessage[] = [];
      snapshot.forEach((docSnap) => {
        const d = docSnap.data();
        const ts = d.createdAt as Timestamp | undefined;
        let createdAtMs = Date.now();
        if (ts && typeof ts.toMillis === 'function') {
          createdAtMs = ts.toMillis();
        } else {
          const prefix = Number(docSnap.id.split('_')[0]);
          if (Number.isFinite(prefix) && prefix > 0 && prefix < MAX_REVERSE_TS) {
            createdAtMs = MAX_REVERSE_TS - prefix;
          }
        }
        list.push({
          id: docSnap.id,
          senderUid: String(d.senderUid || ''),
          playerId: String(d.playerId || ''),
          senderNick: String(d.senderNick || 'Operador').slice(0, 32),
          senderLevel: clampInt(d.senderLevel, 1, 500, 1),
          senderRankPoints: clampInt(d.senderRankPoints, 0, 50000, 300),
          senderVerified: Boolean(d.senderVerified),
          senderElitePass: Boolean(d.senderElitePass),
          channel: isValidChatChannel(d.channel) ? d.channel : safeChannel,
          text: String(d.text || '').slice(0, CHAT_MAX_LENGTH),
          createdAtMs,
        });
      });
      // Sort ascending by timestamp so newest messages appear at the bottom of the feed
      list.sort((a, b) => a.createdAtMs - b.createdAtMs || b.id.localeCompare(a.id));
      onData(list);
    },
    (error) => {
      if (onErrorCallback) {
        onErrorCallback(error);
      }
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

export async function sendRegionChatMessage(params: {
  channel: ChatRegionChannel;
  playerId: string;
  senderNick: string;
  senderLevel: number;
  senderRankPoints: number;
  senderVerified: boolean;
  senderElitePass: boolean;
  text: string;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Faça login com Google para enviar mensagens no chat.');
  }
  const safeChannel: ChatRegionChannel = isValidChatChannel(params.channel) ? params.channel : 'BR';
  const safeText = String(params.text || '').trim().slice(0, CHAT_MAX_LENGTH);
  if (!safeText) return;

  const invTs = String(Math.max(1, MAX_REVERSE_TS - Date.now())).padStart(13, '0');
  const rand = Math.random().toString(36).replace(/[^a-z0-9]/g, '').slice(0, 6).padEnd(6, '0');
  const msgId = `${invTs}_${rand}`;
  const path = `chatChannels/${safeChannel}/messages/${msgId}`;

  try {
    await setDoc(doc(db, 'chatChannels', safeChannel, 'messages', msgId), {
      senderUid: user.uid,
      playerId: sanitizePlayerId(params.playerId),
      senderNick: sanitizeNick(params.senderNick),
      senderLevel: clampInt(params.senderLevel, 1, 500, 1),
      senderRankPoints: clampInt(params.senderRankPoints, 0, 50000, 300),
      senderVerified: Boolean(params.senderVerified),
      senderElitePass: Boolean(params.senderElitePass),
      channel: safeChannel,
      text: safeText,
      isPublic: true,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteRegionChatMessage(
  channel: ChatRegionChannel,
  messageId: string,
): Promise<void> {
  const safeChannel: ChatRegionChannel = isValidChatChannel(channel) ? channel : 'BR';
  const safeId = String(messageId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  if (!safeId) return;
  const path = `chatChannels/${safeChannel}/messages/${safeId}`;
  try {
    await deleteDoc(doc(db, 'chatChannels', safeChannel, 'messages', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ============================================================================
// CLANS / GUILDAS (Firestore /clans/{clanId} + /clans/{clanId}/messages)
// ============================================================================
export interface CloudClan {
  id: string;
  name: string;
  tag: string;
  motto: string;
  leaderUid: string;
  leaderNick: string;
  memberUids: string[];
  memberCount: number;
  totalPoints: number;
  isPublic: boolean;
}

export interface CloudClanMessage {
  id: string;
  clanId: string;
  senderUid: string;
  senderNick: string;
  text: string;
  createdAtMs: number;
}

export function sanitizeClanTag(raw: string): string {
  return String(raw || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 5);
}

export function subscribePublicClans(
  onData: (clans: CloudClan[]) => void,
  onErrorCallback?: (error: unknown) => void,
): Unsubscribe {
  const path = 'clans';
  const q = query(collection(db, 'clans'), where('isPublic', '==', true), limit(40));
  return onSnapshot(
    q,
    (snapshot) => {
      const list: CloudClan[] = [];
      snapshot.forEach((docSnap) => {
        const d = docSnap.data();
        const members = Array.isArray(d.memberUids) ? d.memberUids.map((u: unknown) => String(u)).slice(0, 30) : [];
        list.push({
          id: String(d.id || docSnap.id),
          name: String(d.name || 'Guilda'),
          tag: sanitizeClanTag(String(d.tag || 'MHP')),
          motto: String(d.motto || ''),
          leaderUid: String(d.leaderUid || ''),
          leaderNick: String(d.leaderNick || 'Líder'),
          memberUids: members,
          memberCount: members.length,
          totalPoints: clampInt(d.totalPoints, 0, 5_000_000, 0),
          isPublic: Boolean(d.isPublic),
        });
      });
      list.sort((a, b) => b.totalPoints - a.totalPoints || b.memberCount - a.memberCount);
      onData(list);
    },
    (error) => {
      if (onErrorCallback) onErrorCallback(error);
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

export async function createCloudClan(params: {
  name: string;
  tag: string;
  motto: string;
  leaderNick: string;
  initialPoints: number;
}): Promise<CloudClan> {
  const user = auth.currentUser;
  if (!user) throw new Error('Faça login para criar um Clã.');
  const safeName = String(params.name || '').trim().slice(0, 32);
  const safeTag = sanitizeClanTag(params.tag);
  if (safeName.length < 2) throw new Error('Nome do clã deve ter pelo menos 2 letras.');
  if (safeTag.length < 2) throw new Error('A TAG do clã deve ter entre 2 e 5 letras/números.');
  const safeMotto = String(params.motto || 'Unidos rumo ao Booyah!').trim().slice(0, 120);
  const clanId = `clan_${safeTag.toLowerCase()}_${Date.now().toString(36)}`;
  const path = `clans/${clanId}`;
  const pts = clampInt(params.initialPoints, 0, 5_000_000, 300);
  const safeLeaderNick = sanitizeNick(params.leaderNick);
  try {
    await setDoc(doc(db, 'clans', clanId), {
      id: clanId,
      name: safeName,
      tag: safeTag,
      motto: safeMotto,
      leaderUid: user.uid,
      leaderNick: safeLeaderNick,
      memberUids: [user.uid],
      memberCount: 1,
      totalPoints: pts,
      isPublic: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      id: clanId,
      name: safeName,
      tag: safeTag,
      motto: safeMotto,
      leaderUid: user.uid,
      leaderNick: safeLeaderNick,
      memberUids: [user.uid],
      memberCount: 1,
      totalPoints: pts,
      isPublic: true,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function joinCloudClan(clan: CloudClan, playerPoints: number): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Faça login para entrar em um Clã.');
  if (clan.memberUids.includes(user.uid)) return;
  if (clan.memberUids.length >= 30) throw new Error('Este clã já atingiu o limite de 30 membros.');
  const path = `clans/${clan.id}`;
  const nextMembers = [...clan.memberUids, user.uid];
  try {
    await updateDoc(doc(db, 'clans', clan.id), {
      memberUids: nextMembers,
      memberCount: nextMembers.length,
      totalPoints: clampInt(clan.totalPoints + Math.max(0, playerPoints), 0, 5_000_000, clan.totalPoints),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function leaveCloudClan(clan: CloudClan): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  const path = `clans/${clan.id}`;
  if (clan.leaderUid === user.uid) {
    try {
      await deleteDoc(doc(db, 'clans', clan.id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
    return;
  }
  const nextMembers = clan.memberUids.filter((u) => u !== user.uid);
  try {
    await updateDoc(doc(db, 'clans', clan.id), {
      memberUids: nextMembers,
      memberCount: nextMembers.length,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeClanMessages(
  clanId: string,
  onData: (messages: CloudClanMessage[]) => void,
): Unsubscribe {
  const safeId = String(clanId || '').replace(/[^a-zA-Z0-9_-]/g, '');
  const path = `clans/${safeId}/messages`;
  const q = query(collection(db, 'clans', safeId, 'messages'), where('clanId', '==', safeId), limit(50));
  return onSnapshot(
    q,
    (snapshot) => {
      const list: CloudClanMessage[] = [];
      snapshot.forEach((docSnap) => {
        const d = docSnap.data();
        const ts = d.createdAt as Timestamp | undefined;
        let createdAtMs = Date.now();
        if (ts && typeof ts.toMillis === 'function') {
          createdAtMs = ts.toMillis();
        } else {
          const prefix = Number(docSnap.id.split('_')[0]);
          if (Number.isFinite(prefix) && prefix > 0 && prefix < MAX_REVERSE_TS) {
            createdAtMs = MAX_REVERSE_TS - prefix;
          }
        }
        list.push({
          id: docSnap.id,
          clanId: safeId,
          senderUid: String(d.senderUid || ''),
          senderNick: String(d.senderNick || 'Membro').slice(0, 32),
          text: String(d.text || '').slice(0, 200),
          createdAtMs,
        });
      });
      list.sort((a, b) => a.createdAtMs - b.createdAtMs || b.id.localeCompare(a.id));
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

export async function sendClanChatMessage(clanId: string, senderNick: string, text: string): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Faça login para conversar no clã.');
  const safeText = String(text || '').trim().slice(0, 200);
  if (!safeText) return;
  const invTs = String(Math.max(1, MAX_REVERSE_TS - Date.now())).padStart(13, '0');
  const rand = Math.random().toString(36).replace(/[^a-z0-9]/g, '').slice(0, 6).padEnd(6, '0');
  const msgId = `${invTs}_${rand}`;
  const path = `clans/${clanId}/messages/${msgId}`;
  try {
    await setDoc(doc(db, 'clans', clanId, 'messages', msgId), {
      clanId,
      senderUid: user.uid,
      senderNick: sanitizeNick(senderNick),
      text: safeText,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}


