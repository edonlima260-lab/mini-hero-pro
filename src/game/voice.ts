import { VoicePeerHud, VoiceStateHud } from './types';

export const PROXIMITY_FULL_M = 6;
export const PROXIMITY_MAX_M = 48;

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
  sourceNode: MediaStreamAudioSourceNode | null;
  gainNode: GainNode | null;
  pannerNode: StereoPannerNode | null;
}

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
};

export class ProximityVoiceManager {
  private ws: WebSocket | null = null;
  private reconnectTimer: number | null = null;
  private reconnectAttempt = 0;
  private active = false;

  private roomId = 'br-island-1';
  private localPeerId = `p_${Math.random().toString(36).slice(2, 10)}`;
  private localNick = 'Jogador';
  private localTeamId = 'solo';

  private audioCtx: AudioContext | null = null;
  private localStream: MediaStream | null = null;
  private micSource: MediaStreamAudioSourceNode | null = null;
  private micAnalyser: AnalyserNode | null = null;
  private vadData = new Uint8Array(256);

  private micMode: 'open' | 'ptt' | 'off' = 'ptt';
  private voiceChannel: 'proximity' | 'squad' = 'proximity';
  private pttActive = false;
  private micLevel = 0;
  private speaking = false;
  private micPermission: 'prompt' | 'granted' | 'denied' | 'unsupported' =
    typeof navigator !== 'undefined' && typeof navigator.mediaDevices?.getUserMedia === 'function'
      ? 'prompt'
      : 'unsupported';

  private peers = new Map<string, RemotePeerState>();
  private mutedIds = new Set<string>();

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

  public isTransmitActive(): boolean {
    if (this.micMode === 'off') return false;
    if (this.micMode === 'ptt') return this.pttActive;
    return true;
  }

  public joinMatch(roomId: string, nick: string, teamId: string, x: number, y: number, z: number, yaw: number): void {
    this.leaveMatch();
    this.active = true;
    this.roomId = roomId || 'br-island-1';
    this.localNick = nick || 'Jogador';
    this.localTeamId = teamId || 'solo';
    this.lastListenerX = x;
    this.lastListenerY = y;
    this.lastListenerZ = z;
    this.lastListenerYaw = yaw;
    this.pttActive = false;
    this.reconnectAttempt = 0;

    this.ensureAudioContext();
    this.connectSocket();
    if (this.micMode === 'open') {
      void this.ensureMicrophone();
    }
  }

  public leaveMatch(): void {
    this.active = false;
    this.pttActive = false;
    this.speaking = false;
    this.micLevel = 0;

    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }

    if (this.ws) {
      try {
        if (this.ws.readyState === WebSocket.OPEN) {
          this.ws.send(JSON.stringify({ type: 'voice:leave' }));
        }
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }

    for (const peer of this.peers.values()) {
      this.teardownPeer(peer);
    }
    this.peers.clear();
    this.stopMicrophone();
  }

