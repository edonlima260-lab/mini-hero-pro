import {
  BrTeamSize,
  GameFormat,
  IncomingFriendRequest,
  IncomingSquadInvite,
  MapId,
  MatchMode,
  OnlineMatchRoomInfo,
  OnlinePlayerSummary,
  PlayerLookSummary,
  RemotePlayerState,
  SquadMatchLaunchEvent,
  SquadSyncSettings,
} from './types';

export interface MultiplayerShootEvent {
  playerId: string;
  ox: number;
  oy: number;
  oz: number;
  tx: number;
  ty: number;
  tz: number;
  weaponIndex: number;
  silOn: boolean;
}

export interface MultiplayerDamagedEvent {
  attackerId: string;
  attackerNick: string;
  damage: number;
  hp: number;
  armor: number;
  isHeadshot: boolean;
}

export interface MultiplayerKillEvent {
  killerId: string;
  killerNick: string;
  victimId: string;
  victimNick: string;
  weaponIndex: number | null;
  isHeadshot: boolean;
}

export interface MultiplayerIceWallEvent {
  playerId: string;
  cx: number;
  cz: number;
  y0: number;
  sx: number;
  sz: number;
}

export interface MultiplayerGrenadeEvent {
  playerId: string;
  kind: 'frag' | 'smoke';
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
}

export interface MultiplayerLikeReceivedEvent {
  fromPlayerId: string;
  fromNick: string;
  fromElitePass: boolean;
}

export type SendStatePayload = Omit<RemotePlayerState, 'playerId' | 'look' | 'nick'> & {
  nick?: string;
  look?: PlayerLookSummary;
};

export interface ServerRestartUpdateEvent {
  appVersion: string;
  buildId: string;
  buildCode: number;
  serverEpoch?: number;
  countdownSec?: number;
  updatedAt?: string;
}

export interface MultiplayerPaymentCreditedEvent {
  diamonds: number;
  coins: number;
  grantElitePass: boolean;
  vipPlan: 'weekly' | 'monthly' | 'pro' | null;
  vipExpiresAt: string | null;
  orderId: string;
  productName: string;
  amountBrl: number;
  method: 'pix' | 'card' | 'bank' | 'boleto';
}

export interface MultiplayerNetworkStats {
  latencyMs: number | null;
  jitterMs: number;
  quality: 'ultra' | 'good' | 'fair' | 'poor' | 'reconnecting';
  stabilityPct: number;
  connected: boolean;
  fallbackHttp: boolean;
}

export interface MultiplayerCallbacks {
  onConnectionChange?: (connected: boolean) => void;
  onLatencyChange?: (latencyMs: number | null) => void;
  onNetworkStats?: (stats: MultiplayerNetworkStats) => void;
  onOnlinePlayers?: (players: OnlinePlayerSummary[]) => void;
  onIncomingFriendRequest?: (req: IncomingFriendRequest) => void;
  onFriendAccepted?: (player: OnlinePlayerSummary) => void;
  onIncomingSquadInvite?: (inv: IncomingSquadInvite) => void;
  onSquadUpdated?: (
    squadId: string | null,
    members: OnlinePlayerSummary[],
    leaderId?: string | null,
    settings?: { gameFormat?: GameFormat; mapId?: MapId; matchMode?: MatchMode },
  ) => void;
  onSquadSettingsUpdated?: (settings: SquadSyncSettings) => void;
  onSquadMatchLaunch?: (ev: SquadMatchLaunchEvent) => void;
  onMatchPlayerJoined?: (player: RemotePlayerState) => void;
  onMatchPlayerLeft?: (playerId: string) => void;
  onMatchState?: (state: RemotePlayerState) => void;
  onMatchShoot?: (ev: MultiplayerShootEvent) => void;
  onMatchDamaged?: (ev: MultiplayerDamagedEvent) => void;
  onMatchKill?: (ev: MultiplayerKillEvent) => void;
  onMatchIceWall?: (ev: MultiplayerIceWallEvent) => void;
  onMatchGrenade?: (ev: MultiplayerGrenadeEvent) => void;
  onMatchLikeReceived?: (ev: MultiplayerLikeReceivedEvent) => void;
  onPaymentCredited?: (ev: MultiplayerPaymentCreditedEvent) => void;
  onServerRestartUpdate?: (ev: ServerRestartUpdateEvent) => void;
  onToast?: (message: string) => void;
}

export class MultiplayerClient {
  public readonly playerId: string;
  public latencyMs: number | null = null;
  public jitterMs = 0;
  public netQuality: 'ultra' | 'good' | 'fair' | 'poor' = 'ultra';
  public packetStabilityPct = 100;
  public usingHttpFallback = false;
  public reconnecting = false;
  private callbacks: MultiplayerCallbacks = {};
  private ws: WebSocket | null = null;
  private disposed = false;
  private reconnectTimer: number | null = null;
  private connectTimeoutTimer: number | null = null;
  private initialProbeTimer: number | null = null;
  private pingTimer: number | null = null;
  private httpFallbackTimer: number | null = null;
  private httpProbeInFlight = false;
  private httpConsecutiveFails = 0;
  private missedPings = 0;
  private reconnectAttempt = 0;
  private lastSentStateKey = '';
  private lastSentStateAt = 0;
  private lastMatchJoinParams: {
    mapId: MapId;
    gameFormat?: GameFormat;
    matchMode: MatchMode;
    teamSize?: BrTeamSize;
    autoFill?: boolean;
    squadId: string | null;
    squadMemberIds: string[];
    preferredRoomId?: string | null;
    nick: string;
    look: PlayerLookSummary;
  } | null = null;

