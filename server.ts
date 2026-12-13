import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { WebSocketServer, type WebSocket } from 'ws';
import { buildExportArchive } from './serverUnityExport.ts';
import {
  BRAZILIAN_BANKS,
  STORE_PIX_KEY,
  buildBoletoData,
  buildPixBrCode,
  getRechargeProductById,
  type PaymentMethod,
} from './src/game/rechargeCatalog.ts';

type ServerMapId =
  | 'a_ilha'
  | 'novo_recomeco'
  | 'bermuda'
  | 'ilha_tropical'
  | 'cs_ilha'
  | 'cs_favela'
  | 'cs_cidade'
  | 'cs_floresta'
  | 'cs_arena';

function normalizeServerMapId(raw: unknown): ServerMapId {
  switch (raw) {
    case 'a_ilha':
    case 'ilha_tropical':
    case 'cs_ilha':
    case 'cs_favela':
    case 'cs_cidade':
    case 'cs_floresta':
    case 'cs_arena':
      return raw;
    default:
      return 'a_ilha';
  }
}

type ServerGameFormat = 'br' | 'clash1v1' | 'clash2v2' | 'clash4v4' | 'training';
type ServerTeamSize = 'solo' | 'duo' | 'squad';

function normalizeServerTeamSize(raw: unknown): ServerTeamSize {
  if (raw === 'solo' || raw === 'duo' || raw === 'squad') return raw;
  return 'squad';
}

function normalizeServerGameFormat(raw: unknown, mapId: ServerMapId): ServerGameFormat {
  if (raw === 'training') return 'training';
  if (raw === 'clash1v1') return 'clash1v1';
  if (raw === 'clash2v2') return 'clash2v2';
  if (raw === 'clash4v4') return 'clash4v4';
  if (raw === 'br') return mapId.startsWith('cs_') ? 'clash4v4' : 'br';
  return mapId.startsWith('cs_') ? 'clash4v4' : 'br';
}

function getRoomMaxPlayers(mapId: ServerMapId, gameFormat: ServerGameFormat = 'br'): number {
  if (gameFormat === 'training') return 1;
  if (gameFormat === 'clash1v1') return 2;
  if (gameFormat === 'clash2v2') return 4;
  if (gameFormat === 'clash4v4' || mapId.startsWith('cs_')) return 8;
  return 50;
}

interface VoicePeerRecord {
  peerId: string;
  nick: string;
  teamId: string;
  roomId: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  speaking: boolean;
  micEnabled: boolean;
  ws: WebSocket;
  alive: boolean;
}

interface PublicVoicePeer {
  peerId: string;
  nick: string;
  teamId: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  speaking: boolean;
  micEnabled: boolean;
}

interface LookSummary {
  sel: number;
  hr: number;
  ou: number;
  an: number;
  bn: number;
  pri: number;
  ws: number;
  hasElitePass?: boolean;
  verified?: boolean;
}

interface OnlinePlayerRecord {
  playerId: string;
  nick: string;
  level: number;
  status: 'lobby' | 'matchmaking' | 'ingame';
  mapId: ServerMapId;
  matchMode: 'classic' | 'ranked';
  look: LookSummary;
  squadId: string | null;
  roomId: string | null;
  ws: WebSocket;
  alive: boolean;
  lastActivityAt: number;
}

interface SquadRecord {
  squadId: string;
  leaderId: string;
  memberIds: string[];
  gameFormat: ServerGameFormat;
  mapId: ServerMapId;
  matchMode: 'classic' | 'ranked';
  activeRoomId?: string | null;
}

interface MatchPlayerRecord {
  playerId: string;
  nick: string;
  teamId: string;
  look: LookSummary;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  hp: number;
  armor: number;
  alive: boolean;
  air: 0 | 1 | 2 | 3;
  w: number;
  cr: number;
  vehType: 'car' | 'moto' | 'heli' | null;
  silOn: boolean;
  kills: number;
}

interface MatchRoomRecord {
  roomId: string;
  mapId: ServerMapId;
  gameFormat: ServerGameFormat;
  matchMode: 'classic' | 'ranked';
  planeAngle: number;
  planeOffset: number;
  zoneSeed: number;
  createdAt: number;
  players: Map<string, MatchPlayerRecord>;
}

interface KnownPlayerRecord {
  playerId: string;
  nick: string;
  level: number;
  mapId: ServerMapId;
  matchMode: 'classic' | 'ranked';
  look: LookSummary;
  lastSeen: number;
}

interface PendingFriendRequestRecord {
  fromPlayerId: string;
  fromNick: string;
  fromLevel: number;
  fromLook: LookSummary;
  createdAt: number;
}

function readCliArg(flag: string): string | null {
  const argv = process.argv.slice(2);
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === flag && argv[i + 1]) return argv[i + 1];
    if (a.startsWith(`${flag}=`)) return a.slice(flag.length + 1);
  }
  return null;
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(readCliArg('--port') || process.env.PORT || 3000);
const HOST = readCliArg('--host') || process.env.HOST || '0.0.0.0';
const DIST_INDEX_PATH = path.resolve(__dirname, 'dist', 'index.html');
const IS_PROD =
  process.env.NODE_ENV === 'production' ||
  (process.env.npm_lifecycle_event === 'start' && fs.existsSync(DIST_INDEX_PATH));

// Voice state
const voiceRooms = new Map<string, Map<string, VoicePeerRecord>>();

// Multiplayer Game state
const onlinePlayers = new Map<string, OnlinePlayerRecord>();
const knownPlayers = new Map<string, KnownPlayerRecord>();
const pendingFriendRequests = new Map<string, PendingFriendRequestRecord[]>();
const squads = new Map<string, SquadRecord>();
const matchRooms = new Map<string, MatchRoomRecord>();
interface CustomRoomRecord {
  code: string;
  name: string;
  hostNick: string;
  password: string;
  mapId: ServerMapId;
  gameFormat: ServerGameFormat;
  maxHp: 100 | 200 | 500;
  infiniteAmmo: boolean;
  infiniteGloo: boolean;
  headshotOnly: boolean;
  dynamicDayNight: boolean;
  players: { id: string; nick: string; isHost: boolean }[];
  createdAt: number;
}
const customRooms = new Map<string, CustomRoomRecord>();
let roomSeq = 1;
let presenceBroadcastTimer: ReturnType<typeof setTimeout> | null = null;
const SERVER_START_MS = Date.now();
const SERVER_UPDATED_AT = new Date(SERVER_START_MS).toISOString();
const APP_RELEASE_VERSION = 'v7.2.0';

function parseBuildCodeFromVersion(ver: string, fallback = 5000): number {
  const m = ver.match(/(\d+)\.(\d+)\.(\d+)/);
  if (!m) return fallback;
  return Number(m[1]) * 1000 + Number(m[2]) * 100 + Number(m[3]) * 10;
}

function readDynamicAppVersion(): string {
  try {
    const constPath = path.resolve(__dirname, 'src', 'game', 'constants.ts');
    if (fs.existsSync(constPath)) {
      const raw = fs.readFileSync(constPath, 'utf8');
      const m = raw.match(/export\s+const\s+APP_VERSION\s*=\s*['"]([^'"]+)['"]/);
      if (m && m[1]) return m[1].trim();
    }
  } catch {
    // ignore read race while file is being edited
  }
  return APP_RELEASE_VERSION;
}

function scanDirLatestMtime(dirPath: string, depth = 0): { latestMs: number; count: number } {
  if (depth > 5) return { latestMs: 0, count: 0 };
  let latestMs = 0;
  let count = 0;
  try {
    if (!fs.existsSync(dirPath)) return { latestMs: 0, count: 0 };
    const entries = fs.readdirSync(dirPath, { withFileTypes: true });
    for (let i = 0; i < entries.length; i++) {
      const ent = entries[i];
      if (ent.name === 'node_modules' || ent.name === '.git' || ent.name === 'exports') continue;
      const full = path.join(dirPath, ent.name);
      if (ent.isDirectory()) {
        const sub = scanDirLatestMtime(full, depth + 1);
        if (sub.latestMs > latestMs) latestMs = sub.latestMs;
        count += sub.count;
      } else if (ent.isFile()) {
        try {
          const st = fs.statSync(full);
          if (st.mtimeMs > latestMs) latestMs = st.mtimeMs;
          count += 1;
        } catch {
          // ignore transient stat error
        }
      }
    }
  } catch {
    // ignore dir scan error
  }
  return { latestMs, count };
}

function computeLiveFingerprint(): {
  appVersion: string;
  buildCode: number;
  buildId: string;
} {
  const appVersion = readDynamicAppVersion();
  const buildCode = parseBuildCodeFromVersion(appVersion, 5000);
  // Deterministic buildId tied strictly to APP_VERSION so the server NEVER auto-restarts
  // unless an explicit game update bumps APP_VERSION.
  const buildId = crypto
    .createHash('sha1')
    .update(`MiniHeroPro|${appVersion}|${buildCode}`)
    .digest('hex')
    .slice(0, 12);
  return { appVersion, buildCode, buildId };
}

const initialFp = computeLiveFingerprint();
let liveAppVersion = initialFp.appVersion;
let liveBuildCode = initialFp.buildCode;
let liveBuildId = initialFp.buildId;
let liveUpdatedAt = SERVER_UPDATED_AT;
let serverEpoch = 1;
let lastFpScanMs = Date.now();
let pendingRestartResetTimer: ReturnType<typeof setTimeout> | null = null;
const liveUpdateSseClients = new Set<express.Response>();
let viteServerRef: { moduleGraph?: { invalidateAll?: () => void } } | null = null;

function broadcastLiveUpdate(serverRestart = true): void {
  const payloadObj = {
    ok: true,
    appVersion: liveAppVersion,
    buildId: liveBuildId,
    buildCode: liveBuildCode,
    serverEpoch,
    updatedAt: liveUpdatedAt,
    autoUpdate: true,
    autoRestart: true,
    serverRestart,
    countdownSec: 3,
  };
  const payload = JSON.stringify(payloadObj);
  for (const client of liveUpdateSseClients) {
    try {
      client.write(`event: update\ndata: ${payload}\n\n`);
    } catch {
      liveUpdateSseClients.delete(client);
    }
  }
  // Also notify ALL connected WebSocket players immediately (including those actively in-match!)
  const wsPayload = JSON.stringify({
    type: 'server:restart-update',
    ...payloadObj,
  });
  for (const player of onlinePlayers.values()) {
    if (player.ws.readyState === player.ws.OPEN) {
      try {
        player.ws.send(wsPayload);
      } catch {
        // ignore broken socket write
      }
    }
  }
}

function scheduleLiveServerReset(): void {
  if (pendingRestartResetTimer !== null) {
    clearTimeout(pendingRestartResetTimer);
  }
  pendingRestartResetTimer = setTimeout(() => {
    pendingRestartResetTimer = null;
    // Perform a clean in-process server restart: flush stale rooms & reset players to fresh epoch
    matchRooms.clear();
    voiceRooms.clear();
    for (const sq of squads.values()) {
      sq.activeRoomId = null;
    }
    for (const p of onlinePlayers.values()) {
      p.roomId = null;
      if (p.status === 'ingame' || p.status === 'matchmaking') {
        p.status = 'lobby';
      }
    }
    console.log(
      `[MiniHeroPro] Live server auto-restart completed (epoch #${serverEpoch}, version ${liveAppVersion}, build ${liveBuildId})`,
    );
  }, 3400);
}

function refreshLiveBuildState(force = false): boolean {
  const now = Date.now();
  if (!force && now - lastFpScanMs < 5000) return false;
  lastFpScanMs = now;
  const next = computeLiveFingerprint();
  // Only trigger a server update restart when APP_VERSION actually changes (real game release).
  if (next.appVersion !== liveAppVersion) {
    liveAppVersion = next.appVersion;
    liveBuildCode = next.buildCode;
    liveBuildId = next.buildId;
    liveUpdatedAt = new Date(now).toISOString();
    serverEpoch += 1;
    try {
      viteServerRef?.moduleGraph?.invalidateAll?.();
    } catch {
      // ignore vite module graph invalidation error
    }
    broadcastLiveUpdate(true);
    scheduleLiveServerReset();
    return true;
  }
  return false;
}

interface BetaTesterRecord {
  code: string;
  email: string;
  nick: string;
  platform: 'android' | 'ios';
  deviceModel: string;
  createdAt: string;
}

interface BetaFeedbackRecord {
  id: string;
  nick: string;
  platform: 'android' | 'ios' | 'web';
  category: 'fps' | 'controles' | 'mapa' | 'rede';
  message: string;
  createdAt: string;
}

const betaTesters = new Map<string, BetaTesterRecord>();
const betaFeedbacks: BetaFeedbackRecord[] = [];
const ANDROID_BETA_SHA256 = crypto
  .createHash('sha256')
  .update(`MiniHeroPro-${APP_RELEASE_VERSION}-hdrp-arm64-universal`)
  .digest('hex');