  public async ensureMicrophone(): Promise<boolean> {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      this.micPermission = 'unsupported';
      return false;
    }
    if (this.localStream) {
      this.syncMicTrackEnabled();
      return true;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: false,
      });
      if (!this.active) {
        stream.getTracks().forEach((t) => t.stop());
        return false;
      }
      this.localStream = stream;
      this.micPermission = 'granted';
      this.syncMicTrackEnabled();

      const ctx = this.ensureAudioContext();
      if (ctx) {
        this.micSource = ctx.createMediaStreamSource(stream);
        this.micAnalyser = ctx.createAnalyser();
        this.micAnalyser.fftSize = 256;
        this.micSource.connect(this.micAnalyser);
      }

      // Attach microphone track to any existing WebRTC connections and renegotiate
      for (const peer of this.peers.values()) {
        if (!peer.pc) continue;
        const track = stream.getAudioTracks()[0];
        if (!track) continue;
        const sender = peer.pc.getSenders().find((s) => s.track?.kind === 'audio');
        if (sender) {
          void sender.replaceTrack(track);
        } else {
          peer.pc.addTrack(track, stream);
          if (this.localPeerId < peer.peerId) {
            void this.createAndSendOffer(peer);
          }
        }
      }
      return true;
    } catch {
      this.micPermission = 'denied';
      if (this.micMode === 'open') {
        this.micMode = 'off';
      }
      this.pttActive = false;
      return false;
    }
  }

  private stopMicrophone(): void {
    if (this.micSource) {
      try {
        this.micSource.disconnect();
      } catch {
        // ignore
      }
      this.micSource = null;
    }
    this.micAnalyser = null;
    if (this.localStream) {
      this.localStream.getTracks().forEach((t) => t.stop());
      this.localStream = null;
    }
  }

  private syncMicTrackEnabled(): void {
    if (!this.localStream) return;
    const enabled = this.isTransmitActive();
    this.localStream.getAudioTracks().forEach((t) => {
      t.enabled = enabled;
    });
  }

  public toggleMic(): void {
    if (this.micMode === 'off') {
      this.micMode = 'open';
      this.pttActive = false;
      void this.ensureMicrophone();
    } else {
      this.micMode = 'off';
      this.pttActive = false;
      this.syncMicTrackEnabled();
    }
    this.sendVoiceState(true);
  }

  public cycleMicMode(): void {
    if (this.micMode === 'ptt') {
      this.micMode = 'open';
      this.pttActive = false;
      void this.ensureMicrophone();
    } else if (this.micMode === 'open') {
      this.micMode = 'off';
      this.pttActive = false;
      this.syncMicTrackEnabled();
    } else {
      this.micMode = 'ptt';
      this.pttActive = false;
      this.syncMicTrackEnabled();
    }
    this.sendVoiceState(true);
  }

  public setPushToTalk(pressed: boolean): void {
    if (this.micMode === 'off') {
      if (pressed) {
        this.micMode = 'ptt';
      } else {
        return;
      }
    }
    if (this.micMode !== 'ptt') {
      if (pressed) {
        this.toggleMic();
      }
      return;
    }
    if (this.pttActive === pressed) return;
    this.pttActive = pressed;
    if (pressed && !this.localStream) {
      void this.ensureMicrophone();
    }
    this.syncMicTrackEnabled();
    this.sendVoiceState(true);
  }

  public toggleVoiceChannel(): void {
    this.voiceChannel = this.voiceChannel === 'proximity' ? 'squad' : 'proximity';
    this.updateProximity(this.lastListenerX, this.lastListenerY, this.lastListenerZ, this.lastListenerYaw, performance.now());
  }

  public toggleMutePeer(id: string): boolean {
    if (this.mutedIds.has(id)) {
      this.mutedIds.delete(id);
    } else {
      this.mutedIds.add(id);
    }
    this.updateProximity(this.lastListenerX, this.lastListenerY, this.lastListenerZ, this.lastListenerYaw, performance.now());
    return this.mutedIds.has(id);
  }

  public isPeerMuted(id: string): boolean {
    return this.mutedIds.has(id);
  }

  public isPeerSpeaking(idOrNick: string): boolean {
    for (const p of this.peers.values()) {
      if ((p.peerId === idOrNick || p.nick === idOrNick) && p.speaking && !this.isRemoteMuted(p)) {
        return true;
      }
    }
    return false;
  }

  private isRemoteMuted(peer: RemotePeerState): boolean {
    return this.mutedIds.has(peer.peerId) || this.mutedIds.has(peer.nick);
  }

  private connectSocket(): void {
    if (!this.active || typeof window === 'undefined') return;
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${window.location.host}/ws/voice`;
    let socket: WebSocket;
    try {
      socket = new WebSocket(url);
    } catch {
      this.scheduleReconnect();
      return;
    }
    this.ws = socket;

    socket.onopen = () => {
      if (!this.active || this.ws !== socket) {
        socket.close();
        return;
      }
      this.reconnectAttempt = 0;
      this.sendJson({
        type: 'voice:join',
        roomId: this.roomId,
        peerId: this.localPeerId,
        nick: this.localNick,
        teamId: this.localTeamId,
        x: this.lastListenerX,
        y: this.lastListenerY,
        z: this.lastListenerZ,
        yaw: this.lastListenerYaw,
        speaking: this.speaking,
        micEnabled: this.isTransmitActive(),
      });
    };

    socket.onmessage = (ev) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(ev.data)) as Record<string, unknown>;
      } catch {
        return;
      }
      this.handleSocketMessage(msg);
    };

    socket.onclose = () => {
      if (this.ws === socket) {
        this.ws = null;
      }
      if (this.active) {
        this.scheduleReconnect();
      }
    };

    socket.onerror = () => {
      // handled by onclose
    };
  }

  private scheduleReconnect(): void {
    if (!this.active || this.reconnectTimer !== null) return;
    const delay = Math.min(6000, 1000 * Math.pow(1.6, this.reconnectAttempt));
    this.reconnectAttempt += 1;
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      this.connectSocket();
    }, delay);
  }

  private sendJson(payload: unknown): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    }
  }

  private handleSocketMessage(msg: Record<string, unknown>): void {
    const type = String(msg.type || '');

    if (type === 'voice:joined') {
      const list = Array.isArray(msg.peers) ? (msg.peers as Record<string, unknown>[]) : [];
      const seen = new Set<string>();
      for (const raw of list) {
        const peer = this.upsertRemotePeer(raw);
        if (peer) seen.add(peer.peerId);
      }
      for (const [pid, peer] of this.peers.entries()) {
        if (!seen.has(pid)) {
          this.teardownPeer(peer);
          this.peers.delete(pid);
        }
      }
      return;
    }

    if (type === 'voice:peer-joined') {
      const raw = msg.peer as Record<string, unknown> | undefined;
      if (raw) this.upsertRemotePeer(raw);
      return;
    }

    if (type === 'voice:peer-left') {
      const pid = String(msg.peerId || '');
      const existing = this.peers.get(pid);
      if (existing) {
        this.teardownPeer(existing);
        this.peers.delete(pid);
      }
      return;
    }

    if (type === 'voice:pos-update') {
      const pid = String(msg.peerId || '');
      const peer = this.peers.get(pid);
      if (!peer) return;
      peer.x = Number(msg.x) || 0;
      peer.y = Number(msg.y) || 0;
      peer.z = Number(msg.z) || 0;
      peer.yaw = Number(msg.yaw) || 0;
      return;
    }

    if (type === 'voice:state-update') {
      const pid = String(msg.peerId || '');
      const peer = this.peers.get(pid);
      if (!peer) return;
      peer.speaking = Boolean(msg.speaking);
      peer.micEnabled = Boolean(msg.micEnabled);
      return;
    }

    if (type === 'rtc:offer') {
      const fromId = String(msg.fromPeerId || '');
      const peer = this.peers.get(fromId);
      if (!peer || !msg.payload) return;
      void this.handleOffer(peer, msg.payload as RTCSessionDescriptionInit);
      return;
    }

    if (type === 'rtc:answer') {
      const fromId = String(msg.fromPeerId || '');
      const peer = this.peers.get(fromId);
      if (!peer || !peer.pc || !msg.payload) return;
      void this.handleAnswer(peer, msg.payload as RTCSessionDescriptionInit);
      return;
    }

    if (type === 'rtc:ice') {
      const fromId = String(msg.fromPeerId || '');
      const peer = this.peers.get(fromId);
      if (!peer || !msg.payload) return;
      void this.handleIce(peer, msg.payload as RTCIceCandidateInit);
    }
  }

  private upsertRemotePeer(raw: Record<string, unknown>): RemotePeerState | null {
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
        gainPct: 0,
        pc: null,
        pendingIce: [],
        remoteStream: null,
        audioEl: null,
        sourceNode: null,
        gainNode: null,
        pannerNode: null,
      };
      this.peers.set(peerId, peer);
      this.setupPeerConnection(peer);
    } else {
      peer.nick = String(raw.nick || peer.nick);
      peer.teamId = String(raw.teamId || peer.teamId);
      peer.x = Number(raw.x) || peer.x;
      peer.y = Number(raw.y) || peer.y;
      peer.z = Number(raw.z) || peer.z;
      peer.speaking = Boolean(raw.speaking);
      peer.micEnabled = Boolean(raw.micEnabled);
    }
    return peer;
  }

  private setupPeerConnection(peer: RemotePeerState): void {
    if (typeof RTCPeerConnection === 'undefined' || peer.pc) return;
    const pc = new RTCPeerConnection(RTC_CONFIG);
    peer.pc = pc;

    if (this.localStream) {
      const track = this.localStream.getAudioTracks()[0];
      if (track) pc.addTrack(track, this.localStream);
    } else {
      pc.addTransceiver('audio', { direction: 'sendrecv' });
    }

    pc.onicecandidate = (ev) => {
      if (ev.candidate) {
        this.sendJson({
          type: 'rtc:ice',
          targetPeerId: peer.peerId,
          payload: ev.candidate.toJSON(),
        });
      }
    };

    pc.ontrack = (ev) => {
      const stream = ev.streams[0] || new MediaStream([ev.track]);
      this.attachRemoteStream(peer, stream);
    };

    if (this.localPeerId < peer.peerId) {
      void this.createAndSendOffer(peer);
    }
  }

  private async createAndSendOffer(peer: RemotePeerState): Promise<void> {
    if (!peer.pc) return;
    try {
      const offer = await peer.pc.createOffer();
      await peer.pc.setLocalDescription(offer);
      this.sendJson({
        type: 'rtc:offer',
        targetPeerId: peer.peerId,
        payload: peer.pc.localDescription,
      });
    } catch {
      // ignore negotiation transient
    }
  }

  private async handleOffer(peer: RemotePeerState, sdp: RTCSessionDescriptionInit): Promise<void> {
    if (!peer.pc) this.setupPeerConnection(peer);
    if (!peer.pc) return;
    try {
      await peer.pc.setRemoteDescription(new RTCSessionDescription(sdp));
      for (const ice of peer.pendingIce) {
        await peer.pc.addIceCandidate(new RTCIceCandidate(ice));
      }
      peer.pendingIce = [];
      const answer = await peer.pc.createAnswer();
      await peer.pc.setLocalDescription(answer);
      this.sendJson({
        type: 'rtc:answer',
        targetPeerId: peer.peerId,
        payload: peer.pc.localDescription,
      });
    } catch {
      // ignore
    }
  }

  private async handleAnswer(peer: RemotePeerState, sdp: RTCSessionDescriptionInit): Promise<void> {
    if (!peer.pc) return;
    try {
      await peer.pc.setRemoteDescription(new RTCSessionDescription(sdp));
      for (const ice of peer.pendingIce) {
        await peer.pc.addIceCandidate(new RTCIceCandidate(ice));
      }
      peer.pendingIce = [];
    } catch {
      // ignore
    }
  }

  private async handleIce(peer: RemotePeerState, ice: RTCIceCandidateInit): Promise<void> {
    if (!peer.pc) return;
    try {
      if (peer.pc.remoteDescription) {
        await peer.pc.addIceCandidate(new RTCIceCandidate(ice));
      } else {
        peer.pendingIce.push(ice);
      }
    } catch {
      // ignore
    }
  }

  private attachRemoteStream(peer: RemotePeerState, stream: MediaStream): void {
    peer.remoteStream = stream;
    if (!peer.audioEl && typeof document !== 'undefined') {
      const el = document.createElement('audio');
      el.autoplay = true;
      el.muted = true; // Audio plays through Web Audio GainNode + StereoPannerNode for proximity attenuation
      el.setAttribute('playsinline', 'true');
      el.srcObject = stream;
      void el.play().catch(() => {});
      peer.audioEl = el;
    }

    const ctx = this.ensureAudioContext();
    if (!ctx) return;
    try {
      peer.sourceNode?.disconnect();
      peer.gainNode?.disconnect();
      peer.pannerNode?.disconnect();

      const src = ctx.createMediaStreamSource(stream);
      const gain = ctx.createGain();
      gain.gain.value = 0;
      const panner = ctx.createStereoPanner();
      panner.pan.value = 0;

      src.connect(gain);
      gain.connect(panner);
      panner.connect(ctx.destination);

      peer.sourceNode = src;
      peer.gainNode = gain;
      peer.pannerNode = panner;
    } catch {
      // ignore
    }
  }

  private teardownPeer(peer: RemotePeerState): void {
    try {
      peer.sourceNode?.disconnect();
      peer.gainNode?.disconnect();
      peer.pannerNode?.disconnect();
    } catch {
      // ignore
    }
    if (peer.audioEl) {
      peer.audioEl.srcObject = null;
      peer.audioEl = null;
    }
    if (peer.pc) {
      try {
        peer.pc.close();
      } catch {
        // ignore
      }
      peer.pc = null;
    }
    peer.remoteStream = null;
    peer.pendingIce = [];
  }

  private sendVoiceState(force = false): void {
    const micEnabled = this.isTransmitActive();
    if (!force && this.speaking === this.lastSentSpeaking && micEnabled === this.lastSentMicEnabled) {
      return;
    }
    this.lastSentSpeaking = this.speaking;
    this.lastSentMicEnabled = micEnabled;
    this.sendJson({
      type: 'voice:state',
      speaking: this.speaking,
      micEnabled,
    });
  }

  public updateProximity(x: number, y: number, z: number, yaw: number, nowMs: number): void {
    this.lastListenerX = x;
    this.lastListenerY = y;
    this.lastListenerZ = z;
    this.lastListenerYaw = yaw;

    // 1. Sample live microphone amplitude for VAD
    if (this.micAnalyser && this.isTransmitActive()) {
      this.micAnalyser.getByteTimeDomainData(this.vadData);
      let sumSq = 0;
      for (let i = 0; i < this.vadData.length; i++) {
        const norm = (this.vadData[i] - 128) / 128;
        sumSq += norm * norm;
      }
      const rms = Math.sqrt(sumSq / this.vadData.length);
      this.micLevel = Math.min(1, rms * 3.8);
      this.speaking = this.micLevel > 0.04;
    } else {
      this.micLevel = 0;
      this.speaking = false;
    }
    this.sendVoiceState(false);

    // 2. Throttle local position updates over WebSocket (~10 Hz)
    if (
      this.ws?.readyState === WebSocket.OPEN &&
      nowMs - this.lastPosSentAt >= 100 &&
      (Math.hypot(x - this.lastSentX, z - this.lastSentZ) > 0.35 ||
        Math.abs(y - this.lastSentY) > 0.4 ||
        Math.abs(yaw - this.lastSentYaw) > 0.08)
    ) {
      this.lastPosSentAt = nowMs;
      this.lastSentX = x;
      this.lastSentY = y;
      this.lastSentZ = z;
      this.lastSentYaw = yaw;
      this.sendJson({ type: 'voice:pos', x, y, z, yaw });
    }

    // 3. Apply real-time 3D distance rolloff + stereo panning + individual muting per peer
    const rightX = Math.cos(yaw);
    const rightZ = -Math.sin(yaw);
    const audioNow = this.audioCtx?.currentTime ?? 0;

    for (const peer of this.peers.values()) {
      const dx = peer.x - x;
      const dy = peer.y - y;
      const dz = peer.z - z;
      const dist = Math.hypot(dx, dy, dz);
      peer.distanceM = Math.round(dist);

      const isSquad = this.localTeamId !== 'solo' && peer.teamId === this.localTeamId;
      const muted = this.isRemoteMuted(peer);
      let targetGain = 0;

      if (!muted) {
        if (this.voiceChannel === 'squad') {
          if (isSquad) {
            targetGain = Math.max(0.42, 1 - Math.max(0, dist - 15) / 85);
          }
        } else if (dist <= PROXIMITY_FULL_M) {
          targetGain = 1;
        } else if (dist < PROXIMITY_MAX_M) {
          targetGain = Math.pow(1 - (dist - PROXIMITY_FULL_M) / (PROXIMITY_MAX_M - PROXIMITY_FULL_M), 1.35);
        }
      }

      peer.gainPct = Math.round(targetGain * 100);

      if (peer.gainNode && peer.pannerNode && this.audioCtx) {
        const flatDist = Math.hypot(dx, dz);
        const pan = flatDist > 0.2 ? Math.max(-1, Math.min(1, (dx * rightX + dz * rightZ) / flatDist)) : 0;
        peer.gainNode.gain.setTargetAtTime(targetGain, audioNow, 0.045);
        peer.pannerNode.pan.setTargetAtTime(pan, audioNow, 0.045);
      }
    }
  }

  public getHudSnapshot(): VoiceStateHud {
    const nearbySpeakers: VoicePeerHud[] = [];
    for (const p of this.peers.values()) {
      const isSquad = this.localTeamId !== 'solo' && p.teamId === this.localTeamId;
      const inRange =
        this.voiceChannel === 'squad' ? isSquad : p.distanceM <= PROXIMITY_MAX_M || isSquad;
      if (!inRange) continue;
      nearbySpeakers.push({
        peerId: p.peerId,
        nick: p.nick,
        distanceM: p.distanceM,
        speaking: p.speaking,
        muted: this.isRemoteMuted(p),
        isSquad,
        gainPct: p.gainPct,
      });
    }
    nearbySpeakers.sort((a, b) => a.distanceM - b.distanceM);

    return {
      micEnabled: this.isTransmitActive(),
      micMode: this.micMode,
      voiceChannel: this.voiceChannel,
      micLevel: this.micLevel,
      speaking: this.speaking,
      pttActive: this.pttActive,
      micPermission: this.micPermission,
      wsConnected: this.ws?.readyState === WebSocket.OPEN,
      roomId: this.roomId,
      connectedPeersCount: this.peers.size,
      nearbySpeakers: nearbySpeakers.slice(0, 6),
    };
  }

  public dispose(): void {
    this.leaveMatch();
    if (this.audioCtx) {
      void this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }
  }
}