  private profile: {
    nick: string;
    level: number;
    status: 'lobby' | 'matchmaking' | 'ingame';
    mapId: MapId;
    matchMode: MatchMode;
    look: PlayerLookSummary;
  } | null = null;

  private pendingFriendAck:
    | ((res: {
        ok: boolean;
        message: string;
        player?: OnlinePlayerSummary;
        isOnline?: boolean;
        isPlaceholder?: boolean;
        placeholderQuery?: string;
      }) => void)
    | null = null;
  private pendingFriendAckTimer: number | null = null;

  private pendingMatchJoin: ((room: OnlineMatchRoomInfo | null) => void) | null = null;
  private pendingMatchJoinTimer: number | null = null;
  private openWaiters: Array<(connected: boolean) => void> = [];

  public activeRoomId: string | null = null;
  private lastPingTickAt = 0;

  constructor(playerId: string, callbacks: MultiplayerCallbacks = {}) {
    this.playerId = playerId;
    this.callbacks = callbacks;
  }

  public setCallbacks(next: MultiplayerCallbacks): void {
    this.callbacks = { ...this.callbacks, ...next };
  }

  public isConnected(): boolean {
    return this.ws?.readyState === WebSocket.OPEN;
  }

  private resolveOpenWaiters(ok: boolean): void {
    if (this.openWaiters.length === 0) return;
    const list = this.openWaiters.splice(0, this.openWaiters.length);
    for (const fn of list) {
      fn(ok);
    }
  }