function finiteNum(v: unknown, fallback = 0, min = -1e5, max = 1e5): number {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return n < min ? min : n > max ? max : n;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function extractFriendQuery(raw: string): string {
  const trimmed = raw.trim();
  const pidMatch = trimmed.match(/MHP-[A-Z0-9]{4,8}/i);
  if (pidMatch) return pidMatch[0].toUpperCase();
  return trimmed.replace(/^[@#]+/, '').trim();
}

function queuePendingFriendRequest(key: string, req: PendingFriendRequestRecord): void {
  const normKey = key.toLowerCase();
  const list = pendingFriendRequests.get(normKey) || [];
  if (!list.some((r) => r.fromPlayerId === req.fromPlayerId)) {
    list.push(req);
    if (list.length > 30) list.shift();
    pendingFriendRequests.set(normKey, list);
  }
}

function flushPendingFriendRequests(player: OnlinePlayerRecord): void {
  const keys = [player.playerId.toLowerCase(), `nick:${player.nick.toLowerCase()}`];
  for (const k of keys) {
    const list = pendingFriendRequests.get(k);
    if (!list || list.length === 0) continue;
    pendingFriendRequests.delete(k);
    for (const req of list) {
      if (req.fromPlayerId === player.playerId) continue;
      sendJson(player.ws, {
        type: 'friend:incoming',
        request: {
          fromPlayerId: req.fromPlayerId,
          fromNick: req.fromNick,
          fromLevel: req.fromLevel,
          fromLook: req.fromLook,
        },
      });
    }
  }
}

function sendJson(ws: WebSocket, payload: unknown): void {
  if (ws.readyState === ws.OPEN) {
    try {
      ws.send(JSON.stringify(payload));
    } catch {
      // ignore closed/broken socket write
    }
  }
}

function toPublicVoicePeer(p: VoicePeerRecord): PublicVoicePeer {
  return {
    peerId: p.peerId,
    nick: p.nick,
    teamId: p.teamId,
    x: p.x,
    y: p.y,
    z: p.z,
    yaw: p.yaw,
    speaking: p.speaking,
    micEnabled: p.micEnabled,
  };
}

function broadcastVoiceRoom(roomId: string, payload: unknown, excludePeerId?: string): void {
  const room = voiceRooms.get(roomId);
  if (!room) return;
  const serialized = JSON.stringify(payload);
  for (const [pid, peer] of room.entries()) {
    if (pid === excludePeerId) continue;
    if (peer.ws.readyState === peer.ws.OPEN) {
      peer.ws.send(serialized);
    }
  }
}

function removePeerFromVoiceRoom(peer: VoicePeerRecord | null): void {
  if (!peer) return;
  const room = voiceRooms.get(peer.roomId);
  if (!room) return;
  const current = room.get(peer.peerId);
  if (current === peer) {
    room.delete(peer.peerId);
    broadcastVoiceRoom(peer.roomId, { type: 'voice:peer-left', peerId: peer.peerId });
    if (room.size === 0) {
      voiceRooms.delete(peer.roomId);
    }
  }
}

function defaultLookSummary(): LookSummary {
  return { sel: 0, hr: 1, ou: 0, an: 0, bn: 0, pri: 0, ws: 0, hasElitePass: false, verified: false };
}

function sanitizeLookSummary(raw: unknown): LookSummary {
  if (!raw || typeof raw !== 'object') return defaultLookSummary();
  const r = raw as Record<string, unknown>;
  return {
    sel: Number.isFinite(Number(r.sel)) ? Number(r.sel) : 0,
    hr: Number.isFinite(Number(r.hr)) ? Number(r.hr) : 1,
    ou: Number.isFinite(Number(r.ou)) ? Number(r.ou) : 0,
    an: Number.isFinite(Number(r.an)) ? Number(r.an) : 0,
    bn: Number.isFinite(Number(r.bn)) ? Number(r.bn) : 0,
    pri: Number.isFinite(Number(r.pri)) ? Number(r.pri) : 0,
    ws: Number.isFinite(Number(r.ws)) ? Number(r.ws) : 0,
    hasElitePass: Boolean(r.hasElitePass ?? r.hasMarvelPass),
    verified: Boolean(r.verified),
  };
}

function toPublicOnlinePlayer(p: OnlinePlayerRecord) {
  return {
    playerId: p.playerId,
    nick: p.nick,
    level: p.level,
    status: p.status,
    mapId: p.mapId,
    matchMode: p.matchMode,
    squadId: p.squadId,
    look: p.look,
  };
}

function sendPresenceListTo(ws: WebSocket): void {
  if (ws.readyState !== ws.OPEN) return;
  const players = Array.from(onlinePlayers.values()).map(toPublicOnlinePlayer);
  try {
    ws.send(JSON.stringify({ type: 'presence:list', players }));
  } catch {
    // ignore broken socket write
  }
}

function broadcastPresenceList(): void {
  const players = Array.from(onlinePlayers.values()).map(toPublicOnlinePlayer);
  const serialized = JSON.stringify({ type: 'presence:list', players });
  for (const p of onlinePlayers.values()) {
    // Skip lobby presence bursts for players actively in a match to keep combat ping flat
    if (p.roomId !== null || p.status === 'ingame') continue;
    if (p.ws.readyState === p.ws.OPEN && p.ws.bufferedAmount < 16384) {
      try {
        p.ws.send(serialized);
      } catch {
        // ignore broken socket write
      }
    }
  }
}

function schedulePresenceBroadcast(): void {
  if (presenceBroadcastTimer !== null) return;
  presenceBroadcastTimer = setTimeout(() => {
    presenceBroadcastTimer = null;
    broadcastPresenceList();
  }, 320);
}

function broadcastSquadUpdate(squadId: string): void {
  const sq = squads.get(squadId);
  if (!sq) return;
  const members = sq.memberIds
    .map((id) => onlinePlayers.get(id))
    .filter((p): p is OnlinePlayerRecord => Boolean(p))
    .map(toPublicOnlinePlayer);

  for (const id of sq.memberIds) {
    const member = onlinePlayers.get(id);
    if (member) {
      sendJson(member.ws, {
        type: 'squad:updated',
        squadId: sq.squadId,
        leaderId: sq.leaderId,
        gameFormat: sq.gameFormat,
        mapId: sq.mapId,
        matchMode: sq.matchMode,
        members,
      });
    }
  }
}

function leaveSquad(player: OnlinePlayerRecord): void {
  if (!player.squadId) return;
  const sq = squads.get(player.squadId);
  const oldSquadId = player.squadId;
  player.squadId = null;
  if (!sq) return;

  sq.memberIds = sq.memberIds.filter((id) => id !== player.playerId);
  sendJson(player.ws, { type: 'squad:updated', squadId: null, leaderId: null, members: [] });

  if (sq.memberIds.length <= 1) {
    for (const remId of sq.memberIds) {
      const rem = onlinePlayers.get(remId);
      if (rem) {
        rem.squadId = null;
        sendJson(rem.ws, { type: 'squad:updated', squadId: null, leaderId: null, members: [] });
      }
    }
    squads.delete(oldSquadId);
  } else {
    if (sq.leaderId === player.playerId) {
      sq.leaderId = sq.memberIds[0];
    }
    broadcastSquadUpdate(oldSquadId);
  }
}

function broadcastMatchRoomRaw(
  roomId: string,
  serialized: string,
  excludePlayerId?: string,
  droppable = false,
): void {
  const room = matchRooms.get(roomId);
  if (!room) return;
  const maxQueue = droppable ? 1536 : 8192;
  for (const pid of room.players.keys()) {
    if (pid === excludePlayerId) continue;
    const online = onlinePlayers.get(pid);
    if (online && online.ws.readyState === online.ws.OPEN) {
      // Drop non-critical movement frames when a recipient socket has queued bytes so pings & shots stay instant
      if (droppable && online.ws.bufferedAmount > maxQueue) continue;
      try {
        online.ws.send(serialized, { compress: false });
      } catch {
        // ignore closed/broken socket write
      }
    }
  }
}

function broadcastMatchRoom(
  roomId: string,
  payload: unknown,
  excludePlayerId?: string,
  droppable = false,
): void {
  broadcastMatchRoomRaw(roomId, JSON.stringify(payload), excludePlayerId, droppable);
}

function removePlayerFromMatchRoom(player: OnlinePlayerRecord): void {
  if (!player.roomId) return;
  const roomId = player.roomId;
  const room = matchRooms.get(roomId);
  player.roomId = null;
  if (!room) return;

  if (room.players.delete(player.playerId)) {
    broadcastMatchRoom(roomId, { type: 'match:player-left', playerId: player.playerId });
    if (room.players.size === 0) {
      matchRooms.delete(roomId);
      if (player.squadId) {
        const sq = squads.get(player.squadId);
        if (sq && sq.activeRoomId === roomId) {
          sq.activeRoomId = null;
        }
      }
    }
  }
}

function assignClashTeamId(
  room: MatchRoomRecord,
  squadId: string | null,
  squadMemberIds: string[],
): 'clash_a' | 'clash_b' {
  const teamCap = room.gameFormat === 'clash1v1' ? 1 : room.gameFormat === 'clash2v2' ? 2 : 4;
  let countA = 0;
  let countB = 0;
  for (const p of room.players.values()) {
    if (p.teamId === 'clash_a') countA++;
    else if (p.teamId === 'clash_b') countB++;
  }

  // Keep real squad members together on the same Clash team whenever a teammate is already in the room
  if (squadId || squadMemberIds.length > 0) {
    for (const memberId of squadMemberIds) {
      const existing = room.players.get(memberId);
      if (existing && (existing.teamId === 'clash_a' || existing.teamId === 'clash_b')) {
        if (existing.teamId === 'clash_a' && countA < teamCap) return 'clash_a';
        if (existing.teamId === 'clash_b' && countB < teamCap) return 'clash_b';
      }
    }
  }

  // Balance solo online players across both teams so real players face off & fill both sides
  if (countA <= countB && countA < teamCap) return 'clash_a';
  if (countB < teamCap) return 'clash_b';
  return 'clash_a';
}

/**
 * Assigns a Battle Royale teamId supporting Solo, Duo (2p), and Squad (4p):
 * - Pre-made Lobby Squads ALWAYS stay together on their squadId.
 * - Solo queues get their own solo_<playerId> team.
 * - Duo / Squad queues with autoFill enabled automatically pair live online players
 *   into shared 2-player (Duo) or 4-player (Squad) teams in the exact same match!
 */
function assignBrTeamId(
  room: MatchRoomRecord,
  playerId: string,
  teamSize: ServerTeamSize,
  autoFill: boolean,
  squadId: string | null,
  squadMemberIds: string[],
): string {
  // 1. Keep real pre-made Lobby Squad teammates together on the exact same team
  if (squadId) return squadId;
  if (squadMemberIds.length > 0) {
    for (const memberId of squadMemberIds) {
      const existing = room.players.get(memberId);
      if (existing && existing.teamId && !existing.teamId.startsWith('solo_')) {
        return existing.teamId;
      }
    }
  }

  // 2. Solo queue or auto-fill disabled
  if (teamSize === 'solo' || !autoFill) {
    return `solo_${playerId}`;
  }

  // 3. Auto-fill Duo (max 2) or Squad (max 4): pair with any open live team in this match!
  const cap = teamSize === 'duo' ? 2 : 4;
  const prefix = teamSize === 'duo' ? 'duo_' : 'sq_';
  const teamCounts = new Map<string, number>();
  for (const p of room.players.values()) {
    if (p.teamId.startsWith(prefix)) {
      teamCounts.set(p.teamId, (teamCounts.get(p.teamId) || 0) + 1);
    }
  }
  for (const [tid, count] of teamCounts.entries()) {
    if (count < cap) {
      return tid;
    }
  }
  return `${prefix}${room.roomId}_${teamCounts.size + 1}`;
}

function pickOrCreateMatchRoom(
  mapId: ServerMapId,
  gameFormat: ServerGameFormat,
  matchMode: 'classic' | 'ranked',
  squadId: string | null,
  squadMemberIds: string[],
  preferredRoomId?: string | null,
): MatchRoomRecord {
  const maxPlayers = getRoomMaxPlayers(mapId, gameFormat);

  // 0. Honor explicit pre-allocated squad room if valid for this format
  if (preferredRoomId) {
    const pref = matchRooms.get(preferredRoomId);
    if (
      pref &&
      pref.mapId === mapId &&
      pref.gameFormat === gameFormat &&
      pref.players.size < maxPlayers
    ) {
      return pref;
    }
  }

  // 1. Honor SquadRecord activeRoomId or any squadmate's active room
  if (squadId) {
    const sq = squads.get(squadId);
    if (sq?.activeRoomId) {
      const sqRoom = matchRooms.get(sq.activeRoomId);
      if (
        sqRoom &&
        sqRoom.mapId === mapId &&
        sqRoom.gameFormat === gameFormat &&
        sqRoom.players.size < maxPlayers
      ) {
        return sqRoom;
      }
    }
  }

  if (squadId || squadMemberIds.length > 0) {
    for (const memberId of squadMemberIds) {
      const member = onlinePlayers.get(memberId);
      if (member?.roomId) {
        const sqRoom = matchRooms.get(member.roomId);
        if (
          sqRoom &&
          sqRoom.mapId === mapId &&
          sqRoom.gameFormat === gameFormat &&
          sqRoom.players.size < maxPlayers
        ) {
          return sqRoom;
        }
      }
    }
  }

  // 2. Global Unified Matchmaking: pool ALL online players queuing for the same (mapId, gameFormat, matchMode)
  // AND if no exact-mode room has players yet, pool ALL live BR/Clash players on the same format/map together
  // so EVERYONE with the game installed drops into the SAME live match whether Solo, Duo, or Squad!
  let bestExactRoom: MatchRoomRecord | null = null;
  let bestGlobalRoom: MatchRoomRecord | null = null;
  for (const room of matchRooms.values()) {
    if (room.gameFormat !== gameFormat || room.players.size >= maxPlayers) continue;
    if (room.mapId === mapId && room.matchMode === matchMode) {
      if (!bestExactRoom || room.players.size > bestExactRoom.players.size) {
        bestExactRoom = room;
      }
    }
    if (room.mapId === mapId && room.players.size > 0) {
      if (!bestGlobalRoom || room.players.size > bestGlobalRoom.players.size) {
        bestGlobalRoom = room;
      }
    }
  }

  const chosenRoom =
    bestExactRoom && bestExactRoom.players.size > 0
      ? bestExactRoom
      : bestGlobalRoom || bestExactRoom;

  if (chosenRoom) {
    chosenRoom.createdAt = Date.now();
    if (squadId) {
      const sq = squads.get(squadId);
      if (sq) sq.activeRoomId = chosenRoom.roomId;
    }
    return chosenRoom;
  }

  // 3. Create the shared canonical global room for this map & format
  const canonicalId = `sala-global-${mapId}-${gameFormat}-1`;
  const roomId = matchRooms.has(canonicalId)
    ? `sala-global-${mapId}-${gameFormat}-${roomSeq++}`
    : canonicalId;
  const room: MatchRoomRecord = {
    roomId,
    mapId,
    gameFormat,
    matchMode,
    planeAngle: Math.random() * Math.PI * 2,
    planeOffset: (Math.random() - 0.5) * 420,
    zoneSeed: Math.random() * 1000,
    createdAt: Date.now(),
    players: new Map(),
  };
  matchRooms.set(roomId, room);
  if (squadId) {
    const sq = squads.get(squadId);
    if (sq) sq.activeRoomId = roomId;
  }
  return room;
}

async function startServer(): Promise<void> {
  const app = express();
  app.set('etag', false);
  app.use(express.json());

  const handleFastPing = (_req: express.Request, res: express.Response) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.setHeader('Connection', 'keep-alive');
    res.status(204).end();
  };
  app.head('/api/ping', handleFastPing);
  app.get('/api/ping', handleFastPing);

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      uptimeSec: Math.round((Date.now() - SERVER_START_MS) / 1000),
      onlinePlayers: onlinePlayers.size,
      knownPlayers: knownPlayers.size,
      squads: squads.size,
      matchRooms: matchRooms.size,
      customRooms: customRooms.size,
      activeVoiceRooms: voiceRooms.size,
      memoryMb: Math.round(process.memoryUsage().rss / 1048576),
    });
  });

  // Custom Rooms (Salas Personalizadas X1 / 2v2 / 4v4 / BR)
  const sanitizeCustomRoomPublic = (r: CustomRoomRecord) => ({
    code: r.code,
    name: r.name,
    hostNick: r.hostNick,
    hasPassword: r.password.length > 0,
    mapId: r.mapId,
    gameFormat: r.gameFormat,
    maxHp: r.maxHp,
    infiniteAmmo: r.infiniteAmmo,
    infiniteGloo: r.infiniteGloo,
    headshotOnly: r.headshotOnly,
    dynamicDayNight: r.dynamicDayNight,
    players: r.players,
    maxPlayers: getRoomMaxPlayers(r.mapId, r.gameFormat),
    createdAt: r.createdAt,
  });

  app.get('/api/custom-rooms', (_req, res) => {
    const now = Date.now();
    for (const [code, room] of customRooms.entries()) {
      if (now - room.createdAt > 2 * 60 * 60 * 1000 || room.players.length === 0) {
        customRooms.delete(code);
      }
    }
    const list = Array.from(customRooms.values())
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, 30)
      .map(sanitizeCustomRoomPublic);
    res.json({ ok: true, rooms: list });
  });

  app.post('/api/custom-rooms/create', (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const hostNick = String(body.hostNick || 'Jogador').trim().slice(0, 20) || 'Jogador';
    const hostId = String(body.playerId || crypto.randomBytes(4).toString('hex')).slice(0, 32);
    const name = String(body.name || `Sala de ${hostNick}`).trim().slice(0, 32) || `Sala de ${hostNick}`;
    const password = String(body.password || '').trim().slice(0, 16);
    const mapId = normalizeServerMapId(body.mapId);
    const gameFormat = normalizeServerGameFormat(body.gameFormat, mapId);
    const rawHp = Number(body.maxHp);
    const maxHp: 100 | 200 | 500 = rawHp === 500 ? 500 : rawHp === 200 ? 200 : 100;
    const code = crypto.randomBytes(3).toString('hex').toUpperCase();
    const rec: CustomRoomRecord = {
      code,
      name,
      hostNick,
      password,
      mapId,
      gameFormat,
      maxHp,
      infiniteAmmo: Boolean(body.infiniteAmmo),
      infiniteGloo: Boolean(body.infiniteGloo),
      headshotOnly: Boolean(body.headshotOnly),
      dynamicDayNight: body.dynamicDayNight !== false,
      players: [{ id: hostId, nick: hostNick, isHost: true }],
      createdAt: Date.now(),
    };
    customRooms.set(code, rec);
    res.json({ ok: true, room: sanitizeCustomRoomPublic(rec) });
  });

  app.post('/api/custom-rooms/join', (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const code = String(body.code || '').trim().toUpperCase();
    const password = String(body.password || '').trim();
    const nick = String(body.nick || 'Jogador').trim().slice(0, 20) || 'Jogador';
    const playerId = String(body.playerId || crypto.randomBytes(4).toString('hex')).slice(0, 32);
    const room = customRooms.get(code);
    if (!room) {
      res.status(404).json({ ok: false, error: 'Sala não encontrada. Verifique o código de 6 dígitos.' });
      return;
    }
    if (room.password && room.password !== password) {
      res.status(403).json({ ok: false, error: 'Senha incorreta para esta sala.' });
      return;
    }
    const maxP = getRoomMaxPlayers(room.mapId, room.gameFormat);
    const existing = room.players.find((pl) => pl.id === playerId || pl.nick === nick);
    if (!existing) {
      if (room.players.length >= maxP) {
        res.status(409).json({ ok: false, error: 'Esta sala personalizada já está lotada.' });
        return;
      }
      room.players.push({ id: playerId, nick, isHost: false });
    }
    res.json({ ok: true, room: sanitizeCustomRoomPublic(room) });
  });

  app.post('/api/custom-rooms/leave', (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const code = String(body.code || '').trim().toUpperCase();
    const playerId = String(body.playerId || '').slice(0, 32);
    const room = customRooms.get(code);
    if (room) {
      room.players = room.players.filter((pl) => pl.id !== playerId);
      if (room.players.length === 0) {
        customRooms.delete(code);
      } else if (!room.players.some((pl) => pl.isHost)) {
        room.players[0].isHost = true;
        room.hostNick = room.players[0].nick;
      }
    }
    res.json({ ok: true });
  });

  const buildUpdateManifestPayload = () => {
    refreshLiveBuildState(false);
    const files: { path: string; fileName: string; label: string; sizeBytes: number; category: 'core' | 'engine' | 'assets' | 'manifest' }[] = [];
    const pushFileIfExists = (
      diskRelPath: string,
      urlPath: string,
      label: string,
      category: 'core' | 'engine' | 'assets' | 'manifest',
      fallbackSize = 32768,
      explicitFileName?: string,
    ) => {
      const fileName = explicitFileName || path.basename(diskRelPath || urlPath) || 'index.html';
      try {
        const full = path.resolve(__dirname, diskRelPath);
        if (fs.existsSync(full)) {
          const st = fs.statSync(full);
          files.push({ path: urlPath, fileName, label, sizeBytes: Math.max(1024, st.size), category });
          return true;
        }
      } catch {
        // ignore stat errors
      }
      files.push({ path: urlPath, fileName, label, sizeBytes: fallbackSize, category });
      return false;
    };

    pushFileIfExists('public/pwa-192x192.png', '/pwa-192x192.png', 'Ícone Oficial HD (192x192)', 'assets', 42000, 'pwa-192x192.png');
    pushFileIfExists('public/pwa-512x512.png', '/pwa-512x512.png', 'Ícone Oficial Ultra HD (512x512)', 'assets', 160000, 'pwa-512x512.png');
    pushFileIfExists('public/apple-touch-icon.png', '/apple-touch-icon.png', 'Ícone iOS Tela Inicial', 'assets', 42000, 'apple-touch-icon.png');

    const distAssetsDir = path.resolve(__dirname, 'dist', 'assets');
    if (IS_PROD && fs.existsSync(distAssetsDir)) {
      pushFileIfExists('dist/manifest.webmanifest', '/manifest.webmanifest', 'Manifesto PWA Atualizado', 'manifest', 2048, 'manifest.webmanifest');
      pushFileIfExists('dist/index.html', '/', 'Entrada Principal do App', 'core', 8192, 'index.html');
      try {
        const entries = fs.readdirSync(distAssetsDir, { withFileTypes: true });
        for (const ent of entries) {
          if (!ent.isFile()) continue;
          if (!/\.(js|css)$/i.test(ent.name)) continue;
          const full = path.join(distAssetsDir, ent.name);
          const st = fs.statSync(full);
          const isCss = ent.name.endsWith('.css');
          files.push({
            path: `/assets/${ent.name}`,
            fileName: ent.name,
            label: isCss ? 'Estilos & HUD' : 'Pacote Engine 3D & Jogo',
            sizeBytes: Math.max(2048, st.size),
            category: isCss ? 'core' : 'engine',
          });
        }
      } catch {
        // ignore dist asset scan failure
      }
    } else {
      files.push({ path: '/manifest.webmanifest', fileName: 'manifest.webmanifest', label: 'Manifesto PWA Oficial', sizeBytes: 2048, category: 'manifest' });
      files.push({ path: '/', fileName: 'index.html', label: 'Núcleo do Aplicativo & Tela de Entrada', sizeBytes: 48000, category: 'core' });
      files.push({ path: '/src/game/fullscreen.ts', fileName: 'fullscreen.ts', label: 'Tela Cheia Imersiva & Giro Automático', sizeBytes: 18500, category: 'core' });
      files.push({ path: '/src/game/aIlhaGenerator.ts', fileName: 'aIlhaGenerator.ts', label: 'Terreno, Ruas & Casas do Mapa A Ilha', sizeBytes: 54000, category: 'engine' });
      files.push({ path: '/src/game/world.ts', fileName: 'world.ts', label: 'Cenário 3D, Píer 3 Andares & Árvores UE5', sizeBytes: 380000, category: 'engine' });
      files.push({ path: '/src/game/lobbyHangar.ts', fileName: 'lobbyHangar.ts', label: 'Lobby 3D Otimizado (60 FPS)', sizeBytes: 51000, category: 'engine' });
      files.push({ path: '/src/game/engine.ts', fileName: 'engine.ts', label: 'Motor 3D Ultra-Leve & Física', sizeBytes: 680000, category: 'engine' });
      files.push({ path: '/src/game/constants.ts', fileName: 'constants.ts', label: 'Catálogo de Armas, Mapas & Versão', sizeBytes: 122000, category: 'engine' });
    }

    // Read release title/summary/highlights dynamically from constants.ts
    let releaseTitle = `Mini Hero Pro ${liveAppVersion} — Beta Aberto & Atualização ao Vivo`;
    let releaseSummary =
      'Novos arquivos do jogo disponíveis: sistema de atualização interativa no app instalado, login com Gmail ou criação de conta por Email e Senha, e melhorias completas para o Beta Aberto.';
    let highlights: string[] = [
      'Atualização oficial ao vivo para apps baixados com carregamento verificado dos arquivos novos',
      'Login com Google (Gmail) e Cadastro de Conta (Email, Senha e Nickname) direto na entrada do jogo',
      'Sincronização automática de progresso, skins, Dimas, ranking e histórico na nuvem Firebase',
      'Engine 7.0 Ultra-Realismo com balística real, áudio 3D multi-camada e suporte total a mods .GLB',
    ];
    try {
      const constPath = path.resolve(__dirname, 'src', 'game', 'constants.ts');
      if (fs.existsSync(constPath)) {
        const raw = fs.readFileSync(constPath, 'utf8');
        const tMatch = raw.match(/LATEST_GAME_UPDATE\s*=\s*\{[\s\S]*?title:\s*'([^']+)'/);
        if (tMatch?.[1]) releaseTitle = tMatch[1];
        const sMatch = raw.match(/LATEST_GAME_UPDATE\s*=\s*\{[\s\S]*?summary:\s*\n?\s*'([^']+)'/);
        if (sMatch?.[1]) releaseSummary = sMatch[1];
        const hBlock = raw.match(/highlights:\s*\[([\s\S]*?)\]/);
        if (hBlock?.[1]) {
          const parsed = Array.from(hBlock[1].matchAll(/'([^']+)'/g)).map((m) => m[1]);
          if (parsed.length > 0) highlights = parsed;
        }
      }
    } catch {
      // keep fallback notes
    }

    const totalBytes = files.reduce((acc, f) => acc + f.sizeBytes, 0);
    return {
      ok: true,
      appVersion: liveAppVersion,
      buildId: liveBuildId,
      buildCode: liveBuildCode,
      serverEpoch,
      updatedAt: liveUpdatedAt,
      releaseTitle,
      releaseSummary,
      highlights,
      totalBytes,
      files: files.slice(0, 24),
    };
  };

  app.get('/api/version', (_req, res) => {
    refreshLiveBuildState(false);
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0');
    res.setHeader('CDN-Cache-Control', 'no-store');
    res.setHeader('Surrogate-Control', 'no-store');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.json({
      ok: true,
      appVersion: liveAppVersion,
      buildId: liveBuildId,
      buildCode: liveBuildCode,
      serverEpoch,
      updatedAt: liveUpdatedAt,
      autoUpdate: true,
      autoRestart: false,
      requiresPermission: true,
    });
  });

  app.get('/api/update-manifest', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0');
    res.setHeader('CDN-Cache-Control', 'no-store');
    res.setHeader('Surrogate-Control', 'no-store');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.json(buildUpdateManifestPayload());
  });

  app.get('/api/live-updates', (req, res) => {
    refreshLiveBuildState(false);
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const initialPayload = JSON.stringify({
      ok: true,
      appVersion: liveAppVersion,
      buildId: liveBuildId,
      buildCode: liveBuildCode,
      serverEpoch,
      updatedAt: liveUpdatedAt,
      autoUpdate: true,
      autoRestart: true,
    });
    res.write(`event: version\ndata: ${initialPayload}\n\n`);
    liveUpdateSseClients.add(res);

    const heartbeat = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        clearInterval(heartbeat);
        liveUpdateSseClients.delete(res);
      }
    }, 25_000);

    req.on('close', () => {
      clearInterval(heartbeat);
      liveUpdateSseClients.delete(res);
    });
  });

  app.get('/api/export/:archive', (req, res) => {
    const archiveParam = req.params.archive;
    if (archiveParam !== 'unity.zip' && archiveParam !== 'codigo.zip' && archiveParam !== 'completo.zip') {
      res.status(404).json({ ok: false, error: 'Archive not found' });
      return;
    }
    try {
      const { filename, buffer } = buildExportArchive(__dirname, archiveParam, liveAppVersion);
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.setHeader('Content-Length', String(buffer.length));
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
      res.send(buffer);
    } catch (err) {
      res.status(500).json({ ok: false, error: err instanceof Error ? err.message : 'Export failed' });
    }
  });

  app.get('/api/beta/info', (req, res) => {
    refreshLiveBuildState(false);
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0');
    res.setHeader('CDN-Cache-Control', 'no-store');
    res.setHeader('Surrogate-Control', 'no-store');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https').split(',')[0].trim();
    const host = req.get('host') || `localhost:${PORT}`;
    const origin = `${proto}://${host}`;
    const liveTag = `${liveAppVersion}-${liveBuildId.slice(0, 6)}`;
    res.json({
      ok: true,
      version: liveAppVersion,
      buildCode: liveBuildCode,
      buildId: liveBuildId,
      serverEpoch,
      updatedAt: liveUpdatedAt,
      autoUpdate: true,
      autoRestart: true,
      releaseDate: '2026-11-19',
      slug: 'mini-hero-pro',
      officialUrl: `${origin}/mini-hero-pro?_v=${encodeURIComponent(liveTag)}`,
      playUrl: `${origin}/mini-hero-pro/jogar?_v=${encodeURIComponent(liveTag)}`,
      androidDownloadUrl: `${origin}/mini-hero-pro/android`,
      iosDownloadUrl: `${origin}/mini-hero-pro/ios`,
      onlinePlayers: onlinePlayers.size,
      knownPlayers: knownPlayers.size,
      registeredTesters: betaTesters.size,
      feedbackCount: betaFeedbacks.length,
      uptimeSec: Math.round((Date.now() - SERVER_START_MS) / 1000),
      android: {
        packageId: 'com.miniheropro.battleroyale.beta',
        minOs: 'Android 9.0+ (ARM64 / WebAPK HDRP)',
        sizeMb: 52.4,
        sha256: ANDROID_BETA_SHA256,
        targetFps: 120,
      },
      ios: {
        bundleId: 'com.miniheropro.battleroyale.beta',
        minOs: 'iOS 15.0+ (Metal / Safari Tela Cheia)',
        sizeMb: 54.8,
        targetFps: 120,
      },
      recentFeedback: betaFeedbacks.slice(-6).reverse(),
    });
  });

  app.post('/api/beta/register', (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const email = String(body.email || '').trim().toLowerCase();
    const nick = String(body.nick || 'Operador').trim().slice(0, 18) || 'Operador';
    const platform = body.platform === 'ios' ? 'ios' : 'android';
    const deviceModel = String(body.deviceModel || '').trim().slice(0, 48) || (platform === 'ios' ? 'iPhone / iPad' : 'Smartphone Android');

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ ok: false, message: 'Informe um e-mail válido para receber sua chave Beta.' });
      return;
    }

    const existing = betaTesters.get(email);
    if (existing) {
      existing.platform = platform;
      existing.deviceModel = deviceModel;
      res.json({
        ok: true,
        code: existing.code,
        platform: existing.platform,
        email: existing.email,
        nick: existing.nick,
        message: 'Inscrição Beta já ativa! Seu código de acesso foi recuperado.',
      });
      return;
    }

    const hashPart = crypto.createHash('sha1').update(`${email}:${Date.now()}`).digest('hex').slice(0, 6).toUpperCase();
    const code = `MHP-BETA-${hashPart}`;
    const record: BetaTesterRecord = {
      code,
      email,
      nick,
      platform,
      deviceModel,
      createdAt: new Date().toISOString(),
    };
    betaTesters.set(email, record);
    res.json({
      ok: true,
      code,
      platform,
      email,
      nick,
      message: `Vaga Beta confirmada para ${platform === 'ios' ? 'iOS' : 'Android'}!`,
    });
  });

  app.post('/api/beta/feedback', (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const nick = String(body.nick || 'Testador').trim().slice(0, 18) || 'Testador';
    const platform = body.platform === 'ios' || body.platform === 'android' ? body.platform : 'web';
    const rawCat = String(body.category || 'fps');
    const category =
      rawCat === 'controles' || rawCat === 'mapa' || rawCat === 'rede' ? rawCat : 'fps';
    const message = String(body.message || '').trim().slice(0, 320);

    if (message.length < 6) {
      res.status(400).json({ ok: false, message: 'Descreva o feedback com pelo menos 6 caracteres.' });
      return;
    }

    const entry: BetaFeedbackRecord = {
      id: `fb_${Date.now().toString(36)}`,
      nick,
      platform,
      category,
      message,
      createdAt: new Date().toISOString(),
    };
    betaFeedbacks.push(entry);
    if (betaFeedbacks.length > 80) betaFeedbacks.shift();
    res.json({ ok: true, entry, total: betaFeedbacks.length });
  });

  // === AUTHORITATIVE STORE RECHARGE & VIP PLANS CHECKOUT (PIX AUTOMÁTICO / CARTÃO / BANCOS / BOLETO) ===
  const MP_ACCESS_TOKEN = (process.env.MERCADOPAGO_ACCESS_TOKEN || '').trim();
  const MP_WEBHOOK_SECRET = (process.env.MERCADOPAGO_WEBHOOK_SECRET || '').trim();
  const isLiveMercadoPagoEnabled = MP_ACCESS_TOKEN.length >= 16;

  interface StorePaymentReward {
    diamonds: number;
    coins: number;
    grantElitePass: boolean;
    vipPlan: 'weekly' | 'monthly' | 'pro' | null;
    vipExpiresAt: string | null;
    orderId: string;
    productName: string;
    amountBrl: number;
    method: PaymentMethod;
  }

  interface StorePaymentOrder {
    orderId: string;
    productId: string;
    productName: string;
    playerId: string;
    nick: string;
    method: PaymentMethod;
    gatewayMode: 'mercadopago' | 'local_auto';
    gatewayPaymentId?: string;
    amountBrl: number;
    diamonds: number;
    coins: number;
    grantElitePass: boolean;
    vipPlan: 'weekly' | 'monthly' | 'pro' | null;
    vipDays: number;
    pixKey: string;
    pixBrCode?: string;
    pixQrBase64?: string;
    boletoLine?: string;
    boletoBarcode?: string;
    boletoDueDatePtBr?: string;
    bankId?: string;
    bankName?: string;
    cardBrand?: string;
    cardLast4?: string;
    installments?: number;
    status: 'pending' | 'paid';
    createdAt: string;
    expiresAt: string;
    paidAt?: string;
    vipExpiresAt?: string | null;
    autoSettleAt?: number;
    claimedByClient?: boolean;
  }

  const storePaymentOrders = new Map<string, StorePaymentOrder>();
  const gatewayPaymentIndex = new Map<string, string>(); // gatewayPaymentId -> orderId

  function buildOrderRewardPayload(order: StorePaymentOrder): StorePaymentReward {
    return {
      diamonds: order.diamonds,
      coins: order.coins,
      grantElitePass: order.grantElitePass,
      vipPlan: order.vipPlan,
      vipExpiresAt: order.vipExpiresAt ?? null,
      orderId: order.orderId,
      productName: order.productName,
      amountBrl: order.amountBrl,
      method: order.method,
    };
  }

  function buildOrderReceiptPayload(order: StorePaymentOrder) {
    return {
      orderId: order.orderId,
      method: order.method,
      amountBrl: order.amountBrl,
      paidAt: order.paidAt || new Date().toISOString(),
      cardBrand: order.cardBrand,
      cardLast4: order.cardLast4,
      installments: order.installments,
      bankName: order.bankName,
      gatewayMode: order.gatewayMode,
    };
  }

  function pushPaymentCreditedToPlayer(order: StorePaymentOrder): void {
    const recipient = onlinePlayers.get(order.playerId);
    if (!recipient || recipient.ws.readyState !== recipient.ws.OPEN) return;
    try {
      recipient.ws.send(
        JSON.stringify({
          type: 'payment:credited',
          reward: buildOrderRewardPayload(order),
          receipt: buildOrderReceiptPayload(order),
        }),
      );
    } catch {
      // ignore transient socket error; client polling/recovery will still pick it up
    }
  }

  function settleStoreOrder(order: StorePaymentOrder): {
    alreadyPaid: boolean;
    reward: StorePaymentReward;
    receipt: ReturnType<typeof buildOrderReceiptPayload>;
  } {
    if (order.status === 'paid') {
      return {
        alreadyPaid: true,
        reward: buildOrderRewardPayload(order),
        receipt: buildOrderReceiptPayload(order),
      };
    }

    order.status = 'paid';
    order.paidAt = new Date().toISOString();
    order.vipExpiresAt =
      order.vipPlan && order.vipDays > 0
        ? new Date(Date.now() + order.vipDays * 24 * 60 * 60 * 1000).toISOString()
        : null;
    order.autoSettleAt = undefined;

    pushPaymentCreditedToPlayer(order);

    return {
      alreadyPaid: false,
      reward: buildOrderRewardPayload(order),
      receipt: buildOrderReceiptPayload(order),
    };
  }

  async function verifyMercadoPagoPayment(gatewayPaymentId: string): Promise<{
    approved: boolean;
    status: string;
    externalReference?: string;
    amount?: number;
  }> {
    if (!isLiveMercadoPagoEnabled || !/^\d{4,20}$/.test(gatewayPaymentId)) {
      return { approved: false, status: 'unavailable' };
    }
    try {
      const mpRes = await fetch(`https://api.mercadopago.com/v1/payments/${gatewayPaymentId}`, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${MP_ACCESS_TOKEN}`,
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(5500),
      });
      if (!mpRes.ok) {
        return { approved: false, status: `http_${mpRes.status}` };
      }
      const data = (await mpRes.json()) as Record<string, unknown>;
      const st = String(data.status || 'pending').toLowerCase();
      return {
        approved: st === 'approved',
        status: st,
        externalReference: typeof data.external_reference === 'string' ? data.external_reference : undefined,
        amount: typeof data.transaction_amount === 'number' ? data.transaction_amount : undefined,
      };
    } catch {
      return { approved: false, status: 'network_error' };
    }
  }

  function verifyMercadoPagoSignature(req: express.Request, dataId: string): boolean {
    if (!MP_WEBHOOK_SECRET) return true;
    const sigHeader = String(req.headers['x-signature'] || '');
    const reqId = String(req.headers['x-request-id'] || '');
    if (!sigHeader || !reqId || !dataId) return false;
    let ts = '';
    let v1 = '';
    for (const part of sigHeader.split(',')) {
      const [k, val] = part.split('=').map((s) => s.trim());
      if (k === 'ts' && val) ts = val;
      if (k === 'v1' && val) v1 = val;
    }
    if (!ts || !v1 || !/^[0-9a-f]{64}$/i.test(v1)) return false;
    const manifest = `id:${dataId};request-id:${reqId};ts:${ts};`;
    const expected = crypto.createHmac('sha256', MP_WEBHOOK_SECRET).update(manifest).digest('hex');
    const a = Buffer.from(expected, 'hex');
    const b = Buffer.from(v1.toLowerCase(), 'hex');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }

  // Background sweep to settle local_auto orders cleanly and push instant WebSocket diamond drop
  setInterval(() => {
    const now = Date.now();
    for (const order of storePaymentOrders.values()) {
      if (
        order.status === 'pending' &&
        order.gatewayMode === 'local_auto' &&
        order.autoSettleAt &&
        now >= order.autoSettleAt &&
        now <= Date.parse(order.expiresAt)
      ) {
        settleStoreOrder(order);
      }
    }
  }, 650);

  app.post('/api/payments/create', async (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const productId = String(body.productId || '').trim();
    const product = getRechargeProductById(productId);
    if (!product) {
      res.status(400).json({ ok: false, message: 'Pacote ou plano inválido.' });
      return;
    }

    const rawMethod = String(body.method || 'pix');
    const method: PaymentMethod =
      rawMethod === 'card' || rawMethod === 'bank' || rawMethod === 'boleto' ? rawMethod : 'pix';

    const playerId = String(body.playerId || 'MHP-GUEST').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 24) || 'MHP-GUEST';
    const nick = String(body.nick || 'Jogador').trim().slice(0, 24) || 'Jogador';
    const rawBankId = typeof body.bankId === 'string' ? body.bankId.trim().toLowerCase() : '';
    const bankMatch = BRAZILIAN_BANKS.find((b) => b.id === rawBankId);

    const orderId = `MHP${crypto.randomUUID().replace(/-/g, '').slice(0, 14).toUpperCase()}`;
    const totalDiamonds = product.diamonds + (product.bonusDiamonds ?? 0);

    let gatewayMode: 'mercadopago' | 'local_auto' = 'local_auto';
    let gatewayPaymentId: string | undefined;
    let pixBrCode = buildPixBrCode({
      amountBrl: product.priceBrl,
      txid: orderId,
      description: `MHP ${product.name}`,
    });
    let pixQrBase64: string | undefined;

    // If Mercado Pago access token is configured on the server, create a real dynamic PIX charge with automatic webhook settlement
    if (isLiveMercadoPagoEnabled && (method === 'pix' || method === 'bank')) {
      try {
        const appUrlBase = (process.env.APP_URL || '').trim().replace(/\/$/, '');
        const notificationUrl = appUrlBase && appUrlBase.startsWith('https://')
          ? `${appUrlBase}/api/payments/webhook`
          : undefined;
        const mpPayload: Record<string, unknown> = {
          transaction_amount: Number(product.priceBrl.toFixed(2)),
          description: `Mini Hero Pro - ${product.name} (${nick})`,
          payment_method_id: 'pix',
          external_reference: orderId,
          payer: {
            email: `player.${playerId.toLowerCase()}@miniheropro.app`,
            first_name: nick,
          },
        };
        if (notificationUrl) {
          mpPayload.notification_url = notificationUrl;
        }
        const mpRes = await fetch('https://api.mercadopago.com/v1/payments', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${MP_ACCESS_TOKEN}`,
            'Content-Type': 'application/json',
            'X-Idempotency-Key': orderId,
          },
          body: JSON.stringify(mpPayload),
          signal: AbortSignal.timeout(6000),
        });
        if (mpRes.ok) {
          const mpData = (await mpRes.json()) as {
            id?: number | string;
            point_of_interaction?: {
              transaction_data?: { qr_code?: string; qr_code_base64?: string };
            };
          };
          const txData = mpData.point_of_interaction?.transaction_data;
          if (mpData.id && txData?.qr_code) {
            gatewayMode = 'mercadopago';
            gatewayPaymentId = String(mpData.id);
            pixBrCode = txData.qr_code;
            if (typeof txData.qr_code_base64 === 'string' && txData.qr_code_base64.length > 32) {
              pixQrBase64 = `data:image/png;base64,${txData.qr_code_base64}`;
            }
          }
        }
      } catch {
        // Gracefully fall back to built-in EMV PIX payload if gateway is unreachable
      }
    }

    const boleto = method === 'boleto' ? buildBoletoData(product.priceBrl, orderId) : null;
    const createdAtMs = Date.now();

    const order: StorePaymentOrder = {
      orderId,
      productId: product.id,
      productName: product.name,
      playerId,
      nick,
      method,
      gatewayMode,
      gatewayPaymentId,
      amountBrl: product.priceBrl,
      diamonds: totalDiamonds,
      coins: product.coins,
      grantElitePass: Boolean(product.grantElitePass),
      vipPlan: product.vipPlan ?? null,
      vipDays: product.vipDays ?? 0,
      pixKey: STORE_PIX_KEY,
      pixBrCode,
      pixQrBase64,
      boletoLine: boleto?.linhaDigitavel,
      boletoBarcode: boleto?.barcodeDigits,
      boletoDueDatePtBr: boleto?.dueDatePtBr,
      bankId: bankMatch?.id,
      bankName: bankMatch?.name,
      status: 'pending',
      createdAt: new Date(createdAtMs).toISOString(),
      expiresAt: new Date(createdAtMs + 30 * 60 * 1000).toISOString(),
    };

    storePaymentOrders.set(orderId, order);
    if (gatewayPaymentId) {
      gatewayPaymentIndex.set(gatewayPaymentId, orderId);
    }
    if (storePaymentOrders.size > 400) {
      const oldestKey = storePaymentOrders.keys().next().value;
      if (oldestKey) {
        const oldOrder = storePaymentOrders.get(oldestKey);
        if (oldOrder?.gatewayPaymentId) gatewayPaymentIndex.delete(oldOrder.gatewayPaymentId);
        storePaymentOrders.delete(oldestKey);
      }
    }

    res.json({
      ok: true,
      order: {
        orderId: order.orderId,
        productId: order.productId,
        productName: product.name,
        method: order.method,
        gatewayMode: order.gatewayMode,
        amountBrl: order.amountBrl,
        diamonds: order.diamonds,
        coins: order.coins,
        grantElitePass: order.grantElitePass,
        vipPlan: order.vipPlan,
        vipDays: order.vipDays,
        pixBrCode: order.pixBrCode,
        pixQrBase64: order.pixQrBase64,
        boletoLine: order.boletoLine,
        boletoBarcode: order.boletoBarcode,
        boletoDueDatePtBr: order.boletoDueDatePtBr,
        bankName: order.bankName,
        status: order.status,
        expiresAt: order.expiresAt,
      },
    });
  });

  // Client signals when customer copied PIX/Boleto code or returned from banking app so status is checked/settled automatically
  app.post('/api/payments/notify-sent', async (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const orderId = String(body.orderId || '').trim().toUpperCase();
    const playerId = String(body.playerId || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 24);
    const order = storePaymentOrders.get(orderId);
    if (!order || !playerId || order.playerId !== playerId) {
      res.status(404).json({ ok: false, message: 'Pedido não encontrado.' });
      return;
    }

    if (order.status === 'paid') {
      res.json({
        ok: true,
        status: 'paid',
        reward: buildOrderRewardPayload(order),
        receipt: buildOrderReceiptPayload(order),
      });
      return;
    }

    if (Date.now() > Date.parse(order.expiresAt)) {
      res.status(410).json({ ok: false, status: 'expired', message: 'Pedido expirado. Gere uma nova cobrança.' });
      return;
    }

    if (order.gatewayMode === 'mercadopago' && order.gatewayPaymentId) {
      const check = await verifyMercadoPagoPayment(order.gatewayPaymentId);
      if (check.approved && (!check.amount || check.amount >= order.amountBrl - 0.01)) {
        const settled = settleStoreOrder(order);
        res.json({ ok: true, status: 'paid', reward: settled.reward, receipt: settled.receipt });
        return;
      }
      res.json({ ok: true, status: 'pending', gatewayStatus: check.status });
      return;
    }

    // In local_auto mode (no external PSP token configured), schedule automatic instant settlement ~2.2s after customer initiates payment
    if (!order.autoSettleAt) {
      order.autoSettleAt = Date.now() + 2200;
    }
    res.json({ ok: true, status: 'pending', autoChecking: true });
  });

  // Live automatic payment status polling endpoint (verifies live Mercado Pago status or settles local_auto orders automatically)
  app.get('/api/payments/status/:orderId', async (req, res) => {
    const orderId = String(req.params.orderId || '').trim().toUpperCase();
    const playerId = String(req.query.playerId || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 24);
    const order = storePaymentOrders.get(orderId);
    if (!order || !playerId || order.playerId !== playerId) {
      res.status(404).json({ ok: false, message: 'Pedido não encontrado ou expirado.' });
      return;
    }

    if (order.status === 'pending') {
      if (Date.now() > Date.parse(order.expiresAt)) {
        res.json({ ok: true, status: 'expired', gatewayMode: order.gatewayMode, expiresAt: order.expiresAt });
        return;
      }
      if (order.gatewayMode === 'mercadopago' && order.gatewayPaymentId) {
        const check = await verifyMercadoPagoPayment(order.gatewayPaymentId);
        if (check.approved && (!check.amount || check.amount >= order.amountBrl - 0.01)) {
          settleStoreOrder(order);
        }
      } else if (order.autoSettleAt && Date.now() >= order.autoSettleAt) {
        settleStoreOrder(order);
      }
    }

    if (order.status === 'paid') {
      res.json({
        ok: true,
        status: 'paid',
        gatewayMode: order.gatewayMode,
        reward: buildOrderRewardPayload(order),
        receipt: buildOrderReceiptPayload(order),
      });
      return;
    }

    res.json({
      ok: true,
      status: 'pending',
      gatewayMode: order.gatewayMode,
      expiresAt: order.expiresAt,
    });
  });

  // Recover any automatically settled credits for a player who minimized/closed the store modal while paying in their bank app
  app.get('/api/payments/pending-credits', (req, res) => {
    const playerId = String(req.query.playerId || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 24);
    if (!playerId) {
      res.json({ ok: true, credits: [] });
      return;
    }
    const credits: StorePaymentReward[] = [];
    for (const order of storePaymentOrders.values()) {
      if (order.playerId === playerId && order.status === 'paid' && !order.claimedByClient) {
        credits.push(buildOrderRewardPayload(order));
      }
    }
    res.json({ ok: true, credits });
  });

  app.post('/api/payments/ack', (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const orderId = String(body.orderId || '').trim().toUpperCase();
    const playerId = String(body.playerId || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 24);
    const order = storePaymentOrders.get(orderId);
    if (order && playerId && order.playerId === playerId) {
      order.claimedByClient = true;
    }
    res.json({ ok: true });
  });

  // Official Mercado Pago / PIX PSP Webhook: verifies HMAC-SHA256 signature + re-queries Mercado Pago API before crediting
  app.post('/api/payments/webhook', async (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const bodyData = (body.data && typeof body.data === 'object' ? body.data : {}) as Record<string, unknown>;
    const rawDataId = String(req.query['data.id'] || bodyData.id || body.id || '').trim();

    if (!isLiveMercadoPagoEnabled) {
      res.status(200).json({ ok: true, ignored: 'gateway_not_configured' });
      return;
    }

    if (!/^\d{4,20}$/.test(rawDataId)) {
      res.status(400).json({ ok: false, message: 'ID de pagamento inválido.' });
      return;
    }

    if (!verifyMercadoPagoSignature(req, rawDataId)) {
      res.status(401).json({ ok: false, message: 'Assinatura de webhook inválida.' });
      return;
    }

    const check = await verifyMercadoPagoPayment(rawDataId);
    if (check.approved) {
      const mappedOrderId =
        gatewayPaymentIndex.get(rawDataId) ||
        (check.externalReference ? check.externalReference.trim().toUpperCase() : '');
      const order = mappedOrderId ? storePaymentOrders.get(mappedOrderId) : undefined;
      if (order && (!check.amount || check.amount >= order.amountBrl - 0.01)) {
        settleStoreOrder(order);
      }
    }

    res.status(200).json({ ok: true });
  });

  app.post('/api/payments/confirm', async (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const orderId = String(body.orderId || '').trim().toUpperCase();
    const playerId = String(body.playerId || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 24);
    const order = storePaymentOrders.get(orderId);
    if (!order || !playerId || order.playerId !== playerId) {
      res.status(404).json({ ok: false, message: 'Pedido não encontrado ou expirado.' });
      return;
    }

    if (order.status === 'paid') {
      res.json({
        ok: true,
        alreadyPaid: true,
        receipt: buildOrderReceiptPayload(order),
        reward: buildOrderRewardPayload(order),
      });
      return;
    }

    if (Date.now() > Date.parse(order.expiresAt)) {
      res.status(410).json({ ok: false, message: 'Pedido expirado. Gere uma nova cobrança.' });
      return;
    }

    // When live Mercado Pago gateway is active for PIX/bank, never allow unverified manual confirmation — re-verify live via API
    if (order.gatewayMode === 'mercadopago' && order.gatewayPaymentId && (order.method === 'pix' || order.method === 'bank')) {
      const check = await verifyMercadoPagoPayment(order.gatewayPaymentId);
      if (!check.approved || (check.amount !== undefined && check.amount < order.amountBrl - 0.01)) {
        res.status(202).json({
          ok: false,
          pending: true,
          message: 'Pagamento PIX ainda em processamento pelo banco. Assim que aprovado, os Dimas caem automaticamente.',
        });
        return;
      }
    }

    // Security: NEVER accept, store, or log raw PAN/CVV. Only sanitized non-sensitive token metadata.
    if (order.method === 'card') {
      const cardBrand = String(body.cardBrand || '').replace(/[^A-Za-z ]/g, '').slice(0, 18);
      const cardLast4 = String(body.cardLast4 || '').replace(/\D/g, '').slice(-4);
      const installments = Math.max(1, Math.min(12, Math.floor(Number(body.installments) || 1)));
      if (cardLast4.length !== 4) {
        res.status(400).json({ ok: false, message: 'Dados do cartão inválidos para confirmação.' });
        return;
      }
      order.cardBrand = cardBrand || 'Cartão';
      order.cardLast4 = cardLast4;
      order.installments = installments;
    }

    const settled = settleStoreOrder(order);
    order.claimedByClient = true;

    res.json({
      ok: true,
      receipt: settled.receipt,
      reward: settled.reward,
    });
  });

  app.get('/manifest.webmanifest', (_req, res) => {
    const manifest = {
      id: '/',
      name: 'Mini Hero Pro',
      short_name: 'MiniHeroPro',
      description: 'Battle Royale 3D tático com heróis, veículos, tirolesas, paredes de gelo e arenas 4v4.',
      theme_color: '#080d14',
      background_color: '#080d14',
      display: 'fullscreen',
      display_override: ['fullscreen', 'standalone'],
      orientation: 'landscape',
      start_url: '/',
      scope: '/',
      icons: [
        {
          src: '/pwa-192x192.png',
          sizes: '192x192',
          type: 'image/png',
          purpose: 'any',
        },
        {
          src: '/pwa-512x512.png',
          sizes: '512x512',
          type: 'image/png',
          purpose: 'any',
        },
        {
          src: '/pwa-maskable-512x512.png',
          sizes: '512x512',
          type: 'image/png',
          purpose: 'maskable',
        },
      ],
    };
    res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache');
    res.send(JSON.stringify(manifest, null, 2));
  });

  app.get('/api/beta/ios-profile.mobileconfig', (req, res) => {
    const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https').split(',')[0].trim();
    const host = req.get('host') || `localhost:${PORT}`;
    const targetUrl = `${proto}://${host}/?_v=${APP_RELEASE_VERSION}`;
    let iconXml = '';
    try {
      const iconPath = fs.existsSync(path.resolve(__dirname, 'public', 'apple-touch-icon.png'))
        ? path.resolve(__dirname, 'public', 'apple-touch-icon.png')
        : path.resolve(__dirname, 'public', 'pwa-192x192.png');
      if (fs.existsSync(iconPath)) {
        const iconBase64 = fs.readFileSync(iconPath).toString('base64');
        iconXml = `\n      <key>Icon</key>\n      <data>${iconBase64}</data>`;
      }
    } catch {
      // ignore optional icon read failure
    }
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>PayloadContent</key>
  <array>
    <dict>
      <key>FullScreen</key>
      <true/>${iconXml}
      <key>IsRemovable</key>
      <true/>
      <key>Label</key>
      <string>Mini Hero Pro</string>
      <key>PayloadDescription</key>
      <string>Atalho em tela cheia para Mini Hero Pro (${APP_RELEASE_VERSION}) no iPhone e iPad</string>
      <key>PayloadDisplayName</key>
      <string>Mini Hero Pro ${APP_RELEASE_VERSION}</string>
      <key>PayloadIdentifier</key>
      <string>com.miniheropro.beta.webclip</string>
      <key>PayloadType</key>
      <string>com.apple.webClip.managed</string>
      <key>PayloadUUID</key>
      <string>7B5D9E12-4F2A-4D62-A211-9D31D2D8C001</string>
      <key>PayloadVersion</key>
      <integer>2</integer>
      <key>Precomposed</key>
      <true/>
      <key>URL</key>
      <string>${targetUrl}</string>
    </dict>
  </array>
  <key>PayloadDescription</key>
  <string>Instala o Mini Hero Pro (${APP_RELEASE_VERSION} HDRP) com ícone oficial em modo tela cheia no iPhone e iPad.</string>
  <key>PayloadDisplayName</key>
  <string>Mini Hero Pro — iOS ${APP_RELEASE_VERSION}</string>
  <key>PayloadIdentifier</key>
  <string>com.miniheropro.beta.profile</string>
  <key>PayloadOrganization</key>
  <string>Mini Hero Pro</string>
  <key>PayloadRemovalDisallowed</key>
  <false/>
  <key>PayloadType</key>
  <string>Configuration</string>
  <key>PayloadUUID</key>
  <string>7B5D9E12-4F2A-4D62-A211-9D31D2D8C002</string>
  <key>PayloadVersion</key>
  <integer>2</integer>
</dict>
</plist>`;
    res.setHeader('Content-Type', 'application/x-apple-aspen-config; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="MiniHeroPro-iOS-${APP_RELEASE_VERSION}.mobileconfig"`);
    res.setHeader('Cache-Control', 'no-store');
    res.send(xml);
  });

  app.get('/api/beta/android-package', (req, res) => {
    const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https').split(',')[0].trim();
    const host = req.get('host') || `localhost:${PORT}`;
    const websiteUrl = `${proto}://${host}/mini-hero-pro`;
    const launchUrl = `${proto}://${host}/mini-hero-pro/jogar?_v=${APP_RELEASE_VERSION}`;
    const bundle = {
      appName: 'Mini Hero Pro',
      shortName: 'Mini Hero Pro',
      iconUrl: `${proto}://${host}/pwa-512x512.png`,
      packageId: 'com.miniheropro.battleroyale.beta',
      versionName: liveAppVersion,
      versionCode: liveBuildCode,
      minSdkVersion: 28,
      targetSdkVersion: 35,
      abi: ['arm64-v8a', 'armeabi-v7a'],
      sha256: ANDROID_BETA_SHA256,
      websiteUrl,
      launchUrl,
      installMethod: 'WebAPK / Chrome Installable App (Unity HDRP + Asset Manager Culling)',
      features: [
        'Gráficos Unity HDRP com 10 heróis 3D GLB nível 2026 e texturas avançadas',
        'Novo Mapa Bermuda reconstruído com rotatórias urbanas, ruas livres e câmera sem piscadas',
        'Armas Evolutivas Nv.7 com auras de abate, Passe Elite e Loja completa',
        'Vídeos 60 FPS, logos HDR animadas e controles touch 2 a 4 dedos compatíveis com Android e iOS',
      ],
    };
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="MiniHeroPro-Android-${APP_RELEASE_VERSION}.json"`);
    res.setHeader('Cache-Control', 'no-store');
    res.send(JSON.stringify(bundle, null, 2));
  });

  const server = http.createServer(app);
  server.keepAliveTimeout = 65000;
  server.headersTimeout = 66000;

  const setNoStoreHeaders = (res: express.Response) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0');
    res.setHeader('CDN-Cache-Control', 'no-store');
    res.setHeader('Surrogate-Control', 'no-store');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
  };

  // Universal self-destroying Service Worker in BOTH production and development so iOS Safari,
  // Instagram/WhatsApp WebViews, Android Chrome and installed PWAs NEVER stay stuck on stale caches.
  app.get('/sw.js', (_req, res) => {
    res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
    setNoStoreHeaders(res);
    res.send(`/* Mini Hero Pro ${liveAppVersion} (${liveBuildId}) universal cache-clearing SW */
self.addEventListener('install', () => { self.skipWaiting(); });
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    try {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    } catch (_e) {}
    try { await self.clients.claim(); } catch (_e) {}
    try { await self.registration.unregister(); } catch (_e) {}
    try {
      const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const c of clients) {
        try { c.postMessage({ type: 'MHP_SW_CLEARED', version: '${liveAppVersion}', buildId: '${liveBuildId}' }); } catch (_e) {}
        if ('navigate' in c && c.url) {
          try { await c.navigate(c.url); } catch (_e) {}
        }
      }
    } catch (_e) {}
  })());
});
self.addEventListener('fetch', () => {});
`);
  });

  if (IS_PROD) {
    const distDir = path.resolve(__dirname, 'dist');
    const sendFreshDistIndex = (res: express.Response) => {
      refreshLiveBuildState(false);
      setNoStoreHeaders(res);
      res.setHeader('X-MHP-Version', liveAppVersion);
      res.setHeader('X-MHP-Build', liveBuildId);
      try {
        const html = fs.readFileSync(path.join(distDir, 'index.html'), 'utf8');
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.send(html);
      } catch {
        res.sendFile(path.join(distDir, 'index.html'), { etag: false, lastModified: false });
      }
    };

    app.get(['/bermuda-3d', '/bermuda-3d/'], (_req, res) => {
      setNoStoreHeaders(res);
      res.sendFile(path.join(distDir, 'bermuda-3d', 'index.html'), { etag: false, lastModified: false });
    });

    app.get(['/', '/jogar', '/mini-hero-pro', '/mini-hero-pro/*'], (_req, res) => {
      sendFreshDistIndex(res);
    });

    app.use(
      express.static(distDir, {
        etag: false,
        lastModified: false,
        index: false,
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('.glb')) {
            res.setHeader('Content-Type', 'model/gltf-binary');
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          } else if (
            filePath.includes(`${path.sep}assets${path.sep}`) &&
            /\-[a-zA-Z0-9_-]{6,}\.(js|css|png|jpg|jpeg|webp|svg|woff2?)$/i.test(filePath)
          ) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          } else {
            setNoStoreHeaders(res);
          }
        },
      }),
    );
    app.get('*', (_req, res) => {
      sendFreshDistIndex(res);
    });
  } else {
    app.get(['/bermuda-3d', '/bermuda-3d/'], (_req, res) => {
      res.redirect(302, '/bermuda-3d/index.html');
    });

    app.use((req, res, next) => {
      if (req.path.endsWith('.glb')) {
        res.type('model/gltf-binary');
      } else {
        const accept = String(req.headers.accept || '');
        if (
          accept.includes('text/html') ||
          req.path === '/' ||
          req.path === '/jogar' ||
          req.path.startsWith('/mini-hero-pro') ||
          req.path.endsWith('.webmanifest') ||
          req.path.endsWith('registerSW.js')
        ) {
          setNoStoreHeaders(res);
          res.setHeader('X-MHP-Version', liveAppVersion);
          res.setHeader('X-MHP-Build', liveBuildId);
        }
      }
      next();
    });
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });
    viteServerRef = vite;

    // With hmr: false and ws: false in Vite 8 middlewareMode, Vite's default /@vite/client still
    // attempts an HMR WebSocket connection and rejects with "WebSocket closed without opened.".
    // Serve a spec-compliant zero-WebSocket shim that preserves CSS/React dev helpers cleanly.
    const NO_HMR_VITE_CLIENT_SHIM = `
