import { VoiceChannelMode, VoicePeerHud, VoiceStateHud } from './types';

export const PROXIMITY_FULL_M = 10;
export const PROXIMITY_MAX_M = 65;

const RELAY_SAMPLE_RATE = 12000;
const RELAY_CHUNK_SAMPLES = 960; // 80ms frames at 12kHz (~12 KB/s u-law)

interface RemotePeerState {
  peerId: string;
  nick: string;
  teamId: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  speaking: boolean;
  micEnabled: boolean;
  distanceM: number;
  gainPct: number;
  pc: RTCPeerConnection | null;
  pendingIce: RTCIceCandidateInit[];
  remoteStream: MediaStream | null;
  audioEl: HTMLAudioElement | null;
  relayGain: GainNode | null;
  relayPanner: StereoPannerNode | null;
  relayNextTime: number;
  lastRelayAt: number;
  webrtcConnected: boolean;
  joinedAt: number;
}

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
    { urls: 'stun:stun.cloudflare.com:3478' },
  ],
  iceCandidatePoolSize: 4,
};

// Fast G.711 u-law 8-bit codec for ultra-low-bandwidth WebSocket voice relay fallback (works behind ANY 4G/5G NAT)
const MULAW_BIAS = 0x84;
const MULAW_CLIP = 32635;

function linearToMulaw(sample: number): number {
  let s = Math.max(-1, Math.min(1, sample)) * 32767;
  const sign = s < 0 ? 0x80 : 0;
  if (s < 0) s = -s;
  if (s > MULAW_CLIP) s = MULAW_CLIP;
  s += MULAW_BIAS;
  let exponent = 7;
  for (let expMask = 0x4000; (s & expMask) === 0 && exponent > 0; exponent--, expMask >>= 1) {
    // find highest bit
  }
  const mantissa = (s >> (exponent + 3)) & 0x0f;
  return ~(sign | (exponent << 4) | mantissa) & 0xff;
}

const MULAW_DECODE_LUT = new Float32Array(256);
for (let i = 0; i < 256; i++) {
  const mu = ~i & 0xff;
  const sign = mu & 0x80;
  const exponent = (mu >> 4) & 0x07;
  const mantissa = mu & 0x0f;
  let t = ((mantissa << 3) + MULAW_BIAS) << exponent;
  t -= MULAW_BIAS;
  MULAW_DECODE_LUT[i] = (sign ? -t : t) / 32768;
}