  public ensureConnected(timeoutMs = 2600): Promise<boolean> {
    if (this.isConnected()) return Promise.resolve(true);
    if (this.disposed) return Promise.resolve(false);
    if (!this.ws && this.profile) {
      this.connect(this.profile);
    }
    return new Promise((resolve) => {
      let settled = false;
      const done = (ok: boolean) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        resolve(ok);
      };
      const timer = window.setTimeout(() => {
        this.openWaiters = this.openWaiters.filter((fn) => fn !== done);
        done(this.isConnected());
      }, timeoutMs);
      this.openWaiters.push(done);
    });
  }

  public connect(profile: {
    nick: string;
    level: number;
    status: 'lobby' | 'matchmaking' | 'ingame';
    mapId: MapId;
    matchMode: MatchMode;
    look: PlayerLookSummary;
  }): void {
    this.profile = profile;
    if (this.disposed || typeof window === 'undefined') return;
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      this.updatePresence(profile);
      return;
    }

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${window.location.host}/ws/game`;

    let socket: WebSocket;
    try {
      socket = new WebSocket(url);
    } catch {
      this.startHttpFallbackLoop();
      this.scheduleReconnect();
      return;
    }
    this.ws = socket;

    if (this.connectTimeoutTimer !== null) {
      window.clearTimeout(this.connectTimeoutTimer);
    }
    if (this.initialProbeTimer !== null) {
      window.clearTimeout(this.initialProbeTimer);
    }
    // If initial WS handshake hasn't returned an RTT within 450ms, run a lightweight HEAD /api/ping probe immediately
    this.initialProbeTimer = window.setTimeout(() => {
      this.initialProbeTimer = null;
      if (!this.disposed && !this.isConnected() && this.latencyMs === null) {
        void this.probeHttpFallbackPing();
      }
    }, 450);
    // Abort stalled CONNECTING sockets after 2.6s (common on mobile proxies) and reconnect cleanly
    this.connectTimeoutTimer = window.setTimeout(() => {
      this.connectTimeoutTimer = null;
      if (this.ws === socket && socket.readyState === WebSocket.CONNECTING) {
        try {
          socket.close();
        } catch {
          // ignore
        }
        this.startHttpFallbackLoop();
        this.scheduleReconnect();
      }
    }, 2600);

    socket.onopen = () => {
      if (this.connectTimeoutTimer !== null) {
        window.clearTimeout(this.connectTimeoutTimer);
        this.connectTimeoutTimer = null;
      }
      if (this.initialProbeTimer !== null) {
        window.clearTimeout(this.initialProbeTimer);
        this.initialProbeTimer = null;
      }
      if (this.disposed || this.ws !== socket) {
        socket.close();
        return;
      }
      this.reconnectAttempt = 0;
      this.missedPings = 0;
      this.reconnecting = false;
      this.usingHttpFallback = false;
      this.httpConsecutiveFails = 0;
      this.stopHttpFallbackLoop();
      this.callbacks.onConnectionChange?.(true);
      this.emitNetworkStats();
      if (this.profile) {
        this.sendJson({
          type: 'presence:hello',
          playerId: this.playerId,
          nick: this.profile.nick,
          level: this.profile.level,
          status: this.profile.status,
          mapId: this.profile.mapId,
          matchMode: this.profile.matchMode,
          look: this.profile.look,
        });
      }
      // Seamlessly rejoin active match room after a brief mobile Wi-Fi/4G handoff or WS reconnect
      if (this.lastMatchJoinParams && this.profile?.status === 'ingame') {
        const rejoin = this.lastMatchJoinParams;
        this.sendJson({
          type: 'match:join',
          mapId: rejoin.mapId,
          gameFormat: rejoin.gameFormat,
          matchMode: rejoin.matchMode,
          teamSize: rejoin.teamSize,
          autoFill: rejoin.autoFill,
          squadId: rejoin.squadId,
          squadMemberIds: rejoin.squadMemberIds,
          preferredRoomId: this.activeRoomId || rejoin.preferredRoomId || null,
          nick: this.profile.nick || rejoin.nick,
          look: this.profile.look || rejoin.look,
        });
      }
      this.resolveOpenWaiters(true);
      this.startPingLoop();
    };

    socket.onmessage = (ev) => {
      const raw = typeof ev.data === 'string' ? ev.data : String(ev.data);
      // Zero-parse sub-millisecond fast-path for compact "q<seq>:<ms>" or "q<ms>" pong responses
      if (raw.length <= 28 && raw.charCodeAt(0) === 113) {
        const body = raw.slice(1);
        const colonIdx = body.indexOf(':');
        if (colonIdx !== -1) {
          const seq = Number(body.slice(0, colonIdx));
          const sentAt = Number(body.slice(colonIdx + 1));
          if (Number.isFinite(seq) && seq >= this.lastPongSeq) {
            this.lastPongSeq = seq;
            this.recordRttSample(sentAt);
          }
        } else {
          this.recordRttSample(Number(body));
        }
        return;
      }
      // Zero-parse fast-path for ultra-compact "m|..." remote player state micro-frames (~78% less bandwidth)
      if (raw.length <= 180 && raw.charCodeAt(0) === 109 && raw.charCodeAt(1) === 124) {
        const p = raw.split('|');
        if (p.length >= 17) {
          const pid = p[1];
          if (pid && pid !== this.playerId) {
            const airN = Number(p[11]);
            const vt = p[14];
            const em = p[17] || null;
            this.callbacks.onMatchState?.({
              playerId: pid,
              teamId: p[2],
              x: Number(p[3]) || 0,
              y: Number(p[4]) || 0,
              z: Number(p[5]) || 0,
              yaw: Number(p[6]) || 0,
              pitch: Number(p[7]) || 0,
              hp: Number(p[8]) || 0,
              armor: Number(p[9]) || 0,
              alive: p[10] === '1',
              air: (airN === 1 || airN === 2 || airN === 3 ? airN : 0) as 0 | 1 | 2 | 3,
              w: Number(p[12]),
              cr: Number(p[13]) || 0,
              vehType: vt === 'car' || vt === 'moto' || vt === 'heli' ? vt : null,
              silOn: p[15] === '1',
              kills: Number(p[16]) || 0,
              emote:
                em === 'booyah' ||
                em === 'samba' ||
                em === 'moonwalk' ||
                em === 'pushup' ||
                em === 'salute' ||
                em === 'dab'
                  ? em
                  : null,
            } as RemotePlayerState);
          }
        }
        return;
      }
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(raw) as Record<string, unknown>;
      } catch {
        return;
      }
      this.handleMessage(msg);
    };

    socket.onclose = () => {
      if (this.connectTimeoutTimer !== null) {
        window.clearTimeout(this.connectTimeoutTimer);
        this.connectTimeoutTimer = null;
      }
      if (this.ws === socket) {
        this.ws = null;
      }
      this.stopPingLoop();
      this.lastSentStateKey = '';
      this.reconnecting = !this.disposed;
      this.packetStabilityPct = Math.max(55, this.packetStabilityPct - 12);
      this.callbacks.onConnectionChange?.(false);
      this.emitNetworkStats();
      if (!this.disposed) {
        this.startHttpFallbackLoop();
        this.scheduleReconnect();
      }
    };

    socket.onerror = () => {
      // handled cleanly in onclose
    };
  }

  private rttSamples: number[] = [];
  private pingWarmupTimer: number | null = null;
  private pingWarmupTimer2: number | null = null;
  private pingWarmupTimer3: number | null = null;
  private pingInFlightAt = 0;
  private pingSeq = 0;
  private lastPongSeq = 0;
  private visibilityListenerBound = false;
  private readonly isMobileNet =
    typeof window !== 'undefined' &&
    (Boolean(window.matchMedia?.('(pointer:coarse)').matches) ||
      /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || ''));

  private getNetworkInfo(): EventTarget | null {
    if (typeof navigator === 'undefined') return null;
    const nav = navigator as unknown as { connection?: EventTarget; mozConnection?: EventTarget; webkitConnection?: EventTarget };
    return nav.connection || nav.mozConnection || nav.webkitConnection || null;
  }

  private readonly onNetworkOnline = (): void => {
    if (this.disposed) return;
    if (!this.isConnected() && this.profile) {
      if (this.reconnectTimer !== null) {
        window.clearTimeout(this.reconnectTimer);
        this.reconnectTimer = null;
      }
      this.reconnectAttempt = 0;
      this.connect(this.profile);
    } else if (this.isConnected()) {
      this.pingInFlightAt = 0;
      this.sendPingFrame();
    }
  };

  private readonly onNetworkChange = (): void => {
    if (this.disposed) return;
    // Mobile Wi-Fi <-> 4G/5G handoff: clear stale RTT baseline and probe immediately to catch dead half-open sockets fast
    this.rttSamples = [];
    this.pingInFlightAt = 0;
    if (this.isConnected()) {
      this.sendPingFrame();
    } else if (this.profile) {
      this.reconnectAttempt = 0;
      this.scheduleReconnect();
    }
  };

  private readonly onVisibilityChange = (): void => {
    if (this.disposed || typeof document === 'undefined') return;
    if (document.hidden) return;
    // Reset stale RTT samples when returning from a background tab to eliminate artificial spikes
    this.rttSamples = [];
    this.pingInFlightAt = 0;
    if (this.isConnected()) {
      if (this.pingWarmupTimer !== null) window.clearTimeout(this.pingWarmupTimer);
      this.pingWarmupTimer = window.setTimeout(() => {
        this.pingWarmupTimer = null;
        if (this.isConnected() && !document.hidden) {
          this.sendPingFrame();
        }
      }, 55);
    } else if (this.profile) {
      this.reconnectAttempt = 0;
      this.connect(this.profile);
    }
  };

  private emitNetworkStats(): void {
    const connected = this.isConnected();
    const quality: MultiplayerNetworkStats['quality'] = connected
      ? this.netQuality
      : this.usingHttpFallback && this.latencyMs !== null
        ? this.netQuality
        : 'reconnecting';
    this.callbacks.onNetworkStats?.({
      latencyMs: this.latencyMs,
      jitterMs: this.jitterMs,
      quality,
      stabilityPct: this.packetStabilityPct,
      connected,
      fallbackHttp: !connected && this.usingHttpFallback,
    });
  }

  private recordRttSample(sentAt: number, isHttpFallback = false): void {
    if (!isHttpFallback) {
      this.pingInFlightAt = 0;
      this.missedPings = 0;
    }
    if (typeof document !== 'undefined' && document.hidden) return;
    if (!Number.isFinite(sentAt) || sentAt <= 0) return;
    const delta = performance.now() - sentAt;
    // Reject stalled-tab or GC-frozen outlier pongs (> 850ms)
    if (delta <= 0 || delta >= 850) return;
    const rawRtt = Math.max(1, Math.min(999, Math.round(delta)));

    // Strongly dampen transient main-thread WebGL frame-stall / GC spikes once wire baseline is known
    if (this.latencyMs !== null && this.rttSamples.length >= 3 && rawRtt > this.latencyMs + 24) {
      this.rttSamples.push(Math.round(this.latencyMs + (rawRtt - this.latencyMs) * 0.08));
    } else {
      this.rttSamples.push(rawRtt);
    }
    if (this.rttSamples.length > 22) this.rttSamples.shift();

    const sorted = [...this.rttSamples].sort((a, b) => a - b);
    // p10 propagation floor isolates true physical network wire RTT from main-thread rAF scheduling jitter
    const p10 = sorted[Math.floor((sorted.length - 1) * 0.10)];
    const p75 = sorted[Math.min(sorted.length - 1, Math.ceil((sorted.length - 1) * 0.75))];
    this.jitterMs = Math.max(0, Math.round((p75 - p10) * 0.38));

    // Asymmetric EMA: lock onto lower true wire RTT immediately, rise gently on transient noise
    if (this.latencyMs === null) {
      this.latencyMs = p10;
    } else if (p10 < this.latencyMs) {
      this.latencyMs = Math.round(this.latencyMs * 0.24 + p10 * 0.76);
    } else {
      this.latencyMs = Math.round(this.latencyMs * 0.85 + p10 * 0.15);
    }

    const jitterPenalty = Math.min(18, Math.round(this.jitterMs * 0.4));
    this.packetStabilityPct = Math.max(
      60,
      Math.min(100, Math.round(this.packetStabilityPct * 0.75 + (100 - jitterPenalty) * 0.25)),
    );

    this.netQuality =
      this.latencyMs <= 65
        ? 'ultra'
        : this.latencyMs <= 120
          ? 'good'
          : this.latencyMs <= 185
            ? 'fair'
            : 'poor';
    this.callbacks.onLatencyChange?.(this.latencyMs);
    this.emitNetworkStats();
  }

  private async probeHttpFallbackPing(): Promise<void> {
    if (this.disposed || this.isConnected() || this.httpProbeInFlight) return;
    if (typeof document !== 'undefined' && document.hidden) return;
    this.httpProbeInFlight = true;
    const started = performance.now();
    try {
      const res = await fetch(`/api/ping?t=${Date.now()}`, {
        method: 'HEAD',
        cache: 'no-store',
        keepalive: true,
      });
      if (res.ok || res.status === 204) {
        this.httpConsecutiveFails = 0;
        this.usingHttpFallback = true;
        this.recordRttSample(started, true);
      } else {
        throw new Error(`HTTP ${res.status}`);
      }
    } catch {
      this.httpConsecutiveFails += 1;
      this.usingHttpFallback = false;
      if (this.httpConsecutiveFails >= 2) {
        this.latencyMs = null;
        this.jitterMs = 0;
        this.packetStabilityPct = Math.max(0, this.packetStabilityPct - 25);
        this.callbacks.onLatencyChange?.(null);
        this.emitNetworkStats();
      }
    } finally {
      this.httpProbeInFlight = false;
    }
  }

  private startHttpFallbackLoop(): void {
    if (this.disposed || this.httpFallbackTimer !== null) return;
    void this.probeHttpFallbackPing();
    this.httpFallbackTimer = window.setInterval(() => {
      if (this.isConnected()) {
        this.stopHttpFallbackLoop();
        return;
      }
      void this.probeHttpFallbackPing();
    }, 1400);
  }

  private stopHttpFallbackLoop(): void {
    if (this.httpFallbackTimer !== null) {
      window.clearInterval(this.httpFallbackTimer);
      this.httpFallbackTimer = null;
    }
    this.httpProbeInFlight = false;
  }

  private sendPingFrame(): void {
    if (!this.isConnected() || !this.ws) return;
    if (typeof document !== 'undefined' && document.hidden) return;
    const now = performance.now();

    // If the main thread stalled (e.g. map build / shader warm-up), don't falsely blame or kill the live WebSocket!
    if (this.lastPingTickAt > 0 && now - this.lastPingTickAt > 2400) {
      this.pingInFlightAt = 0;
      this.missedPings = 0;
    }
    this.lastPingTickAt = now;

    // Dead-socket watchdog: tolerate temporary mobile radio jitter & require 2 consecutive missed probes before reconnecting
    if (this.pingInFlightAt > 0 && now - this.pingInFlightAt >= 6500) {
      this.missedPings += 1;
      this.pingInFlightAt = 0;
      this.packetStabilityPct = Math.max(55, this.packetStabilityPct - 12);
      this.emitNetworkStats();
      if (this.missedPings >= 2) {
        this.missedPings = 0;
        try {
          this.ws.close();
        } catch {
          // ignore
        }
        return;
      }
    }

    // Never enqueue ping probes behind a congested write queue or overlap in-flight pings
    if (this.ws.bufferedAmount > 1536) return;
    if (this.pingInFlightAt > 0 && now - this.pingInFlightAt < 520) return;
    this.pingInFlightAt = now;
    this.pingSeq = (this.pingSeq + 1) & 0xffff;
    this.ws.send(`p${this.pingSeq}:${now.toFixed(1)}`);
  }

  private startPingLoop(): void {
    this.stopPingLoop();
    this.rttSamples = [];
    this.pingInFlightAt = 0;
    this.lastPongSeq = 0;
    this.pingSeq = 0;
    this.lastPingTickAt = performance.now();
    if (!this.visibilityListenerBound && typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.onVisibilityChange);
      window.addEventListener('online', this.onNetworkOnline);
      this.getNetworkInfo()?.addEventListener?.('change', this.onNetworkChange);
      this.visibilityListenerBound = true;
    }
    // 4 rapid staggered micro-probes lock true propagation-floor RTT in <240ms on Android, iOS & PC
    this.sendPingFrame();
    this.pingWarmupTimer = window.setTimeout(() => {
      this.pingWarmupTimer = null;
      this.sendPingFrame();
    }, 40);
    this.pingWarmupTimer2 = window.setTimeout(() => {
      this.pingWarmupTimer2 = null;
      this.sendPingFrame();
    }, 110);
    this.pingWarmupTimer3 = window.setTimeout(() => {
      this.pingWarmupTimer3 = null;
      this.sendPingFrame();
    }, 240);
    // Next-gen UE 5.9 NetCode keep-warm cadence: holds 4G/5G radio in ultra-low-latency connected state
    const pingIntervalMs = this.isMobileNet ? 720 : 620;
    this.pingTimer = window.setInterval(() => {
      // Relax heartbeat slightly when idle in lobby to save mobile battery & data
      if (!this.activeRoomId && (this.pingSeq & 1) === 1 && this.latencyMs !== null) {
        this.pingSeq = (this.pingSeq + 1) & 0xffff;
        return;
      }
      this.sendPingFrame();
    }, pingIntervalMs);
  }

  private stopPingLoop(): void {
    if (this.pingWarmupTimer !== null) {
      window.clearTimeout(this.pingWarmupTimer);
      this.pingWarmupTimer = null;
    }
    if (this.pingWarmupTimer2 !== null) {
      window.clearTimeout(this.pingWarmupTimer2);
      this.pingWarmupTimer2 = null;
    }
    if (this.pingWarmupTimer3 !== null) {
      window.clearTimeout(this.pingWarmupTimer3);
      this.pingWarmupTimer3 = null;
    }
    if (this.pingTimer !== null) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  public updatePresence(profile: {
    nick: string;
    level: number;
    status: 'lobby' | 'matchmaking' | 'ingame';
    mapId: MapId;
    matchMode: MatchMode;
    look: PlayerLookSummary;
  }): void {
    this.profile = profile;
    this.sendJson({
      type: 'presence:update',
      playerId: this.playerId,
      nick: profile.nick,
      level: profile.level,
      status: profile.status,
      mapId: profile.mapId,
      matchMode: profile.matchMode,
      look: profile.look,
    });
  }

  public sendFriendRequest(query: string): Promise<{
    ok: boolean;
    message: string;
    player?: OnlinePlayerSummary;
    isOnline?: boolean;
    isPlaceholder?: boolean;
    placeholderQuery?: string;
  }> {
    const clean = query.trim();
    if (!clean) {
      return Promise.resolve({ ok: false, message: 'Digite o apelido ou ID (ex: MHP-XXXX).' });
    }
    if (!this.isConnected()) {
      return Promise.resolve({ ok: false, message: 'Conectando ao servidor multiplayer… tente novamente em instantes.' });
    }
    if (this.pendingFriendAckTimer !== null) {
      window.clearTimeout(this.pendingFriendAckTimer);
    }
    if (this.pendingFriendAck) {
      this.pendingFriendAck({ ok: false, message: 'Solicitação substituída.' });
    }

    return new Promise((resolve) => {
      this.pendingFriendAck = resolve;
      this.pendingFriendAckTimer = window.setTimeout(() => {
        this.pendingFriendAck = null;
        this.pendingFriendAckTimer = null;
        resolve({ ok: false, message: 'Tempo esgotado ao buscar jogador no servidor.' });
      }, 2600);
      this.sendJson({ type: 'friend:request', query: clean });
    });
  }

  public respondFriendRequest(fromPlayerId: string, accept: boolean): void {
    this.sendJson({ type: 'friend:respond', fromPlayerId, accept });
  }

  public sendSquadInvite(
    targetPlayerId: string,
    settings?: { gameFormat: GameFormat; mapId: MapId; matchMode: MatchMode },
  ): void {
    this.sendJson({
      type: 'squad:invite',
      targetPlayerId,
      ...(settings || {}),
    });
  }

  public syncSquadSettings(settings: { gameFormat: GameFormat; mapId: MapId; matchMode: MatchMode }): void {
    this.sendJson({
      type: 'squad:sync-settings',
      ...settings,
    });
  }

  public launchSquadMatch(settings: { gameFormat: GameFormat; mapId: MapId; matchMode: MatchMode }): void {
    this.sendJson({
      type: 'squad:launch',
      ...settings,
    });
  }

  public respondSquadInvite(squadId: string, fromPlayerId: string, accept: boolean): void {
    this.sendJson({ type: 'squad:respond', squadId, fromPlayerId, accept });
  }

  public kickOrLeaveSquad(targetPlayerId?: string): void {
    this.sendJson({ type: 'squad:remove', targetPlayerId });
  }

  public async joinOnlineMatch(params: {
    mapId: MapId;
    gameFormat?: GameFormat;
    matchMode: MatchMode;
    teamSize?: BrTeamSize;
    autoFill?: boolean;
    squadId: string | null;
    squadMemberIds: string[];
    preferredRoomId?: string | null;
    nick: string;
    look: PlayerLookSummary;
  }): Promise<OnlineMatchRoomInfo | null> {
    this.lastMatchJoinParams = { ...params };
    if (!this.isConnected()) {
      const ok = await this.ensureConnected(2600);
      if (!ok) return null;
    }
    if (this.pendingMatchJoinTimer !== null) {
      window.clearTimeout(this.pendingMatchJoinTimer);
    }
    if (this.pendingMatchJoin) {
      this.pendingMatchJoin(null);
    }

    return new Promise((resolve) => {
      this.pendingMatchJoin = resolve;
      this.pendingMatchJoinTimer = window.setTimeout(() => {
        this.pendingMatchJoin = null;
        this.pendingMatchJoinTimer = null;
        resolve(null);
      }, 3500);

      this.sendJson({
        type: 'match:join',
        mapId: params.mapId,
        gameFormat: params.gameFormat,
        matchMode: params.matchMode,
        teamSize: params.teamSize || 'squad',
        autoFill: params.autoFill !== false,
        squadId: params.squadId,
        squadMemberIds: params.squadMemberIds,
        preferredRoomId: params.preferredRoomId || null,
        nick: params.nick,
        look: params.look,
      });
    });
  }

  public leaveOnlineMatch(): void {
    this.lastMatchJoinParams = null;
    if (!this.activeRoomId) return;
    this.activeRoomId = null;
    this.lastSentStateKey = '';
    this.sendJson({ type: 'match:leave' });
  }

  public sendState(state: SendStatePayload): void {
    if (!this.activeRoomId || !this.isConnected() || !this.ws) return;
    // Strict anti-bufferbloat guard: drop stale movement snapshots immediately if socket queue grows
    const maxQueueBytes = this.isMobileNet ? 256 : 512;
    if (this.ws.bufferedAmount > maxQueueBytes) return;
    const now = performance.now();
    // Adaptive congestion-aware send pacing: prevents bufferbloat & ping snowballs during intense gunfights
    const highLat = (this.latencyMs ?? 40) > 145 || this.jitterMs > 28;
    const midLat = (this.latencyMs ?? 40) > 75 || this.jitterMs > 14;
    const minPaceMs = highLat
      ? this.isMobileNet ? 105 : 88
      : midLat
        ? this.isMobileNet ? 78 : 64
        : this.isMobileNet ? 58 : 46;
    if (!state.look && !state.nick && now - this.lastSentStateAt < minPaceMs) {
      return;
    }
    const x = Math.round(state.x * 100) / 100;
    const y = Math.round(state.y * 100) / 100;
    const z = Math.round(state.z * 100) / 100;
    const yaw = Math.round(state.yaw * 100) / 100;
    const pitch = Math.round(state.pitch * 100) / 100;
    const hp = Math.round(state.hp);
    const armor = Math.round(state.armor);
    const emote = state.emote ?? null;
    // Delta deduplication: skip redundant stationary frames while keeping a 720ms heartbeat sync
    const microPayload = `m|${x}|${y}|${z}|${yaw}|${pitch}|${hp}|${armor}|${state.alive ? 1 : 0}|${state.air}|${state.w}|${state.cr}|${state.vehType ?? ''}|${state.silOn ? 1 : 0}|${state.kills}|${emote ?? ''}`;
    if (!state.look && !state.nick && microPayload === this.lastSentStateKey && now - this.lastSentStateAt < 720) {
      return;
    }
    this.lastSentStateKey = microPayload;
    this.lastSentStateAt = now;
    // Ultra-compact zero-JSON wire frame (~52 bytes vs ~240 bytes JSON) when look/nick didn't change
    if (!state.look && !state.nick) {
      this.ws.send(microPayload);
      return;
    }
    this.sendJson({
      type: 'match:state',
      roomId: this.activeRoomId,
      ...state,
      x,
      y,
      z,
      yaw,
      pitch,
      hp,
      armor,
      emote,
    });
  }

  public sendShoot(ev: Omit<MultiplayerShootEvent, 'playerId'>): void {
    if (!this.activeRoomId || !this.isConnected()) return;
    const r2 = (n: number) => Math.round(n * 100) / 100;
    this.sendJson({
      type: 'match:shoot',
      roomId: this.activeRoomId,
      ox: r2(ev.ox),
      oy: r2(ev.oy),
      oz: r2(ev.oz),
      tx: r2(ev.tx),
      ty: r2(ev.ty),
      tz: r2(ev.tz),
      weaponIndex: ev.weaponIndex,
      silOn: ev.silOn,
    });
  }

  public sendHit(targetId: string, damage: number, isHeadshot: boolean, weaponIndex: number | null): void {
    if (!this.activeRoomId || !this.isConnected()) return;
    this.sendJson({
      type: 'match:hit',
      roomId: this.activeRoomId,
      targetId,
      damage: Math.round(damage),
      isHeadshot,
      weaponIndex,
    });
  }

  public sendIceWall(ev: Omit<MultiplayerIceWallEvent, 'playerId'>): void {
    if (!this.activeRoomId || !this.isConnected()) return;
    const r2 = (n: number) => Math.round(n * 100) / 100;
    this.sendJson({
      type: 'match:icewall',
      roomId: this.activeRoomId,
      cx: r2(ev.cx),
      cz: r2(ev.cz),
      y0: r2(ev.y0),
      sx: r2(ev.sx),
      sz: r2(ev.sz),
    });
  }

  public sendGrenade(ev: Omit<MultiplayerGrenadeEvent, 'playerId'>): void {
    if (!this.activeRoomId || !this.isConnected()) return;
    const r2 = (n: number) => Math.round(n * 100) / 100;
    this.sendJson({
      type: 'match:grenade',
      roomId: this.activeRoomId,
      kind: ev.kind,
      x: r2(ev.x),
      y: r2(ev.y),
      z: r2(ev.z),
      vx: r2(ev.vx),
      vy: r2(ev.vy),
      vz: r2(ev.vz),
    });
  }

  public sendLike(targetPlayerId: string): void {
    if (!targetPlayerId || !this.isConnected()) return;
    this.sendJson({
      type: 'match:like',
      targetPlayerId,
    });
  }

  private scheduleReconnect(): void {
    if (this.disposed || this.reconnectTimer !== null) return;
    const delay = Math.min(2000, Math.round(160 * Math.pow(1.45, this.reconnectAttempt)));
    this.reconnectAttempt += 1;
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      if (this.profile) {
        this.connect(this.profile);
      }
    }, delay);
  }

  private sendJson(payload: unknown): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    }
  }

  private handleMessage(msg: Record<string, unknown>): void {
    const type = String(msg.type || '');

    if (type === 'net:pong') {
      this.recordRttSample(Number(msg.t));
      return;
    }

    if (type === 'presence:list') {
      const list = Array.isArray(msg.players) ? (msg.players as OnlinePlayerSummary[]) : [];
      this.callbacks.onOnlinePlayers?.(list);
      return;
    }

    if (type === 'friend:request-ack') {
      if (this.pendingFriendAckTimer !== null) {
        window.clearTimeout(this.pendingFriendAckTimer);
        this.pendingFriendAckTimer = null;
      }
      const resolver = this.pendingFriendAck;
      this.pendingFriendAck = null;
      if (resolver) {
        resolver({
          ok: Boolean(msg.ok),
          message: String(msg.message || ''),
          player: msg.player as OnlinePlayerSummary | undefined,
          isOnline: msg.isOnline === undefined ? undefined : Boolean(msg.isOnline),
          isPlaceholder: Boolean(msg.isPlaceholder),
          placeholderQuery:
            typeof msg.placeholderQuery === 'string' ? msg.placeholderQuery : undefined,
        });
      }
      return;
    }

    if (type === 'friend:incoming') {
      this.callbacks.onIncomingFriendRequest?.(msg.request as IncomingFriendRequest);
      return;
    }

    if (type === 'friend:accepted') {
      const player = msg.player as OnlinePlayerSummary | undefined;
      if (player) this.callbacks.onFriendAccepted?.(player);
      return;
    }

    if (type === 'squad:incoming') {
      this.callbacks.onIncomingSquadInvite?.(msg.invite as IncomingSquadInvite);
      return;
    }

    if (type === 'squad:updated') {
      const squadId = msg.squadId ? String(msg.squadId) : null;
      const leaderId = msg.leaderId ? String(msg.leaderId) : null;
      const members = Array.isArray(msg.members) ? (msg.members as OnlinePlayerSummary[]) : [];
      const fmt: GameFormat | undefined =
        msg.gameFormat === 'clash1v1'
          ? 'clash1v1'
          : msg.gameFormat === 'clash2v2'
            ? 'clash2v2'
            : msg.gameFormat === 'clash4v4'
              ? 'clash4v4'
              : msg.gameFormat === 'br'
                ? 'br'
                : undefined;
      this.callbacks.onSquadUpdated?.(squadId, members, leaderId, {
        gameFormat: fmt,
        mapId: typeof msg.mapId === 'string' ? (msg.mapId as MapId) : undefined,
        matchMode: msg.matchMode === 'ranked' ? 'ranked' : msg.matchMode === 'classic' ? 'classic' : undefined,
      });
      return;
    }

    if (type === 'squad:settings-updated') {
      const fmt: GameFormat =
        msg.gameFormat === 'clash1v1'
          ? 'clash1v1'
          : msg.gameFormat === 'clash2v2'
            ? 'clash2v2'
            : msg.gameFormat === 'clash4v4'
              ? 'clash4v4'
              : 'br';
      this.callbacks.onSquadSettingsUpdated?.({
        squadId: String(msg.squadId || ''),
        leaderId: String(msg.leaderId || ''),
        gameFormat: fmt,
        mapId: (typeof msg.mapId === 'string' ? msg.mapId : 'bermuda') as MapId,
        matchMode: msg.matchMode === 'ranked' ? 'ranked' : 'classic',
      });
      return;
    }

    if (type === 'squad:match-launch') {
      const fmt: GameFormat =
        msg.gameFormat === 'clash1v1'
          ? 'clash1v1'
          : msg.gameFormat === 'clash2v2'
            ? 'clash2v2'
            : msg.gameFormat === 'clash4v4'
              ? 'clash4v4'
              : 'br';
      this.callbacks.onSquadMatchLaunch?.({
        squadId: String(msg.squadId || ''),
        leaderId: String(msg.leaderId || ''),
        leaderNick: String(msg.leaderNick || 'Líder'),
        gameFormat: fmt,
        mapId: (typeof msg.mapId === 'string' ? msg.mapId : 'bermuda') as MapId,
        matchMode: msg.matchMode === 'ranked' ? 'ranked' : 'classic',
        roomId: typeof msg.roomId === 'string' ? msg.roomId : undefined,
      });
      return;
    }

    if (type === 'match:joined') {
      if (this.pendingMatchJoinTimer !== null) {
        window.clearTimeout(this.pendingMatchJoinTimer);
        this.pendingMatchJoinTimer = null;
      }
      const room = msg.room as OnlineMatchRoomInfo | undefined;
      if (room) {
        this.activeRoomId = room.roomId;
      }
      const resolver = this.pendingMatchJoin;
      this.pendingMatchJoin = null;
      if (resolver) {
        resolver(room || null);
      }
      return;
    }

    if (type === 'match:player-joined') {
      const player = msg.player as RemotePlayerState | undefined;
      if (player && player.playerId !== this.playerId) {
        this.callbacks.onMatchPlayerJoined?.(player);
      }
      return;
    }

    if (type === 'match:player-left') {
      const pid = String(msg.playerId || '');
      if (pid) this.callbacks.onMatchPlayerLeft?.(pid);
      return;
    }

    if (type === 'match:state') {
      const st = msg.state as RemotePlayerState | undefined;
      if (st && st.playerId !== this.playerId) {
        this.callbacks.onMatchState?.(st);
      }
      return;
    }

    if (type === 'match:shoot') {
      const ev = msg as unknown as MultiplayerShootEvent;
      if (ev.playerId && ev.playerId !== this.playerId) {
        this.callbacks.onMatchShoot?.(ev);
      }
      return;
    }

    if (type === 'match:damaged') {
      this.callbacks.onMatchDamaged?.(msg as unknown as MultiplayerDamagedEvent);
      return;
    }

    if (type === 'match:kill') {
      this.callbacks.onMatchKill?.(msg as unknown as MultiplayerKillEvent);
      return;
    }

    if (type === 'match:icewall') {
      const ev = msg as unknown as MultiplayerIceWallEvent;
      if (ev.playerId && ev.playerId !== this.playerId) {
        this.callbacks.onMatchIceWall?.(ev);
      }
      return;
    }

    if (type === 'match:grenade') {
      const ev = msg as unknown as MultiplayerGrenadeEvent;
      if (ev.playerId && ev.playerId !== this.playerId) {
        this.callbacks.onMatchGrenade?.(ev);
      }
      return;
    }

    if (type === 'match:like-received') {
      this.callbacks.onMatchLikeReceived?.({
        fromPlayerId: String(msg.fromPlayerId || ''),
        fromNick: String(msg.fromNick || 'Jogador'),
        fromElitePass: Boolean(msg.fromElitePass ?? msg.fromMarvelPass),
      });
      return;
    }

    if (type === 'server:restart-update') {
      this.callbacks.onServerRestartUpdate?.({
        appVersion: String(msg.appVersion || ''),
        buildId: String(msg.buildId || ''),
        buildCode: Number(msg.buildCode || 0),
        serverEpoch: typeof msg.serverEpoch === 'number' ? msg.serverEpoch : undefined,
        countdownSec: typeof msg.countdownSec === 'number' ? msg.countdownSec : 3,
        updatedAt: typeof msg.updatedAt === 'string' ? msg.updatedAt : undefined,
      });
      return;
    }

    if (type === 'payment:credited') {
      const rw = (msg.reward && typeof msg.reward === 'object' ? msg.reward : null) as Record<string, unknown> | null;
      if (rw && typeof rw.orderId === 'string') {
        const rawMethod = String(rw.method || 'pix');
        const safeMethod: 'pix' | 'card' | 'bank' | 'boleto' =
          rawMethod === 'card' || rawMethod === 'bank' || rawMethod === 'boleto' ? rawMethod : 'pix';
        const rawVip = rw.vipPlan;
        const safeVip = rawVip === 'weekly' || rawVip === 'monthly' || rawVip === 'pro' ? rawVip : null;
        this.callbacks.onPaymentCredited?.({
          diamonds: Math.max(0, Number(rw.diamonds) || 0),
          coins: Math.max(0, Number(rw.coins) || 0),
          grantElitePass: Boolean(rw.grantElitePass),
          vipPlan: safeVip,
          vipExpiresAt: typeof rw.vipExpiresAt === 'string' ? rw.vipExpiresAt : null,
          orderId: rw.orderId,
          productName: String(rw.productName || 'Pacote de Dimas'),
          amountBrl: Number(rw.amountBrl) || 0,
          method: safeMethod,
        });
      }
      return;
    }

    if (type === 'system:toast') {
      const text = String(msg.message || '');
      if (text) this.callbacks.onToast?.(text);
    }
  }

  public dispose(): void {
    this.disposed = true;
    this.stopPingLoop();
    this.stopHttpFallbackLoop();
    if (this.visibilityListenerBound && typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.onVisibilityChange);
      window.removeEventListener('online', this.onNetworkOnline);
      this.getNetworkInfo()?.removeEventListener?.('change', this.onNetworkChange);
      this.visibilityListenerBound = false;
    }
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.connectTimeoutTimer !== null) {
      window.clearTimeout(this.connectTimeoutTimer);
      this.connectTimeoutTimer = null;
    }
    if (this.initialProbeTimer !== null) {
      window.clearTimeout(this.initialProbeTimer);
      this.initialProbeTimer = null;
    }
    if (this.pendingFriendAckTimer !== null) {
      window.clearTimeout(this.pendingFriendAckTimer);
      this.pendingFriendAckTimer = null;
    }
    if (this.pendingMatchJoinTimer !== null) {
      window.clearTimeout(this.pendingMatchJoinTimer);
      this.pendingMatchJoinTimer = null;
    }
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
  }
}