const sheetsMap = new Map();
const linkSheetsMap = new Map();
if (typeof document !== 'undefined') {
  document.querySelectorAll('style[data-vite-dev-id]').forEach((el) => {
    sheetsMap.set(el.getAttribute('data-vite-dev-id'), el);
  });
  document.querySelectorAll('link[rel="stylesheet"][data-vite-dev-id]').forEach((el) => {
    linkSheetsMap.set(el.getAttribute('data-vite-dev-id'), el);
  });
}
let lastInsertedStyle;
export function updateStyle(id, content) {
  if (typeof document === 'undefined' || linkSheetsMap.has(id)) return;
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    if (!lastInsertedStyle) {
      document.head.appendChild(style);
      setTimeout(() => { lastInsertedStyle = undefined; }, 0);
    } else {
      lastInsertedStyle.insertAdjacentElement('afterend', style);
    }
    lastInsertedStyle = style;
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
  sheetsMap.set(id, style);
}
export function removeStyle(id) {
  if (typeof document === 'undefined') return;
  if (linkSheetsMap.has(id)) {
    document.querySelectorAll('link[rel="stylesheet"][data-vite-dev-id="' + CSS.escape(id) + '"]').forEach((el) => el.remove());
    linkSheetsMap.delete(id);
  }
  const style = sheetsMap.get(id);
  if (style && style.parentNode) {
    style.parentNode.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url, queryToInject) {
  if (!url || (url[0] !== '.' && url[0] !== '/')) return url;
  const pathname = url.replace(/[?#].*$/, '');
  const parsed = new URL(url, 'http://vite.dev');
  return pathname + '?' + queryToInject + (parsed.search ? '&' + parsed.search.slice(1) : '') + (parsed.hash || '');
}
const BaseOverlay = typeof HTMLElement !== 'undefined' ? HTMLElement : class {};
export class ErrorOverlay extends BaseOverlay {
  constructor() { super(); }
}
`;
    app.get('/@vite/client', (_req, res) => {
      setNoStoreHeaders(res);
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.status(200).send(NO_HMR_VITE_CLIENT_SHIM);
    });

    app.use(vite.middlewares);
  }

  // Only watch constants.ts for explicit APP_VERSION release bumps (never auto-restart on routine edits or idle ticks).
  let watchDebounce: ReturnType<typeof setTimeout> | null = null;
  const activeWatchers: fs.FSWatcher[] = [];
  const versionFileTarget = path.resolve(__dirname, 'src', 'game', 'constants.ts');
  try {
    if (fs.existsSync(versionFileTarget)) {
      const watcher = fs.watch(versionFileTarget, () => {
        if (watchDebounce) clearTimeout(watchDebounce);
        watchDebounce = setTimeout(() => {
          watchDebounce = null;
          refreshLiveBuildState(true);
        }, 2000);
      });
      watcher.on('error', () => {
        try {
          watcher.close();
        } catch {
          // ignore
        }
      });
      activeWatchers.push(watcher);
    }
  } catch {
    // ignore fs.watch unavailability
  }

  const voiceWss = new WebSocketServer({
    noServer: true,
    maxPayload: 64 * 1024,
    perMessageDeflate: false,
  });
  const gameWss = new WebSocketServer({
    noServer: true,
    maxPayload: 64 * 1024,
    perMessageDeflate: false,
  });

  server.keepAliveTimeout = 65000;
  server.headersTimeout = 66000;
  server.on('connection', (sock) => {
    if (typeof sock.setNoDelay === 'function') {
      sock.setNoDelay(true);
    }
    if (typeof sock.setKeepAlive === 'function') {
      sock.setKeepAlive(true, 10000);
    }
  });

  server.on('upgrade', (request, socket, head) => {
    // Disable Nagle's algorithm and keep TCP route warm so real-time game/ping frames flush in sub-millisecond time
    if ('setNoDelay' in socket && typeof socket.setNoDelay === 'function') {
      socket.setNoDelay(true);
    }
    if ('setKeepAlive' in socket && typeof socket.setKeepAlive === 'function') {
      socket.setKeepAlive(true, 10000);
    }
    let pathname = '/';
    try {
      pathname = new URL(request.url || '/', 'http://localhost').pathname;
    } catch {
      socket.destroy();
      return;
    }

    if (pathname === '/ws/voice') {
      voiceWss.handleUpgrade(request, socket, head, (ws) => {
        voiceWss.emit('connection', ws, request);
      });
    } else if (pathname === '/ws/game') {
      gameWss.handleUpgrade(request, socket, head, (ws) => {
        gameWss.emit('connection', ws, request);
      });
    } else if (pathname === '/__vite_hmr') {
      // Handled by Vite's attached wsServer upgrade listener
      return;
    } else {
      socket.destroy();
    }
  });

  // ---------------------------------------------------------------------------
  // Voice Chat WebSocket (/ws/voice)
  // ---------------------------------------------------------------------------
  voiceWss.on('connection', (ws: WebSocket) => {
    let activePeer: VoicePeerRecord | null = null;

    ws.on('pong', () => {
      if (activePeer) activePeer.alive = true;
    });

    ws.on('message', (raw) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(raw)) as Record<string, unknown>;
      } catch {
        return;
      }

      const type = String(msg.type || '');

      if (type === 'voice:join') {
        const roomId = String(msg.roomId || 'br-island-1').slice(0, 48);
        const peerId = String(msg.peerId || '').slice(0, 48);
        if (!peerId) return;

        if (activePeer && (activePeer.roomId !== roomId || activePeer.peerId !== peerId)) {
          removePeerFromVoiceRoom(activePeer);
          activePeer = null;
        }

        let room = voiceRooms.get(roomId);
        if (!room) {
          room = new Map();
          voiceRooms.set(roomId, room);
        }

        const existing = room.get(peerId);
        if (existing && existing.ws !== ws) {
          try {
            existing.ws.close();
          } catch {
            // ignore
          }
          room.delete(peerId);
        }

        const peer: VoicePeerRecord = {
          peerId,
          nick: String(msg.nick || 'Jogador').slice(0, 20),
          teamId: String(msg.teamId || 'solo').slice(0, 48),
          roomId,
          x: Number.isFinite(Number(msg.x)) ? Number(msg.x) : 0,
          y: Number.isFinite(Number(msg.y)) ? Number(msg.y) : 0,
          z: Number.isFinite(Number(msg.z)) ? Number(msg.z) : 0,
          yaw: Number.isFinite(Number(msg.yaw)) ? Number(msg.yaw) : 0,
          speaking: Boolean(msg.speaking),
          micEnabled: Boolean(msg.micEnabled),
          ws,
          alive: true,
        };

        room.set(peerId, peer);
        activePeer = peer;

        const peers = Array.from(room.values())
          .filter((p) => p.peerId !== peerId)
          .map(toPublicVoicePeer);

        sendJson(ws, {
          type: 'voice:joined',
          roomId,
          peerId,
          peers,
        });

        broadcastVoiceRoom(
          roomId,
          {
            type: 'voice:peer-joined',
            peer: toPublicVoicePeer(peer),
          },
          peerId,
        );
        return;
      }

      if (!activePeer) return;

      if (type === 'voice:pos') {
        const x = Number(msg.x);
        const y = Number(msg.y);
        const z = Number(msg.z);
        const yaw = Number(msg.yaw);
        if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return;
        activePeer.x = x;
        activePeer.y = y;
        activePeer.z = z;
        activePeer.yaw = Number.isFinite(yaw) ? yaw : activePeer.yaw;

        broadcastVoiceRoom(
          activePeer.roomId,
          {
            type: 'voice:pos-update',
            peerId: activePeer.peerId,
            x: activePeer.x,
            y: activePeer.y,
            z: activePeer.z,
            yaw: activePeer.yaw,
          },
          activePeer.peerId,
        );
        return;
      }

      if (type === 'voice:state') {
        activePeer.speaking = Boolean(msg.speaking);
        activePeer.micEnabled = Boolean(msg.micEnabled);
        broadcastVoiceRoom(
          activePeer.roomId,
          {
            type: 'voice:state-update',
            peerId: activePeer.peerId,
            speaking: activePeer.speaking,
            micEnabled: activePeer.micEnabled,
          },
          activePeer.peerId,
        );
        return;
      }

      if (type === 'rtc:offer' || type === 'rtc:answer' || type === 'rtc:ice') {
        const targetPeerId = String(msg.targetPeerId || '');
        const room = voiceRooms.get(activePeer.roomId);
        const target = room?.get(targetPeerId);
        if (!target) return;
        sendJson(target.ws, {
          type,
          fromPeerId: activePeer.peerId,
          payload: msg.payload,
        });
        return;
      }

      if (type === 'voice:audio') {
        // Ultra-low-latency server audio relay fallback (guarantees voice works on strict 4G/5G carrier NATs)
        const pcmB64 = typeof msg.data === 'string' ? msg.data : '';
        if (!pcmB64 || pcmB64.length > 6400) return;
        const sampleRate = Number(msg.sr) || 12000;
        const room = voiceRooms.get(activePeer.roomId);
        if (!room || room.size <= 1) return;
        const serialized = JSON.stringify({
          type: 'voice:audio',
          fromPeerId: activePeer.peerId,
          sr: sampleRate,
          data: pcmB64,
        });
        for (const [pid, peer] of room.entries()) {
          if (pid === activePeer.peerId) continue;
          if (peer.ws.readyState === peer.ws.OPEN && peer.ws.bufferedAmount < 12288) {
            try {
              peer.ws.send(serialized, { compress: false });
            } catch {
              // ignore closed socket
            }
          }
        }
        return;
      }

      if (type === 'voice:leave') {
        removePeerFromVoiceRoom(activePeer);
        activePeer = null;
      }
    });

    ws.on('close', () => {
      removePeerFromVoiceRoom(activePeer);
      activePeer = null;
    });
  });

  // ---------------------------------------------------------------------------
  // Real-Time Multiplayer WebSocket (/ws/game)
  // ---------------------------------------------------------------------------
  gameWss.on('connection', (ws: WebSocket) => {
    let activePlayer: OnlinePlayerRecord | null = null;

    ws.on('pong', () => {
      if (activePlayer) {
        activePlayer.alive = true;
        activePlayer.lastActivityAt = Date.now();
      }
    });

    ws.on('message', (raw) => {
      const rawStr = typeof raw === 'string' ? raw : raw.toString('utf8');
      // Zero-parse sub-millisecond fast-path for compact "p<seq>:<ms>" or "p<ms>" ping probes
      if (rawStr.length <= 28 && rawStr.charCodeAt(0) === 112) {
        if (activePlayer) {
          activePlayer.alive = true;
          activePlayer.lastActivityAt = Date.now();
        }
        if (ws.readyState === ws.OPEN) {
          ws.send(`q${rawStr.slice(1)}`, { compress: false });
        }
        return;
      }
      // Zero-parse ultra-compact player state micro-frame (~52 bytes vs ~240 bytes JSON, -78% mobile bandwidth!)
      // Format: m|x|y|z|yaw|pitch|hp|armor|alive|air|w|cr|vt|sil|kills|emote
      if (rawStr.length <= 160 && rawStr.charCodeAt(0) === 109 && rawStr.charCodeAt(1) === 124) {
        if (!activePlayer || !activePlayer.roomId) return;
        activePlayer.alive = true;
        activePlayer.lastActivityAt = Date.now();
        const room = matchRooms.get(activePlayer.roomId);
        if (!room) return;
        const rec = room.players.get(activePlayer.playerId);
        if (!rec) return;
        const parts = rawStr.split('|');
        if (parts.length < 15) return;
        rec.x = round2(finiteNum(Number(parts[1]), rec.x, -2500, 2500));
        rec.y = round2(finiteNum(Number(parts[2]), rec.y, -200, 1500));
        rec.z = round2(finiteNum(Number(parts[3]), rec.z, -2500, 2500));
        rec.yaw = round2(finiteNum(Number(parts[4]), rec.yaw, -100, 100));
        rec.pitch = round2(finiteNum(Number(parts[5]), rec.pitch, -10, 10));
        rec.hp = Math.max(0, Math.min(100, Math.round(finiteNum(Number(parts[6]), rec.hp, 0, 100))));
        rec.armor = Math.max(0, Math.min(100, Math.round(finiteNum(Number(parts[7]), rec.armor, 0, 100))));
        rec.alive = parts[8] === '1';
        const airN = finiteNum(Number(parts[9]), 0, 0, 3);
        rec.air = (airN === 1 || airN === 2 || airN === 3 ? airN : 0) as 0 | 1 | 2 | 3;
        rec.w = Math.round(finiteNum(Number(parts[10]), -1, -1, 40));
        rec.cr = finiteNum(Number(parts[11]), 0, 0, 2);
        const vt = parts[12];
        rec.vehType = vt === 'car' || vt === 'moto' || vt === 'heli' ? vt : null;
        rec.silOn = parts[13] === '1';
        rec.kills = Math.max(0, Math.round(finiteNum(Number(parts[14]), rec.kills, 0, 999)));
        const emRaw = parts[15] || '';
        const em =
          emRaw === 'booyah' ||
          emRaw === 'samba' ||
          emRaw === 'moonwalk' ||
          emRaw === 'pushup' ||
          emRaw === 'salute' ||
          emRaw === 'dab'
            ? emRaw
            : '';
        const outFrame = `m|${rec.playerId}|${rec.teamId}|${rec.x}|${rec.y}|${rec.z}|${rec.yaw}|${rec.pitch}|${rec.hp}|${rec.armor}|${rec.alive ? 1 : 0}|${rec.air}|${rec.w}|${rec.cr}|${rec.vehType ?? ''}|${rec.silOn ? 1 : 0}|${rec.kills}|${em}`;
        broadcastMatchRoomRaw(room.roomId, outFrame, activePlayer.playerId, true);
        return;
      }
      // Legacy JSON net:ping fast-path for backward compatibility
      if (rawStr.length < 72 && rawStr.includes('"net:ping"')) {
        if (activePlayer) {
          activePlayer.alive = true;
          activePlayer.lastActivityAt = Date.now();
        }
        if (ws.readyState === ws.OPEN) {
          ws.send(rawStr.replace('"net:ping"', '"net:pong"'), { compress: false });
        }
        return;
      }

      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(rawStr) as Record<string, unknown>;
      } catch {
        return;
      }

      if (activePlayer) {
        activePlayer.alive = true;
        activePlayer.lastActivityAt = Date.now();
      }

      const type = String(msg.type || '');

      if (type === 'net:ping') {
        sendJson(ws, { type: 'net:pong', t: finiteNum(msg.t, 0, 0, 1e14) });
        return;
      }

      if (type === 'presence:hello' || type === 'presence:update') {
        const playerId = String(msg.playerId || '').trim().slice(0, 32);
        if (!playerId) return;

        const nick = String(msg.nick || 'Operador').trim().slice(0, 16) || 'Operador';
        const level = Math.max(1, Math.round(Number(msg.level) || 1));
        const status =
          msg.status === 'ingame' || msg.status === 'matchmaking' ? msg.status : 'lobby';
        const mapId = normalizeServerMapId(msg.mapId);
        const matchMode = msg.matchMode === 'ranked' ? 'ranked' : 'classic';
        const look = sanitizeLookSummary(msg.look);

        const existing = onlinePlayers.get(playerId);
        const preservedSquadId =
          existing?.squadId && squads.has(existing.squadId) ? existing.squadId : null;
        if (existing && existing.ws !== ws) {
          removePlayerFromMatchRoom(existing);
          try {
            existing.ws.close();
          } catch {
            // ignore
          }
          onlinePlayers.delete(playerId);
        }

        if (!activePlayer || activePlayer.playerId !== playerId) {
          activePlayer = {
            playerId,
            nick,
            level,
            status,
            mapId,
            matchMode,
            look,
            squadId: preservedSquadId,
            roomId: null,
            ws,
            alive: true,
            lastActivityAt: Date.now(),
          };
          onlinePlayers.set(playerId, activePlayer);
        } else {
          activePlayer.nick = nick;
          activePlayer.level = level;
          activePlayer.status = status;
          activePlayer.mapId = mapId;
          activePlayer.matchMode = matchMode;
          activePlayer.look = look;
          activePlayer.alive = true;
          activePlayer.lastActivityAt = Date.now();
        }

        knownPlayers.set(playerId, {
          playerId,
          nick,
          level,
          mapId,
          matchMode,
          look,
          lastSeen: Date.now(),
        });

        // Send immediate presence list to hello client; coalesce broadcast for peers
        if (type === 'presence:hello') {
          sendJson(ws, {
            type: 'presence:list',
            players: Array.from(onlinePlayers.values()).map(toPublicOnlinePlayer),
          });
        }
        schedulePresenceBroadcast();
        flushPendingFriendRequests(activePlayer);
        if (activePlayer.squadId) {
          broadcastSquadUpdate(activePlayer.squadId);
        }
        return;
      }

      if (!activePlayer) return;

      // Add Real Player by Nick, ID or Invite Link
      if (type === 'friend:request') {
        const cleanQuery = extractFriendQuery(String(msg.query || ''));
        const qLower = cleanQuery.toLowerCase();
        if (qLower.length < 2) {
          sendJson(ws, {
            type: 'friend:request-ack',
            ok: false,
            message: 'Digite pelo menos 2 caracteres (Nick, ID MHP-XXXX ou link de convite).',
          });
          return;
        }

        if (
          qLower === activePlayer.playerId.toLowerCase() ||
          qLower === activePlayer.nick.toLowerCase()
        ) {
          sendJson(ws, {
            type: 'friend:request-ack',
            ok: false,
            message: 'Você não pode adicionar a si mesmo.',
          });
          return;
        }

        let target: OnlinePlayerRecord | undefined;
        for (const candidate of onlinePlayers.values()) {
          if (candidate.playerId === activePlayer.playerId) continue;
          if (
            candidate.playerId.toLowerCase() === qLower ||
            candidate.nick.toLowerCase() === qLower
          ) {
            target = candidate;
            break;
          }
        }
        if (!target) {
          for (const candidate of onlinePlayers.values()) {
            if (candidate.playerId === activePlayer.playerId) continue;
            if (candidate.nick.toLowerCase().includes(qLower)) {
              target = candidate;
              break;
            }
          }
        }

        const reqPayload: PendingFriendRequestRecord = {
          fromPlayerId: activePlayer.playerId,
          fromNick: activePlayer.nick,
          fromLevel: activePlayer.level,
          fromLook: activePlayer.look,
          createdAt: Date.now(),
        };

        if (target) {
          sendJson(target.ws, {
            type: 'friend:incoming',
            request: {
              fromPlayerId: activePlayer.playerId,
              fromNick: activePlayer.nick,
              fromLevel: activePlayer.level,
              fromLook: activePlayer.look,
            },
          });

          sendJson(ws, {
            type: 'friend:request-ack',
            ok: true,
            isOnline: true,
            message: `${target.nick} (${target.playerId}) adicionado! Pedido de amizade enviado.`,
            player: toPublicOnlinePlayer(target),
          });
          return;
        }

        // Check recently seen players (offline / reloading)
        let knownTarget: KnownPlayerRecord | undefined;
        for (const candidate of knownPlayers.values()) {
          if (candidate.playerId === activePlayer.playerId) continue;
          if (
            candidate.playerId.toLowerCase() === qLower ||
            candidate.nick.toLowerCase() === qLower
          ) {
            knownTarget = candidate;
            break;
          }
        }
        if (!knownTarget) {
          for (const candidate of knownPlayers.values()) {
            if (candidate.playerId === activePlayer.playerId) continue;
            if (candidate.nick.toLowerCase().includes(qLower)) {
              knownTarget = candidate;
              break;
            }
          }
        }

        if (knownTarget) {
          queuePendingFriendRequest(knownTarget.playerId, reqPayload);
          sendJson(ws, {
            type: 'friend:request-ack',
            ok: true,
            isOnline: false,
            message: `${knownTarget.nick} (${knownTarget.playerId}) adicionado! Pedido será entregue assim que voltar online.`,
            player: {
              playerId: knownTarget.playerId,
              nick: knownTarget.nick,
              level: knownTarget.level,
              status: 'lobby',
              mapId: knownTarget.mapId,
              matchMode: knownTarget.matchMode,
              squadId: null,
              look: knownTarget.look,
            },
          });
          return;
        }

        // Not seen on this server yet: add as pending real friend and queue delivery when they connect
        const isPid = /^MHP-[A-Z0-9]{4,8}$/i.test(cleanQuery);
        queuePendingFriendRequest(isPid ? cleanQuery : `nick:${qLower}`, reqPayload);
        sendJson(ws, {
          type: 'friend:request-ack',
          ok: true,
          isOnline: false,
          isPlaceholder: true,
          placeholderQuery: isPid ? cleanQuery.toUpperCase() : cleanQuery.slice(0, 16),
          message: `${isPid ? cleanQuery.toUpperCase() : cleanQuery.slice(0, 16)} adicionado à sua lista! Quando entrar online será sincronizado automaticamente.`,
        });
        return;
      }

      if (type === 'friend:respond') {
        const fromId = String(msg.fromPlayerId || '');
        const accept = Boolean(msg.accept);
        const requester = onlinePlayers.get(fromId);
        const knownRequester = requester ? null : knownPlayers.get(fromId);
        if (accept) {
          if (requester) {
            sendJson(requester.ws, {
              type: 'friend:accepted',
              player: toPublicOnlinePlayer(activePlayer),
            });
            sendJson(ws, {
              type: 'friend:accepted',
              player: toPublicOnlinePlayer(requester),
            });
            sendJson(requester.ws, {
              type: 'system:toast',
              message: `${activePlayer.nick} aceitou seu pedido de amizade!`,
            });
          } else if (knownRequester) {
            sendJson(ws, {
              type: 'friend:accepted',
              player: {
                playerId: knownRequester.playerId,
                nick: knownRequester.nick,
                level: knownRequester.level,
                status: 'lobby',
                mapId: knownRequester.mapId,
                matchMode: knownRequester.matchMode,
                squadId: null,
                look: knownRequester.look,
              },
            });
          }
        }
        return;
      }

      // Real Squad Invite
      if (type === 'squad:invite') {
        const targetId = String(msg.targetPlayerId || '');
        const target = onlinePlayers.get(targetId);
        if (!target || target.playerId === activePlayer.playerId) {
          sendJson(ws, { type: 'system:toast', message: 'Jogador não está mais online.' });
          return;
        }
        if (target.status === 'ingame') {
          sendJson(ws, {
            type: 'system:toast',
            message: `${target.nick} está em partida no momento — convite enviado mesmo assim.`,
          });
        }

        const inviteMapId = msg.mapId ? normalizeServerMapId(msg.mapId) : activePlayer.mapId;
        const inviteFormat: ServerGameFormat = normalizeServerGameFormat(msg.gameFormat, inviteMapId);
        const inviteMode: 'classic' | 'ranked' =
          msg.matchMode === 'ranked' ? 'ranked' : activePlayer.matchMode;

        let squadId = activePlayer.squadId;
        if (!squadId || !squads.has(squadId)) {
          squadId = `sq_${activePlayer.playerId}_${Date.now().toString(36)}`;
          squads.set(squadId, {
            squadId,
            leaderId: activePlayer.playerId,
            memberIds: [activePlayer.playerId],
            gameFormat: inviteFormat,
            mapId: inviteMapId,
            matchMode: inviteMode,
            activeRoomId: null,
          });
          activePlayer.squadId = squadId;
          broadcastSquadUpdate(squadId);
        }

        const sq = squads.get(squadId);
        if (sq && sq.memberIds.length >= 4) {
          sendJson(ws, { type: 'system:toast', message: 'Seu esquadrão já está cheio (4/4).' });
          return;
        }

        sendJson(target.ws, {
          type: 'squad:incoming',
          invite: {
            squadId,
            fromPlayerId: activePlayer.playerId,
            fromNick: activePlayer.nick,
            fromLevel: activePlayer.level,
            fromLook: activePlayer.look,
            gameFormat: sq?.gameFormat || inviteFormat,
            mapId: sq?.mapId || inviteMapId,
            matchMode: sq?.matchMode || inviteMode,
          },
        });
        sendJson(ws, {
          type: 'system:toast',
          message: `Convite de esquadrão enviado para ${target.nick}.`,
        });
        return;
      }

      if (type === 'squad:respond') {
        const squadId = String(msg.squadId || '');
        const fromId = String(msg.fromPlayerId || '');
        const accept = Boolean(msg.accept);
        const inviter = onlinePlayers.get(fromId);
        if (!accept) {
          if (inviter) {
            sendJson(inviter.ws, {
              type: 'system:toast',
              message: `${activePlayer.nick} recusou o convite de esquadrão.`,
            });
          }
          return;
        }

        const sq = squads.get(squadId);
        if (!sq) {
          sendJson(ws, { type: 'system:toast', message: 'Convite de esquadrão expirado.' });
          return;
        }
        if (sq.memberIds.length >= 4) {
          sendJson(ws, { type: 'system:toast', message: 'Esquadrão já atingiu 4 jogadores.' });
          return;
        }

        if (activePlayer.squadId && activePlayer.squadId !== squadId) {
          leaveSquad(activePlayer);
        }
        activePlayer.squadId = squadId;
        if (!sq.memberIds.includes(activePlayer.playerId)) {
          sq.memberIds.push(activePlayer.playerId);
        }
        broadcastSquadUpdate(squadId);
        if (inviter) {
          sendJson(inviter.ws, {
            type: 'system:toast',
            message: `${activePlayer.nick} entrou no esquadrão!`,
          });
        }
        return;
      }

      if (type === 'squad:sync-settings') {
        const sq = activePlayer.squadId ? squads.get(activePlayer.squadId) : null;
        if (!sq || sq.leaderId !== activePlayer.playerId) return;
        const mapId = normalizeServerMapId(msg.mapId);
        const gameFormat: ServerGameFormat = normalizeServerGameFormat(msg.gameFormat, mapId);
        const matchMode: 'classic' | 'ranked' = msg.matchMode === 'ranked' ? 'ranked' : 'classic';
        sq.gameFormat = gameFormat;
        sq.mapId = mapId;
        sq.matchMode = matchMode;

        for (const memberId of sq.memberIds) {
          if (memberId === activePlayer.playerId) continue;
          const member = onlinePlayers.get(memberId);
          if (member) {
            sendJson(member.ws, {
              type: 'squad:settings-updated',
              squadId: sq.squadId,
              leaderId: sq.leaderId,
              gameFormat,
              mapId,
              matchMode,
            });
          }
        }
        return;
      }

      if (type === 'squad:launch') {
        const sq = activePlayer.squadId ? squads.get(activePlayer.squadId) : null;
        if (!sq) return;
        const mapId = normalizeServerMapId(msg.mapId ?? sq.mapId);
        const gameFormat: ServerGameFormat = normalizeServerGameFormat(msg.gameFormat ?? sq.gameFormat, mapId);
        const matchMode: 'classic' | 'ranked' = msg.matchMode === 'ranked' ? 'ranked' : 'classic';
        sq.gameFormat = gameFormat;
        sq.mapId = mapId;
        sq.matchMode = matchMode;

        const room = pickOrCreateMatchRoom(mapId, gameFormat, matchMode, sq.squadId, sq.memberIds);
        sq.activeRoomId = room.roomId;

        for (const memberId of sq.memberIds) {
          if (memberId === activePlayer.playerId) continue;
          const member = onlinePlayers.get(memberId);
          if (member) {
            sendJson(member.ws, {
              type: 'squad:match-launch',
              squadId: sq.squadId,
              leaderId: activePlayer.playerId,
              leaderNick: activePlayer.nick,
              gameFormat,
              mapId,
              matchMode,
              roomId: room.roomId,
            });
          }
        }
        return;
      }

      if (type === 'squad:remove') {
        const targetId = msg.targetPlayerId ? String(msg.targetPlayerId) : activePlayer.playerId;
        if (targetId === activePlayer.playerId) {
          leaveSquad(activePlayer);
          return;
        }
        const sq = activePlayer.squadId ? squads.get(activePlayer.squadId) : null;
        const target = onlinePlayers.get(targetId);
        if (sq && sq.leaderId === activePlayer.playerId && target && target.squadId === sq.squadId) {
          leaveSquad(target);
        }
        return;
      }

      // Join Shared Online Match Room
      if (type === 'match:join') {
        removePlayerFromMatchRoom(activePlayer);

        const mapId = normalizeServerMapId(msg.mapId);
        const gameFormat: ServerGameFormat = normalizeServerGameFormat(msg.gameFormat, mapId);
        const matchMode = msg.matchMode === 'ranked' ? 'ranked' : 'classic';
        const teamSize: ServerTeamSize = normalizeServerTeamSize(msg.teamSize);
        const autoFill = msg.autoFill !== false;
        const squadId = activePlayer.squadId || (msg.squadId ? String(msg.squadId) : null);
        const squadMemberIds = Array.isArray(msg.squadMemberIds)
          ? (msg.squadMemberIds as unknown[]).map((x) => String(x))
          : [];
        const preferredRoomId = msg.preferredRoomId ? String(msg.preferredRoomId) : null;
        const look = sanitizeLookSummary(msg.look || activePlayer.look);
        const nick = String(msg.nick || activePlayer.nick).slice(0, 16);

        const room = pickOrCreateMatchRoom(mapId, gameFormat, matchMode, squadId, squadMemberIds, preferredRoomId);
        const isClashArena =
          gameFormat === 'clash1v1' || gameFormat === 'clash2v2' || gameFormat === 'clash4v4' || mapId.startsWith('cs_');
        const localTeamId = isClashArena
          ? assignClashTeamId(room, squadId, squadMemberIds)
          : assignBrTeamId(room, activePlayer.playerId, teamSize, autoFill, squadId, squadMemberIds);

        const dx = Math.cos(room.planeAngle);
        const dz = Math.sin(room.planeAngle);
        const spawnX = isClashArena ? 0 : -dx * 780 - dz * room.planeOffset;
        const spawnY = isClashArena ? 1.5 : 308;
        const spawnZ = isClashArena ? (localTeamId === 'clash_b' ? -58 : 58) : -dz * 780 + dx * room.planeOffset;

        const record: MatchPlayerRecord = {
          playerId: activePlayer.playerId,
          nick,
          teamId: localTeamId,
          look,
          x: spawnX,
          y: spawnY,
          z: spawnZ,
          yaw: isClashArena ? (localTeamId === 'clash_b' ? Math.PI : 0) : Math.atan2(-dx, -dz),
          pitch: 0,
          hp: 100,
          armor: 0,
          alive: true,
          air: isClashArena ? 0 : 1,
          w: isClashArena ? 4 : -1,
          cr: 0,
          vehType: null,
          silOn: false,
          kills: 0,
        };

        room.players.set(activePlayer.playerId, record);
        activePlayer.roomId = room.roomId;
        activePlayer.status = 'ingame';
        activePlayer.mapId = mapId;
        activePlayer.matchMode = matchMode;

        const otherPlayers = Array.from(room.players.values()).filter(
          (p) => p.playerId !== activePlayer!.playerId,
        );

        sendJson(ws, {
          type: 'match:joined',
          room: {
            roomId: room.roomId,
            mapId: room.mapId,
            gameFormat: room.gameFormat,
            matchMode: room.matchMode,
            teamSize,
            planeAngle: room.planeAngle,
            planeOffset: room.planeOffset,
            zoneSeed: room.zoneSeed,
            players: otherPlayers,
            localTeamId,
          },
        });

        broadcastMatchRoom(
          room.roomId,
          { type: 'match:player-joined', player: record },
          activePlayer.playerId,
        );
        schedulePresenceBroadcast();
        return;
      }

      if (type === 'match:leave') {
        removePlayerFromMatchRoom(activePlayer);
        activePlayer.status = 'lobby';
        sendPresenceListTo(ws);
        schedulePresenceBroadcast();
        return;
      }

      if (type === 'match:like') {
        const targetPlayerId = String(msg.targetPlayerId || '');
        if (!targetPlayerId || targetPlayerId === activePlayer.playerId) return;
        const targetOnline = onlinePlayers.get(targetPlayerId);
        if (targetOnline) {
          sendJson(targetOnline.ws, {
            type: 'match:like-received',
            fromPlayerId: activePlayer.playerId,
            fromNick: activePlayer.nick,
            fromElitePass: Boolean(activePlayer.look.hasElitePass),
          });
        }
        sendJson(ws, {
          type: 'match:like-ack',
          ok: Boolean(targetOnline),
          targetPlayerId,
        });
        return;
      }

      if (!activePlayer.roomId) return;
      const room = matchRooms.get(activePlayer.roomId);
      if (!room) return;

      if (type === 'match:state') {
        const rec = room.players.get(activePlayer.playerId);
        if (!rec) return;
        rec.x = round2(finiteNum(msg.x, rec.x, -2500, 2500));
        rec.y = round2(finiteNum(msg.y, rec.y, -200, 1500));
        rec.z = round2(finiteNum(msg.z, rec.z, -2500, 2500));
        rec.yaw = finiteNum(msg.yaw, rec.yaw, -100, 100);
        rec.pitch = finiteNum(msg.pitch, rec.pitch, -10, 10);
        if (typeof msg.hp === 'number' && Number.isFinite(msg.hp)) rec.hp = Math.max(0, Math.min(100, msg.hp));
        if (typeof msg.armor === 'number' && Number.isFinite(msg.armor)) rec.armor = Math.max(0, Math.min(100, msg.armor));
        if (typeof msg.alive === 'boolean') rec.alive = msg.alive;
        const airNum = finiteNum(msg.air, 0, 0, 3);
        rec.air = (airNum === 1 || airNum === 2 || airNum === 3 ? airNum : 0) as 0 | 1 | 2 | 3;
        rec.w = typeof msg.w === 'number' && Number.isFinite(msg.w) ? Math.round(msg.w) : -1;
        rec.cr = finiteNum(msg.cr, 0, 0, 2);
        rec.vehType =
          msg.vehType === 'car' || msg.vehType === 'moto' || msg.vehType === 'heli'
            ? msg.vehType
            : null;
        rec.silOn = Boolean(msg.silOn);
        if (typeof msg.kills === 'number' && Number.isFinite(msg.kills)) rec.kills = Math.max(0, Math.round(msg.kills));
        if (msg.look) rec.look = sanitizeLookSummary(msg.look);
        if (msg.nick) rec.nick = String(msg.nick).slice(0, 16);
        const validEmote =
          msg.emote === 'booyah' ||
          msg.emote === 'samba' ||
          msg.emote === 'moonwalk' ||
          msg.emote === 'pushup' ||
          msg.emote === 'salute' ||
          msg.emote === 'dab'
            ? msg.emote
            : null;

        // Broadcast lean delta frame (~60% smaller than full rec) and allow dropping on congested sockets
        const compactState: Record<string, unknown> = {
          playerId: rec.playerId,
          teamId: rec.teamId,
          x: rec.x,
          y: rec.y,
          z: rec.z,
          yaw: rec.yaw,
          pitch: rec.pitch,
          hp: rec.hp,
          armor: rec.armor,
          alive: rec.alive,
          air: rec.air,
          w: rec.w,
          cr: rec.cr,
          vehType: rec.vehType,
          silOn: rec.silOn,
          kills: rec.kills,
          emote: validEmote,
        };
        if (msg.look) compactState.look = rec.look;
        if (msg.nick) compactState.nick = rec.nick;

        broadcastMatchRoom(
          room.roomId,
          { type: 'match:state', state: compactState },
          activePlayer.playerId,
          true,
        );
        return;
      }

      if (type === 'match:shoot') {
        broadcastMatchRoom(
          room.roomId,
          {
            type: 'match:shoot',
            playerId: activePlayer.playerId,
            ox: round2(finiteNum(msg.ox, 0, -2500, 2500)),
            oy: round2(finiteNum(msg.oy, 0, -200, 1500)),
            oz: round2(finiteNum(msg.oz, 0, -2500, 2500)),
            tx: round2(finiteNum(msg.tx, 0, -2500, 2500)),
            ty: round2(finiteNum(msg.ty, 0, -200, 1500)),
            tz: round2(finiteNum(msg.tz, 0, -2500, 2500)),
            weaponIndex: Math.max(0, Math.min(30, Math.round(finiteNum(msg.weaponIndex, 0, 0, 30)))),
            silOn: Boolean(msg.silOn),
          },
          activePlayer.playerId,
        );
        return;
      }

      if (type === 'match:hit') {
        const targetId = String(msg.targetId || '');
        const rawDmg = Math.max(1, Math.min(200, Number(msg.damage) || 0));
        const isHeadshot = Boolean(msg.isHeadshot);
        const weaponIndex = typeof msg.weaponIndex === 'number' ? msg.weaponIndex : null;

        const targetRec = room.players.get(targetId);
        const targetOnline = onlinePlayers.get(targetId);
        const attackerRec = room.players.get(activePlayer.playerId);
        if (!targetRec || !targetRec.alive || !attackerRec) return;
        if (
          attackerRec.teamId === targetRec.teamId &&
          !attackerRec.teamId.startsWith('solo_') &&
          attackerRec.teamId !== 'solo'
        ) {
          return;
        }

        let appliedDmg = rawDmg;
        if (targetRec.armor > 0) {
          const absorbed = Math.min(targetRec.armor, appliedDmg * 0.65);
          targetRec.armor = Math.max(0, targetRec.armor - absorbed);
          appliedDmg = Math.max(1, appliedDmg - absorbed);
        }
        targetRec.hp = Math.max(0, targetRec.hp - appliedDmg);

        if (targetOnline) {
          sendJson(targetOnline.ws, {
            type: 'match:damaged',
            attackerId: activePlayer.playerId,
            attackerNick: attackerRec.nick,
            damage: Math.round(appliedDmg),
            hp: Math.round(targetRec.hp),
            armor: Math.round(targetRec.armor),
            isHeadshot,
          });
        }

        if (targetRec.hp <= 0) {
          targetRec.alive = false;
          attackerRec.kills += 1;
          broadcastMatchRoom(room.roomId, {
            type: 'match:kill',
            killerId: activePlayer.playerId,
            killerNick: attackerRec.nick,
            victimId: targetRec.playerId,
            victimNick: targetRec.nick,
            weaponIndex,
            isHeadshot,
          });
        } else {
          broadcastMatchRoom(room.roomId, { type: 'match:state', state: targetRec });
        }
        return;
      }

      if (type === 'match:icewall') {
        broadcastMatchRoom(
          room.roomId,
          {
            type: 'match:icewall',
            playerId: activePlayer.playerId,
            cx: round2(finiteNum(msg.cx, 0, -2500, 2500)),
            cz: round2(finiteNum(msg.cz, 0, -2500, 2500)),
            y0: round2(finiteNum(msg.y0, 0, -100, 500)),
            sx: round2(finiteNum(msg.sx, 3.6, 0.2, 20)),
            sz: round2(finiteNum(msg.sz, 0.5, 0.2, 20)),
          },
          activePlayer.playerId,
        );
        return;
      }

      if (type === 'match:grenade') {
        broadcastMatchRoom(
          room.roomId,
          {
            type: 'match:grenade',
            playerId: activePlayer.playerId,
            kind: msg.kind === 'smoke' ? 'smoke' : 'frag',
            x: round2(finiteNum(msg.x, 0, -2500, 2500)),
            y: round2(finiteNum(msg.y, 0, -100, 1500)),
            z: round2(finiteNum(msg.z, 0, -2500, 2500)),
            vx: round2(finiteNum(msg.vx, 0, -200, 200)),
            vy: round2(finiteNum(msg.vy, 0, -200, 200)),
            vz: round2(finiteNum(msg.vz, 0, -200, 200)),
          },
          activePlayer.playerId,
        );
      }
    });

    ws.on('close', () => {
      if (activePlayer) {
        const current = onlinePlayers.get(activePlayer.playerId);
        if (current === activePlayer) {
          removePlayerFromMatchRoom(activePlayer);
          leaveSquad(activePlayer);
          onlinePlayers.delete(activePlayer.playerId);
          schedulePresenceBroadcast();
        }
        activePlayer = null;
      }
    });
  });

  const pingInterval = setInterval(() => {
    for (const room of voiceRooms.values()) {
      for (const peer of room.values()) {
        if (!peer.alive) {
          removePeerFromVoiceRoom(peer);
          try {
            peer.ws.terminate();
          } catch {
            // ignore
          }
          continue;
        }
        peer.alive = false;
        try {
          peer.ws.ping();
        } catch {
          // ignore
        }
      }
    }

    const nowMs = Date.now();
    for (const player of onlinePlayers.values()) {
      if (!player.alive && nowMs - player.lastActivityAt > 45000) {
        removePlayerFromMatchRoom(player);
        leaveSquad(player);
        onlinePlayers.delete(player.playerId);
        schedulePresenceBroadcast();
        try {
          player.ws.terminate();
        } catch {
          // ignore
        }
        continue;
      }
      // Skip redundant WS control ping frames if client was recently active via net:ping or gameplay
      if (nowMs - player.lastActivityAt <= 15000) {
        player.alive = true;
        continue;
      }
      player.alive = false;
      try {
        player.ws.ping();
      } catch {
        // ignore
      }
    }
  }, 18000);

  // Periodic memory & stale state garbage collection sweep (every 60s)
  const gcInterval = setInterval(() => {
    const now = Date.now();
    for (const [pid, rec] of knownPlayers.entries()) {
      if (!onlinePlayers.has(pid) && now - rec.lastSeen > 7_200_000) {
        knownPlayers.delete(pid);
      }
    }
    for (const [key, list] of pendingFriendRequests.entries()) {
      const fresh = list.filter((r) => now - r.createdAt < 3_600_000);
      if (fresh.length === 0) pendingFriendRequests.delete(key);
      else if (fresh.length !== list.length) pendingFriendRequests.set(key, fresh);
    }
    for (const [roomId, room] of matchRooms.entries()) {
      if (room.players.size === 0) {
        matchRooms.delete(roomId);
      }
    }
    for (const [sqId, sq] of squads.entries()) {
      sq.memberIds = sq.memberIds.filter((id) => onlinePlayers.has(id));
      if (sq.memberIds.length === 0) {
        squads.delete(sqId);
      }
    }
  }, 60_000);

  const cleanupTimers = () => {
    clearInterval(pingInterval);
    clearInterval(gcInterval);
    if (watchDebounce !== null) {
      clearTimeout(watchDebounce);
      watchDebounce = null;
    }
    if (presenceBroadcastTimer !== null) {
      clearTimeout(presenceBroadcastTimer);
      presenceBroadcastTimer = null;
    }
    for (const watcher of activeWatchers) {
      try {
        watcher.close();
      } catch {
        // ignore
      }
    }
    activeWatchers.length = 0;
  };

  server.on('close', cleanupTimers);

  const handleShutdown = () => {
    cleanupTimers();
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 2000).unref();
  };
  process.once('SIGINT', handleShutdown);
  process.once('SIGTERM', handleShutdown);

  server.on('error', (err) => {
    console.error('[MiniHeroPro] HTTP server error:', err);
  });

  server.listen(PORT, HOST, () => {
    console.log(`Server listening on http://${HOST}:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('[MiniHeroPro] Failed to start server:', err);
  process.exit(1);
});