function bytesToBase64(bytes: Uint8Array, len: number): string {
  let bin = '';
  for (let i = 0; i < len; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

export class ProximityVoiceManager {
  private ws: WebSocket | null = null;
  private reconnectTimer: number | null = null;
  private reconnectAttempt = 0;
  private active = false;
  private inLobbyMode = false;

  private roomId = 'lobby-global-br';
  private localPeerId = `p_${Math.random().toString(36).slice(2, 10)}`;
  private localNick = 'Jogador';
  private localTeamId = 'solo';

  private audioCtx: AudioContext | null = null;
  private localStream: MediaStream | null = null;
  private micSource: MediaStreamAudioSourceNode | null = null;
  private micAnalyser: AnalyserNode | null = null;
  private relayProcessor: ScriptProcessorNode | null = null;
  private relaySilentGain: GainNode | null = null;
  private relayRing = new Uint8Array(RELAY_CHUNK_SAMPLES * 2);
  private relayRingLen = 0;
  private relayResampleFrac = 0;
  private vadData = new Uint8Array(256);
  private micRequestInFlight: Promise<boolean> | null = null;

  private micMode: 'open' | 'ptt' | 'off' = 'off';
  private voiceChannel: VoiceChannelMode = 'all';
  private pttActive = false;
  private micLevel = 0;
  private speaking = false;
  private relayActive = false;
  private micPermission: 'prompt' | 'granted' | 'denied' | 'unsupported' =
    typeof navigator !== 'undefined' && typeof navigator.mediaDevices?.getUserMedia === 'function'
      ? 'prompt'
      : 'unsupported';

  private peers = new Map<string, RemotePeerState>();
  private mutedIds = new Set<string>();
  private listeners = new Set<(hud: VoiceStateHud) => void>();
  private lobbyTickTimer: number | null = null;
  private gestureUnlockBound = false;

  private lastPosSentAt = 0;
  private lastSentX = 0;
  private lastSentY = 0;
  private lastSentZ = 0;
  private lastSentYaw = 0;
  private lastSentSpeaking = false;
  private lastSentMicEnabled = false;
  private lastListenerX = 0;
  private lastListenerY = 0;
  private lastListenerZ = 0;
  private lastListenerYaw = 0;

  private readonly onUserGestureUnlock = (): void => {
    this.unlockAllAudioOutputs();
  };

  constructor() {
    if (typeof window !== 'undefined') {
      this.bindGestureUnlock();
    }
  }

  private bindGestureUnlock(): void {
    if (this.gestureUnlockBound || typeof window === 'undefined') return;
    this.gestureUnlockBound = true;
    window.addEventListener('pointerdown', this.onUserGestureUnlock, { passive: true });
    window.addEventListener('touchstart', this.onUserGestureUnlock, { passive: true });
    window.addEventListener('keydown', this.onUserGestureUnlock, { passive: true });
  }

  private unlockAllAudioOutputs(): void {
    if (this.audioCtx && this.audioCtx.state === 'suspended') {
      void this.audioCtx.resume().catch(() => {});
    }
    this.peers.forEach((peer) => {
      if (peer.audioEl && peer.audioEl.paused && peer.remoteStream) {
        void peer.audioEl.play().catch(() => {});
      }
    });
  }

  private ensureAudioContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    try {
      const Ctx =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!this.audioCtx) {
        this.audioCtx = new Ctx();
      }
      if (this.audioCtx.state === 'suspended') {
        void this.audioCtx.resume().catch(() => {});
      }
      return this.audioCtx;
    } catch {
      return null;
    }
  }

  public subscribe(cb: (hud: VoiceStateHud) => void): () => void {
    this.listeners.add(cb);
    cb(this.getHudSnapshot());
    return () => {
      this.listeners.delete(cb);
    };
  }

  private emitHud(): void {
    if (this.listeners.size === 0) return;
    const snap = this.getHudSnapshot();
    this.listeners.forEach((cb) => cb(snap));
  }

  public isTransmitActive(): boolean {
    if (this.micMode === 'off') return false;
    if (this.micMode === 'ptt') return this.pttActive;
    return true;
  }

  public joinLobby(roomId: string, nick: string, teamId: string): void {
    const targetRoom = roomId || 'lobby-global-br';
    const targetNick = nick || 'Jogador';
    const targetTeam = teamId || 'solo';

    // Avoid tearing down active socket/mic if already in the exact same lobby room
    if (this.active && this.inLobbyMode && this.roomId === targetRoom) {
      this.localNick = targetNick;
      this.localTeamId = targetTeam;
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.sendSignal({
          type: 'voice:update',
          x: 0,
          y: 0,
          z: 0,
          yaw: 0,
          speaking: this.speaking,
          micEnabled: this.isTransmitActive(),
          teamId: this.localTeamId,
        });
      }
      this.emitHud();
      return;
    }

    this.switchRoom(targetRoom, targetNick, targetTeam, true, 0, 0, 0, 0);
  }

  public joinMatch(roomId: string, nick: string, teamId: string, x: number, y: number, z: number, yaw: number): void {
    const targetRoom = roomId || 'sala-global-a_ilha-br-1';
    this.switchRoom(targetRoom, nick || 'Jogador', teamId || 'solo', false, x, y, z, yaw);
  }

  private switchRoom(
    roomId: string,
    nick: string,
    teamId: string,
    lobbyMode: boolean,
    x: number,
    y: number,
    z: number,
    yaw: number,
  ): void {
    // Tear down peers & previous socket, but KEEP localStream & micMode seamlessly across Lobby <-> Match!
    this.teardownConnectionOnly();

    this.active = true;
    this.inLobbyMode = lobbyMode;
    this.roomId = roomId;
    this.localNick = nick;
    this.localTeamId = teamId;
    this.lastListenerX = x;
    this.lastListenerY = y;
    this.lastListenerZ = z;
    this.lastListenerYaw = yaw;
    this.pttActive = false;
    this.reconnectAttempt = 0;

    if (lobbyMode && this.voiceChannel === 'proximity') {
      this.voiceChannel = 'all';
    }

    this.ensureAudioContext();
    this.connectSocket();
    if (this.micMode === 'open') {
      void this.ensureMicrophone();
    }
    this.startLobbyTickerIfNeeded();
    this.emitHud();
  }

  private startLobbyTickerIfNeeded(): void {
    if (this.lobbyTickTimer !== null) {
      window.clearInterval(this.lobbyTickTimer);
      this.lobbyTickTimer = null;
    }
    if (!this.inLobbyMode || typeof window === 'undefined') return;
    this.lobbyTickTimer = window.setInterval(() => {
      if (!this.active || !this.inLobbyMode) return;
      this.updateProximity(0, 0, 0, 0, performance.now());
      this.emitHud();
    }, 180);
  }

  private teardownConnectionOnly(): void {
    if (this.lobbyTickTimer !== null) {
      window.clearInterval(this.lobbyTickTimer);
      this.lobbyTickTimer = null;
    }
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      try {
        if (this.ws.readyState === WebSocket.OPEN) {
          this.ws.send(JSON.stringify({ type: 'voice:leave' }));
        }
        this.ws.onopen = null;
        this.ws.onmessage = null;
        this.ws.onclose = null;
        this.ws.onerror = null;
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
    this.peers.forEach((p) => this.disposePeer(p));
    this.peers.clear();
    this.relayActive = false;
  }

  public leaveMatch(): void {
    this.active = false;
    this.inLobbyMode = false;
    this.pttActive = false;
    this.speaking = false;
    this.micLevel = 0;
    this.teardownConnectionOnly();
    this.emitHud();
  }

  public dispose(): void {
    this.leaveMatch();
    if (typeof window !== 'undefined' && this.gestureUnlockBound) {
      window.removeEventListener('pointerdown', this.onUserGestureUnlock);
      window.removeEventListener('touchstart', this.onUserGestureUnlock);
      window.removeEventListener('keydown', this.onUserGestureUnlock);
      this.gestureUnlockBound = false;
    }
    this.stopMicrophone();
    if (this.audioCtx) {
      try {
        void this.audioCtx.close();
      } catch {
        // ignore
      }
      this.audioCtx = null;
    }
  }

  public setMicMode(mode: 'open' | 'ptt' | 'off'): void {
    this.micMode = mode;
    if (mode !== 'ptt') {
      this.pttActive = false;
    }
    this.ensureAudioContext();
    this.unlockAllAudioOutputs();
    if (mode !== 'off') {
      void this.ensureMicrophone().then((ok) => {
        if (ok) {
          this.applyLocalTrackEnabled();
          this.renegotiatePeersWithMic();
        }
        this.emitHud();
      });
    } else {
      this.speaking = false;
      this.micLevel = 0;
      this.applyLocalTrackEnabled();
    }
    this.emitHud();
  }

  public toggleMic(): void {
    if (this.micMode === 'off') {
      this.setMicMode('open');
    } else {
      this.setMicMode('off');
    }
  }

  public cycleMicMode(): void {
    if (this.micMode === 'off') {
      this.setMicMode('open');
    } else if (this.micMode === 'open') {
      this.setMicMode('ptt');
    } else {
      this.setMicMode('off');
    }
  }

  public setVoiceChannel(channel: VoiceChannelMode): void {
    this.voiceChannel = channel;
    this.updateAllPeerSpatialAudio();
    this.emitHud();
  }

  public toggleVoiceChannel(): void {
    if (this.inLobbyMode) {
      this.voiceChannel = this.voiceChannel === 'all' ? 'squad' : 'all';
    } else if (this.voiceChannel === 'all') {
      this.voiceChannel = 'squad';
    } else if (this.voiceChannel === 'squad') {
      this.voiceChannel = 'proximity';
    } else {
      this.voiceChannel = 'all';
    }
    this.updateAllPeerSpatialAudio();
    this.emitHud();
  }

  public setPushToTalk(active: boolean): void {
    if (!this.active) return;
    this.ensureAudioContext();
    this.unlockAllAudioOutputs();
    if (active && this.micMode === 'off') {
      this.micMode = 'ptt';
    }
    this.pttActive = active;
    if (active) {
      void this.ensureMicrophone().then((ok) => {
        if (ok) {
          this.applyLocalTrackEnabled();
          this.renegotiatePeersWithMic();
        }
        this.emitHud();
      });
    } else {
      this.applyLocalTrackEnabled();
    }
    this.emitHud();
  }

  public toggleMutePeer(peerId: string): boolean {
    if (this.mutedIds.has(peerId)) {
      this.mutedIds.delete(peerId);
    } else {
      this.mutedIds.add(peerId);
    }
    this.updateAllPeerSpatialAudio();
    this.emitHud();
    return this.mutedIds.has(peerId);
  }

  public isPeerMuted(peerIdOrNick: string): boolean {
    if (this.mutedIds.has(peerIdOrNick)) return true;
    for (const p of this.peers.values()) {
      if (p.nick === peerIdOrNick && this.mutedIds.has(p.peerId)) return true;
    }
    return false;
  }

  public isPeerSpeaking(peerIdOrNick: string): boolean {
    const direct = this.peers.get(peerIdOrNick);
    if (direct) return direct.speaking && !this.mutedIds.has(direct.peerId);
    for (const p of this.peers.values()) {
      if (p.nick === peerIdOrNick) return p.speaking && !this.mutedIds.has(p.peerId);
    }
    return false;
  }

  public async ensureMicrophone(): Promise<boolean> {
    if (this.localStream) {
      this.micPermission = 'granted';
      this.applyLocalTrackEnabled();
      return true;
    }
    if (this.micRequestInFlight) {
      return this.micRequestInFlight;
    }
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      this.micPermission = 'unsupported';
      return false;
    }

    this.micRequestInFlight = (async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
            channelCount: 1,
          },
          video: false,
        });
        this.localStream = stream;
        this.micPermission = 'granted';
        this.setupMicAnalyserAndRelay(stream);
        this.applyLocalTrackEnabled();
        this.renegotiatePeersWithMic();
        this.emitHud();
        return true;
      } catch {
        this.micPermission = 'denied';
        if (this.micMode === 'open') {
          this.micMode = 'off';
        }
        this.emitHud();
        return false;
      } finally {
        this.micRequestInFlight = null;
      }
    })();

    return this.micRequestInFlight;
  }

  private setupMicAnalyserAndRelay(stream: MediaStream): void {
    const ctx = this.ensureAudioContext();
    if (!ctx) return;
    try {
      this.micSource?.disconnect();
      this.micAnalyser?.disconnect();
      this.relayProcessor?.disconnect();
      this.relaySilentGain?.disconnect();

      this.micSource = ctx.createMediaStreamSource(stream);
      this.micAnalyser = ctx.createAnalyser();
      this.micAnalyser.fftSize = 256;
      this.micAnalyser.smoothingTimeConstant = 0.55;
      this.micSource.connect(this.micAnalyser);

      // Universal WebSocket Relay Encoder (12kHz u-law) — only transmits when at least one peer lacks active WebRTC
      const proc = ctx.createScriptProcessor(2048, 1, 1);
      const silent = ctx.createGain();
      silent.gain.value = 0;

      const srcRate = ctx.sampleRate || 48000;
      const step = srcRate / RELAY_SAMPLE_RATE;

      proc.onaudioprocess = (ev) => {
        if (!this.active || !this.isTransmitActive() || !this.ws || this.ws.readyState !== WebSocket.OPEN) {
          this.relayRingLen = 0;
          return;
        }
        // Only send relay audio if at least one peer in the room is NOT receiving direct WebRTC audio
        let needsRelay = false;
        const now = performance.now();
        this.peers.forEach((p) => {
          if (!p.webrtcConnected && now - p.joinedAt > 650) {
            needsRelay = true;
          }
        });
        this.relayActive = needsRelay;
        if (!needsRelay) {
          this.relayRingLen = 0;
          return;
        }
        // Avoid flooding congested sockets
        if (this.ws.bufferedAmount > 14336) return;

        const input = ev.inputBuffer.getChannelData(0);
        // Simple energy check / noise gate so silent background doesn't waste mobile bandwidth
        let peak = 0;
        for (let i = 0; i < input.length; i += 4) {
          const a = Math.abs(input[i]);
          if (a > peak) peak = a;
        }
        if (peak < 0.008 && !this.speaking) {
          return;
        }

        let pos = this.relayResampleFrac;
        while (pos < input.length) {
          const idx = Math.floor(pos);
          const s = input[idx];
          this.relayRing[this.relayRingLen++] = linearToMulaw(s);
          if (this.relayRingLen >= RELAY_CHUNK_SAMPLES) {
            const payload = bytesToBase64(this.relayRing, RELAY_CHUNK_SAMPLES);
            this.sendSignal({
              type: 'voice:audio',
              sr: RELAY_SAMPLE_RATE,
              ch: this.voiceChannel,
              data: payload,
            });
            this.relayRingLen = 0;
          }
          pos += step;
        }
        this.relayResampleFrac = pos - input.length;
      };

      this.micSource.connect(proc);
      proc.connect(silent);
      silent.connect(ctx.destination);

      this.relayProcessor = proc;
      this.relaySilentGain = silent;
    } catch {
      // ignore analyser/relay setup failure on restricted platforms
    }
  }

  private stopMicrophone(): void {
    try {
      this.relayProcessor?.disconnect();
      this.relaySilentGain?.disconnect();
      this.micSource?.disconnect();
      this.micAnalyser?.disconnect();
    } catch {
      // ignore
    }
    this.relayProcessor = null;
    this.relaySilentGain = null;
    this.micSource = null;
    this.micAnalyser = null;
    if (this.localStream) {
      this.localStream.getTracks().forEach((t) => t.stop());
      this.localStream = null;
    }
  }

  private applyLocalTrackEnabled(): void {
    if (!this.localStream) return;
    const enabled = this.active && this.isTransmitActive();
    this.localStream.getAudioTracks().forEach((track) => {
      track.enabled = enabled;
    });
  }

  private connectSocket(): void {
    if (typeof window === 'undefined' || !this.active) return;
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${window.location.host}/ws/voice`;
    try {
      const ws = new WebSocket(url);
      this.ws = ws;

      ws.onopen = () => {
        if (!this.active || this.ws !== ws) return;
        this.reconnectAttempt = 0;
        this.sendSignal({
          type: 'voice:join',
          roomId: this.roomId,
          peerId: this.localPeerId,
          nick: this.localNick,
          teamId: this.localTeamId,
          x: this.lastListenerX,
          y: this.lastListenerY,
          z: this.lastListenerZ,
          yaw: this.lastListenerYaw,
          micEnabled: this.isTransmitActive(),
        });
        this.emitHud();
      };

      ws.onmessage = (ev) => {
        if (!this.active || this.ws !== ws) return;
        try {
          const msg = JSON.parse(String(ev.data)) as Record<string, unknown>;
          void this.handleSignal(msg);
        } catch {
          // ignore malformed messages
        }
      };

      ws.onclose = () => {
        if (this.ws === ws) {
          this.ws = null;
        }
        this.emitHud();
        if (!this.active) return;
        const delay = Math.min(4500, 500 * Math.pow(1.5, this.reconnectAttempt++));
        this.reconnectTimer = window.setTimeout(() => {
          this.reconnectTimer = null;
          if (this.active) this.connectSocket();
        }, delay);
      };

      ws.onerror = () => {
        // handled by onclose
      };
    } catch {
      // ignore
    }
  }

  private sendSignal(payload: Record<string, unknown>): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    try {
      this.ws.send(JSON.stringify(payload));
    } catch {
      // ignore
    }
  }

  private async handleSignal(msg: Record<string, unknown>): Promise<void> {
    const type = String(msg.type || '');

    if (type === 'voice:joined') {
      const peers = Array.isArray(msg.peers) ? (msg.peers as Record<string, unknown>[]) : [];
      for (const raw of peers) {
        const peer = this.upsertPeer(raw);
        if (peer && this.localPeerId < peer.peerId) {
          void this.createOfferForPeer(peer);
        }
      }
      this.updateAllPeerSpatialAudio();
      this.emitHud();
      return;
    }

    if (type === 'voice:peer-joined') {
      const raw = msg.peer as Record<string, unknown> | undefined;
      if (raw) {
        const peer = this.upsertPeer(raw);
        if (peer && this.localPeerId < peer.peerId) {
          void this.createOfferForPeer(peer);
        }
        this.updateAllPeerSpatialAudio();
        this.emitHud();
      }
      return;
    }

    if (type === 'voice:peer-left') {
      const pid = String(msg.peerId || '');
      const existing = this.peers.get(pid);
      if (existing) {
        this.disposePeer(existing);
        this.peers.delete(pid);
        this.emitHud();
      }
      return;
    }

    if (type === 'voice:peer-update') {
      const pid = String(msg.peerId || '');
      const peer = this.peers.get(pid);
      if (!peer) return;
      if (typeof msg.x === 'number') peer.x = msg.x;
      if (typeof msg.y === 'number') peer.y = msg.y;
      if (typeof msg.z === 'number') peer.z = msg.z;
      if (typeof msg.yaw === 'number') peer.yaw = msg.yaw;
      if (typeof msg.speaking === 'boolean') peer.speaking = msg.speaking;
      if (typeof msg.micEnabled === 'boolean') peer.micEnabled = msg.micEnabled;
      if (typeof msg.teamId === 'string') peer.teamId = msg.teamId;
      this.updatePeerSpatialAudio(peer);
      return;
    }

    if (type === 'voice:audio') {
      const from = String(msg.from || '');
      const data = typeof msg.data === 'string' ? msg.data : '';
      const sr = typeof msg.sr === 'number' && msg.sr >= 8000 && msg.sr <= 48000 ? msg.sr : RELAY_SAMPLE_RATE;
      if (!from || !data) return;
      const peer = this.peers.get(from);
      if (!peer) return;
      peer.lastRelayAt = performance.now();
      peer.speaking = true;
      // Avoid echo if WebRTC P2P is already actively connected for this peer
      if (peer.webrtcConnected && peer.remoteStream) return;
      this.playRelayChunk(peer, data, sr);
      return;
    }

    if (type === 'voice:offer') {
      const from = String(msg.from || '');
      const sdp = msg.sdp as RTCSessionDescriptionInit | undefined;
      if (!from || !sdp) return;
      const peer = this.peers.get(from) || this.upsertPeer({ peerId: from, nick: String(msg.nick || 'Jogador') });
      if (!peer) return;
      const pc = this.ensurePeerConnection(peer);
      if (!pc) return;
      try {
        // Polite glare handling
        if (pc.signalingState !== 'stable') {
          await pc.setLocalDescription({ type: 'rollback' }).catch(() => {});
        }
        await pc.setRemoteDescription(new RTCSessionDescription(sdp));
        await this.flushPendingIce(peer);
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        this.sendSignal({
          type: 'voice:answer',
          to: peer.peerId,
          sdp: pc.localDescription,
        });
      } catch {
        // relay fallback handles audio cleanly
      }
      return;
    }

    if (type === 'voice:answer') {
      const from = String(msg.from || '');
      const sdp = msg.sdp as RTCSessionDescriptionInit | undefined;
      const peer = this.peers.get(from);
      if (!peer || !peer.pc || !sdp) return;
      try {
        if (peer.pc.signalingState === 'have-local-offer') {
          await peer.pc.setRemoteDescription(new RTCSessionDescription(sdp));
          await this.flushPendingIce(peer);
        }
      } catch {
        // ignore
      }
      return;
    }

    if (type === 'voice:ice') {
      const from = String(msg.from || '');
      const candidate = msg.candidate as RTCIceCandidateInit | undefined;
      const peer = this.peers.get(from);
      if (!peer || !candidate) return;
      if (peer.pc && peer.pc.remoteDescription) {
        try {
          await peer.pc.addIceCandidate(new RTCIceCandidate(candidate));
        } catch {
          // ignore
        }
      } else {
        peer.pendingIce.push(candidate);
      }
    }
  }

  private playRelayChunk(peer: RemotePeerState, b64: string, sampleRate: number): void {
    const ctx = this.ensureAudioContext();
    if (!ctx || ctx.state !== 'running') return;

    const { gain, pan } = this.computePeerGainAndPan(peer);
    if (gain <= 0.004) return;

    try {
      const bytes = base64ToBytes(b64);
      if (bytes.length === 0) return;

      if (!peer.relayGain) {
        peer.relayGain = ctx.createGain();
        peer.relayGain.gain.value = gain;
        if (typeof ctx.createStereoPanner === 'function') {
          peer.relayPanner = ctx.createStereoPanner();
          peer.relayPanner.pan.value = pan;
          peer.relayGain.connect(peer.relayPanner);
          peer.relayPanner.connect(ctx.destination);
        } else {
          peer.relayGain.connect(ctx.destination);
        }
      } else {
        peer.relayGain.gain.setTargetAtTime(gain, ctx.currentTime, 0.03);
        if (peer.relayPanner) {
          peer.relayPanner.pan.setTargetAtTime(pan, ctx.currentTime, 0.03);
        }
      }

      const buf = ctx.createBuffer(1, bytes.length, sampleRate);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < bytes.length; i++) {
        ch[i] = MULAW_DECODE_LUT[bytes[i]];
      }

      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(peer.relayGain);

      const now = ctx.currentTime;
      const startAt = peer.relayNextTime > now + 0.01 && peer.relayNextTime < now + 0.35
        ? peer.relayNextTime
        : now + 0.025;
      src.start(startAt);
      peer.relayNextTime = startAt + buf.duration;
      this.relayActive = true;
    } catch {
      // ignore decode error
    }
  }

  private upsertPeer(raw: Record<string, unknown>): RemotePeerState | null {
    const peerId = String(raw.peerId || '');
    if (!peerId || peerId === this.localPeerId) return null;
    let peer = this.peers.get(peerId);
    if (!peer) {
      peer = {
        peerId,
        nick: String(raw.nick || 'Jogador'),
        teamId: String(raw.teamId || 'solo'),
        x: Number(raw.x) || 0,
        y: Number(raw.y) || 0,
        z: Number(raw.z) || 0,
        yaw: Number(raw.yaw) || 0,
        speaking: Boolean(raw.speaking),
        micEnabled: Boolean(raw.micEnabled),
        distanceM: 0,
        gainPct: 100,
        pc: null,
        pendingIce: [],
        remoteStream: null,
        audioEl: null,
        relayGain: null,
        relayPanner: null,
        relayNextTime: 0,
        lastRelayAt: 0,
        webrtcConnected: false,
        joinedAt: performance.now(),
      };
      this.peers.set(peerId, peer);
    } else {
      if (raw.nick) peer.nick = String(raw.nick);
      if (raw.teamId) peer.teamId = String(raw.teamId);
    }
    return peer;
  }

  private ensurePeerConnection(peer: RemotePeerState): RTCPeerConnection | null {
    if (peer.pc) return peer.pc;
    if (typeof RTCPeerConnection === 'undefined') return null;

    const pc = new RTCPeerConnection(RTC_CONFIG);
    peer.pc = pc;

    if (this.localStream) {
      this.localStream.getAudioTracks().forEach((track) => {
        pc.addTrack(track, this.localStream!);
      });
    } else {
      try {
        pc.addTransceiver('audio', { direction: 'recvonly' });
      } catch {
        // older browsers
      }
    }

    pc.onicecandidate = (ev) => {
      if (ev.candidate) {
        this.sendSignal({
          type: 'voice:ice',
          to: peer.peerId,
          candidate: ev.candidate.toJSON(),
        });
      }
    };

    pc.ontrack = (ev) => {
      const stream = ev.streams[0] || new MediaStream([ev.track]);
      this.attachRemoteStream(peer, stream);
    };

    pc.onconnectionstatechange = () => {
      const st = pc.connectionState;
      peer.webrtcConnected = st === 'connected';
      if (st === 'failed') {
        try {
          pc.restartIce();
        } catch {
          // relay fallback stays active seamlessly
        }
      }
    };

    pc.oniceconnectionstatechange = () => {
      const st = pc.iceConnectionState;
      if (st === 'connected' || st === 'completed') {
        peer.webrtcConnected = true;
      } else if (st === 'failed' || st === 'disconnected' || st === 'closed') {
        peer.webrtcConnected = false;
      }
    };

    return pc;
  }

  private async createOfferForPeer(peer: RemotePeerState): Promise<void> {
    const pc = this.ensurePeerConnection(peer);
    if (!pc || pc.signalingState !== 'stable') return;
    try {
      const offer = await pc.createOffer({ offerToReceiveAudio: true });
      await pc.setLocalDescription(offer);
      this.sendSignal({
        type: 'voice:offer',
        to: peer.peerId,
        sdp: pc.localDescription,
      });
    } catch {
      // relay fallback handles audio
    }
  }

  private renegotiatePeersWithMic(): void {
    if (!this.localStream) return;
    const tracks = this.localStream.getAudioTracks();
    if (tracks.length === 0) return;

    this.peers.forEach((peer) => {
      const pc = this.ensurePeerConnection(peer);
      if (!pc) return;
      const senders = pc.getSenders();
      const existingAudio = senders.find((s) => s.track?.kind === 'audio');
      if (existingAudio) {
        void existingAudio.replaceTrack(tracks[0]).catch(() => {});
        return;
      }
      try {
        pc.addTrack(tracks[0], this.localStream!);
        void this.createOfferForPeer(peer);
      } catch {
        // ignore
      }
    });
  }

  private async flushPendingIce(peer: RemotePeerState): Promise<void> {
    if (!peer.pc || !peer.pc.remoteDescription) return;
    const queue = peer.pendingIce.splice(0, peer.pendingIce.length);
    for (const cand of queue) {
      try {
        await peer.pc.addIceCandidate(new RTCIceCandidate(cand));
      } catch {
        // ignore
      }
    }
  }

  private attachRemoteStream(peer: RemotePeerState, stream: MediaStream): void {
    peer.remoteStream = stream;

    // Direct unmuted <audio> playback — fixes iOS Safari & Android Chrome WebAudio MediaStreamSource silence bug!
    if (!peer.audioEl && typeof document !== 'undefined') {
      const el = document.createElement('audio');
      el.autoplay = true;
      (el as HTMLAudioElement & { playsInline: boolean }).playsInline = true;
      el.muted = false;
      el.volume = 1;
      el.style.display = 'none';
      document.body.appendChild(el);
      peer.audioEl = el;
    }

    if (peer.audioEl) {
      peer.audioEl.srcObject = stream;
      peer.audioEl.muted = false;
      void peer.audioEl.play().catch(() => {
        // Will auto-resume on first touch/click via gesture unlock
      });
    }

    this.updatePeerSpatialAudio(peer);
  }

  private disposePeer(peer: RemotePeerState): void {
    try {
      peer.relayGain?.disconnect();
      peer.relayPanner?.disconnect();
      if (peer.audioEl) {
        peer.audioEl.pause();
        peer.audioEl.srcObject = null;
        peer.audioEl.remove();
      }
      peer.pc?.close();
    } catch {
      // ignore
    }
    peer.relayGain = null;
    peer.relayPanner = null;
    peer.audioEl = null;
    peer.pc = null;
    peer.remoteStream = null;
    peer.webrtcConnected = false;
  }

  private computePeerGainAndPan(peer: RemotePeerState): { gain: number; pan: number; dist: number } {
    const dx = peer.x - this.lastListenerX;
    const dy = peer.y - this.lastListenerY;
    const dz = peer.z - this.lastListenerZ;
    const dist = Math.hypot(dx, dy * 0.65, dz);
    peer.distanceM = Math.round(dist * 10) / 10;

    const isMuted = this.mutedIds.has(peer.peerId);
    const sameSquad =
      this.localTeamId !== 'solo' && peer.teamId !== 'solo' && peer.teamId === this.localTeamId;

    let gain = 0;
    let pan = 0;

    if (isMuted) {
      gain = 0;
    } else if (this.inLobbyMode) {
      gain = this.voiceChannel === 'squad' ? (sameSquad ? 1.0 : 0) : 1.0;
    } else if (this.voiceChannel === 'all') {
      // Everyone in the match hears each other loudly & clearly
      gain = sameSquad ? 1.0 : 0.92;
    } else if (this.voiceChannel === 'squad') {
      gain = sameSquad ? 1.0 : 0;
    } else {
      // 3D Proximity channel (teammates still audible on low radio volume beyond range)
      if (dist <= PROXIMITY_FULL_M) {
        gain = 1.0;
      } else if (dist < PROXIMITY_MAX_M) {
        const t = (dist - PROXIMITY_FULL_M) / (PROXIMITY_MAX_M - PROXIMITY_FULL_M);
        gain = Math.pow(1 - t, 1.45);
      } else {
        gain = sameSquad ? 0.55 : 0;
      }

      if (dist > 0.6) {
        const rightX = Math.cos(this.lastListenerYaw);
        const rightZ = -Math.sin(this.lastListenerYaw);
        const horizLen = Math.hypot(dx, dz) || 1;
        pan = Math.max(-0.85, Math.min(0.85, (dx * rightX + dz * rightZ) / horizLen));
      }
    }

    peer.gainPct = Math.round(gain * 100);
    return { gain, pan, dist };
  }

  private updatePeerSpatialAudio(peer: RemotePeerState): void {
    const { gain, pan } = this.computePeerGainAndPan(peer);
    if (peer.audioEl) {
      peer.audioEl.volume = Math.max(0, Math.min(1, gain));
      peer.audioEl.muted = gain <= 0.002;
    }
    if (peer.relayGain && this.audioCtx) {
      peer.relayGain.gain.setTargetAtTime(gain, this.audioCtx.currentTime, 0.04);
    }
    if (peer.relayPanner && this.audioCtx) {
      peer.relayPanner.pan.setTargetAtTime(pan, this.audioCtx.currentTime, 0.04);
    }
  }

  private updateAllPeerSpatialAudio(): void {
    this.peers.forEach((peer) => this.updatePeerSpatialAudio(peer));
  }

  public updateProximity(x: number, y: number, z: number, yaw: number, nowMs: number): void {
    if (!this.active) return;

    this.lastListenerX = x;
    this.lastListenerY = y;
    this.lastListenerZ = z;
    this.lastListenerYaw = yaw;

    // Auto-clear stale relay speaking flag after 420ms silence
    this.peers.forEach((peer) => {
      if (peer.lastRelayAt > 0 && nowMs - peer.lastRelayAt > 420 && !peer.micEnabled) {
        peer.speaking = false;
      }
    });

    // Measure local mic voice activity (VAD)
    const txActive = this.isTransmitActive();
    if (txActive && this.micAnalyser) {
      this.micAnalyser.getByteTimeDomainData(this.vadData);
      let sumSq = 0;
      for (let i = 0; i < this.vadData.length; i++) {
        const v = (this.vadData[i] - 128) / 128;
        sumSq += v * v;
      }
      const rms = Math.sqrt(sumSq / this.vadData.length);
      const level = Math.min(100, Math.round(rms * 420));
      this.micLevel = Math.round(this.micLevel * 0.45 + level * 0.55);
      this.speaking = this.micLevel >= 5 || (this.micMode === 'ptt' && this.pttActive);
    } else {
      this.micLevel = 0;
      this.speaking = false;
    }

    this.updateAllPeerSpatialAudio();

    const movedSq =
      (x - this.lastSentX) * (x - this.lastSentX) +
      (y - this.lastSentY) * (y - this.lastSentY) +
      (z - this.lastSentZ) * (z - this.lastSentZ);
    const stateChanged = this.speaking !== this.lastSentSpeaking || txActive !== this.lastSentMicEnabled;
    const elapsed = nowMs - this.lastPosSentAt;

    if (
      this.ws &&
      this.ws.readyState === WebSocket.OPEN &&
      (stateChanged || (elapsed >= 160 && (movedSq > 0.25 || Math.abs(yaw - this.lastSentYaw) > 0.14)) || elapsed >= 1100)
    ) {
      this.lastPosSentAt = nowMs;
      this.lastSentX = x;
      this.lastSentY = y;
      this.lastSentZ = z;
      this.lastSentYaw = yaw;
      this.lastSentSpeaking = this.speaking;
      this.lastSentMicEnabled = txActive;

      this.sendSignal({
        type: 'voice:update',
        x: Math.round(x * 10) / 10,
        y: Math.round(y * 10) / 10,
        z: Math.round(z * 10) / 10,
        yaw: Math.round(yaw * 100) / 100,
        speaking: this.speaking,
        micEnabled: txActive,
        teamId: this.localTeamId,
      });
    }
  }

  public getHudSnapshot(): VoiceStateHud {
    const peerList: VoicePeerHud[] = [];
    this.peers.forEach((p) => {
      const isSquad =
        this.localTeamId !== 'solo' && p.teamId !== 'solo' && p.teamId === this.localTeamId;
      peerList.push({
        peerId: p.peerId,
        nick: p.nick,
        speaking: p.speaking,
        muted: this.mutedIds.has(p.peerId),
        distanceM: p.distanceM,
        gainPct: p.gainPct,
        isSquad,
      });
    });

    peerList.sort((a, b) => {
      if (a.speaking !== b.speaking) return a.speaking ? -1 : 1;
      return a.distanceM - b.distanceM;
    });

    const wsConnected = Boolean(this.ws && this.ws.readyState === WebSocket.OPEN);
    return {
      micEnabled: this.isTransmitActive(),
      micMode: this.micMode,
      voiceChannel: this.voiceChannel,
      micLevel: Math.max(0, Math.min(1, this.micLevel / 100)),
      speaking: this.speaking,
      pttActive: this.pttActive,
      micPermission: this.micPermission,
      wsConnected,
      relayActive: this.relayActive,
      roomId: this.roomId,
      connectedPeersCount: peerList.length,
      nearbySpeakers: peerList.slice(0, 12),
    };
  }
}
